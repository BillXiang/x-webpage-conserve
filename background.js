importScripts('github.js', 'filename.js', 'savepage.js', 'summary.js');

// 存储新创建的书签信息，用于onMoved事件检测
const recentlyCreatedBookmarks = new Map();

// 处理书签创建事件
chrome.bookmarks.onCreated.addListener(async (id, bookmark) => {
    try {
        console.log('Bookmark created:', bookmark);
        if (bookmark.url) {
            // 存储书签信息，包括创建时间
            recentlyCreatedBookmarks.set(id, {
                bookmark: bookmark,
                timestamp: Date.now()
            });
            
            // 设置30秒的超时，如果没有移动事件，就使用当前位置保存
            setTimeout(async () => {
                if (recentlyCreatedBookmarks.has(id)) {
                    console.log('Bookmark not moved, using current location');
                    // 显示通知给用户
                    chrome.notifications.create({
                        type: 'basic',
                        iconUrl: chrome.runtime.getURL('icon16.png'),
                        title: '书签保存',
                        message: '书签目录未变更，使用默认位置保存网页'
                    });
                    await processBookmark(id);
                }
            }, 30000); // 30秒超时
        }
    } catch (error) {
        console.error('Error handling bookmark creation:', error);
    }
});

// 处理书签移动事件
chrome.bookmarks.onMoved.addListener(async (id, moveInfo) => {
    try {
        if (recentlyCreatedBookmarks.has(id)) {
            console.log('Bookmark moved:', id, moveInfo);
            // 书签被移动，处理保存
            await processBookmark(id);
        }
    } catch (error) {
        console.error('Error handling bookmark move:', error);
    }
});

// 处理书签的保存逻辑
async function processBookmark(bookmarkId) {
    try {
        const bookmarkInfo = recentlyCreatedBookmarks.get(bookmarkId);
        if (!bookmarkInfo) return;
        
        const bookmark = bookmarkInfo.bookmark;
        const githubConfig = await getGithubConfig();
        let tab;
        
        // 尝试找到与书签URL匹配的tab
        const tabs = await chrome.tabs.query({ url: bookmark.url });
        if (tabs.length > 0) {
            // 使用找到的第一个匹配的tab
            tab = tabs[0];
            console.log('Found existing tab for URL:', tab.id);
        } else {
            // 如果没有找到匹配的tab，创建一个新的tab
            console.log('Creating new tab for URL:', bookmark.url);
            tab = await chrome.tabs.create({
                url: bookmark.url,
                active: false // 在后台创建tab
            });
            
            // 等待tab加载完成
            await new Promise((resolve) => {
                const listener = (tabId, changeInfo) => {
                    if (tabId === tab.id && changeInfo.status === 'complete') {
                        chrome.tabs.onUpdated.removeListener(listener);
                        resolve();
                    }
                };
                chrome.tabs.onUpdated.addListener(listener);
            });
        }
        
        // 重新获取书签信息，确保包含最新的目录结构
        const updatedBookmark = await chrome.bookmarks.get(bookmarkId);
        if (updatedBookmark.length > 0) {
            const isPdf = bookmark.url.endsWith('.pdf');
            const defaultFilename = generateFilename(bookmark.title, isPdf);
            let fullPath = '';
            let parentId = updatedBookmark[0].parentId;
            const pathSegments = [];
            while (parentId) {
                const parentBookmark = await chrome.bookmarks.get(parentId);
                if (parentBookmark.length > 0 && parentBookmark[0].title) {
                    pathSegments.unshift(parentBookmark[0].title.replace(/[\\/:*?"<>|]/g, '_'));
                }
                parentId = parentBookmark[0].parentId;
            }
            fullPath = pathSegments.join('/');
            const finalFilename = fullPath ? `${fullPath}/${defaultFilename}` : defaultFilename;

            const { lastSaveLocation } = await chrome.storage.local.get('lastSaveLocation');
            const saveTo = lastSaveLocation || 'local';

            await saveWebpage(tab, finalFilename, githubConfig, saveTo);
            
            // 如果是新创建的tab，保存完成后关闭它
            if (!tabs || tabs.length === 0) {
                await chrome.tabs.remove(tab.id);
                console.log('Closed temporary tab:', tab.id);
            }
        }
        
        // 处理完成后，从Map中移除
        recentlyCreatedBookmarks.delete(bookmarkId);
    } catch (error) {
        console.error('Error processing bookmark:', error);
        // 处理失败也从Map中移除，避免重复处理
        recentlyCreatedBookmarks.delete(bookmarkId);
    }
};

chrome.runtime.onMessage.addListener(async function (message, sender, sendResponse) {
    if (message.action === 'savePage') {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length > 0) {
            const activeTab = tabs[0];
            const result = await saveWebpage(activeTab, message.filename, message.githubConfig, message.saveTo);
            sendResponse(result);
            return true;
        }
    } else if (message.action === 'saveContent') {
        const result = await saveContent(message.filename, message.content, message.githubConfig, message.saveTo);
        sendResponse(result);
        return true;
    }
});