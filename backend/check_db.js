import 'dotenv/config';
import pkg from 'pg';
const { Pool } = pkg;

async function main(){
  const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT || 5432),
  });

  try{
    await pool.query('SELECT 1');
    console.log('✅ Connected to DB:', process.env.DB_NAME);

    const pending = await pool.query('SELECT id, fullname, email, username, dob FROM alumni WHERE approved=false');
    const approved = await pool.query('SELECT id, fullname, email, username, dob FROM alumni WHERE approved=true');

    console.log(`Pending (${pending.rows.length}):`);
    console.table(pending.rows.slice(0,10));

    console.log(`Approved (${approved.rows.length}):`);
    console.table(approved.rows.slice(0,10));
  }catch(err){
    console.error('DB check failed:', err.message || err);
  }finally{
    await pool.end();
  }
}

main();
