async function getSummary(browser, tabId) {
    if (tabId <= 0) {
        return null;
    }
    try {
        const summary = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => {
                const summaryDiv = document.querySelector('body #summary');
                if (summaryDiv) {
                    return summaryDiv.textContent.trim();
                }
                return null;
            }
        });
        return summary[0]?.result || null;
    } catch (error) {
        console.error('Error getting summary:', error);
        return null;
    }
}