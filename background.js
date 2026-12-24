const tabProgress = new Map();
const ICON_SIZES = [16, 24, 32, 48];
const DEFAULT_COLOR = "white";
let digitColor = DEFAULT_COLOR;

function getColorHex(mode) {
    return mode === "black" ? "#090D16" : "#FFFFFF";
}

function getFontSize(size, labelLength) {
    if (size <= 16) return labelLength >= 4 ? 6 : labelLength === 3 ? 8 : 10;
    if (size <= 24) return labelLength >= 4 ? 9 : labelLength === 3 ? 12 : 15;
    if (size <= 32) return labelLength >= 4 ? 13 : labelLength === 3 ? 17 : 21;
    return labelLength >= 4 ? 19 : labelLength === 3 ? 25 : 31;
}

function buildIconImageDataMap(progress) {
    const value = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
    const label = `${value}%`;
    const fontSizeBase = getFontSize(48, label.length);
    const fill = getColorHex(digitColor);
    const imageDataMap = {};

    for (const size of ICON_SIZES) {
        const canvas = new OffscreenCanvas(size, size);
        const context = canvas.getContext("2d");
        if (!context) continue;

        context.clearRect(0, 0, size, size);
        const fontSize = getFontSize(size, label.length) || Math.round(fontSizeBase * (size / 48));

        context.fillStyle = fill;
        context.font = `900 ${fontSize}px Arial, sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(label, size / 2, size / 2 + size * 0.04);

        imageDataMap[size] = context.getImageData(0, 0, size, size);
    }

    return imageDataMap;
}

function drawPercentageIcon(progress, tabId) {
    const value = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
    const label = `${value}%`;

    try {
        const imageData = buildIconImageDataMap(value);
        if (!Object.keys(imageData).length) return;

        chrome.action.setBadgeText({ tabId, text: "" }, () => {
            if (chrome.runtime.lastError) {
                console.warn("[Reading Progress] setBadgeText failed:", chrome.runtime.lastError.message);
            }
        });

        chrome.action.setIcon({ tabId, imageData }, () => {
            if (chrome.runtime.lastError) {
                console.warn("[Reading Progress] setIcon failed:", chrome.runtime.lastError.message);
            }
        });

        chrome.action.setTitle({ tabId, title: `Reading Progress: ${label}` }, () => {
            if (chrome.runtime.lastError) {
                console.warn("[Reading Progress] setTitle failed:", chrome.runtime.lastError.message);
            }
        });
    } catch (error) {
        console.warn(`[Reading Progress] Could not render icon for tab ${tabId}:`, error);
    }
}

async function refreshAllTabs() {
    try {
        const tabs = await chrome.tabs.query({});
        await Promise.all(
            tabs
                .filter((tab) => typeof tab.id === "number")
                .map((tab) => syncTab(tab.id))
        );
    } catch (error) {
        console.warn("[Reading Progress] Could not refresh toolbar icons:", error);
    }
}

function loadDigitColorAndRefresh() {
    chrome.storage.local.get({ digitColor: DEFAULT_COLOR }, (items) => {
        if (chrome.runtime.lastError) {
            console.warn("[Reading Progress] Could not read digit color:", chrome.runtime.lastError.message);
            return;
        }
        digitColor = items.digitColor === "black" ? "black" : "white";
        syncActiveTabs();
    });
}

async function syncTab(tabId) {
    if (typeof tabId !== "number") return;

    drawPercentageIcon(tabProgress.get(tabId) || 0, tabId);
    try {
        await chrome.tabs.sendMessage(tabId, { type: "GET_PROGRESS" });
    } catch {
        // Restricted pages do not run content scripts.
    }
}

function syncActiveTabs() {
    chrome.tabs.query({ active: true }, (tabs) => {
        if (chrome.runtime.lastError) {
            console.warn("[Reading Progress] Could not find active tabs:", chrome.runtime.lastError.message);
            return;
        }
        for (const tab of tabs) {
            if (typeof tab.id === "number") syncTab(tab.id);
        }
    });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes.digitColor) return;
    digitColor = changes.digitColor.newValue === "black" ? "black" : "white";
    void refreshAllTabs();
});

chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.type !== "UPDATE_PROGRESS" || typeof sender.tab?.id !== "number") return;

    const progress = Math.max(0, Math.min(100, Math.round(Number(message.progress) || 0)));
    const tabId = sender.tab.id;
    tabProgress.set(tabId, progress);
    drawPercentageIcon(progress, tabId);
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
    syncTab(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === "loading") {
        tabProgress.set(tabId, 0);
        drawPercentageIcon(0, tabId);
    } else if (changeInfo.status === "complete") {
        syncTab(tabId);
    }
});

chrome.tabs.onRemoved.addListener((tabId) => {
    tabProgress.delete(tabId);
});

chrome.runtime.onInstalled.addListener(() => {
    loadDigitColorAndRefresh();
    syncActiveTabs();
});

chrome.runtime.onStartup.addListener(() => {
    loadDigitColorAndRefresh();
    syncActiveTabs();
});

loadDigitColorAndRefresh();
syncActiveTabs();