const mysql = require('mysql2/promise');
require('dotenv').config();

const poolConfig = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

if (String(process.env.DB_SSL || '').toLowerCase() === 'true') {
  poolConfig.ssl = {
    rejectUnauthorized: String(process.env.DB_SSL_REJECT_UNAUTHORIZED || '').toLowerCase() === 'true'
  };
}

const pool = mysql.createPool(poolConfig);

async function testConnection() {
  const connection = await pool.getConnection();

  try {
    await connection.ping();
    console.log('Database connected successfully.');
  } finally {
    connection.release();
  }
}

module.exports = pool;
module.exports.testConnection = testConnection;
