require('dotenv').config();
const database = require('../backend/config/database');
const { restoreDatabaseFromBackup } = require('../backend/services/backupService');

(async () => {
  const filename = process.argv[2];
  if (!filename) {
    console.error('Pemakaian: node database/restore.js <nama_file_backup.sql>');
    process.exit(1);
  }
  const res = await restoreDatabaseFromBackup(filename, null);
  console.log(JSON.stringify(res.payload, null, 2));
  await database.end();
  if (res.status !== 200) process.exit(1);
})();
