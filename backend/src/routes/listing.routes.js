const express = require('express');
const { getPool, checkDbHealth } = require('../db/pool');
const { validateAndNormalizeAsin, fetchAmazonListing } = require('../services/amazonFetcher');
const { optimizeListing } = require('../services/llmOptimizer');

const router = express.Router();

function safeParseJsonArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapDbRowToRecord(row, marketplace = 'com') {
  return {
    id: row.id,
    asin: row.asin,
    marketplace,
    originalTitle: row.original_title,
    originalBullets: safeParseJsonArray(row.original_bullets),
    originalDescription: row.original_description,
    optimizedTitle: row.optimized_title,
    optimizedBullets: safeParseJsonArray(row.optimized_bullets),
    optimizedDescription: row.optimized_description,
    suggestedKeywords: safeParseJsonArray(row.suggested_keywords),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

/**
 * GET /api/health
 * Verifies API availability and MySQL pool connectivity.
 */
router.get('/health', async (req, res, next) => {
  try {
    await checkDbHealth();
    res.json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    err.statusCode = 503;
    err.code = 'DATABASE_UNAVAILABLE';
    next(err);
  }
});

/**
 * POST /api/optimize
 * Body: { asin: string, domain?: string }
 * Validates ASIN -> fetches live Amazon product -> runs Gemini optimization -> persists to MySQL.
 */
router.post('/optimize', async (req, res, next) => {
  try {
    const { asin, domain = 'com' } = req.body || {};
    const normalizedAsin = validateAndNormalizeAsin(asin);

    const fetched = await fetchAmazonListing(normalizedAsin, domain);
    const original = {
      title: fetched.title,
      bullets: fetched.bullets,
      description: fetched.description,
    };

    const optimized = await optimizeListing({
      asin: normalizedAsin,
      marketplace: fetched.marketplace,
      original,
    });

    const pool = getPool();
    const insertSql = `
      INSERT INTO listing_optimizations (
        asin,
        original_title,
        original_bullets,
        original_description,
        optimized_title,
        optimized_bullets,
        optimized_description,
        suggested_keywords
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [insertResult] = await pool.execute(insertSql, [
      normalizedAsin,
      original.title,
      JSON.stringify(original.bullets),
      original.description,
      optimized.optimizedTitle,
      JSON.stringify(optimized.optimizedBullets),
      optimized.optimizedDescription,
      JSON.stringify(optimized.suggestedKeywords),
    ]);

    const [rows] = await pool.execute(
      `SELECT id, asin, original_title, original_bullets, original_description,
              optimized_title, optimized_bullets, optimized_description,
              suggested_keywords, created_at
       FROM listing_optimizations
       WHERE id = ?`,
      [insertResult.insertId]
    );

    const record = mapDbRowToRecord(rows[0], fetched.marketplace);
    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/history/:asin
 * Returns all historical optimization runs for the given ASIN ordered newest first.
 */
router.get('/history/:asin', async (req, res, next) => {
  try {
    const normalizedAsin = validateAndNormalizeAsin(req.params.asin);
    const pool = getPool();

    const [rows] = await pool.execute(
      `SELECT id, asin, original_title, original_bullets, original_description,
              optimized_title, optimized_bullets, optimized_description,
              suggested_keywords, created_at
       FROM listing_optimizations
       WHERE asin = ?
       ORDER BY created_at DESC, id DESC`,
      [normalizedAsin]
    );

    const runs = rows.map((row) => mapDbRowToRecord(row));
    res.json({
      asin: normalizedAsin,
      count: runs.length,
      runs,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
