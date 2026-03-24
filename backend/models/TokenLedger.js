import mongoose from 'mongoose';

const tokenLedgerSchema = new mongoose.Schema({
  walletAddress: { type: String, required: true },
  tokens: { type: Number, required: true },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  description: { type: String, default: 'General' },
  referenceId: { type: String, default: null }, // e.g. transactionId, marketId
}, { timestamps: true });

export default mongoose.models.TokenLedger || mongoose.model('TokenLedger', tokenLedgerSchema);
