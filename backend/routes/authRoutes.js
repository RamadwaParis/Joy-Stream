
import express from "express";
import bcrypt from "bcrypt";
import { pool } from "../db/db.js";
import { generateToken } from './common.js';

const router = express.Router();

// Signup route
router.post("/signup", async (req, res) => {
  const { first_name, last_name, email, password, birth_date } = req.body;
  if (!first_name || !last_name || !email || !password || !birth_date) {
    return res.status(400).json({ message: "All fields are required." });
  }
  // Email validation
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email)) return res.status(400).json({ message: "Enter a valid email" });

  try {
    const userExists = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
    if (userExists.rows.length > 0) {
      return res.status(409).json({ message: "Email already registered." });
    }
    const password_hash = await bcrypt.hash(password, 10);
    await pool.query(
      "INSERT INTO users (first_name, last_name, email, password_hash, birth_date, is_approved, is_admin) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [first_name, last_name, email, password_hash, birth_date, false, false]
    );
    res.status(201).json({ message: "Signup successful. Await admin approval." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Signup failed." });
  }
});

// Login route
router.post("/login", async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password)
    return res.status(400).json({ message: "Identifier and password are required." });
  try {
    const result = await pool.query(
      "SELECT * FROM users WHERE email=$1 OR username=$1",
      [identifier]
    );
    const user = result.rows[0];
    if (!user) return res.status(401).json({ message: "User not found." });
    if (!user.is_approved) return res.status(403).json({ message: "User not approved yet." });
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ message: "Incorrect password." });
    const payload = { id: user.id, email: user.email, is_admin: user.is_admin };
    const token = generateToken(payload);
    res.status(200).json({
      token,
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      fullname: user.first_name + " " + user.last_name,
      email: user.email,
      username: user.username,
      is_approved: user.is_approved,
      is_admin: user.is_admin
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Login failed." });
  }
});

export { router };
