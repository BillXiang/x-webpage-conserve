document.addEventListener('DOMContentLoaded', async function () {
    const saveButton = document.getElementById('saveButton');
    const configureGithubButton = document.getElementById('configureGithubButton');
    const modal = document.getElementById('myModal');
    const closeBtn = document.getElementsByClassName('close')[0];
    const confirmButton = document.getElementById('confirmButton');
    const filenameInput = document.getElementById('filenameInput');
    const githubConfigModal = document.getElementById('githubConfigModal');
    const closeGithubConfig = document.getElementById('closeGithubConfig');
    const saveGithubConfigButton = document.getElementById('saveGithubConfigButton');
    const githubTokenInput = document.getElementById('githubToken');
    const githubUsernameInput = document.getElementById('githubUsername');
    const githubRepoInput = document.getElementById('githubRepo');
    const githubBranchInput = document.getElementById('githubBranch');
    const saveOption = document.getElementById('saveOption');
    const openPageButton = document.getElementById('openPageButton');
    const openFloating = document.getElementById('openFloating');

    const writeButton = document.getElementById('writeButton');
    const writeModal = document.getElementById('writeModal');
    const pathInput = document.getElementById('pathInput');
    const contentInput = document.getElementById('contentInput');
    
    const { githubConfig } = await chrome.storage.local.get('githubConfig');
    if (githubConfig) {
        githubTokenInput.value = githubConfig.token;
        githubUsernameInput.value = githubConfig.username;
        githubRepoInput.value = githubConfig.repo;
        githubBranchInput.value = githubConfig.branch;
    }

    const { lastSaveLocation } = await chrome.storage.local.get('lastSaveLocation');
    if (lastSaveLocation) {
        saveOption.value = lastSaveLocation;
    }

    saveButton.addEventListener('click', async function () {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length > 0) {
            const activeTab = tabs[0];
            const isPdf = activeTab.url.endsWith('.pdf');
            const filename = generateFilename(activeTab.title, isPdf);
            filenameInput.value = filename;
            modal.style.display = "block";
        }
    });

    closeBtn.onclick = function () {
        modal.style.display = "none";
    }

    saveOption.addEventListener('change', async function () {
        const saveTo = saveOption.value;
        await chrome.storage.local.set({ lastSaveLocation: saveTo });
    });

    confirmButton.addEventListener('click', async function () {
        const userInput = filenameInput.value;
        if (userInput) {
            const githubConfig = {
                token: githubTokenInput.value,
                username: githubUsernameInput.value,
                repo: githubRepoInput.value,
                branch: githubBranchInput.value
            };
            const saveTo = saveOption.value;
            chrome.runtime.sendMessage({ action: 'savePage', filename: userInput, githubConfig, saveTo }, async (response) => {
            });
            modal.style.display = "none";
        }
    });

    openPageButton.addEventListener('click', function () {
        const pageUrl = chrome.runtime.getURL('list.html');
        chrome.tabs.create({ url: pageUrl });
    });

    openFloating.addEventListener('click', async function () {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length > 0) {
            const activeTab = tabs[0];
            const tabId = activeTab.id;
            chrome.scripting.executeScript({
                target: { tabId: tabId },
                func: () => {
                    let floatingBox = document.getElementById('ask_ai_floating_box');
                    if (!floatingBox) {
                        floatingBox = document.createElement('div');
                        floatingBox.id = 'ask_ai_floating_box';
                        floatingBox.style.position = 'fixed';
                        floatingBox.style.right = '10px';
                        floatingBox.style.top = '10px';
                        floatingBox.style.width = '300px';
                        floatingBox.style.height = '100%';
                        floatingBox.style.border = '1px solid #ccc';
                        floatingBox.style.backgroundColor = 'white';
                        floatingBox.style.zIndex = '9999';
                        floatingBox.style.display = 'block';

                        const iframe = document.createElement('iframe');
                        iframe.src = 'https://kimi.moonshot.cn';
                        iframe.style.width = '100%';
                        iframe.style.height = '100%';
                        iframe.style.border = 'none';

                        floatingBox.appendChild(iframe);
                        document.body.appendChild(floatingBox);
                    } else if (floatingBox.style.display === 'none') {
                        floatingBox.style.display = 'block';
                    } else {
                        floatingBox.style.display = 'none';
                    }
                }
            }).then(result => {
                console.log("executeScript success");
            }).catch(error => {
                console.log("executeScript error:", error)
            });
        }
    });

    configureGithubButton.addEventListener('click', function () {
        githubConfigModal.style.display = "block";
    });

    closeGithubConfig.onclick = function () {
        githubConfigModal.style.display = "none";
    }

    saveGithubConfigButton.addEventListener('click', async function () {
        const githubConfig = {
            token: githubTokenInput.value,
            username: githubUsernameInput.value,
            repo: githubRepoInput.value,
            branch: githubBranchInput.value
        };
        await chrome.storage.local.set({ githubConfig });
        githubConfigModal.style.display = "none";
    });

    writeButton.addEventListener('click', async function () {
        writeModal.style.display = "block";
    });

    submitButton.addEventListener('click', function () {
        const path = pathInput.value;
        const writeContent = contentInput.value;
        if (path) {
            const githubConfig = {
                token: githubTokenInput.value,
                username: githubUsernameInput.value,
                repo: githubRepoInput.value,
                branch: githubBranchInput.value
            };
            const saveTo = saveOption.value;
            chrome.runtime.sendMessage({ action: 'saveContent', filename: path, content: writeContent, githubConfig, saveTo});
            writeModal.style.display = "none";
        }
    });
});