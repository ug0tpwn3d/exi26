import { appendFile, mkdir } from "fs/promises";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const TRAINING_FILE = path.join(DATA_DIR, "training-data.jsonl");

export async function appendTrainingExample(example) {
  try {
    await mkdir(DATA_DIR, { recursive: true });
    const row = JSON.stringify({
      ...example,
      timestamp: new Date().toISOString(),
    });
    await appendFile(TRAINING_FILE, `${row}\n`, "utf8");
  } catch (err) {
    console.error("Training logger error:", err.message);
  }
}

