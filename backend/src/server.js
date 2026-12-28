require('dotenv').config();
require('express-async-errors');
const express = require('express');
const cors = require('cors');
const { connectDatabase, getSupabase } = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const { securityHeaders } = require('./middleware/security');
const { startAlertWorker } = require('./services/breakAlerts');

function parseTrustProxy(raw) {
  if (raw === undefined || raw === '') {
    return process.env.NODE_ENV === 'production' ? 1 : false;
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
}

function parseCorsOrigin(raw) {
  if (!raw || raw.trim() === '' || raw.trim() === '*') return '*';
  const list = raw.split(',').map((item) => item.trim()).filter(Boolean);
  return list.length === 1 ? list[0] : list;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
app.use(securityHeaders);
// The admin SPA uses a same-origin proxy and an HTTP-only session cookie.
// Keep it outside the mobile API's CORS and request parsing policies.
app.use('/api/admin', require('./routes/adminRoutes'));
app.use(cors({ origin: parseCorsOrigin(process.env.CLIENT_ORIGIN) }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/health/ready', async (req, res) => {
  try {
    const { error } = await getSupabase().from('guardians').select('id').limit(1);
    if (error) {
      return res.status(503).json({ status: 'not_ready', database: 'disconnected', message: error.message });
    }
    return res.json({
      status: 'ready',
      database: 'connected',
      uptimeSeconds: Math.round(process.uptime())
    });
  } catch (err) {
    return res.status(503).json({ status: 'not_ready', database: 'disconnected', message: err.message });
  }
});
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/profiles', require('./routes/profileRoutes'));
app.use('/api/games', require('./routes/gameRoutes'));
app.use('/api/interventions', require('./routes/interventionRoutes'));
app.use('/api/sync', require('./routes/syncRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

app.use((req, res) => res.status(404).json({ message: 'Not found' }));
app.use(errorHandler);

const port = process.env.PORT || 5000;
if (require.main === module) {
  connectDatabase()
    .then(() => {
      const server = app.listen(port, () => console.log(`API running on port ${port}`));
      const stopAlerts = startAlertWorker();
      const shutdown = (signal) => {
        stopAlerts();
        console.log(`${signal} received, shutting down gracefully`);
        server.close(() => process.exit(0));
      };
      process.on('SIGINT', () => shutdown('SIGINT'));
      process.on('SIGTERM', () => shutdown('SIGTERM'));
    })
    .catch((error) => {
      console.error('Unable to start API:', error.message);
      process.exit(1);
    });
}

module.exports = app;
