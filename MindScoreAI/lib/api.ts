const API_URL = process.env.NEXT_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error("NEXT_PUBLIC_API_URL is not defined");
}

function createAnonymousId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `anon_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// ─── JWT Token Utilities ─────────────────────────────────────────────────────
// Single source of truth: localStorage key 'authToken'
// Only valid JWTs (3 dot-separated parts) are accepted.

export function isValidJWT(token: string | null | undefined): token is string {
  if (!token || token === 'null' || token === 'undefined') return false;
  return token.split('.').length === 3;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('authToken');
  if (isValidJWT(token)) return token;
  // Token is present but invalid — clean it up
  if (token) localStorage.removeItem('authToken');
  return null;
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('authToken', token);
  document.cookie = `authToken=${token}; path=/; max-age=604800; SameSite=Strict`;
}

export function removeToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('authToken');
  document.cookie = 'authToken=; path=/; max-age=0; SameSite=Strict';
}

export function getAuthHeaders(): Record<string, string> {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
}


export async function ensureAnonymousProfile(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const existingToken = getToken();
  if (existingToken) return existingToken;

  let anonymousId = localStorage.getItem('anonymousId');
  if (!anonymousId) {
    anonymousId = createAnonymousId();
    localStorage.setItem('anonymousId', anonymousId);
  }

  const res = await fetch(`${API_URL}/api/auth/anonymous-signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ anonymousId }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Anonymous signup failed');
  }

  if (data?.token) {
    setToken(data.token);
    return data.token;
  }

  return null;
}

// ✅ AUTH APIS
export async function registerUser(email: string, password: string) {
  try {
    console.log('🔵 Registering user:', email);
    console.log('🔵 API URL:', API_URL);
    
    const res = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    console.log('🟢 Response status:', res.status);
    const data = await res.json();
    console.log('🟢 Response data:', data);

    if (!res.ok) {
      throw new Error(data.message || 'Registration failed');
    }

    setToken(data.token);
    return data;
  } catch (error) {
    console.error('🔴 Registration error:', error);
    throw error;
  }
}

export async function loginUser(email: string, password: string) {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Login failed');
  }

  const data = await res.json();
  setToken(data.token);
  return data;
}

export async function getCurrentUser() {
  const res = await fetch(`${API_URL}/api/auth/me`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });

  if (!res.ok) throw new Error('Failed to get user');
  return res.json();
}

// 📋 QUESTIONS APIS
export async function getQuestions() {
  const res = await fetch(`${API_URL}/api/questions`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });

  if (!res.ok) throw new Error('Failed to fetch questions');
  return res.json();
}

export async function submitAnswers(answers: Array<{ questionId: string; selectedOptionScore: number }>) {
  const res = await fetch(`${API_URL}/api/questions/submit-answers`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ answers }),
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Failed to submit answers');
  }

  return res.json();
}

export async function seedQuestions() {
  const res = await fetch(`${API_URL}/api/questions/seed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) throw new Error('Failed to seed questions');
  return res.json();
}

// 📊 RESULTS APIS
export async function saveResult(score: number, message: string) {
  const res = await fetch(`${API_URL}/api/result`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ score, message }),
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Failed to save result');
  }

  return res.json();
}

export async function getLatestResult() {
  const res = await fetch(`${API_URL}/api/result/latest`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });

  if (!res.ok) throw new Error('No result found');
  return res.json();
}

// 🔗 BLOCKCHAIN APIS
export async function generateWalletToken(walletAddress: string) {
  const res = await fetch(`${API_URL}/api/blockchain/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: walletAddress }),
  });

  if (!res.ok) throw new Error('Failed to generate wallet token');
  return res.json();
}

// 💬 EMOTION/CHAT APIS (For AI check-in)
export async function sendEmotion(text: string) {
  const res = await fetch(`${API_URL}/api/emotion`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ text }),
  });

  if (!res.ok) throw new Error("API failed");
  return res.json();
}

// 💰 TOKEN WALLET APIS
export async function getTokenWallet() {
  const res = await fetch(`${API_URL}/api/tokens/wallet`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to fetch token wallet");
  }

  return res.json();
}

export async function addTokens(amount: number) {
  const res = await fetch(`${API_URL}/api/tokens/add`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ amount }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to add tokens");
  }

  return res.json();
}

export async function withdrawTokens(amount: number) {
  const res = await fetch(`${API_URL}/api/tokens/withdraw`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ amount }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to withdraw tokens");
  }

  return res.json();
}

export async function spendTokens(amount: number, location?: string) {
  const res = await fetch(`${API_URL}/api/tokens/spend`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ amount, location }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to spend tokens");
  }

  return res.json();
}

export async function getTokenTransactions() {
  const res = await fetch(`${API_URL}/api/tokens/transactions`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to fetch token transactions");
  }

  return res.json();
}

export async function createPhonePePayment(tokens: number, upiId: string) {
  const res = await fetch(`${API_URL}/api/payments/phonepe/create`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ tokens, upiId }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to create PhonePe payment");
  }

  return res.json();
}

export async function checkPhonePePayment(merchantOrderId: string) {
  const res = await fetch(`${API_URL}/api/payments/phonepe/status/${merchantOrderId}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message || "Failed to check PhonePe payment");
  }

  return res.json();
}

// 🔐 METAMASK AUTH APIS
export async function getAuthNonce(walletAddress: string) {
  const res = await fetch(`${API_URL}/api/auth/nonce/${walletAddress}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error('Failed to get auth nonce');
  return res.json();
}

export async function verifyWalletLogin(walletAddress: string, signature: string) {
  const res = await fetch(`${API_URL}/api/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress, signature }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Wallet login failed');
  if (data.token) setToken(data.token);
  return data;
}

// 💳 RAZORPAY PAYMENT APIS
export async function createRazorpayOrder(amount: number, token: string) {
  const res = await fetch(`${API_URL}/api/payments/create-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ amount }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || data.message || 'Failed to create Razorpay order');
  return data;
}

export async function verifyRazorpayPayment(paymentData: { 
  razorpay_order_id: string, 
  razorpay_payment_id: string, 
  razorpay_signature: string 
}, token: string) {
  const res = await fetch(`${API_URL}/api/payments/verify-payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(paymentData),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Payment verification failed');
  return data;
}


export async function getTransactionHistory() {
  const res = await fetch(`${API_URL}/api/payments/history`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to fetch transaction history');
  return data.transactions;
}

export async function useTokensAction(amount: number, description: string) {
  const res = await fetch(`${API_URL}/api/payments/use-tokens`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ amount, description }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to use tokens');
  return data;
}
