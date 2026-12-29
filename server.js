require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const apiRouter = require('./src/routes/api');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', apiRouter);

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Shopee Affiliate App jalan di http://localhost:${PORT}`);
    console.log(`Mode Shopee: ${require('./src/services/shopeeClient').isConfigured() ? 'LIVE (akun terhubung)' : 'MOCK (belum ada SHOPEE_APP_ID/SECRET di .env)'}`);
  });
}

module.exports = app;
