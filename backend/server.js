require('dotenv').config();

const app = require('./app');
const database = require('./config/database');

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await database.testConnection();
  } catch (error) {
    console.error(`Database connection failed: ${error.message}`);
  }

  app.listen(port, () => {
    console.log(`Game Marketplace API running on port ${port}`);
  });
}

startServer();
