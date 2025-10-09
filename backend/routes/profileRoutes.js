import express from 'express';
const router = express.Router();

// Minimal profile routes
router.get('/', (req, res) => res.json({ profile: null }));

export default router;
