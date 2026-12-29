const express = require('express');
const shopee = require('../services/shopeeClient');
const gemini = require('../services/geminiClient');
const { PLATFORMS, generateCaption, generateVideoScript, scoreCaption } = require('../services/captionGenerator');

const router = express.Router();

// Status koneksi akun Shopee & LLM (Fitur 1 & naskah)
router.get('/status', (req, res) => {
  res.json({
    shopeeConnected: shopee.isConfigured(),
    mode: shopee.isConfigured() ? 'live' : 'mock',
    llmConnected: gemini.isConfigured(),
    llmMode: gemini.isConfigured() ? 'gemini' : 'template',
  });
});

// Cari produk (trending-proxy via sortType, atau keyword manual) — Fitur 1
router.get('/products', async (req, res) => {
  try {
    const { keyword = '', sortType = '2', limit = '8' } = req.query;
    const products = await shopee.searchProducts({
      keyword,
      sortType: Number(sortType),
      limit: Number(limit),
    });
    res.json({ products, mode: shopee.isConfigured() ? 'live' : 'mock' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ambil data produk dari link affiliate Shopee yang ditempel manual — Fitur 1 (alternatif)
router.post('/resolve-link', async (req, res) => {
  try {
    const { link } = req.body;
    if (!link || !/^https?:\/\//i.test(link)) {
      return res.status(400).json({ error: 'link Shopee yang valid wajib dikirim' });
    }
    const product = await shopee.resolveProductFromLink(link);
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: `Gagal membaca link: ${err.message}` });
  }
});

// Generate caption + script video untuk semua platform, dari satu produk — Fitur 2 & 3
router.post('/generate', async (req, res) => {
  try {
    const { product } = req.body;
    if (!product || !product.itemId) {
      return res.status(400).json({ error: 'product wajib dikirim' });
    }

    const results = {};
    for (const platform of PLATFORMS) {
      const link = await shopee.generateShortLink({ originUrl: product.offerLink, platform });
      const caption = await generateCaption(product, platform, link);
      const captionScore = scoreCaption(caption);

      const entry = { link, caption, captionScore };

      if (['tiktok', 'ytshorts', 'igreels', 'fbreels'].includes(platform)) {
        entry.videoScript = await generateVideoScript(product, platform, link);
      }

      results[platform] = entry;
    }

    res.json({ product, platforms: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
