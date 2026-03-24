"use client";

import { useState } from "react";
import { BrowserProvider } from "ethers";
import { Button } from "@/components/ui/button";
import { getAuthNonce, verifyWalletLogin, setToken } from "@/lib/api";

declare global {
  interface Window {
    ethereum?: any;
  }
}

export default function ConnectWalletButton({ onLoginSuccess }: { onLoginSuccess?: (user: any) => void }) {
  const [loading, setLoading] = useState(false);

  const connectAndAuth = async () => {
    if (!window.ethereum) {
      alert("Please install MetaMask to continue.");
      return;
    }

    setLoading(true);
    try {
      // 1. Get account manually or via request
      const provider = new BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      const walletAddress = accounts[0];

      // 2. Fetch Nonce from Backend
      const { nonce } = await getAuthNonce(walletAddress);

      // 3. Sign the Nonce
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonce);

      // 4. Verify Signature & Login
      const data = await verifyWalletLogin(walletAddress, signature);
      
      // PERSIST AUTH
      setToken(data.token);
      localStorage.setItem('wallet_address', walletAddress);
      localStorage.setItem('user_info', JSON.stringify(data.user));
      
      alert("Successfully authenticated with wallet!");
      if (onLoginSuccess) onLoginSuccess(data.user);
      
      // Reload to update state or use a global state manager
      window.location.reload();
    } catch (error: any) {
      console.error("Authentication failed:", error);
      alert(error.message || "Authentication failed. See console for details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button 
      onClick={connectAndAuth} 
      disabled={loading}
      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-6 rounded-xl transition-all"
    >
      {loading ? "Authenticating..." : "Login with MetaMask"}
    </Button>
  );
}
