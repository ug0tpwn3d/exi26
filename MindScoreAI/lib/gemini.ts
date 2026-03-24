const API_URL = process.env.NEXT_PUBLIC_API_URL;

export async function analyzeEmotionalCheckIn(message: string, walletAddress: string) {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not defined");
  }

  const res = await fetch(`${API_URL}/api/blockchain/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || "Failed to analyze message");
  }

  return {
    analysis: data?.analysis || "Thanks for sharing. What would you like to focus on next?",
    sentiment: data?.sentiment || "neutral",
    score: 0,
    walletAddress,
    timestamp: new Date().toISOString(),
  };
}

