export async function generateWalletToken(
  walletAddress: string,
  signature?: string,
  signedMessage?: string
) {
  try {
    console.log('🔵 Generating wallet token for:', walletAddress);
    
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/blockchain/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: walletAddress,
        signature: signature || null,
        signedMessage: signedMessage || null,
      }),
    });

    console.log('🟢 Response status:', res.status);
    const data = await res.json();
    console.log('🟢 Wallet token received:', data.token);

    if (!res.ok) {
      throw new Error(data.message || 'Failed to generate wallet token');
    }

    // Store wallet token in localStorage
    localStorage.setItem('walletToken', data.token);
    localStorage.setItem('walletAddress', walletAddress);
    if (signature) {
      localStorage.setItem('walletSignature', signature);
    }
    
    // Also store in cookies for middleware access
    document.cookie = `walletToken=${data.token}; path=/; max-age=${30 * 24 * 60 * 60}; SameSite=Strict`;
    document.cookie = `walletAddress=${walletAddress}; path=/; max-age=${30 * 24 * 60 * 60}; SameSite=Strict`;
    
    console.log('✅ Wallet connected and tokens stored');
    return data;
  } catch (error) {
    console.error('🔴 Wallet token error:', error);
    throw error;
  }
}

export function getWalletToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('authToken');
}

export function getWalletAddress(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('wallet_address') || localStorage.getItem('walletAddress');
}

export function isWalletConnected(): boolean {
  return !!getWalletToken() && !!getWalletAddress();
}

export function disconnectWallet(): void {
  localStorage.removeItem('walletToken');
  localStorage.removeItem('walletAddress');
  
  // Also remove from cookies
  document.cookie = 'walletToken=; path=/; max-age=0; SameSite=Strict';
  document.cookie = 'walletAddress=; path=/; max-age=0; SameSite=Strict';
}
