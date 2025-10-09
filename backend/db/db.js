//db.js
import pkg from 'pg';
const { Pool } = pkg;

export let pool;

export async function initializeDatabase() {
    // Use environment variables when available; fall back to sensible local defaults
    // (createAdmin.js contains an example of local credentials used during dev)
    //Joy2Stream5@& - alumni_jstream_db password
    const dbUser = process.env.DB_USER || 'postgres';
    const dbHost = process.env.DB_HOST || 'localhost';
    const dbName = process.env.DB_NAME || 'alumni_jstream_db';
    const dbPassword = process.env.DB_PASSWORD || 'Birthday25@&pp'; //postgres default password
    const dbPort = process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432;

    if (typeof dbPassword !== 'string') {
        console.warn('DB_PASSWORD is not a string; coercing to string for PG client');
    }

    pool = new Pool({
        user: dbUser,
        host: dbHost,
        database: dbName,
        password: String(dbPassword),
        port: dbPort,
    });

    // Run migrations only when explicitly enabled. This avoids permission errors
    // in environments where the running DB user is not the DB owner.
    const runMigrations = String(process.env.RUN_DB_MIGRATIONS || 'true').toLowerCase() === 'true';

    try {
        // Test connection first
        await pool.query('SELECT 1');
        if (!runMigrations) {
            console.log('Database connection OK. Schema migrations are disabled by default.');
            console.log('To create or migrate the schema run the provided migration scripts as the DB owner: backend/migrations/001_init_schema.sql or set RUN_DB_MIGRATIONS=true to enable DDL on start (not recommended in production).');
            return;
        }

        // If migrations are explicitly enabled, run the idempotent DDL statements.
        try {
            await pool.query(`
                CREATE TABLE IF NOT EXISTS alumni (
                    id SERIAL PRIMARY KEY,
                    fullname VARCHAR(100) NOT NULL,
                    email VARCHAR(100) UNIQUE NOT NULL,
                    username VARCHAR(50) UNIQUE NOT NULL,
                    password TEXT NOT NULL,
                    dob DATE NOT NULL,
                    approved BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT NOW()
                );
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS templates (
                    id SERIAL PRIMARY KEY,
                    text TEXT NOT NULL
                );
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    first_name VARCHAR(100) NOT NULL,
                    last_name VARCHAR(100) NOT NULL,
                    email VARCHAR(100) UNIQUE NOT NULL,
                    username VARCHAR(50) UNIQUE,
                    password_hash TEXT NOT NULL,
                    birth_date DATE,
                    is_approved BOOLEAN DEFAULT FALSE,
                    is_admin BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT NOW()
                );
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS messages (
                    id SERIAL PRIMARY KEY,
                    from_email VARCHAR(100) NOT NULL,
                    to_email VARCHAR(100) NOT NULL,
                    text TEXT,
                    sticker TEXT,
                    timestamp TIMESTAMP DEFAULT NOW(),
                    is_read BOOLEAN DEFAULT FALSE
                );
            `);

            // Add profile_pic column to alumni if missing (safe to run repeatedly)
            await pool.query(`
                ALTER TABLE alumni
                ADD COLUMN IF NOT EXISTS profile_pic TEXT DEFAULT '';
            `);

            // Add optional columns for message editing/deletion/stickers
            await pool.query(`
                ALTER TABLE messages
                ADD COLUMN IF NOT EXISTS sticker TEXT DEFAULT NULL,
                ADD COLUMN IF NOT EXISTS edited BOOLEAN DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS deleted BOOLEAN DEFAULT FALSE;
            `);

            console.log("✅ Database initialized (migrations run)");
        } catch (mErr) {
            // If the error is due to permission/ownership (common in hosted DBs),
            // log a helpful message and continue without crashing the server.
            if (mErr && (mErr.code === '42501' || /permission denied|must be owner/i.test(mErr.message || ''))) {
                console.error('DB init permission error: the connecting DB user may not have privileges to create/alter tables.');
                console.error('Run the migration SQL as the DB owner or set RUN_DB_MIGRATIONS=true and start the server as the DB owner.');
                console.error('Original error:', mErr.message || mErr);
                return;
            }
            // For other migration errors, rethrow so startup fails loudly.
            throw mErr;
        }
    } catch (err) {
        console.error('DB connection error:', err);
        // If connection itself failed, rethrow so startup fails; this is likely a real issue.
        throw err;
    }
}
