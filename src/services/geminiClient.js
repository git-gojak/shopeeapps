// Klien sederhana buat Gemini API (Google AI Studio), dipakai sebagai
// "otak" penulis naskah kalau LLM_PROVIDER=gemini dan LLM_API_KEY diisi.
// Kalau gagal/tidak dikonfigurasi, caller (captionGenerator.js) otomatis
// jatuh balik ke template lokal — jadi app tetap jalan walau LLM lagi
// bermasalah atau quota habis.

const fetch = require('node-fetch');

const PROVIDER = (process.env.LLM_PROVIDER || '').toLowerCase();
const API_KEY = process.env.LLM_API_KEY || '';
const MODEL = process.env.LLM_MODEL || 'gemini-2.0-flash';

const isConfigured = () => PROVIDER === 'gemini' && Boolean(API_KEY);

async function callGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.9, maxOutputTokens: 600 },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Gemini API error ${res.status}: ${text}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  if (!text.trim()) throw new Error('Gemini API: respons kosong');
  return text.trim();
}

function productSummary(product) {
  return `Nama: ${product.name}
Toko: ${product.shopName || '-'}
Harga: Rp${Number(product.price || 0).toLocaleString('id-ID')}
Rating: ${product.rating || '-'} / 5
Terjual: ${product.sales || '-'}`;
}

const PLATFORM_TONE = {
  threads: 'santai kayak ngobrol sama temen, boleh agak panjang (3-5 kalimat)',
  tiktok: 'ringkas dan energik, buat dibacakan sambil video singkat',
  ytshorts: 'ringkas, to the point, cocok buat voiceover video pendek',
  igreels: 'santai dan relatable, cocok buat caption reels',
  fbreels: 'ramah dan hangat, cocok buat audiens Facebook yang lebih dewasa',
};

async function generateCaptionWithGemini(product, platform) {
  if (!isConfigured()) return null;
  const prompt = `Kamu adalah seorang affiliate marketer Shopee yang menulis caption promosi dengan gaya cerita pengalaman pribadi (bukan hard-sell, bukan bahasa iklan formal).

Data produk:
${productSummary(product)}

Tulis SATU caption untuk platform ${platform}, dengan nada: ${PLATFORM_TONE[platform] || 'santai'}.

Aturan:
- Mulai dengan hook yang personal (rasa penasaran, pengalaman, atau masalah sehari-hari), JANGAN mulai dengan nama produk.
- Sebutkan harga dan 1-2 keunggulan produk secara alami, bukan daftar fitur.
- Akhiri dengan ajakan follow akun (kalimatnya bebas, jangan template baku, buat yang terasa natural).
- JANGAN sertakan link (link ditambahkan otomatis oleh sistem terpisah).
- Tulis dalam Bahasa Indonesia sehari-hari, tanpa markdown, tanpa hashtag.
- Panjang maksimal 5 kalimat.

Keluarkan HANYA teks captionnya, tanpa penjelasan tambahan.`;

  return callGemini(prompt);
}

async function generateVideoScriptWithGemini(product, platform, durationSec = 30) {
  if (!isConfigured()) return null;
  const prompt = `Kamu adalah seorang affiliate marketer Shopee yang menulis naskah voiceover video pendek (${platform}) berdurasi sekitar ${durationSec} detik.

Data produk:
${productSummary(product)}

Tulis naskah dalam 4 adegan berurutan, format PERSIS seperti ini (satu baris per adegan, pisahkan dengan "|||"):
HOOK: <kalimat pembuka yang bikin penasaran, jangan sebut nama produk dulu>|||ISI: <ceritakan keunggulan produk secara natural, boleh sebut harga>|||CTA_PRODUK: <ajakan cek link di keranjang kuning/bio>|||CTA_FOLLOW: <ajakan follow akun, kalimat natural bukan template baku>

Bahasa Indonesia sehari-hari, tanpa markdown. Keluarkan HANYA 4 baris itu, tidak ada teks lain.`;

  const raw = await callGemini(prompt);
  const parts = raw.split('|||').map((s) => s.trim());
  const pick = (prefix) => {
    const found = parts.find((p) => p.toUpperCase().startsWith(prefix));
    return found ? found.replace(new RegExp(`^${prefix}:?\\s*`, 'i'), '') : null;
  };

  const hook = pick('HOOK');
  const isi = pick('ISI');
  const ctaProduk = pick('CTA_PRODUK');
  const ctaFollow = pick('CTA_FOLLOW');

  if (!hook || !isi || !ctaProduk || !ctaFollow) {
    throw new Error('Gemini API: format naskah video tidak sesuai, fallback ke template');
  }

  return {
    durationSec,
    scenes: [
      { time: '0-3 detik', title: 'Hook', line: hook },
      { time: '3-15 detik', title: 'Isi/Keunggulan', line: isi },
      { time: '15-25 detik', title: 'CTA Produk', line: ctaProduk },
      { time: '25-30 detik', title: 'CTA Follow', line: ctaFollow },
    ],
  };
}

module.exports = {
  isConfigured,
  generateCaptionWithGemini,
  generateVideoScriptWithGemini,
};
