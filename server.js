require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');
// Run with:  npm run seed ...
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
require('dotenv').config();
const mongoose = require('mongoose');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Create a .env file (see .env.example).');
  process.exit(1);
}

const app = express();

// CORS: allow the frontend origin(s) listed in CLIENT_URL (comma separated).
// Requests with no Origin header (Postman, curl) are always allowed.
const allowed = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowed.includes('*') || allowed.includes(origin)) return cb(null, true);
      cb(new Error(`CORS blocked for origin ${origin}`));
    },
  })
);
app.use(express.json());

app.get('/', (req, res) => res.json({ name: 'HostelEase API', status: 'running' }));
app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok', time: new Date().toISOString() }));
app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => console.log(`HostelEase API listening on port ${PORT}`));
});
