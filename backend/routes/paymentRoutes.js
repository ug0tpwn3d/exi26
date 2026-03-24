import express from 'express';
import { 
  createOrder, 
  verifyPayment, 
  handleWebhook, 
  getTransactions, 
  useTokens 
} from '../controllers/paymentControllerV2.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/create-order', authMiddleware, createOrder);
router.post('/verify-payment', authMiddleware, verifyPayment);
router.post('/webhook', handleWebhook); // Public for Razorpay

router.get('/history', authMiddleware, getTransactions);
router.post('/use-tokens', authMiddleware, useTokens);

export default router;
