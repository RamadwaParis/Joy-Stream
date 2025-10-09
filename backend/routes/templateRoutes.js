import express from 'express';
const router = express.Router();

// Simple templates endpoints - mirror expected behavior minimally
router.get('/', async (req, res) => {
  res.json({ templates: [] });
});

export default router;
