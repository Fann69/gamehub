require('dotenv').config();
const database = require('../backend/config/database');
const { createDatabaseBackup } = require('../backend/services/backupService');

(async () => {
  const label = process.argv[2] || 'cli';
  const res = await createDatabaseBackup(null, label);
  console.log(JSON.stringify(res.payload, null, 2));
  await database.end();
  if (res.status !== 201) process.exit(1);
})();
