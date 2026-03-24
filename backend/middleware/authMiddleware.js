import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import dotenv from 'dotenv';
dotenv.config();

if (!process.env.JWT_SECRET) {
  console.error('[AUTH MIDDLEWARE] FATAL: JWT_SECRET is not set. All protected requests will fail.');
}

export const authMiddleware = async (req, res, next) => {
  try {
    // ── Step 1: Check Authorization header ────────────────────────────────
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'No token provided. Please login with MetaMask.',
        code: 'NO_TOKEN'
      });
    }

    // ── Step 2: Extract token ─────────────────────────────────────────────
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        message: 'Empty token. Please login again.',
        code: 'EMPTY_TOKEN'
      });
    }

    // ── Step 3: Validate JWT format (must have 3 parts) ───────────────────
    if (token.split('.').length !== 3) {
      return res.status(401).json({
        message: 'Invalid token format. Please login with MetaMask to get a valid session.',
        code: 'INVALID_TOKEN_FORMAT'
      });
    }

    // ── Step 4: Verify JWT signature ──────────────────────────────────────
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          message: 'Session expired. Please login again with MetaMask.',
          code: 'TOKEN_EXPIRED'
        });
      }
      return res.status(401).json({
        message: 'Token verification failed. Please login again.',
        code: 'TOKEN_INVALID',
        error: err.message
      });
    }

    // ── Step 5: Validate payload ──────────────────────────────────────────
    if (!decoded.walletAddress) {
      return res.status(401).json({
        message: 'Invalid token payload. Missing wallet address.',
        code: 'INVALID_PAYLOAD'
      });
    }

    const walletAddr = decoded.walletAddress.toLowerCase();

    // ── Step 6: Find or create user ───────────────────────────────────────
    let user = await User.findOne({ walletAddress: walletAddr });
    if (!user) {
      user = await User.create({
        walletAddress: walletAddr,
        nonce: `migrated_${Date.now()}`,
        tokens: 0
      });
      console.log(`[AUTH] Auto-created user record for: ${walletAddr}`);
    }

    req.user = user;
    next();

  } catch (err) {
    // Never crash the server on auth errors
    console.error('[AUTH MIDDLEWARE] Unexpected error:', err.message);
    return res.status(500).json({
      message: 'Authentication service error. Please try again.',
      code: 'AUTH_ERROR'
    });
  }
};
