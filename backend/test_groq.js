import dotenv from "dotenv";
dotenv.config();
const apiKey = process.env.GROQ_API_KEY;
const prompt = 'Return ONLY JSON: {"questions":[{"question":"Will I eat bread?","description":"Carbs"}]}';
const main = async () => {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{role: 'user', content: prompt}] })
  });
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
};
main();
