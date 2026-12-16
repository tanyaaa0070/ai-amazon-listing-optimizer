const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

/**
 * Build SSL configuration for local or cloud-hosted MySQL (e.g., Aiven, RDS, Railway).
 */
function buildSslConfig() {
  if (String(process.env.DB_SSL).toLowerCase() !== 'true') {
    return undefined;
  }

  const sslConfig = {
    rejectUnauthorized: String(process.env.DB_SSL_REJECT_UNAUTHORIZED).toLowerCase() !== 'false',
  };

  if (process.env.DB_CA_CERT) {
    sslConfig.ca = process.env.DB_CA_CERT.replace(/\\n/g, '\n');
  }

  return sslConfig;
}

function getRequiredDbConfig() {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const database = process.env.DB_NAME;

  if (!host || !user || !database) {
    throw new Error(
      'Missing required database configuration. Ensure DB_HOST, DB_USER, and DB_NAME are set in backend/.env.'
    );
  }

  return {
    host,
    port: Number(process.env.DB_PORT) || 3306,
    user,
    password: process.env.DB_PASSWORD ?? '',
    database,
    ssl: buildSslConfig(),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    timezone: 'Z',
  };
}

let poolInstance = null;

/**
 * Lazily creates and returns the singleton MySQL connection pool.
 */
function getPool() {
  if (!poolInstance) {
    poolInstance = mysql.createPool(getRequiredDbConfig());
  }
  return poolInstance;
}

/**
 * Executes schema.sql statements on startup so required tables and indexes exist.
 */
async function initSchema() {
  const pool = getPool();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const rawSql = fs.readFileSync(schemaPath, 'utf8');

  const statements = rawSql
    .split(';')
    .map((stmt) => stmt.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await pool.query(statement);
  }
}

/**
 * Verifies live MySQL connectivity for health checks.
 */
async function checkDbHealth() {
  const pool = getPool();
  await pool.query('SELECT 1 AS ok');
}

module.exports = {
  getPool,
  initSchema,
  checkDbHealth,
};
