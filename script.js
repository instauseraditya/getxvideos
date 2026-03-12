 const API_BASE = 'https://twitsave.com/info?url=';

  function setStatus(type, msg) {
    const el = document.getElementById('status');
    el.className = 'status ' + type;
    el.innerHTML = type === 'loading'
      ? `<div class="spinner"></div><span>${msg}</span>`
      : `<span>${type === 'error' ? '✕' : '✓'}</span><span>${msg}</span>`;
  }

  function hideStatus() {
    document.getElementById('status').className = 'status';
  }

  function showResult(data) {
    const result = document.getElementById('result');
    const tweetInfo = document.getElementById('tweetInfo');
    const qualityList = document.getElementById('qualityList');

    // Tweet info block
    tweetInfo.innerHTML = `
      <div class="tweet-avatar">
        ${data.avatar ? `<img src="${data.avatar}" onerror="this.style.display='none'">` : ''}
      </div>
      <div class="tweet-meta">
        <div class="tweet-author">
          ${data.author || 'Unknown'}
          <span class="tweet-handle">${data.handle ? '@' + data.handle : ''}</span>
        </div>
        <div class="tweet-text">${data.text || ''}</div>
      </div>
    `;

    // Quality options
    qualityList.innerHTML = '';
    if (!data.videos || data.videos.length === 0) {
      qualityList.innerHTML = '<div style="font-size:0.75rem;color:#666;padding:1rem;text-align:center">No downloadable videos found in this post.</div>';
    } else {
      data.videos.forEach((v, i) => {
        const item = document.createElement('div');
        item.className = 'quality-item';
        item.innerHTML = `
          <div class="quality-info">
            <span class="quality-badge">${v.quality || (i === 0 ? 'HD' : 'SD')}</span>
            <span class="quality-size">${v.type || 'MP4'} · ${v.size || 'Unknown size'}</span>
          </div>
          <a class="dl-btn" href="${v.url}" target="_blank" rel="noopener" download>
            ↓ Download
          </a>
        `;
        qualityList.appendChild(item);
      });
    }

    result.classList.add('visible');
  }

  async function fetchVideo() {
    const input = document.getElementById('urlInput');
    const btn = document.getElementById('fetchBtn');
    const url = input.value.trim();

    // Validate
    if (!url) {
      setStatus('error', 'Please paste an X or Twitter URL first.');
      return;
    }

    const isValid = /^https?:\/\/(www\.)?(twitter\.com|x\.com)\/.+\/status\/\d+/.test(url);
    if (!isValid) {
      setStatus('error', 'That doesn\'t look like a valid X/Twitter post URL.');
      return;
    }

    // Reset
    document.getElementById('result').classList.remove('visible');
    btn.disabled = true;
    setStatus('loading', 'Fetching video info...');

    try {
      // Use a CORS proxy to call twitsave API
      const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent('https://twitsave.com/info?url=' + encodeURIComponent(url))}`;
      const res = await fetch(proxyUrl);
      if (!res.ok) throw new Error('Network error: ' + res.status);

      const json = await res.json();
      const html = json.contents;

      // Parse the HTML response from twitsave
      const parsed = parseTwitsave(html, url);
      hideStatus();

      if (!parsed || !parsed.videos || parsed.videos.length === 0) {
        setStatus('error', 'No video found. Make sure the post contains a video.');
      } else {
        showResult(parsed);
      }

    } catch (err) {
      console.error(err);
      setStatus('error', 'Could not fetch video. The API may be unavailable. Try again shortly.');
    } finally {
      btn.disabled = false;
    }
  }

  function parseTwitsave(html, originalUrl) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const videos = [];

    // twitsave returns download links in anchor tags with specific classes
    const downloadLinks = doc.querySelectorAll('a[href*=".mp4"], a[download]');
    downloadLinks.forEach((a, i) => {
      const href = a.getAttribute('href');
      if (!href || !href.includes('http')) return;
      const qualityMatch = a.textContent.match(/(\d+p|\d{3,4}x\d{3,4}|HD|SD|high|low)/i);
      const quality = qualityMatch ? qualityMatch[0].toUpperCase() : (i === 0 ? 'HD' : 'SD');
      videos.push({ url: href, quality, type: 'MP4', size: '' });
    });

    // Also look for video tags
    const videoTags = doc.querySelectorAll('video source, video[src]');
    videoTags.forEach((v, i) => {
      const src = v.getAttribute('src');
      if (src && !videos.find(x => x.url === src)) {
        videos.push({ url: src, quality: i === 0 ? 'HD' : 'SD', type: 'MP4', size: '' });
      }
    });

    // Try to get tweet author from page
    const titleEl = doc.querySelector('title');
    let author = '', handle = '', text = '';
    if (titleEl) {
      const t = titleEl.textContent;
      const m = t.match(/^(.+?)\s*\(@(.+?)\)/);
      if (m) { author = m[1]; handle = m[2]; }
    }
    const descEl = doc.querySelector('meta[name="description"]');
    if (descEl) text = descEl.getAttribute('content') || '';

    return { author, handle, text, avatar: '', videos };
  }

  // Allow Enter key
  document.getElementById('urlInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') fetchVideo();
  });