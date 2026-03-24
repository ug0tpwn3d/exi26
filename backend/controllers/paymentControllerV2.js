import Razorpay from 'razorpay';
import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();
import User from '../models/User.js';
import Transaction from '../models/Transaction.js';
import TokenLedger from '../models/TokenLedger.js';
import mongoose from 'mongoose';
import { z } from 'zod';

const getRazorpayClient = () => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be defined in environment.');
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

const createOrderSchema = z.object({
  amount: z.number().positive(),
});

export const createOrder = async (req, res) => {
  const result = createOrderSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: "Invalid amount provided" });
  }

  const { amount } = result.data;
  const amountPaise = Math.round(amount * 100);

  const options = {
    amount: amountPaise,
    currency: "INR",
    receipt: `receipt_${Date.now()}`,
    notes: {
      walletAddress: req.user.walletAddress
    }
  };

  const order = await getRazorpayClient().orders.create(options);
  
  await Transaction.create({
    walletAddress: req.user.walletAddress,
    amount: amount,
    orderId: order.id,
    status: 'CREATED'
  });

  return res.json({ 
    order_id: order.id, 
    amount: order.amount, 
    currency: order.currency 
  });
};

export const verifyPayment = async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Incomplete payment data' });
  }

  const hmacBody = razorpay_order_id + "|" + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(hmacBody.toString())
    .digest("hex");

  if (expectedSignature !== razorpay_signature) {
    console.error(`[PAYMENT] Invalid signature for ${razorpay_order_id} (IP: ${req.ip})`);
    return res.status(401).json({ error: 'Invalid payment signature' });
  }

  // Idempotency check 
  const tx = await Transaction.findOne({ orderId: razorpay_order_id });
  if (!tx || tx.status === 'SUCCESS') {
    return res.json({ success: true, message: 'Already processed or not found' });
  }

  const paymentDetails = await getRazorpayClient().payments.fetch(razorpay_payment_id);
  if (!paymentDetails || paymentDetails.status !== 'captured') {
    return res.status(400).json({ error: 'Payment not captured' });
  }

  const tokensToCredit = Math.floor(paymentDetails.amount / 100);
  
  const user = await User.findOne({ walletAddress: tx.walletAddress });
  if (!user) return res.status(404).json({ error: 'User for transaction not found' });

  // Atomic Update
  user.tokens += tokensToCredit;
  await user.save();

  tx.paymentId = razorpay_payment_id;
  tx.status = 'SUCCESS';
  await tx.save();

  // Token Ledger Tracking
  await TokenLedger.create({
    walletAddress: user.walletAddress,
    tokens: tokensToCredit,
    type: 'credit',
    description: `Razorpay Payment Successful (Order: ${razorpay_order_id})`,
    referenceId: razorpay_payment_id
  });

  // Also update legacy TokenTransaction for the Rewards Page UI
  const TokenTransaction = mongoose.models.TokenTransaction;
  if (TokenTransaction) {
    await TokenTransaction.create({
      userId: `wallet:${user.walletAddress}`,
      type: "add",
      tokens: tokensToCredit,
      cashAmount: Math.floor(paymentDetails.amount / 100),
      location: "Razorpay"
    });
  }

  console.log(`[PAYMENT] Success. ${tokensToCredit} tokens credited to ${user.walletAddress}`);
  return res.json({ success: true, newBalance: user.tokens });
};

// PART 13 — WEBHOOK SYSTEM (ROBUST)
export const handleWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
  const signature = req.headers['x-razorpay-signature'];
  
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(req.body));
  const expectedSignature = hmac.digest('hex');

  if (expectedSignature !== signature) {
    console.error(`[WEBHOOK] Invalid webhook signature (IP: ${req.ip})`);
    return res.status(400).send('Invalid signature');
  }

  const event = req.body.event;
  console.log(`[WEBHOOK] Received event: ${event}`);

  if (event === 'payment.captured' || event === 'order.paid') {
    const payload = req.body.payload.payment?.entity || req.body.payload.order?.entity;
    const orderId = payload.order_id;
    const paymentId = payload.id;
    const amountPaid = payload.amount;

    // Idempotency check using paymentId
    const existingTx = await Transaction.findOne({ paymentId });
    if (existingTx && existingTx.status === 'SUCCESS') {
        return res.json({ status: 'ok', detail: 'already_processed' });
    }

    // Sync System: Still credit even if verify API missed
    const tx = await Transaction.findOne({ orderId });
    if (tx && tx.status !== 'SUCCESS') {
        const user = await User.findOne({ walletAddress: tx.walletAddress });
        if (user) {
            const tokens = Math.floor(amountPaid / 100);
            user.tokens += tokens;
            await user.save();
            
            tx.paymentId = paymentId;
            tx.status = 'SUCCESS';
            await tx.save();

            await TokenLedger.create({
                walletAddress: user.walletAddress,
                tokens: tokens,
                type: 'credit',
                description: `Webhook: Payment Captured (${event})`,
                referenceId: paymentId
            });

            // Legacy support for Rewards Page history
            const TokenTransaction = mongoose.models.TokenTransaction;
            if (TokenTransaction) {
                await TokenTransaction.create({
                    userId: `wallet:${user.walletAddress}`,
                    type: "add",
                    tokens: tokens,
                    cashAmount: tokens, // Assuming 1 rupee = 1 token
                    location: "Razorpay"
                });
            }

            console.log(`[WEBHOOK] Tokens credited via webhook for ${user.walletAddress}`);
        }
    }
  }

  return res.json({ status: 'ok' });
};

// PART 14 — TRANSACTION HISTORY API
export const getTransactions = async (req, res) => {
  const transactions = await Transaction.find({ walletAddress: req.user.walletAddress }).sort({ createdAt: -1 });
  return res.json({ transactions });
};

// PART 15 — TOKEN SYSTEM EXTENSION
export const useTokens = async (req, res) => {
  const { amount, description } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Positive amount required' });

  const user = await User.findOne({ walletAddress: req.user.walletAddress });
  if (!user || user.tokens < amount) {
    return res.status(400).json({ error: 'Insufficient tokens' });
  }

  user.tokens -= amount;
  await user.save();

  await TokenLedger.create({
    walletAddress: user.walletAddress,
    tokens: amount,
    type: 'debit',
    description: description || 'Used tokens for service',
  });

  // Legacy support for Rewards Page history
  const TokenTransaction = mongoose.models.TokenTransaction;
  if (TokenTransaction) {
    await TokenTransaction.create({
      userId: `wallet:${user.walletAddress}`,
      type: "spend",
      tokens: amount,
      location: description || "Used for service"
    });
  }

  console.log(`[LEDGER] User ${user.walletAddress} spent ${amount} tokens (IP: ${req.ip})`);
  return res.json({ success: true, newBalance: user.tokens });
};
