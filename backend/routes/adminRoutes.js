//adminRoutes.js
import express from "express";
import { pool } from "../db/db.js";
import nodemailer from 'nodemailer';
import { adminMiddleware } from './common.js';


const router = express.Router();

// Get pending approvals
router.get("/pending", adminMiddleware, async (req, res) => {
    const result = await pool.query("SELECT * FROM alumni WHERE approved=false");
    res.json(result.rows);
});

// Approve a user
router.post("/approve/:id", adminMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
        const ures = await pool.query('UPDATE alumni SET approved=true WHERE id=$1 RETURNING *', [id]);
        if (ures.rows.length === 0) return res.status(404).json({ message: 'User not found' });
        const approvedUser = ures.rows[0];

        // Send an approval email if SMTP is configured
        if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
            try {
                const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
                await transporter.sendMail({ from: process.env.SMTP_FROM || 'noreply@alumni.local', to: approvedUser.email, subject: 'Your alumni account has been approved', text: `Hi ${approvedUser.fullname || approvedUser.username},\n\nYour account has been approved by the admin. You can now log in at the Alumni Hub.` });
            } catch (mailErr) {
                console.error('Failed to send approval email', mailErr);
            }
        }

        res.json({ message: "User approved" });
    } catch (err) {
        console.error('Approve user error', err);
        res.status(500).json({ message: 'Failed to approve user' });
    }
});

// Decline a user
router.delete("/decline/:id", adminMiddleware, async (req, res) => {
    const { id } = req.params;
    await pool.query("DELETE FROM alumni WHERE id=$1", [id]);
    res.json({ message: "User declined" });
});

// DELETE /api/admin/users/:id - remove an alumni (admin action)
router.delete('/users/:id', adminMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM alumni WHERE id=$1', [id]);
        res.json({ message: 'User deleted' });
    } catch (err) {
        console.error('DELETE /api/admin/users/:id error', err);
        res.status(500).json({ message: 'Failed to delete user' });
    }
});

// POST /api/admin/celebrate/:id - broadcast birthday celebration for alumni id
router.post('/celebrate/:id', adminMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
        const ures = await pool.query('SELECT * FROM alumni WHERE id=$1', [id]);
        if (ures.rows.length === 0) return res.status(404).json({ message: 'User not found' });
        const user = ures.rows[0];

        const recipientsRes = await pool.query('SELECT email FROM alumni WHERE approved = true AND email <> $1', [user.email]);
        const recipients = recipientsRes.rows.map(r => r.email);

        // Insert a message for each recipient
        for (const to of recipients) {
            await pool.query('INSERT INTO messages(from_email,to_email,text) VALUES ($1,$2,$3)', ['noreply@alumni.local', to, `\ud83c\udf89 ${user.fullname} is celebrating a birthday today! Send your wishes.`]);
        }

        // Optionally send email notifications if SMTP env is configured
        if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
            const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
            for (const to of recipients) {
                transporter.sendMail({ from: process.env.SMTP_FROM || 'noreply@alumni.local', to, subject: `${user.fullname} is celebrating a birthday!`, text: `Join us in wishing ${user.fullname} a happy birthday!` }).catch(err => console.error('email send err', err));
            }
        }

        res.json({ message: 'Celebration notifications created', count: recipients.length });
    } catch (err) {
        console.error('POST /api/admin/celebrate error', err);
        res.status(500).json({ message: 'Failed to celebrate' });
    }
});

export default router;
