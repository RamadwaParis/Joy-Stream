import express from 'express';
import path from 'path';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { pool, initializeDatabase } from './db/db.js';
import crypto from 'crypto';
import adminRoutes from './routes/adminRoutes.js';
import jwt from 'jsonwebtoken';

const app = express();
const PORT = 5000;

// --- 1. MIDDLEWARE SETUP ---

// Enable CORS for all routes. This allows your frontend (from Live Server)
// to make requests to this backend.
app.use(cors());

// Body parser to read JSON from requests
app.use(express.json());

// --- 2. SERVE STATIC FILES ---

// This tells Express to serve your frontend files (index.html, style.css, etc.)
// It needs the correct path to your 'frontend' folder.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// --- 3. YOUR API ROUTES ---

// **IMPORTANT**: Place your existing API routes here.
// For example:
// This endpoint checks the database connection and fetches all alumni data.
// Your frontend script.js calls this endpoint to initialize.
app.get('/test-db', async (req, res) => {
  try {
    // The pool will throw an error if it can't connect.
    const result = await pool.query('SELECT * FROM alumni ORDER BY fullname ASC');
    res.json({
      message: 'Database connection successful.',
      data: result.rows
    });
  } catch (err) {
    console.error('❌ Database query error on /test-db:', err.message);
    res.status(500).json({
      message: 'Database query failed.',
      error: err.message
    });
  }
});

// --- 4. AUTHENTICATION ROUTES ---

// Helper function to hash passwords
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
};

// Helper function to verify passwords
const verifyPassword = (password, original) => {
  const [salt, originalHash] = original.split(':');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return hash === originalHash;
};

// POST /api/users/signup - Handles new alumni sign-ups
app.post('/api/users/signup', async (req, res) => {
  const { fullname, email, username, password, dob } = req.body;

  if (!fullname || !email || !username || !password || !dob) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  const hashedPassword = hashPassword(password);

  try {
    const result = await pool.query(
      'INSERT INTO alumni (fullname, email, username, password, dob, approved) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, fullname, username',
      [fullname, email, username, hashedPassword, dob, false] // New users are not approved by default
    );
    console.log(`✅ New user pending approval: ${username}`);
    res.status(201).json({
      message: 'Registration successful! Your account is pending approval.',
      user: result.rows[0]
    });
  } catch (err) {
    // Check for unique constraint violation (e.g., username or email already exists)
    if (err.code === '23505') {
      console.error('Registration error: User already exists.', { username, email });
      return res.status(409).json({ message: 'Username or email already exists.' });
    }
    console.error('❌ Registration error:', err.message);
    res.status(500).json({ message: 'An error occurred during registration.' });
  }
});

// POST /login - Handles user login
app.post('/api/users/login', async (req, res) => {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
        return res.status(400).json({ message: 'Username/email and password are required.' });
    }

    try {
        // Find user by email or username
        const result = await pool.query(
            'SELECT * FROM alumni WHERE email = $1 OR username = $1',
            [identifier]
        );

        const user = result.rows[0];

        // 1. Check if user exists
        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }

        // 2. Check if the account has been approved by an admin
        if (!user.approved) {
            return res.status(403).json({ message: 'Your account has not been approved yet.' });
        }

        // 3. Verify the password
        if (!verifyPassword(password, user.password)) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }

        // 4. Generate a JWT token
        const token = jwt.sign(
            { id: user.id, username: user.username, isAdmin: user.is_admin || false },
            process.env.JWT_SECRET || 'your_default_secret_key', // Use an environment variable for the secret!
            { expiresIn: '1h' }
        );

        res.json({ message: 'Login successful!', token, user: { id: user.id, fullname: user.fullname, username: user.username, email: user.email, is_admin: user.is_admin || false } });
    } catch (err) {
        console.error('❌ Login error:', err.message);
        res.status(500).json({ message: 'An error occurred during login.' });
    }
});

// --- 5. ADMIN API ROUTES ---
// Mount the admin-specific routes under the /api/admin path
app.use('/api/admin', adminRoutes);

// --- SERVER STARTUP ---
const startServer = async () => {
  try {
    // 1. Initialize the database connection and run migrations
    await initializeDatabase();
    
    // 2. Start the Express server
    app.listen(PORT, () => {
      console.log(`✅ Server is running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1); // Exit if the database connection fails
  }
};

startServer();