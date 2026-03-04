async function addDataToList(newData) {
    try {
        const result = await chrome.storage.local.get('uploadList');
        let uploadList = result.uploadList || [];
        uploadList.push(newData);
        await chrome.storage.local.set({ uploadList });
        console.log('Data added successfully:', newData);
    } catch (error) {
        console.error('Error adding data:', error);
    }
}

async function getUploadList() {
    try {
        const result = await chrome.storage.local.get('uploadList');
        return result.uploadList || [];
    } catch (error) {
        console.error('Error getting upload list:', error);
        return [];
    }
}

async function displayUploadList() {
    const uploadList = await getUploadList();
    const listElement = document.getElementById('uploadList');

    uploadList.forEach((info, index) => {
        const listItem = document.createElement('li');
        if (info.content) {
            listItem.textContent = `File: ${info.content.path}, SHA: ${info.content.sha}`;

            const deleteButton = document.createElement('button');
            deleteButton.textContent = 'Delete';
            deleteButton.addEventListener('click', async () => {
                if (confirm('Are you sure you want to delete this file?')) {
                    await deleteFileFromGitHub(info.content.path, info.content.sha);
                    await removeUploadInfo(index);
                    listItem.remove();
                }
            });

            listItem.appendChild(deleteButton);
            listElement.appendChild(listItem);
        }
    });
}

async function deleteFileFromGitHub(filePath, sha) {
    const githubConfig = await getGithubConfig();
    const apiUrl = `https://api.github.com/repos/${githubConfig.username}/${githubConfig.repo}/contents/${filePath}`;

    const response = await fetch(apiUrl, {
        method: 'DELETE',
        headers: {
            'Authorization': `token ${githubConfig.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            message: 'Delete the file',
            sha: sha
        })
    });

    return await response.json();
}

async function removeUploadInfo(index) {
    try {
        const result = await chrome.storage.local.get('uploadList');
        let uploadList = result.uploadList || [];
        uploadList.splice(index, 1);
        await chrome.storage.local.set({ uploadList });
        console.log('Upload info removed successfully');
    } catch (error) {
        console.error('Error removing upload info:', error);
    }
}

function showProgress(tabId, msg) {
    // 检查tabId是否有效
    if (tabId > 0) {
        chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: (message) => {
                let progressDiv = document.getElementById('github-upload-progress');
                console.log('github-upload-progress:', progressDiv);
                if (!progressDiv) {
                    progressDiv = document.createElement('div');
                    progressDiv.id = 'github-upload-progress';
                    progressDiv.style.position = 'fixed';
                    progressDiv.style.top = '10px';
                    progressDiv.style.left = '10px';
                    progressDiv.style.backgroundColor = '#ffc107';
                    progressDiv.style.padding = '10px';
                    progressDiv.style.border = '1px solid #ccc';
                    progressDiv.style.zIndex = '9999';
                    progressDiv.textContent = message;
                    progressDiv.addEventListener('click', function() {
                        this.style.display = 'none';
                    });
                } else {
                    progressDiv.textContent = message;
                }
                document.body.appendChild(progressDiv);
                return progressDiv.id;
            },
            args: [msg]
        }).then(result => {
            console.log("executeScript success");
        }).catch(error => {
            console.log("executeScript error:", error);
            // 如果脚本执行失败，使用通知显示消息
            chrome.notifications.create({
                type: 'basic',
                iconUrl: chrome.runtime.getURL('icon16.png'),
                title: 'X-Webpage-Conserve',
                message: msg
            });
        });
    } else {
        // 对于无效的tabId，使用通知显示消息
        chrome.notifications.create({
            type: 'basic',
            iconUrl: chrome.runtime.getURL('icon16.png'),
            title: 'X-Webpage-Conserve',
            message: msg
        });
    }
}

async function saveWebpage(tab, filename, githubConfig, saveTo) {
    try {
        const isPdf = tab.url.endsWith('.pdf');
        const tabId = tab.id;
        let content;
        if (!isPdf) {
            // 检查tabId是否有效
            if (tabId > 0) {
                try {
                    let htmlContent;
                    const results = await chrome.scripting.executeScript({
                        target: { tabId: tabId },
                        func: () => document.documentElement.outerHTML
                    });
                    htmlContent = results[0].result;

                    if (saveTo === 'github') {
                        showProgress(tabId, '开始上传到 GitHub...');
                    }

                    showProgress(tabId, 'Process images...');
                    const imageResults = await chrome.scripting.executeScript({
                        target: { tabId: tabId },
                        func: (html) => {
                            function readFileAsDataURL(file) {
                                return new Promise((resolve, reject) => {
                                    const reader = new FileReader();
                                    reader.onloadend = function () {
                                        if (this.readyState === FileReader.DONE) {
                                            resolve(this.result);
                                        }
                                    };
                                    reader.onerror = function () {
                                        reject(new Error('文件读取出错'));
                                    };
                                    reader.readAsDataURL(file);
                                });
                            };
                            return (async function() {
                                let content = html;
                                const images = document.querySelectorAll('img');
                                for (const img of images) {
                                    try {
                                        const response = await fetch(img.src);
                                        const blob = await response.blob();
                                        const dataUrl = await readFileAsDataURL(blob);
                                        content = content.replace(img.getAttribute('src'), dataUrl);
                                    } catch (error) {
                                        console.error('读取文件时出错:', error);
                                    }
                                }
                                return content;
                            })();
                        },
                        args: [htmlContent]
                    });
                    htmlContent = imageResults[0].result;

                    showProgress(tabId, 'Process style sheets...');
                    const styleResults = await chrome.scripting.executeScript({
                        target: { tabId: tabId },
                        func: () => {
                            let styleTags = '';
                            const styleSheets = document.styleSheets;
                            for (const styleSheet of styleSheets) {
                                try {
                                    const cssRules = styleSheet.cssRules;
                                    let cssText = '';
                                    for (const rule of cssRules) {
                                        cssText += rule.cssText;
                                    }
                                    const styleTag = '<style>' + cssText + '</style>';
                                    styleTags += styleTag;
                                    
                                } catch (error) {
                                    console.error('读取样式表时出错:', error);
                                }
                            }
                            return styleTags;
                        }
                    });
                    const styleTags = styleResults[0].result;
                    htmlContent = htmlContent.replace('</head>', styleTags + '</head>');

                    const summary = await getSummary(chrome, tabId);
                    let headInfo = `<!-- Filename: ${filename}\n Page saved with X-Webpage-Conserve \n url: ${tab.url}\n`;
                    if (summary) {
                headInfo += ` Summary: ${summary}\n-->\n`
            } else {
                headInfo += ' Summary: \n-->\n'
            }
            if (htmlContent && htmlContent.length > 0) {
                        content = headInfo + htmlContent;
                    }
                } catch (error) {
                    console.error('Error executing script on tab:', error);
                    // 如果脚本执行失败（例如书签触发的情况），创建一个基本的HTML文件
                    const summary = await getSummary(chrome, tabId);
                    let headInfo = `<!-- Filename: ${filename}\n Page saved with X-Webpage-Conserve \n url: ${tab.url}\n`;
                    if (summary) {
                        headInfo += ` Summary: ${summary}\n-->`
                    } else {
                        headInfo += ' Summary: \n-->'
                    }
                    content = headInfo + `<html><head><title>${tab.title}</title></head><body><h1>${tab.title}</h1><p>Bookmarked page: <a href="${tab.url}">${tab.url}</a></p></body></html>`;
                }
            } else {
                // 对于无效的tabId（例如书签触发的情况），创建一个基本的HTML文件
                const summary = await getSummary(chrome, tabId);
                let headInfo = `<!-- Filename: ${filename}\n Page saved with X-Webpage-Conserve \n url: ${tab.url}\n`;
                if (summary) {
                    headInfo += ` Summary: ${summary}\n-->`
                } else {
                    headInfo += ' Summary: \n-->'
                }
                content = headInfo + `<html><head><title>${tab.title}</title></head><body><h1>${tab.title}</h1><p>Bookmarked page: <a href="${tab.url}">${tab.url}</a></p></body></html>`;
            }
        }

        if (saveTo === 'github' && githubConfig && githubConfig.token && githubConfig.username && githubConfig.repo && githubConfig.branch) {
            console.log("progressDiv 开始上传到 GitHub...")
            if (isPdf) {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: chrome.runtime.getURL('icon16.png'),
                    title: `PDF ${filename} save progress`,
                    message: 'Start'
                });
                const response = await fetch(tab.url);
                const arrayBuffer = await response.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);
                let binary = '';
                for (let i = 0; i < uint8Array.length; i++) {
                    binary += String.fromCharCode(uint8Array[i]);
                }
                content = btoa(binary);
            } else {
                content = btoa(unescape(encodeURIComponent(content)));
            }

            const apiUrl = `https://api.github.com/repos/${githubConfig.username}/${githubConfig.repo}/contents/${filename}`;
            const headers = {
                'Authorization': `token ${githubConfig.token}`,
                'Content-Type': 'application/json'
            };
            const body = {
                message: `Save ${filename}`,
                content: content,
                branch: githubConfig.branch
            };
            const apiResponse = await fetch(apiUrl, {
                method: 'PUT',
                headers: headers,
                body: JSON.stringify(body)
            });
            const data = await apiResponse.json();
            console.log('GitHub response:', data);
            
            addDataToList(data);

            if (isPdf) {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: chrome.runtime.getURL('icon16.png'),
                    title: `PDF ${filename} save progress`,
                    message: 'Success'
                });
            } else {
                let msg = apiResponse && apiResponse.ok ? '上传到 GitHub 成功！' : '上传到 GitHub 失败，请检查配置和网络。'
                showProgress(tabId, msg);
            }
            return { success: apiResponse.ok };
        } else {
            if (isPdf) {
                const url = tab.url;
                const options = {
                    url: url,
                    saveAs: false,
                    filename: filename
                };
                const downloadId = await chrome.downloads.download(options);
                console.log('Download started with ID:', downloadId);
                return { success: true };
            } else {
                showProgress(tabId, 'Start download');
                // 在service worker中，使用数据URL而不是URL.createObjectURL
                const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(content);
                const options = {
                    url: dataUrl,
                    saveAs: false,
                    filename: filename
                };
                const downloadId = await chrome.downloads.download(options);
                console.log('Download started with ID:', downloadId);
                showProgress(tabId, 'Download success');
                return { success: true };
            }
        }
    } catch (error) {
        console.error('Error saving webpage:', error);
        return { success: false };
    }
}

async function saveContent(filename, content, githubConfig, saveTo) {
    try {
        if (saveTo === 'github' && githubConfig && githubConfig.token && githubConfig.username && githubConfig.repo && githubConfig.branch) {
            console.log("progressDiv 开始上传到 GitHub...")

            const apiUrl = `https://api.github.com/repos/${githubConfig.username}/${githubConfig.repo}/contents/${filename}`;
            const headers = {
                'Authorization': `token ${githubConfig.token}`,
                'Content-Type': 'application/json'
            };
            console.log(content);
            content = btoa(unescape(encodeURIComponent(content)));
            console.log(content);
            const body = {
                message: `Save ${filename}`,
                content: content,
                branch: githubConfig.branch
            };
            const apiResponse = await fetch(apiUrl, {
                method: 'PUT',
                headers: headers,
                body: JSON.stringify(body)
            });
            const data = await apiResponse.json();
            console.log('GitHub response:', data);
            
            addDataToList(data);
            return { success: apiResponse.ok };
        } else {
            const blob = new Blob([content], { type: 'text' });
            const url = window.URL.createObjectURL(blob);
            const downloadLink = document.createElement('a');
            downloadLink.href = url;
            downloadLink.download = filename;
            downloadLink.click();
            window.URL.revokeObjectURL(url);
        }
    } catch (error) {
        console.error('Error saving webpage:', error);
        return { success: false };
    }
}