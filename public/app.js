const PLATFORM_LABELS = {
  threads: 'Threads',
  tiktok: 'TikTok',
  ytshorts: 'YouTube Shorts',
  igreels: 'IG Reels',
  fbreels: 'FB Reels',
};

let currentGenerated = null;
let activePlatform = 'threads';

async function checkStatus() {
  const res = await fetch('/api/status');
  const data = await res.json();
  const badge = document.getElementById('statusBadge');
  const shopeeText = data.shopeeConnected ? 'Shopee: live' : 'Shopee: mock (data contoh)';
  const llmText = data.llmConnected ? 'Naskah: Gemini' : 'Naskah: template lokal';
  badge.textContent = `${shopeeText} · ${llmText}`;
  badge.className = 'badge ' + (data.shopeeConnected && data.llmConnected ? 'live' : 'mock');
}

async function searchProducts(keyword, sortType) {
  const res = await fetch(`/api/products?keyword=${encodeURIComponent(keyword)}&sortType=${sortType}`);
  const data = await res.json();
  renderProducts(data.products || []);
}

function renderProducts(products) {
  const grid = document.getElementById('productList');
  grid.innerHTML = '';
  if (products.length === 0) {
    grid.innerHTML = '<p class="hint">Tidak ada produk ditemukan.</p>';
    return;
  }
  products.forEach((p) => {
    const card = document.createElement('div');
    card.className = 'product-card';
    card.innerHTML = `
      <img src="${p.imageUrl}" alt="${escapeHtml(p.name)}" onerror="this.src='https://via.placeholder.com/300x200?text=Produk'"/>
      <div class="info">
        <p class="name">${escapeHtml(p.name)}</p>
        <p class="meta">${p.shopName || ''} · ⭐ ${p.rating || '-'} · ${(p.sales || 0).toLocaleString('id-ID')} terjual</p>
        <p class="price">Rp${Number(p.price || 0).toLocaleString('id-ID')} · komisi ~Rp${Number(p.commissionEstimate || 0).toLocaleString('id-ID')}</p>
      </div>
    `;
    card.addEventListener('click', () => selectProduct(p));
    grid.appendChild(card);
  });
}

async function selectProduct(product) {
  document.getElementById('resultPanel').classList.remove('hidden');
  document.getElementById('selectedProductLabel').textContent = `Produk dipilih: ${product.name}`;
  document.getElementById('platformContent').innerHTML = '<p class="hint">Men-generate naskah...</p>';
  document.getElementById('resultPanel').scrollIntoView({ behavior: 'smooth' });

  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product }),
  });
  const data = await res.json();
  currentGenerated = data;
  activePlatform = 'threads';
  renderTabs();
  renderPlatformContent();
}

function renderTabs() {
  const tabs = document.getElementById('platformTabs');
  tabs.innerHTML = '';
  Object.keys(PLATFORM_LABELS).forEach((platform) => {
    const btn = document.createElement('button');
    btn.className = 'tab-btn' + (platform === activePlatform ? ' active' : '');
    btn.textContent = PLATFORM_LABELS[platform];
    btn.addEventListener('click', () => {
      activePlatform = platform;
      renderTabs();
      renderPlatformContent();
    });
    tabs.appendChild(btn);
  });
}

function renderPlatformContent() {
  const container = document.getElementById('platformContent');
  if (!currentGenerated) return;
  const entry = currentGenerated.platforms[activePlatform];
  const pct = entry.captionScore.score;

  let html = `
    <div class="score-box">
      <div class="score-circle" style="--pct:${pct}"><span>${pct}</span></div>
      <div>
        <strong>Skor potensi viral</strong>
        <ul class="reasons">${entry.captionScore.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
      </div>
    </div>
    <h3>Caption / Thread</h3>
    <div class="caption-box">${escapeHtml(entry.caption)}</div>
  `;

  if (entry.videoScript) {
    html += `<h3>Script Video (~${entry.videoScript.durationSec} detik)</h3>`;
    entry.videoScript.scenes.forEach((s) => {
      html += `
        <div class="scene">
          <div class="time">${s.time} · ${escapeHtml(s.title)}</div>
          <div class="line">${escapeHtml(s.line)}</div>
        </div>
      `;
    });
  }

  html += `
    <div class="link-row">
      🔗 Link affiliate (sub-ID: ${activePlatform}): <span>${escapeHtml(entry.link)}</span>
      <button class="secondary" onclick="copyText(this, ${JSON.stringify(entry.link)})">Copy</button>
    </div>
    <div class="link-row">
      <button class="secondary" onclick="copyText(this, ${JSON.stringify(entry.caption)})">Copy caption</button>
    </div>
  `;

  container.innerHTML = html;
}

function copyText(btn, text) {
  navigator.clipboard.writeText(text).then(() => {
    const original = btn.textContent;
    btn.textContent = 'Tersalin!';
    setTimeout(() => (btn.textContent = original), 1500);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

document.getElementById('searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const keyword = document.getElementById('keywordInput').value;
  const sortType = document.getElementById('sortSelect').value;
  searchProducts(keyword, sortType);
});

document.getElementById('linkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const link = document.getElementById('linkInput').value.trim();
  const status = document.getElementById('linkStatus');
  if (!link) return;
  status.textContent = 'Membaca link...';
  try {
    const res = await fetch('/api/resolve-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'gagal membaca link');
    status.textContent = '';
    renderLinkProductForm(data.product);
  } catch (err) {
    status.textContent = `Gagal: ${err.message}`;
  }
});

function renderLinkProductForm(product) {
  const grid = document.getElementById('productList');
  const card = document.createElement('div');
  card.className = 'product-card link-product-card';
  card.innerHTML = `
    <img src="${product.imageUrl}" alt="${escapeHtml(product.name)}" onerror="this.src='https://via.placeholder.com/300x200?text=Produk'"/>
    <div class="info">
      <p class="name">${escapeHtml(product.name)}</p>
      <label class="hint">Nama toko (opsional)</label>
      <input type="text" class="mini-input" id="linkShopName" placeholder="nama toko" />
      <label class="hint">Harga (Rp)</label>
      <input type="number" class="mini-input" id="linkPrice" placeholder="mis. 45000" />
      <button type="button" id="useLinkProductBtn">Generate Naskah</button>
    </div>
  `;
  grid.prepend(card);
  document.getElementById('useLinkProductBtn').addEventListener('click', () => {
    const price = Number(document.getElementById('linkPrice').value || 0);
    const shopName = document.getElementById('linkShopName').value || null;
    selectProduct({ ...product, price, shopName });
  });
  card.scrollIntoView({ behavior: 'smooth' });
}

checkStatus();
searchProducts('', '2');
