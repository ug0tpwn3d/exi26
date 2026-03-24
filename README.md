# MindScoreAI: Emotional Intelligence and Wellness Intelligence Platform

This repository contains the full-stack implementation of MindScoreAI, an anonymous mental wellness tracking platform. The application leverages high-fidelity AI models to transform anonymous emotional signals into actionable wellness growth, decentralized rewards, and community-driven stress indexing.

The core philosophy of MindScoreAI is built on three pillars: absolute anonymity, biometric precision without invasive hardware, and the conversion of wellness metrics into tangible value through a unique prediction marketplace.

## Project Architecture

The system is split into two primary modules:

1. **MindScoreAI Frontend**: A Next.js application designed with a high-end, cinematic 'Spectre' mode aesthetic. It handles user authentication through anonymous profile generation, interactive daily wellness assessments, and a real-time prediction dashboard.
2. **MindScoreAI Backend**: A Node.js and Express server that integrates with Groq Llama3 models for emotional subtext analysis, manages historical data through MongoDB, and broadcasts community wellness updates via Socket.IO.

## Core Feature Set

### Unified Assessment Engine
A 100-item questionnaire bank curated for daily check-ins. The system generates 15 questions per session, dynamically adapting to the user's focus areas (mood, stress, focus, etc.). AI-driven analysis provides immediate, empathetic feedback without clinical jargon.

### Wellness Prediction Marketplace
A proprietary system that allows users to 'unlock' and participate in their own mental wellness forecasting. Users can use earned tokens to generate extra prediction questions, effectively gamifying their wellness targets and rewarding consistent improvement.

### Regional Wellness Index
A community-driven stress index that aggregates anonymous signals from smart cities and campuses. This provides a live pulse of regional emotional vitality, allowing users to benchmark their state against community averages.

### Hyperrealistic Design System
The UI utilizes custom mesh gradients, bioluminescent glows, and glassmorphism to create a premium, calm environment for mental health tracking. All components are optimized for 0ms visual latency during data transitions.

## Technical Stack

- **Frontend**: Next.js 14, React, Tailwind CSS, Lucide Icons.
- **Backend**: Node.js, Express, Socket.IO for real-time updates.
- **AI Intelligence**: Groq API (Llama3-70b-8192) for high-performance sentiment and thematic analysis.
- **Database**: MongoDB for persistent encrypted records.
- **State Management**: React Hooks and optimized local caching for zero-refresh dashboard updates.

## Setup and Installation

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- A MongoDB cluster (Atlas recommended)
- A Groq API Key

### Backend Setup

1. Navigate to the `/backend` directory.
2. Create a `.env` file based on the following template:
   ```
   PORT=5000
   MONGO_URI=[Your MongoDB Connection String]
   GROQ_API_KEY=[Your Groq API Key]
   GROQ_MODEL=llama3-70b-8192
   ```
3. Install dependencies: `npm install`
4. Start the server: `npm run dev`

### Frontend Setup

1. Navigate to the `/MindScoreAI` directory.
2. Create a `.env` file with your backend endpoint:
   ```
   NEXT_PUBLIC_API_URL=http://localhost:5000
   ```
3. Install dependencies: `npm install`
4. Start the development server: `npm run dev`

## Deployment Principles

MindScoreAI is built for horizontal scalability. The zero-knowledge profile architecture ensures that even in a hosted environment, user identities remain decoupled from their wellness data. The prediction marketplace scales with community activity, utilizing Socket.IO for real-time state broadcasts across distributed clients.

## Authentication & Payment System

### Features
1. **MetaMask Auth**: Cryptographic signature-based login with nonce rotation.
2. **JWT Sessions**: Secure session management via token authorization.
3. **Razorpay Integration**: Automated token credit (₹1 = 1 Token) with server-side validation.
4. **Security**: HMAC signature verification for payments and duplicate credit protection.

### Environment Variables (Required in `.env`)
```
JWT_SECRET=[Your JWT Secure String]
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=[Your Razorpay Secret]
```

### Components
- `ConnectWalletButton`: Handles MetaMask connection, signing, and login.
- `PurchaseTokens`: Interactive purchase component for token bundles.

### Testing Steps
1. **MetaMask Auth**:
   - Ensure MetaMask is installed and connected to a testnet (e.g. Sepolia) or Localhost.
   - Click "Login with MetaMask" -> Sign message -> JWT should be stored in `localStorage`.
2. **Razorpay Order**:
   - Click a purchase button (e.g. ₹100).
   - Check Network tab for `POST /api/payments/create-order` success.
3. **Razorpay Checkout**:
   - The Razorpay popup should appear and list "Card" as a payment option.
   - Use Razorpay Test Cards (e.g. 4111 1111 1111 1111) to simulate success.
4. **Token Credit**:
   - Verification of `POST /api/payments/verify-payment`.
   - The user's `tokens` count in the database should increment by the exact amount paid.

### Security Implementation Detail
- **Nonce Rotation**: A new nonce is generated after every successful login to prevent replay attacks.
- **Razorpay API Fetch**: The backend manually fetches the payment amount from `api.razorpay.com` to prevent frontend manipulation of token credit.
- **HMAC Verification**: Ensures the payment response hasn't been tampered with.

## Production-Ready Hardening

### 🛡️ Advanced Security
- **Helmet.js**: Implements various HTTP headers for XSS, sniffing, and clickjacking protection.
- **Zod Validation**: Strict schema validation for all API inputs to prevent malformed data and injection.
- **Morgan Logging**: Detailed request logging for forensic auditing.
- **Global Error Handling**: Standardized JSON error responses that sanitize stack traces in production.
- **Rate Limiting**: Protection against DDoS and brute-force auth attempts.

### ⚓ Robust Webhooks
Razorpay webhooks provide a secondary sync mechanism:
- **Idempotency**: Every transaction is tracked via `paymentId`. Duplicate webhooks or redundant verify calls are ignored.
- **Event Handling**: Specifically handles `payment.captured` for credits and logs `payment.failed` for debugging.
- **Secret Validation**: Webhook signatures are verified using `RAZORPAY_WEBHOOK_SECRET` for maximum security.

### 📖 Transaction Ledger
Every token change is recorded in the `TokenLedger` model, providing a permanent audit trail for financial transactions and service usage (debits).

### 🚀 Production Deployment Checklist
1. **Frontend**: Deploy to Vercel/Netlify. Ensure `NEXT_PUBLIC_API_URL` uses `https`.
2. **Backend**: Deploy to Render/AWS/Heroku.
3. **Database**: Use MongoDB Atlas with IP Whitelisting.
4. **Environment**:
   - Set `NODE_ENV=production`.
   - Use distinct `RAZORPAY_KEY` for live environment.
   - Configure CORS for specific production domains.
5. **Monitoring**: Integrate with Winston for structured logging or use external services like Logtail/Sentry.

### 🧪 Final Testing Suite
- **Successful Payment**: Full flow from signature to credit.
- **Failed Signature**: Attempting to login with a mismatched signature.
- **Replay Attack**: Attempting to reuse a signed message (Blocked by Nonce rotation).
- **Duplicate Payment**: Attempting to verify the same `payment_id` twice (Blocked by Transaction state).
- **Insufficient Tokens**: Attempting to call `/api/use-tokens` with zero balance.
