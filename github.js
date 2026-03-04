async function getGithubConfig() {
    const { githubConfig } = await chrome.storage.local.get('githubConfig');
    return githubConfig;
}