//userRoutes.js
import express from "express";
import bcrypt from "bcrypt";
import { pool } from "../db/db.js";
import { generateToken } from './common.js';


const router = express.Router();

// Sign up
router.post("/signup", async (req, res) => {
    const { fullname, email, username, password, dob } = req.body;
    if (!fullname || !email || !username || !password || !dob) {
        return res.status(400).json({ message: 'All fields are required.' });
    }
    // simple email validation
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(email)) return res.status(400).json({ message: 'Enter a valid email' });

    try {
        // Check for existing email or username
        const exists = await pool.query('SELECT id FROM alumni WHERE email=$1 OR username=$2', [email, username]);
        if (exists.rows.length > 0) return res.status(409).json({ message: 'Email or username already registered.' });

        const hashedPass = await bcrypt.hash(password, 10);
        await pool.query(
            'INSERT INTO alumni (fullname, email, username, password, dob) VALUES ($1,$2,$3,$4,$5)',
            [fullname, email, username, hashedPass, dob]
        );
        res.status(201).json({ message: 'Signup successful, pending approval' });
    } catch (err) {
        console.error('Signup error', err && err.stack ? err.stack : err);
        res.status(500).json({ message: 'Signup failed.' });
    }
});

// Login
router.post("/login", async (req, res) => {
    const { identifier, password } = req.body; // email or username
    try {
        const result = await pool.query(
            "SELECT * FROM alumni WHERE email=$1 OR username=$2",
            [identifier, identifier]
        );
        const user = result.rows[0];
        if (!user) return res.status(401).json({ message: "User not found." });

        const valid = await bcrypt.compare(password, user.password);
        if (!valid) return res.status(401).json({ message: "Incorrect password." });

        if (!user.approved) return res.status(403).json({ message: "Waiting for admin approval" });

    const payload = { id: user.id, email: user.email, username: user.username, is_admin: false };
                const token = generateToken(payload);
                console.log('DEBUG: generated token for', user.email, 'tokenlen=', token && token.length);

                return res.status(200).json({
                    token,
          id: user.id,
          fullname: user.fullname,
          email: user.email,
          username: user.username,
          dob: user.dob,
          approved: user.approved
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Login failed.' });
    }
});

// Get all approved alumni
router.get("/", async (req, res) => {
    const result = await pool.query("SELECT * FROM alumni WHERE approved=true");
    res.json(result.rows);
});

export default router;

// GET /api/users/status?email=foo - check approval status for an email (public)
router.get('/status', async (req, res) => {
    const email = req.query.email;
    if (!email) return res.status(400).json({ message: 'email required' });
    try {
        const r = await pool.query('SELECT approved FROM alumni WHERE email=$1', [email]);
        if (r.rows.length === 0) return res.status(404).json({ message: 'Not found' });
        return res.json({ approved: r.rows[0].approved });
    } catch (err) {
        console.error('Status check error', err);
        res.status(500).json({ message: 'Error checking status' });
    }
});
