import { randomBytes } from 'crypto';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();
import { verifyMessage } from 'ethers';
import { z } from 'zod';
import User from '../models/User.js';

const loginSchema = z.object({
  walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  signature: z.string().min(1)
});

export const getNonce = async (req, res) => {
  const { walletAddress } = req.params;
  if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    return res.status(400).json({ error: "Invalid wallet address" });
  }

  const normalizedWallet = walletAddress.toLowerCase();
  const nonce = `Sign this message to authenticate with MindScoreAI: ${randomBytes(32).toString('hex')}`;
  
  const user = await User.findOneAndUpdate(
    { walletAddress: normalizedWallet },
    { $set: { nonce } },
    { upsert: true, new: true }
  );
  
  console.log(`[AUTH] Nonce generated for ${normalizedWallet} (IP: ${req.ip})`);
  return res.json({ nonce: user.nonce });
};

export const verifyWallet = async (req, res) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: "Invalid input", details: result.error.format() });
  }

  const { walletAddress, signature } = result.data;
  const normalizedWallet = walletAddress.toLowerCase();

  const user = await User.findOne({ walletAddress: normalizedWallet });
  if (!user || !user.nonce) {
    return res.status(404).json({ error: 'Nonce not found. Please request nonce first.' });
  }

  const recoveredAddress = verifyMessage(user.nonce, signature);
  if (recoveredAddress.toLowerCase() !== normalizedWallet) {
    console.warn(`[AUTH] Signature mismatch for ${normalizedWallet} (IP: ${req.ip})`);
    return res.status(401).json({ error: 'Invalid signature. Authentication failed.' });
  }

  // Nonce rotation (already implemented previously but confirmed here)
  user.nonce = `Sign this message to authenticate with MindScoreAI: ${randomBytes(32).toString('hex')}`;
  
  const token = jwt.sign(
    { walletAddress: normalizedWallet },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  await user.save();
  
  console.log(`[AUTH] User ${normalizedWallet} logged in successfully (IP: ${req.ip})`);
  return res.json({ token, user: { walletAddress: user.walletAddress, tokens: user.tokens } });
};
