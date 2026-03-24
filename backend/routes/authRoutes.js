import express from 'express';
import { getNonce, verifyWallet } from '../controllers/authController.js';

const router = express.Router();

// PART 1 — AUTHENTICATION (CRITICAL)
router.get('/nonce/:walletAddress', getNonce);
router.post('/verify', verifyWallet);

export default router;
