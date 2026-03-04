const urlParams = new URLSearchParams(window.location.search);
const rawUrl = urlParams.get('rawUrl');

fetch(rawUrl)
    .then(response => response.text())
    .then(html => {
        const iframe = document.createElement('iframe');
        document.body.appendChild(iframe);
        iframe.srcdoc = html;
        iframe.style.width = '100%';
        iframe.style.height = '100vh';
        iframe.style.border = '0';
    })
    .catch(error => console.error('Failed to load:', error));