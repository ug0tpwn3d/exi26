import { analyzeMessage } from "../aiEngine.js";

const TEST_CASES = [
  { input: "hello", mustIncludeAny: ["good to see you", "day been"], expectedSentiment: "neutral" },
  { input: "I am very stressed and worried", mustIncludeAny: ["pressure", "not alone", "manageable"], expectedSentiment: "negative" },
  { input: "thanks", mustIncludeAny: ["you're welcome", "here with you"], expectedSentiment: "neutral" },
  { input: "I feel great and happy today", mustIncludeAny: ["great progress", "momentum", "helped most"], expectedSentiment: "positive" },
  { input: "Should I panic? I feel anxious", mustIncludeAny: ["sounds heavy", "slow breaths"], expectedSentiment: "negative" },
];

let passed = 0;

for (const tc of TEST_CASES) {
  const result = analyzeMessage(tc.input);
  const text = result.analysis.toLowerCase();
  const contentOk = tc.mustIncludeAny.some((k) => text.includes(k));
  const sentimentOk = result.sentiment === tc.expectedSentiment;
  const ok = contentOk && sentimentOk;
  if (ok) passed += 1;

  console.log(
    `[${ok ? "PASS" : "FAIL"}] input="${tc.input}" sentiment=${result.sentiment} analysis="${result.analysis}"`
  );
}

console.log(`\nAI Evaluation: ${passed}/${TEST_CASES.length} passed`);
process.exit(passed === TEST_CASES.length ? 0 : 1);

