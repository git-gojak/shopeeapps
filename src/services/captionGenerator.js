// Generator naskah: caption/thread + script video, dengan variasi per platform
// dan ajakan follow yang juga divariasikan. Mode default = template lokal
// (tanpa API key), supaya MVP bisa langsung dicoba. Kalau LLM_PROVIDER diisi
// di .env, fungsi generateWithLLM dipanggil duluan sebagai pengganti template.

const gemini = require('./geminiClient');

const PLATFORMS = ['threads', 'tiktok', 'ytshorts', 'igreels', 'fbreels'];

const HOOKS = [
  (p) => `Dulu aku asal beli ${p.name.toLowerCase()}, nyesel soalnya murah tapi cepet rusak.`,
  (p) => `Jujur awalnya ragu sama ${p.name.toLowerCase()} ini, tapi ternyata worth it banget.`,
  (p) => `Kalau kamu masih pakai yang biasa aja, coba deh lihat ${p.name.toLowerCase()} ini.`,
  (p) => `Ini salah satu barang yang ternyata sering aku pakai tiap hari: ${p.name.toLowerCase()}.`,
  (p) => `Banyak yang nanya aku pakai apa buat ini, jawabannya: ${p.name.toLowerCase()}.`,
];

const BODIES = [
  (p) => `Dari toko ${p.shopName}, harganya sekitar Rp${formatRp(p.price)} dan udah ${p.sales?.toLocaleString('id-ID') || 'banyak'} orang beli. Rating-nya juga ${p.rating || '4.5+'} dari 5.`,
  (p) => `Harganya cuma Rp${formatRp(p.price)}, tapi kualitasnya di luar ekspektasi aku. Udah banyak juga yang beli dan rating-nya ${p.rating || '4.5+'}.`,
  (p) => `Dibanding yang lain di harga segini (Rp${formatRp(p.price)}), ini salah satu yang rating-nya paling bagus (${p.rating || '4.5+'}/5) dari toko ${p.shopName}.`,
];

const CLOSERS = [
  (link) => `Link-nya aku taruh di sini ya: ${link}`,
  (link) => `Yang mau coba, aku kasih link di bawah: ${link}`,
  (link) => `Penasaran? cek link-nya di sini: ${link}`,
];

const FOLLOW_CTAS = [
  'Follow dulu biar nggak ketinggalan rekomendasi lainnya ya!',
  'Jangan lupa follow, nanti aku share temuan-temuan lain kayak gini.',
  'Follow akun ini kalau mau lihat rekomendasi lain yang nggak kalah worth it.',
  'Aku sering share barang-barang kayak gini, follow dulu yuk biar kebantu nanti.',
  'Mau lebih banyak rekomendasi kayak gini? Follow aja, update terus kok.',
];

const VIDEO_CTAS = [
  (link) => `Link-nya ada di keranjang kuning / link bio ya!`,
  (link) => `Cek keranjang kuning di video ini buat link-nya!`,
  (link) => `Link produknya nempel di bio, langsung cus cek aja!`,
];

function formatRp(n) {
  if (!n) return '-';
  return Number(n).toLocaleString('id-ID');
}

function pick(arr, seed) {
  return arr[seed % arr.length];
}

// seed berbeda per platform supaya variasinya konsisten tapi beda tiap platform
function seedFor(platform, salt) {
  const str = `${platform}-${salt}`;
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function generateCaptionTemplate(product, platform, link) {
  const seed = seedFor(platform, product.itemId);
  const hook = pick(HOOKS, seed)(product);
  const body = pick(BODIES, seed + 1)(product);
  const closer = pick(CLOSERS, seed + 2)(link);
  const follow = pick(FOLLOW_CTAS, seed + 3);
  return `${hook}\n\n${body}\n\n${closer}\n\n${follow}`;
}

function generateVideoScriptTemplate(product, platform, link, durationSec = 30) {
  const seed = seedFor(platform, product.itemId + '-video');
  const hook = pick(HOOKS, seed)(product);
  const body = pick(BODIES, seed + 1)(product);
  const videoCta = pick(VIDEO_CTAS, seed + 2)(link);
  const follow = pick(FOLLOW_CTAS, seed + 3);

  const scenes = [
    { time: '0-3 detik', title: 'Hook', line: hook },
    { time: '3-15 detik', title: 'Isi/Keunggulan', line: body },
    { time: '15-25 detik', title: 'CTA Produk', line: videoCta },
    { time: '25-30 detik', title: 'CTA Follow', line: follow },
  ];

  return { durationSec, scenes };
}

// Lapisan utama: coba Gemini dulu (kalau LLM_PROVIDER=gemini dikonfigurasi),
// baru jatuh balik ke template lokal kalau gagal/tidak dikonfigurasi. Jadi
// app tetap jalan walau API key belum diisi, kena limit, atau error jaringan.
async function generateCaption(product, platform, link) {
  if (gemini.isConfigured()) {
    try {
      const text = await gemini.generateCaptionWithGemini(product, platform);
      if (text) return `${text}\n\n${link}`;
    } catch (err) {
      console.warn(`[Gemini] gagal generate caption (${platform}), pakai template:`, err.message);
    }
  }
  return generateCaptionTemplate(product, platform, link);
}

async function generateVideoScript(product, platform, link, durationSec = 30) {
  if (gemini.isConfigured()) {
    try {
      const script = await gemini.generateVideoScriptWithGemini(product, platform, durationSec);
      if (script) return script;
    } catch (err) {
      console.warn(`[Gemini] gagal generate script (${platform}), pakai template:`, err.message);
    }
  }
  return generateVideoScriptTemplate(product, platform, link, durationSec);
}

// Skor potensi viral: heuristik sederhana (bukan prediksi statistik presisi).
function scoreCaption(text) {
  let score = 50;
  const reasons = [];

  const firstLine = text.split('\n')[0] || '';
  if (/\?|nyesel|jujur|ragu|ternyata/i.test(firstLine)) {
    score += 15;
    reasons.push('Hook punya elemen rasa penasaran/konflik personal (+15)');
  } else {
    reasons.push('Hook masih datar, coba mulai dari masalah/rasa penasaran bukan nama produk (+0)');
  }

  if (/follow/i.test(text)) {
    score += 10;
    reasons.push('Ada ajakan follow yang jelas (+10)');
  }

  const len = text.length;
  if (len >= 150 && len <= 500) {
    score += 15;
    reasons.push('Panjang naskah pas, nggak kepanjangan/kependekan (+15)');
  } else if (len > 500) {
    reasons.push('Naskah agak panjang, pertimbangkan dipersingkat (+0)');
  } else {
    reasons.push('Naskah agak pendek, bisa ditambah detail keunggulan produk (+0)');
  }

  if (/Rp[\d.,]+/.test(text)) {
    score += 10;
    reasons.push('Menyebut harga konkret, bikin lebih dipercaya (+10)');
  }

  score = Math.max(0, Math.min(100, score));
  return { score, reasons };
}

module.exports = {
  PLATFORMS,
  generateCaption,
  generateVideoScript,
  scoreCaption,
};
