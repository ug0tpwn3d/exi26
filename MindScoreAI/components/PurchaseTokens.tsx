"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createRazorpayOrder, verifyRazorpayPayment, getToken, isValidJWT } from "@/lib/api";
import { Zap, ShieldAlert } from "lucide-react";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export default function PurchaseTokens() {
  const [amount, setAmount] = useState(100);
  const [loading, setLoading] = useState(false);

  // Load Razorpay SDK dynamically
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePurchase = async () => {
    // ── PART 2 & 5: Fetch and validate JWT before ANY API call ──────────────
    const token = getToken();

    if (!isValidJWT(token)) {
      alert(
        "Session not found or expired.\n\n" +
        "Please use the 'Login with MetaMask' button above to authenticate, then try again."
      );
      return;
    }

    if (amount < 1) {
      alert("Please enter a valid amount greater than ₹0.");
      return;
    }

    setLoading(true);
    try {
      // Load Razorpay script
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        alert("Razorpay SDK failed to load. Please check your internet connection.");
        return;
      }

      // Create order — token passed EXPLICITLY
      const orderData = await createRazorpayOrder(amount, token);
      const { order_id, amount: orderAmount, currency } = orderData;

      // Open Razorpay Checkout
      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: orderAmount,
        currency: currency,
        name: "MindScoreAI",
        description: `Purchase ${amount} Wellness Tokens`,
        order_id: order_id,
        handler: async (response: any) => {
          try {
            // Verify payment — token passed EXPLICITLY
            const verificationResult = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }, token);

            if (verificationResult.success) {
              alert(`✅ Payment Successful! ${verificationResult.credited} tokens added to your wallet.`);
              window.location.reload();
            }
          } catch (err: any) {
            console.error("Verification error:", err);
            alert("Payment verification failed. Please contact support with your payment ID.");
          }
        },
        prefill: {
          name: "MindScoreAI User",
        },
        theme: {
          color: "#4f46e5",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error: any) {
      console.error("Purchase failed:", error);
      // If token expired, prompt re-login
      if (error.message?.includes('expired') || error.message?.includes('malformed') || error.message?.includes('401')) {
        alert("Your session has expired. Please login again with MetaMask.");
      } else {
        alert(error.message || "Failed to initiate purchase. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-8 rounded-3xl bg-card border border-border/40 shadow-xl max-w-sm mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <Zap className="w-6 h-6 text-yellow-500" />
        <h3 className="text-xl font-bold">Top Up Tokens</h3>
      </div>

      <div className="flex flex-col gap-6 py-4 border-y border-white/5 my-2">
        <div className="flex flex-col gap-3">
          <label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground/60">
            Enter Top-up Amount (INR)
          </label>
          <div className="relative">
            <span className="absolute left-6 top-1/2 -translate-y-1/2 text-3xl font-black text-foreground/40">₹</span>
            <input
              type="number"
              min="1"
              step="50"
              value={amount}
              onChange={(e) => setAmount(Math.max(1, Number(e.target.value)))}
              className="w-full h-24 rounded-[1.5rem] bg-white/5 border border-white/10 text-5xl font-black text-center pr-4 pl-12 focus:ring-2 focus:ring-primary/20 transition-all outline-none"
              placeholder="100"
            />
          </div>
        </div>
        <div className="flex items-center justify-between px-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/40">You will receive</span>
          <span className="text-xl font-black text-indigo-400">{amount} Tokens</span>
        </div>
      </div>

      <Button
        onClick={handlePurchase}
        disabled={loading}
        className="h-14 mt-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-[0.2em] rounded-xl shadow-xl shadow-indigo-500/20"
      >
        {loading ? "Processing..." : "Purchase with Cards/UPI"}
      </Button>

      <p className="text-[9px] text-center text-muted-foreground uppercase font-bold tracking-widest opacity-50 flex items-center justify-center gap-2">
        <ShieldAlert className="w-3 h-3" />
        Secured by Razorpay · Instant Token Credit
      </p>
    </div>
  );
}
