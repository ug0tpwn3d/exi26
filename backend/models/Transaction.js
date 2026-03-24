import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  walletAddress: { type: String, required: true },
  amount: { type: Number, required: true },
  paymentId: { type: String, unique: true, sparse: true },
  orderId: { type: String, required: true },
  status: { type: String, enum: ['CREATED', 'SUCCESS', 'FAILED'], default: 'CREATED' }
}, { timestamps: true });

export default mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
