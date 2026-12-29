// Klien Shopee Affiliate Open API (GraphQL, autentikasi HMAC-SHA256).
//
// CATATAN PENTING soal autentikasi:
// Dokumentasi teknis resmi ada di balik login dashboard affiliate
// (Open API section), jadi skema tanda tangan di bawah ini memakai pola yang
// didokumentasikan komunitas developer (appId + timestamp + payload + secret
// di-SHA256, dikirim lewat header Authorization "SHA256Credential=...").
// SEBELUM dipakai produksi: cek ulang format persis di dashboard kamu sendiri
// begitu akun affiliate disetujui, lalu sesuaikan fungsi `buildAuthHeader` di
// bawah kalau beda.
//
// Shopee Affiliate Open API TIDAK punya endpoint "trending" berdiri sendiri.
// Pendekatan "trending/populer" di app ini = query productOfferV2 dengan
// kata kunci (manual atau musiman) + urutkan berdasarkan penjualan terbanyak.

const crypto = require('crypto');
const fetch = require('node-fetch');

const APP_ID = process.env.SHOPEE_APP_ID || '';
const APP_SECRET = process.env.SHOPEE_APP_SECRET || '';
const API_URL = process.env.SHOPEE_API_URL || 'https://open-api.affiliate.shopee.co.id/graphql';

const isConfigured = () => Boolean(APP_ID && APP_SECRET);

function buildAuthHeader(payload) {
  const timestamp = Math.floor(Date.now() / 1000);
  const base = `${APP_ID}${timestamp}${payload}${APP_SECRET}`;
  const signature = crypto.createHash('sha256').update(base).digest('hex');
  return {
    timestamp,
    header: `SHA256Credential=${APP_ID}, Timestamp=${timestamp}, Signature=${signature}`,
  };
}

async function graphqlRequest(query, variables) {
  const payload = JSON.stringify({ query, variables });
  const { header } = buildAuthHeader(payload);

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: header,
    },
    body: payload,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Shopee API error ${res.status}: ${text}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error(`Shopee API GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

// sortType: 1=relevance, 2=penjualan terbanyak (dipakai sebagai proxy "trending"),
// 3=harga tertinggi, 4=harga terendah, 5=komisi tertinggi
const PRODUCT_OFFER_QUERY = `
  query ProductOfferV2($keyword: String, $sortType: Int, $limit: Int) {
    productOfferV2(keyword: $keyword, sortType: $sortType, limit: $limit) {
      nodes {
        itemId
        shopId
        productName
        imageUrl
        price
        priceMin
        priceMax
        sales
        ratingStar
        commissionRate
        commission
        offerLink
        shopName
        periodStartTime
        periodEndTime
      }
    }
  }
`;

async function searchProducts({ keyword, sortType = 2, limit = 10 }) {
  if (!isConfigured()) {
    return mockSearchProducts({ keyword, limit });
  }
  const data = await graphqlRequest(PRODUCT_OFFER_QUERY, { keyword, sortType, limit });
  const nodes = (data && data.productOfferV2 && data.productOfferV2.nodes) || [];
  return nodes.map(normalizeProduct);
}

const GENERATE_SHORT_LINK_MUTATION = `
  mutation GenerateShortLink($originUrl: String!, $subIds: [String]) {
    generateShortLink(originUrl: $originUrl, subIds: $subIds) {
      shortLink
    }
  }
`;

async function generateShortLink({ originUrl, platform }) {
  if (!isConfigured()) {
    return mockShortLink({ originUrl, platform });
  }
  const subIds = [platform].filter(Boolean).slice(0, 5);
  const data = await graphqlRequest(GENERATE_SHORT_LINK_MUTATION, { originUrl, subIds });
  return (data && data.generateShortLink && data.generateShortLink.shortLink) || originUrl;
}

function normalizeProduct(n) {
  return {
    itemId: n.itemId,
    shopId: n.shopId,
    name: n.productName,
    imageUrl: n.imageUrl,
    price: n.price,
    sales: n.sales,
    rating: n.ratingStar,
    commissionRate: n.commissionRate,
    commissionEstimate: n.commission,
    offerLink: n.offerLink,
    shopName: n.shopName,
  };
}

// --- Mode MOCK: dipakai kalau SHOPEE_APP_ID/SECRET belum diisi ---
const MOCK_CATALOG = [
  { itemId: '1001', shopId: '501', name: 'Tumbler Stainless 1 Liter Anti Bocor', imageUrl: 'https://picsum.photos/seed/tumbler/300', price: 45000, sales: 12500, rating: 4.8, commissionRate: 0.08, shopName: 'Rumah Botol Official' },
  { itemId: '1002', shopId: '502', name: 'Lampu Meja Belajar LED Lipat', imageUrl: 'https://picsum.photos/seed/lamp/300', price: 68000, sales: 8300, rating: 4.7, commissionRate: 0.1, shopName: 'Terang Jaya' },
  { itemId: '1003', shopId: '503', name: 'Organizer Kabel Meja Kerja', imageUrl: 'https://picsum.photos/seed/organizer/300', price: 29000, sales: 15400, rating: 4.6, commissionRate: 0.12, shopName: 'Rapi Living' },
  { itemId: '1004', shopId: '504', name: 'Power Bank 10000mAh Fast Charging', imageUrl: 'https://picsum.photos/seed/powerbank/300', price: 129000, sales: 9600, rating: 4.7, commissionRate: 0.07, shopName: 'Energi Store' },
  { itemId: '1005', shopId: '505', name: 'Rak Dapur Gantung Stainless', imageUrl: 'https://picsum.photos/seed/rack/300', price: 85000, sales: 6200, rating: 4.5, commissionRate: 0.09, shopName: 'Dapur Kita' },
  { itemId: '1006', shopId: '506', name: 'Mouse Wireless Silent Click', imageUrl: 'https://picsum.photos/seed/mouse/300', price: 59000, sales: 11200, rating: 4.6, commissionRate: 0.1, shopName: 'Gadget Hub' },
];

function mockSearchProducts({ keyword, limit = 10 }) {
  const kw = (keyword || '').toLowerCase().trim();
  let results = MOCK_CATALOG;
  if (kw) {
    results = MOCK_CATALOG.filter((p) => p.name.toLowerCase().includes(kw));
    if (results.length === 0) results = MOCK_CATALOG; // fallback: tetap kasih contoh
  }
  return results.slice(0, limit).map((p) => ({
    ...p,
    commissionEstimate: Math.round(p.price * p.commissionRate),
    offerLink: `https://s.shopee.co.id/mock-${p.itemId}`,
  }));
}

function mockShortLink({ originUrl, platform }) {
  const suffix = platform ? `?sub_id=${encodeURIComponent(platform)}` : '';
  return `${originUrl}${suffix}`;
}

// Ambil info produk langsung dari link affiliate Shopee yang kamu tempel
// (misal https://s.shopee.co.id/xxxxx). Shopee tidak kasih harga/rating lewat
// meta tag halaman publik, jadi yang bisa diambil otomatis cuma nama produk
// dan gambar; harga & nama toko diisi manual oleh pengguna di form.
async function resolveProductFromLink(link) {
  const res = await fetch(link, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36',
    },
  });
  const finalUrl = res.url || link;
  const html = await res.text();

  const pick = (re) => {
    const m = html.match(re);
    return m ? decodeHtmlEntities(m[1].trim()) : null;
  };

  const title =
    pick(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i) ||
    pick(/<title>([^<]+)<\/title>/i) ||
    'Produk Shopee';
  const image = pick(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);

  return {
    itemId: `link-${Buffer.from(finalUrl).toString('base64').slice(0, 10)}`,
    shopId: null,
    name: title,
    imageUrl: image || 'https://picsum.photos/seed/shopee/300',
    price: 0,
    sales: null,
    rating: null,
    commissionRate: null,
    commissionEstimate: null,
    offerLink: finalUrl,
    shopName: null,
    fromLink: true,
  };
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

module.exports = {
  isConfigured,
  searchProducts,
  generateShortLink,
  resolveProductFromLink,
};
