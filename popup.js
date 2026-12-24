const whiteButton = document.getElementById("whiteBtn");
const blackButton = document.getElementById("blackBtn");
const status = document.getElementById("status");

function setActiveColor(mode) {
    const whiteSelected = mode !== "black";
    whiteButton.classList.toggle("active", whiteSelected);
    blackButton.classList.toggle("active", !whiteSelected);
    whiteButton.setAttribute("aria-pressed", String(whiteSelected));
    blackButton.setAttribute("aria-pressed", String(!whiteSelected));
}

chrome.storage.local.get({ digitColor: "white" }, (items) => {
    if (chrome.runtime.lastError) {
        status.textContent = `Unable to load preference: ${chrome.runtime.lastError.message}`;
        return;
    }
    setActiveColor(items.digitColor === "black" ? "black" : "white");
});

function saveColor(mode) {
    chrome.storage.local.set({ digitColor: mode }, () => {
        if (chrome.runtime.lastError) {
            status.textContent = `Unable to save preference: ${chrome.runtime.lastError.message}`;
            return;
        }
        status.textContent = "";
        setActiveColor(mode);
    });
}

whiteButton.addEventListener("click", () => saveColor("white"));
blackButton.addEventListener("click", () => saveColor("black"));