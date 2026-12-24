let lastPercentage = -1;
let updatePending = false;
let activeScroller = null;

function getDocumentScroller() {
    const scroller = document.scrollingElement || document.documentElement;
    return scroller && scroller.scrollHeight - scroller.clientHeight > 24 ? scroller : null;
}

function isValidInternalScroller(element) {
    if (!(element instanceof Element) ||
        element === document.documentElement ||
        element === document.body) {
        return false;
    }

    const style = getComputedStyle(element);
    if (!["auto", "scroll", "overlay"].includes(style.overflowY)) return false;
    if (element.scrollHeight - element.clientHeight <= 24) return false;

    const rect = element.getBoundingClientRect();
    return rect.width >= 200 && rect.height >= 150;
}

function getVisibleArea(element) {
    const rect = element.getBoundingClientRect();
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    return width * height;
}

function findBestScroller() {
    const documentScroller = getDocumentScroller();
    const documentRange = documentScroller
        ? documentScroller.scrollHeight - documentScroller.clientHeight
        : 0;
    let largestPane = null;
    let largestPaneArea = 0;
    let largestPaneRange = 0;

    for (const element of document.querySelectorAll("main, [role='main'], div, section, article, aside")) {
        if (!isValidInternalScroller(element)) continue;

        const visibleArea = getVisibleArea(element);
        const scrollRange = element.scrollHeight - element.clientHeight;
        if (visibleArea > largestPaneArea ||
            (visibleArea === largestPaneArea && scrollRange > largestPaneRange)) {
            largestPane = element;
            largestPaneArea = visibleArea;
            largestPaneRange = scrollRange;
        }
    }

    if (largestPane && largestPaneArea > 0 &&
        (!documentScroller || largestPaneRange >= documentRange * 0.5)) {
        return largestPane;
    }
    return documentScroller || largestPane;
}

function scrollerFromEventTarget(target) {
    if (target === document || target === window ||
        target === document.documentElement || target === document.body) {
        return getDocumentScroller();
    }
    return isValidInternalScroller(target) ? target : null;
}

function publishProgress(progress) {
    if (progress === lastPercentage) return;
    lastPercentage = progress;
    chrome.runtime.sendMessage({ type: "UPDATE_PROGRESS", progress }).catch(() => {});
}

function calculateProgress() {
    const scroller = activeScroller && activeScroller.isConnected
        ? activeScroller
        : findBestScroller();

    if (!scroller) {
        publishProgress(0);
        return;
    }

    activeScroller = scroller;
    const scrollRange = scroller.scrollHeight - scroller.clientHeight;
    const progress = scrollRange > 0
        ? Math.max(0, Math.min(100, Math.round((scroller.scrollTop / scrollRange) * 100)))
        : 0;
    publishProgress(progress);
}

function scheduleUpdate(target = null, reselect = false) {
    const targetScroller = target ? scrollerFromEventTarget(target) : null;
    if (targetScroller) activeScroller = targetScroller;
    else if (reselect) activeScroller = null;

    if (updatePending) return;
    updatePending = true;
    requestAnimationFrame(() => {
        updatePending = false;
        calculateProgress();
    });
}

document.addEventListener("scroll", (event) => {
    scheduleUpdate(event.target);
}, { capture: true, passive: true });

window.addEventListener("resize", () => {
    scheduleUpdate(null, true);
}, { passive: true });

chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "GET_PROGRESS") {
        lastPercentage = -1;
        scheduleUpdate(null, true);
    }
});

const resizeObserver = new ResizeObserver(() => {
    scheduleUpdate(null, true);
});
resizeObserver.observe(document.documentElement);

scheduleUpdate(null, true);