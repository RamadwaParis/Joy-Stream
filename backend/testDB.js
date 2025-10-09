// backend/testDB.js
import { pool, initializeDatabase } from './db/db.js';

const testConnection = async () => {
  try {
    await initializeDatabase(); // connects and releases client
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database time:', result.rows[0]);
    process.exit(0);
  } catch (err) {
    console.error('❌ Database test failed:', err.message);
    process.exit(1);
  }
};

testConnection();
