import express from 'express';
const router = express.Router();

// Minimal messages interface for compatibility
router.get('/', (req, res) => res.json({ messages: [] }));

export default router;
