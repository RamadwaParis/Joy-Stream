import pkg from 'pg';
import dotenv from 'dotenv';
dotenv.config();
const { Pool } = pkg;

async function setPassword(email, hash){
  const pool = new Pool({ user: process.env.DB_USER, host: process.env.DB_HOST, database: process.env.DB_NAME, password: process.env.DB_PASSWORD, port: Number(process.env.DB_PORT) });
  try{
    const res = await pool.query('UPDATE alumni SET password=$1 WHERE email=$2 RETURNING id, email, password', [hash, email]);
    console.log(res.rows);
  }catch(e){ console.error(e); }
  await pool.end();
}

setPassword('jane@alumni.com', '$2b$10$LzLeUSPTLLou48TS3Q0sMubyTzJhp3MTJGZTqCe2Rwuy7ys1wyvG2').catch(e=>console.error(e));
