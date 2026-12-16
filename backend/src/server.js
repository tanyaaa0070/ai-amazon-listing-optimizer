require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const listingRoutes = require('./routes/listing.routes');
const { initSchema } = require('./db/pool');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

function buildCorsOptions() {
  const rawOrigin = process.env.CORS_ORIGIN;
  if (!rawOrigin || rawOrigin.trim() === '*') {
    return { origin: true, credentials: true };
  }

  const allowedOrigins = rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    origin(origin, callback) {
      // Allow non-browser requests (curl, server-to-server, health probes) or whitelisted origins
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error(`CORS blocked for origin: ${origin}`);
      err.statusCode = 403;
      err.code = 'CORS_FORBIDDEN';
      return callback(err);
    },
    credentials: true,
  };
}

app.use(helmet());
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));

app.use('/api', listingRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
    code: 'NOT_FOUND',
  });
});

// Centralized error handler
app.use((err, req, res, _next) => {
  const statusCode = Number(err.statusCode) || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production' && !err.statusCode
      ? 'An unexpected internal server error occurred.'
      : err.message || 'An unexpected error occurred.';

  if (statusCode >= 500) {
    console.error(`[ERROR ${statusCode}] ${code}:`, err.message);
  }

  res.status(statusCode).json({
    error: message,
    code,
  });
});

async function startServer() {
  try {
    await initSchema();
    console.log('MySQL schema verified/initialized.');

    app.listen(PORT, () => {
      console.log(`SalesDuo Listing Optimizer API listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to initialize backend:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
