import cors from "cors";
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import mongoose from "mongoose";
const { connect } = mongoose;
import { randomBytes } from "crypto";
import multer from "multer";
import fs from "fs";
import path from "path";
import http from "http";
import { Server } from "socket.io";
import { verifyMessage } from "ethers";
import { analyzeMessage, getAiChatResponse } from "./aiEngine.js";
import { appendTrainingExample } from "./trainingLogger.js";
import "express-async-errors";
import helmet from "helmet";
import morgan from "morgan";
import { globalErrorHandler, notFoundHandler } from "./middleware/errorMiddleware.js";
import rateLimit from "express-rate-limit";
import authRoutes from "./routes/authRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import jwt from "jsonwebtoken";
import User from "./models/User.js";

const app = express();

app.use(helmet());
app.use(morgan("dev"));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
});

app.use(cors({
  origin: ["http://localhost:3000", "https://your-website.com"]
}));
app.use(limiter);
app.use(express.json());
app.use("/uploads", express.static(path.resolve("uploads")));

const wsClientsByUser = new Map();

function registerSocket(userId, socket) {
  if (!userId || !socket) return;
  if (!wsClientsByUser.has(userId)) wsClientsByUser.set(userId, new Set());
  wsClientsByUser.get(userId).add(socket);
}

function unregisterSocket(userId, socket) {
  if (!userId || !socket) return;
  const set = wsClientsByUser.get(userId);
  if (!set) return;
  set.delete(socket);
  if (!set.size) wsClientsByUser.delete(userId);
}

function broadcastPredictionUpdate(userId, probability, nextRefreshAvailableAt, daysRemaining = null) {
  const sockets = wsClientsByUser.get(userId);
  if (!sockets) return;
  const payload = {
    type: "predictionProbabilityUpdate",
    probability,
    nextRefreshAvailableAt,
    daysRemaining,
  };
  sockets.forEach((socket) => {
    socket.emit("predictionProbabilityUpdate", payload);
  });
}

const uploadsDir = path.resolve("uploads");
const proofsDir = path.join(uploadsDir, "proofs");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);
if (!fs.existsSync(proofsDir)) fs.mkdirSync(proofsDir);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, proofsDir),
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
      cb(null, `proof_${Date.now()}_${safeName}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.get("/", (_req, res) => {
  res.send("MindScoreAI Backend Running");
});

app.use("/api/auth", authRoutes);
app.use("/api/payments", paymentRoutes);


const PORT = Number(process.env.PORT || 5000);
const MONGODB_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
const anonymousUserSchema = new mongoose.Schema(
  {
    anonymousId: { type: String, required: true, unique: true },
    accessToken: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

const resultSchema = new mongoose.Schema(
  {
    email: { type: String, required: true },
    score: { type: Number, required: true },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

const assessmentReportSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    walletAddress: { type: String, default: null },
    answers: { type: Array, required: true },
    summary: { type: String, required: true },
    riskLevel: { type: String, required: true },
    riskScore: { type: Number, required: true },
    recommendations: { type: Array, required: true },
    keyPoints: { type: Array, default: [] },
    weakPoint: { type: Object, default: null },
    improvementQuestion: { type: String, default: "" },
    simpleSummary: { type: String, default: "" },
    scoreBreakdown: { type: Object, default: {} },
    doctorHandoffStatus: { type: String, default: "pending_review" },
    assignedDoctor: { type: Object, default: null },
    campusSlug: { type: String, default: null },
    campusName: { type: String, default: null },
    proof: { type: Object, default: null },
  },
  { timestamps: true }
);

const dailyReportSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    date: { type: String, required: true },
    adjustedDailyScore: { type: Number, required: true },
    consistencyScore: { type: Number, required: true },
  },
  { timestamps: true }
);

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    baselineScore: { type: Number, default: null },
    probability: { type: Number, default: 50 },
  },
  { timestamps: true }
);

const predictionHistorySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    date: { type: String, required: true },
    probability: { type: Number, required: true },
  },
  { timestamps: true }
);

const indianStateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    slug: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

const campusSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

const campusMemberSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    campusSlug: { type: String, required: true },
    campusName: { type: String, required: true },
  },
  { timestamps: true }
);

const predictionMarketSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    reportId: { type: String, required: true },
    items: { type: Array, required: true },
    unlockCredits: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const tokenWalletSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    tokenBalance: { type: Number, default: 0 },
    totalWithdrawn: { type: Number, default: 0 },
    lastWithdrawalAt: { type: Date, default: null },
    initialCreditApplied: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const tokenTransactionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    type: { type: String, enum: ["add", "withdraw", "spend"], required: true },
    tokens: { type: Number, required: true },
    cashAmount: { type: Number, default: 0 },
    location: { type: String, default: "General" },
  },
  { timestamps: true }
);

const tokenTopupSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    merchantOrderId: { type: String, required: true, unique: true },
    phonepeOrderId: { type: String, default: null },
    tokens: { type: Number, required: true },
    amountPaisa: { type: Number, required: true },
    upiId: { type: String, default: null },
    status: { type: String, default: "CREATED" },
    creditedAt: { type: Date, default: null },
    lastCheckedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const usageQuotaSchema = new mongoose.Schema(
  {
    usageKey: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    walletAddress: { type: String, default: null },
    chatUsed: { type: Number, default: 0 },
    specialistCallsUsed: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const visitorSchema = new mongoose.Schema(
  {
    ip: { type: String, required: true },
    userAgent: { type: String, required: true },
    deviceType: { type: String },
    platform: { type: String },
    location: { type: String },
  },
  { timestamps: true }
);

const AnonymousUser = mongoose.models.AnonymousUser || mongoose.model("AnonymousUser", anonymousUserSchema);
const Result = mongoose.models.Result || mongoose.model("Result", resultSchema);
const AssessmentReport =
  mongoose.models.AssessmentReport || mongoose.model("AssessmentReport", assessmentReportSchema);
const DailyReport = mongoose.models.DailyReport || mongoose.model("DailyReport", dailyReportSchema);
const Prediction = mongoose.models.Prediction || mongoose.model("Prediction", predictionSchema);
const PredictionHistory =
  mongoose.models.PredictionHistory || mongoose.model("PredictionHistory", predictionHistorySchema);
const IndianState = mongoose.models.IndianState || mongoose.model("IndianState", indianStateSchema);
const Campus = mongoose.models.Campus || mongoose.model("Campus", campusSchema);
const CampusMember = mongoose.models.CampusMember || mongoose.model("CampusMember", campusMemberSchema);
const PredictionMarket =
  mongoose.models.PredictionMarket || mongoose.model("PredictionMarket", predictionMarketSchema);
const TokenWallet = mongoose.models.TokenWallet || mongoose.model("TokenWallet", tokenWalletSchema);
const TokenTransaction =
  mongoose.models.TokenTransaction || mongoose.model("TokenTransaction", tokenTransactionSchema);
const TokenTopup = mongoose.models.TokenTopup || mongoose.model("TokenTopup", tokenTopupSchema);
const UsageQuota = mongoose.models.UsageQuota || mongoose.model("UsageQuota", usageQuotaSchema);
const Visitor = mongoose.models.Visitor || mongoose.model("Visitor", visitorSchema);

const inMemoryAnonymousUsers = new Map();
const inMemoryResults = [];
const inMemoryAssessmentReports = [];
const inMemoryDailyReports = [];
const inMemoryPredictions = new Map();
const inMemoryPredictionHistory = [];
const inMemoryIndianStates = [];
const inMemoryCampuses = [];
const inMemoryCampusMembers = new Map();
const inMemoryPredictionMarkets = [];
const inMemoryTokenWallets = new Map();
const inMemoryTokenTransactions = [];
const inMemoryTokenTopups = new Map();
const inMemoryUsageQuotas = new Map();
const inMemoryVisitors = [];

const TOKEN_TO_CURRENCY_RATE = Number(process.env.TOKEN_TO_CURRENCY_RATE || 1);
const CURRENCY_CODE = process.env.CURRENCY_CODE || "INR";
const FREE_START_TOKENS = Number(process.env.FREE_START_TOKENS || 0);
const FREE_CHAT_LIMIT = Number(process.env.FREE_CHAT_LIMIT || 5);
const FREE_SPECIALIST_CALL_LIMIT = Number(process.env.FREE_SPECIALIST_CALL_LIMIT || 1);
const REPORT_COOLDOWN_DAYS = Number(process.env.REPORT_COOLDOWN_DAYS || 1);
const FREE_PREDICTION_LIMIT = Number(process.env.FREE_PREDICTION_LIMIT || 7);

const PHONEPE_ENV = (process.env.PHONEPE_ENV || "SANDBOX").toUpperCase();
const PHONEPE_CLIENT_ID = process.env.PHONEPE_CLIENT_ID || "";
const PHONEPE_CLIENT_SECRET = process.env.PHONEPE_CLIENT_SECRET || "";
const PHONEPE_CLIENT_VERSION = process.env.PHONEPE_CLIENT_VERSION || "";
const PHONEPE_REDIRECT_URL = process.env.PHONEPE_REDIRECT_URL || "http://localhost:3000/phonepe/callback";
const PHONEPE_AUTH_URL =
  PHONEPE_ENV === "PROD"
    ? "https://api.phonepe.com/apis/identity-manager/v1/oauth/token"
    : "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token";
const PHONEPE_PAY_URL =
  PHONEPE_ENV === "PROD"
    ? "https://api.phonepe.com/apis/pg/checkout/v2/pay"
    : "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay";
const PHONEPE_STATUS_URL =
  PHONEPE_ENV === "PROD"
    ? "https://api.phonepe.com/apis/pg/checkout/v2/order"
    : "https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const DEFAULT_QUESTIONS = [
  {
    id: "q1",
    question: "How often have you felt stressed this week?",
    options: [
      { label: "Rarely", score: 1 },
      { label: "Sometimes", score: 2 },
      { label: "Often", score: 3 },
      { label: "Almost always", score: 4 },
    ],
  },
  {
    id: "q2",
    question: "How well did you sleep recently?",
    options: [
      { label: "Very well", score: 1 },
      { label: "Okay", score: 2 },
      { label: "Poorly", score: 3 },
      { label: "Very poorly", score: 4 },
    ],
  },
];

const FREQUENCY_SCALE = [
  { value: 1, label: "Not at all", description: "Did not experience this today" },
  { value: 2, label: "Rarely", description: "Happened once or very briefly" },
  { value: 3, label: "Sometimes", description: "Happened occasionally during the day" },
  { value: 4, label: "Often", description: "Happened multiple times or for long periods" },
  { value: 5, label: "Almost always", description: "Happened most of the day or continuously" },
];

const SLEEP_SCALE = [
  { value: 1, label: "Very poor", description: "Sleep was very disturbed or insufficient" },
  { value: 2, label: "Poor", description: "Sleep had multiple issues" },
  { value: 3, label: "Fair", description: "Sleep was average" },
  { value: 4, label: "Good", description: "Sleep was mostly restful" },
  { value: 5, label: "Excellent", description: "Sleep felt fully restorative" },
];

const QUESTION_BANK = [
  { id: "q001", category: "mood", question: "I felt emotionally stable throughout most of today.", reverse: false, scaleType: "frequency" },
  { id: "q002", category: "mood", question: "My mood shifted suddenly during the day.", reverse: true, scaleType: "frequency" },
  { id: "q003", category: "mood", question: "I experienced moments of genuine enjoyment today.", reverse: false, scaleType: "frequency" },
  { id: "q004", category: "mood", question: "I felt emotionally flat or numb today.", reverse: true, scaleType: "frequency" },
  { id: "q005", category: "mood", question: "Small things affected my mood more than usual today.", reverse: true, scaleType: "frequency" },
  { id: "q006", category: "mood", question: "I maintained a generally positive outlook today.", reverse: false, scaleType: "frequency" },
  { id: "q007", category: "mood", question: "I felt emotionally overwhelmed today.", reverse: true, scaleType: "frequency" },
  { id: "q008", category: "mood", question: "I had difficulty experiencing positive emotions today.", reverse: true, scaleType: "frequency" },
  { id: "q009", category: "mood", question: "My mood remained steady despite daily challenges today.", reverse: false, scaleType: "frequency" },
  { id: "q010", category: "mood", question: "I felt emotionally drained without a clear reason today.", reverse: true, scaleType: "frequency" },
  { id: "q011", category: "stress", question: "I felt in control of the pressures I faced today.", reverse: false, scaleType: "frequency" },
  { id: "q012", category: "stress", question: "Minor inconveniences caused significant frustration today.", reverse: true, scaleType: "frequency" },
  { id: "q013", category: "stress", question: "I managed stressful situations calmly today.", reverse: false, scaleType: "frequency" },
  { id: "q014", category: "stress", question: "I felt unable to handle the demands placed on me today.", reverse: true, scaleType: "frequency" },
  { id: "q015", category: "stress", question: "I felt tense in my body for most of the day.", reverse: true, scaleType: "frequency" },
  { id: "q016", category: "stress", question: "I remained relaxed even when things went wrong today.", reverse: false, scaleType: "frequency" },
  { id: "q017", category: "stress", question: "I felt mentally overloaded by responsibilities today.", reverse: true, scaleType: "frequency" },
  { id: "q018", category: "stress", question: "I was able to mentally detach from stressful thoughts today.", reverse: false, scaleType: "frequency" },
  { id: "q019", category: "stress", question: "I felt constant pressure throughout the day.", reverse: true, scaleType: "frequency" },
  { id: "q020", category: "stress", question: "I handled unexpected problems effectively today.", reverse: false, scaleType: "frequency" },
  { id: "q021", category: "anxiety", question: "I felt calm and composed today.", reverse: false, scaleType: "frequency" },
  { id: "q022", category: "anxiety", question: "I worried excessively about situations today.", reverse: true, scaleType: "frequency" },
  { id: "q023", category: "anxiety", question: "I felt a sense of inner restlessness today.", reverse: true, scaleType: "frequency" },
  { id: "q024", category: "anxiety", question: "My thoughts raced when I tried to relax today.", reverse: true, scaleType: "frequency" },
  { id: "q025", category: "anxiety", question: "I felt physically tense without a clear reason today.", reverse: true, scaleType: "frequency" },
  { id: "q026", category: "anxiety", question: "I found it easy to quiet my mind today.", reverse: false, scaleType: "frequency" },
  { id: "q027", category: "anxiety", question: "I anticipated negative outcomes during the day.", reverse: true, scaleType: "frequency" },
  { id: "q028", category: "anxiety", question: "I felt uneasy even when nothing specific was wrong.", reverse: true, scaleType: "frequency" },
  { id: "q029", category: "anxiety", question: "I felt mentally at ease during most of today.", reverse: false, scaleType: "frequency" },
  { id: "q030", category: "anxiety", question: "I had difficulty controlling worrying thoughts today.", reverse: true, scaleType: "frequency" },
  { id: "q031", category: "energy", question: "I felt energetic for most of the day.", reverse: false, scaleType: "frequency" },
  { id: "q032", category: "energy", question: "I felt unusually tired despite normal activity today.", reverse: true, scaleType: "frequency" },
  { id: "q033", category: "energy", question: "I had enough physical energy to complete my tasks today.", reverse: false, scaleType: "frequency" },
  { id: "q034", category: "energy", question: "I struggled to maintain energy throughout the day.", reverse: true, scaleType: "frequency" },
  { id: "q035", category: "energy", question: "My energy levels remained stable today.", reverse: false, scaleType: "frequency" },
  { id: "q036", category: "energy", question: "I felt physically exhausted early in the day.", reverse: true, scaleType: "frequency" },
  { id: "q037", category: "energy", question: "I felt motivated to move and stay active today.", reverse: false, scaleType: "frequency" },
  { id: "q038", category: "energy", question: "My body felt heavy or sluggish today.", reverse: true, scaleType: "frequency" },
  { id: "q039", category: "energy", question: "I maintained stamina during my daily activities today.", reverse: false, scaleType: "frequency" },
  { id: "q040", category: "energy", question: "I lacked the energy to start tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q041", category: "motivation", question: "I felt motivated to start new tasks today.", reverse: false, scaleType: "frequency" },
  { id: "q042", category: "motivation", question: "I delayed starting important activities today.", reverse: true, scaleType: "frequency" },
  { id: "q043", category: "motivation", question: "I felt driven to complete what I started today.", reverse: false, scaleType: "frequency" },
  { id: "q044", category: "motivation", question: "I struggled to initiate even simple tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q045", category: "motivation", question: "I followed through on my plans today.", reverse: false, scaleType: "frequency" },
  { id: "q046", category: "motivation", question: "I avoided responsibilities today.", reverse: true, scaleType: "frequency" },
  { id: "q047", category: "motivation", question: "I approached my activities with enthusiasm today.", reverse: false, scaleType: "frequency" },
  { id: "q048", category: "motivation", question: "I needed significant effort to begin tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q049", category: "motivation", question: "I maintained focus until tasks were finished today.", reverse: false, scaleType: "frequency" },
  { id: "q050", category: "motivation", question: "I felt indifferent toward completing tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q051", category: "focus", question: "My thinking felt clear and organized today.", reverse: false, scaleType: "frequency" },
  { id: "q052", category: "focus", question: "I had difficulty concentrating today.", reverse: true, scaleType: "frequency" },
  { id: "q053", category: "focus", question: "I was able to focus on tasks without distraction today.", reverse: false, scaleType: "frequency" },
  { id: "q054", category: "focus", question: "My thoughts felt scattered today.", reverse: true, scaleType: "frequency" },
  { id: "q055", category: "focus", question: "I processed information quickly today.", reverse: false, scaleType: "frequency" },
  { id: "q056", category: "focus", question: "I struggled to stay mentally engaged today.", reverse: true, scaleType: "frequency" },
  { id: "q057", category: "focus", question: "I was able to maintain attention for long periods today.", reverse: false, scaleType: "frequency" },
  { id: "q058", category: "focus", question: "I forgot things more often than usual today.", reverse: true, scaleType: "frequency" },
  { id: "q059", category: "focus", question: "I felt mentally sharp today.", reverse: false, scaleType: "frequency" },
  { id: "q060", category: "focus", question: "I had difficulty completing mentally demanding tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q061", category: "sleep", question: "I woke up feeling refreshed this morning.", reverse: false, scaleType: "sleep" },
  { id: "q062", category: "sleep", question: "I had trouble falling asleep last night.", reverse: true, scaleType: "sleep" },
  { id: "q063", category: "sleep", question: "My sleep felt deep and restorative last night.", reverse: false, scaleType: "sleep" },
  { id: "q064", category: "sleep", question: "I woke up multiple times during the night.", reverse: true, scaleType: "sleep" },
  { id: "q065", category: "sleep", question: "I slept long enough to feel rested today.", reverse: false, scaleType: "sleep" },
  { id: "q066", category: "sleep", question: "My sleep felt restless or disturbed last night.", reverse: true, scaleType: "sleep" },
  { id: "q067", category: "sleep", question: "I woke up earlier than planned and could not return to sleep.", reverse: true, scaleType: "sleep" },
  { id: "q068", category: "sleep", question: "My sleep schedule felt stable recently.", reverse: false, scaleType: "sleep" },
  { id: "q069", category: "sleep", question: "I felt well rested when starting my day today.", reverse: false, scaleType: "sleep" },
  { id: "q070", category: "sleep", question: "My sleep did not feel refreshing.", reverse: true, scaleType: "sleep" },
  { id: "q071", category: "resilience", question: "I recovered quickly after facing difficulties today.", reverse: false, scaleType: "frequency" },
  { id: "q072", category: "resilience", question: "I continued thinking about problems long after they happened.", reverse: true, scaleType: "frequency" },
  { id: "q073", category: "resilience", question: "I was able to emotionally reset after stressful moments today.", reverse: false, scaleType: "frequency" },
  { id: "q074", category: "resilience", question: "I felt stuck in negative thoughts today.", reverse: true, scaleType: "frequency" },
  { id: "q075", category: "resilience", question: "I maintained perspective during challenging situations today.", reverse: false, scaleType: "frequency" },
  { id: "q076", category: "resilience", question: "Negative events affected my mood for a long time today.", reverse: true, scaleType: "frequency" },
  { id: "q077", category: "resilience", question: "I handled criticism or setbacks calmly today.", reverse: false, scaleType: "frequency" },
  { id: "q078", category: "resilience", question: "I replayed stressful events repeatedly in my mind today.", reverse: true, scaleType: "frequency" },
  { id: "q079", category: "resilience", question: "I adapted well to unexpected changes today.", reverse: false, scaleType: "frequency" },
  { id: "q080", category: "resilience", question: "I struggled to emotionally move on from problems today.", reverse: true, scaleType: "frequency" },
  { id: "q081", category: "functioning", question: "I managed my daily responsibilities today.", reverse: false, scaleType: "frequency" },
  { id: "q082", category: "functioning", question: "I struggled to keep up with basic routines today.", reverse: true, scaleType: "frequency" },
  { id: "q083", category: "functioning", question: "I kept up with personal hygiene and self-care today.", reverse: false, scaleType: "frequency" },
  { id: "q084", category: "functioning", question: "I neglected important daily tasks today.", reverse: true, scaleType: "frequency" },
  { id: "q085", category: "functioning", question: "I maintained a steady eating routine today.", reverse: false, scaleType: "frequency" },
  { id: "q086", category: "functioning", question: "I skipped meals or ate irregularly today.", reverse: true, scaleType: "frequency" },
  { id: "q087", category: "functioning", question: "I had at least one meaningful social interaction today.", reverse: false, scaleType: "frequency" },
  { id: "q088", category: "functioning", question: "I felt isolated from others today.", reverse: true, scaleType: "frequency" },
  { id: "q089", category: "functioning", question: "I handled work or study demands effectively today.", reverse: false, scaleType: "frequency" },
  { id: "q090", category: "functioning", question: "I found it hard to complete necessary errands or chores today.", reverse: true, scaleType: "frequency" },
  { id: "q091", category: "wellbeing", question: "Overall, I felt mentally balanced today.", reverse: false, scaleType: "frequency" },
  { id: "q092", category: "wellbeing", question: "I felt emotionally unsettled today.", reverse: true, scaleType: "frequency" },
  { id: "q093", category: "wellbeing", question: "I felt satisfied with how the day went.", reverse: false, scaleType: "frequency" },
  { id: "q094", category: "wellbeing", question: "I felt disappointed with my overall state today.", reverse: true, scaleType: "frequency" },
  { id: "q095", category: "wellbeing", question: "I felt capable of handling tomorrow’s challenges.", reverse: false, scaleType: "frequency" },
  { id: "q096", category: "wellbeing", question: "I felt uncertain about my ability to cope with upcoming tasks.", reverse: true, scaleType: "frequency" },
  { id: "q097", category: "wellbeing", question: "I experienced moments of calm during the day.", reverse: false, scaleType: "frequency" },
  { id: "q098", category: "wellbeing", question: "I felt emotionally strained throughout the day.", reverse: true, scaleType: "frequency" },
  { id: "q099", category: "wellbeing", question: "I felt mentally strong today.", reverse: false, scaleType: "frequency" },
  { id: "q100", category: "wellbeing", question: "I felt vulnerable to stress today.", reverse: true, scaleType: "frequency" },
  { 
    id: "a16", 
    category: "demographics", 
    question: "Which Indian state are you currently residing in?", 
    reverse: false, 
    scaleType: "dropdown",
    options: INDIAN_STATES
  },
];

const QUESTION_LOOKUP = new Map(QUESTION_BANK.map((q) => [q.id, q]));
const CORE_QUESTION_IDS = ["q001", "q011", "q061", "q087", "q033"];
const CATEGORY_LABELS = {
  mood: "Mood",
  stress: "Stress",
  anxiety: "Anxiety",
  energy: "Energy",
  motivation: "Motivation",
  focus: "Cognitive Clarity",
  sleep: "Sleep",
  resilience: "Emotional Resilience",
  functioning: "Daily Functioning",
  wellbeing: "General Wellbeing",
};
const CATEGORY_WEIGHTS = {
  mood: 0.18,
  stress: 0.14,
  anxiety: 0.14,
  energy: 0.1,
  motivation: 0.1,
  focus: 0.1,
  sleep: 0.08,
  resilience: 0.06,
  functioning: 0.05,
  wellbeing: 0.05,
};

function buildScale(scaleType) {
  return scaleType === "sleep" ? SLEEP_SCALE : FREQUENCY_SCALE;
}

function buildAssessmentQuestionPayload(question, order) {
  let inputType = "scale_1_5";
  if (question.scaleType === "sleep") inputType = "scale_sleep_1_5";
  if (question.scaleType === "dropdown") inputType = "dropdown";

  return {
    id: question.id,
    order,
    inputType,
    question: question.question,
    category: question.category,
    scale: question.scaleType === "dropdown" ? null : buildScale(question.scaleType),
    reverse: question.reverse,
    options: question.options || null
  };
}

function pickRandomItems(items, count) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

function selectAssessmentQuestions() {
  const core = CORE_QUESTION_IDS.map((id) => QUESTION_LOOKUP.get(id)).filter(Boolean);
  const coreIds = new Set(core.map((q) => q.id));
  const remainingPool = QUESTION_BANK.filter((q) => !coreIds.has(q.id) && q.scaleType !== "dropdown");

  // Pick 9 random ones to make it 14 + 1 demographic
  const randomCount = Math.max(0, 14 - core.length);
  const random = pickRandomItems(remainingPool, randomCount);

  // Always include a16 at the end
  const stateQ = QUESTION_LOOKUP.get("a16");
  const selected = [...core, ...random, stateQ].filter(Boolean);
  return selected.map((question, idx) => buildAssessmentQuestionPayload(question, idx + 1));
}

function makeToken(value) {
  return Buffer.from(value).toString("base64url");
}

function decodeToken(token) {
  try {
    return Buffer.from(token, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

function generateAccessToken() {
  return `msai_${randomBytes(24).toString("hex")}`;
}

function getUserIdFromAuth(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;

  const token = auth.slice(7).trim();
  if (!token) return null;

  if (token.startsWith("msai_")) {
    return `anon:${token}`;
  }

  // Try JWT decoding
  try {
     const decoded = jwt.verify(token, process.env.JWT_SECRET);
     if (decoded.walletAddress) return `wallet:${decoded.walletAddress.toLowerCase()}`;
  } catch (err) {
     // Not a valid JWT or expired, continue to fallback
  }

  const decoded = decodeToken(token);
  return decoded || token;
}

function getUserIdFromToken(token) {
  if (!token) return null;
  const trimmed = token.toString().trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("msai_")) return `anon:${trimmed}`;
  const decoded = decodeToken(trimmed);
  return decoded || trimmed;
}

function requireUserId(req, res) {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return userId;
}

function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

function toMoneyAmount(tokens) {
  const rate = Number.isFinite(TOKEN_TO_CURRENCY_RATE) && TOKEN_TO_CURRENCY_RATE > 0 ? TOKEN_TO_CURRENCY_RATE : 1;
  return Math.round(tokens * rate * 100) / 100;
}

function buildWalletResponse(wallet) {
  const tokenBalance = Number(wallet?.tokenBalance || 0);
  const totalWithdrawn = Number(wallet?.totalWithdrawn || 0);
  const lastWithdrawalAt = wallet?.lastWithdrawalAt || null;
  return {
    tokenBalance,
    totalWithdrawn,
    lastWithdrawalAt,
    currency: CURRENCY_CODE,
    rate: Number.isFinite(TOKEN_TO_CURRENCY_RATE) && TOKEN_TO_CURRENCY_RATE > 0 ? TOKEN_TO_CURRENCY_RATE : 1,
    cashEquivalent: toMoneyAmount(tokenBalance),
  };
}

function normalizeWalletAddress(address) {
  const trimmed = (address || "").toString().trim();
  if (!trimmed) return null;
  return trimmed.toLowerCase();
}

function buildUsageKey(userId, walletAddress) {
  const normalized = normalizeWalletAddress(walletAddress);
  if (normalized) return `wallet:${normalized}`;
  return `user:${userId}`;
}

async function getOrCreateUsageQuota(userId, walletAddress) {
  const usageKey = buildUsageKey(userId, walletAddress);
  const normalized = normalizeWalletAddress(walletAddress);

  if (isMongoReady()) {
    let usage = await UsageQuota.findOne({ usageKey });
    if (!usage) {
      usage = await UsageQuota.create({
        usageKey,
        userId,
        walletAddress: normalized,
        chatUsed: 0,
        specialistCallsUsed: 0,
      });
    }
    return usage;
  }

  if (!inMemoryUsageQuotas.has(usageKey)) {
    inMemoryUsageQuotas.set(usageKey, {
      usageKey,
      userId,
      walletAddress: normalized,
      chatUsed: 0,
      specialistCallsUsed: 0,
    });
  }

  return inMemoryUsageQuotas.get(usageKey);
}

function buildUsageResponse(usage) {
  const chatUsed = Number(usage?.chatUsed || 0);
  const specialistUsed = Number(usage?.specialistCallsUsed || 0);
  return {
    chat: {
      limit: FREE_CHAT_LIMIT,
      used: chatUsed,
      remaining: Math.max(0, FREE_CHAT_LIMIT - chatUsed),
    },
    specialistCall: {
      limit: FREE_SPECIALIST_CALL_LIMIT,
      used: specialistUsed,
      remaining: Math.max(0, FREE_SPECIALIST_CALL_LIMIT - specialistUsed),
    },
  };
}

async function consumeChatUsage(usage) {
  const next = Number(usage?.chatUsed || 0) + 1;
  if (isMongoReady()) {
    usage.chatUsed = next;
    await usage.save();
    return usage;
  }
  usage.chatUsed = next;
  inMemoryUsageQuotas.set(usage.usageKey, usage);
  return usage;
}

async function consumeSpecialistUsage(usage) {
  const next = Number(usage?.specialistCallsUsed || 0) + 1;
  if (isMongoReady()) {
    usage.specialistCallsUsed = next;
    await usage.save();
    return usage;
  }
  usage.specialistCallsUsed = next;
  inMemoryUsageQuotas.set(usage.usageKey, usage);
  return usage;
}

async function recordTokenTransaction({ userId, type, tokens, cashAmount, location = "General" }) {
  const payload = {
    id: `tx_${Date.now()}`,
    userId,
    type,
    tokens,
    cashAmount,
    location,
    createdAt: new Date().toISOString(),
  };

  if (isMongoReady()) {
    const created = await TokenTransaction.create({
      userId,
      type,
      tokens,
      cashAmount,
      location,
    });
    return {
      id: created._id.toString(),
      userId,
      type,
      tokens,
      cashAmount,
      location: created.location || location,
      createdAt: created.createdAt?.toISOString?.() || payload.createdAt,
    };
  }

  inMemoryTokenTransactions.push(payload);
  return payload;
}

let phonePeTokenCache = {
  token: null,
  expiresAt: 0,
};

function isPhonePeConfigured() {
  return Boolean(PHONEPE_CLIENT_ID && PHONEPE_CLIENT_SECRET && PHONEPE_CLIENT_VERSION);
}

async function getPhonePeAccessToken() {
  if (!isPhonePeConfigured()) {
    throw new Error("PhonePe credentials missing");
  }

  const now = Math.floor(Date.now() / 1000);
  if (phonePeTokenCache.token && phonePeTokenCache.expiresAt - 60 > now) {
    return phonePeTokenCache.token;
  }

  const payload = new URLSearchParams();
  payload.set("client_id", PHONEPE_CLIENT_ID);
  payload.set("client_secret", PHONEPE_CLIENT_SECRET);
  payload.set("client_version", PHONEPE_CLIENT_VERSION);
  payload.set("grant_type", "client_credentials");

  const res = await fetch(PHONEPE_AUTH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: payload.toString(),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Failed to fetch PhonePe auth token");
  }

  const token = data?.access_token || data?.token;
  const expiresAt = Number(data?.expires_at || 0);
  if (!token) {
    throw new Error("PhonePe auth token missing");
  }

  phonePeTokenCache = {
    token,
    expiresAt: Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : now + 300,
  };

  return token;
}

async function createPhonePePaymentOrder({ userId, tokens, amountPaisa, upiId }) {
  const accessToken = await getPhonePeAccessToken();
  const merchantOrderId = `MSAI_${Date.now()}_${randomBytes(4).toString("hex")}`;

  const res = await fetch(PHONEPE_PAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `O-Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      merchantOrderId,
      amount: amountPaisa,
      expireAfter: 900,
      paymentFlow: {
        type: "PG_CHECKOUT",
        redirectUrl: PHONEPE_REDIRECT_URL,
      },
      metaInfo: {
        udf1: userId,
        udf2: upiId || undefined,
      },
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Failed to create PhonePe payment");
  }

  return {
    merchantOrderId,
    phonepeOrderId: data?.orderId || null,
    redirectUrl: data?.redirectUrl || data?.redirectUrl?.url || data?.redirectUrl || null,
    raw: data,
  };
}

async function getPhonePeOrderStatus(merchantOrderId) {
  const accessToken = await getPhonePeAccessToken();
  const res = await fetch(`${PHONEPE_STATUS_URL}/${merchantOrderId}/status`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `O-Bearer ${accessToken}`,
    },
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || "Failed to fetch PhonePe order status");
  }

  return data;
}

async function getOrCreateTopup({ userId, merchantOrderId, tokens, amountPaisa, upiId }) {
  if (isMongoReady()) {
    const existing = await TokenTopup.findOne({ merchantOrderId });
    if (existing) return existing;
    return TokenTopup.create({
      userId,
      merchantOrderId,
      tokens,
      amountPaisa,
      upiId: upiId || null,
      status: "CREATED",
    });
  }

  if (!inMemoryTokenTopups.has(merchantOrderId)) {
    inMemoryTokenTopups.set(merchantOrderId, {
      userId,
      merchantOrderId,
      phonepeOrderId: null,
      tokens,
      amountPaisa,
      upiId: upiId || null,
      status: "CREATED",
      creditedAt: null,
      lastCheckedAt: null,
    });
  }

  return inMemoryTokenTopups.get(merchantOrderId);
}

async function updateTopup(merchantOrderId, updates) {
  if (isMongoReady()) {
    return TokenTopup.findOneAndUpdate({ merchantOrderId }, { $set: updates }, { new: true });
  }

  const existing = inMemoryTokenTopups.get(merchantOrderId);
  if (!existing) return null;
  const next = { ...existing, ...updates };
  inMemoryTokenTopups.set(merchantOrderId, next);
  return next;
}

async function creditWalletForTopup(topup) {
  if (!topup || topup.creditedAt) return topup;
  const wallet = await getOrCreateWallet(topup.userId);
  const nextBalance = Number(wallet.tokenBalance || 0) + Number(topup.tokens || 0);

  if (isMongoReady()) {
    wallet.tokenBalance = nextBalance;
    await wallet.save();
  } else {
    wallet.tokenBalance = nextBalance;
    inMemoryTokenWallets.set(topup.userId, wallet);
  }

  await recordTokenTransaction({
    userId: topup.userId,
    type: "add",
    tokens: Number(topup.tokens || 0),
    cashAmount: Math.round((topup.amountPaisa / 100) * 100) / 100,
    location: "Wallet Topup",
  });

  return updateTopup(topup.merchantOrderId, { creditedAt: new Date(), status: "COMPLETED" });
}

async function getOrCreateWallet(userId) {
  // If userId is wallet-based, check User model first
  if (userId.startsWith("wallet:")) {
    const addr = userId.slice("wallet:".length).toLowerCase();
    const user = await User.findOne({ walletAddress: addr });
    if (user) {
        return { userId, tokenBalance: user.tokens || 0 };
    }
  }

  if (isMongoReady()) {
    let wallet = await TokenWallet.findOne({ userId });
    if (!wallet) {
      wallet = await TokenWallet.create({
        userId,
        tokenBalance: FREE_START_TOKENS,
        initialCreditApplied: true,
      });
    }
    if (!wallet.initialCreditApplied && Number(wallet.tokenBalance || 0) === 0 && FREE_START_TOKENS > 0) {
      wallet.tokenBalance = FREE_START_TOKENS;
      wallet.initialCreditApplied = true;
      await wallet.save();
    }
    return wallet;
  }

  if (!inMemoryTokenWallets.has(userId)) {
    inMemoryTokenWallets.set(userId, {
      userId,
      tokenBalance: FREE_START_TOKENS,
      totalWithdrawn: 0,
      lastWithdrawalAt: null,
      initialCreditApplied: true,
    });
  }

  return inMemoryTokenWallets.get(userId);
}

function extractFirstNumber(text) {
  const match = (text || "").toString().match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function slugify(value) {
  return (value || "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

async function ensureIndianStates() {
  if (isMongoReady()) {
    const count = await IndianState.countDocuments();
    if (count > 0) return;
    const docs = INDIAN_STATES.map((name) => ({ name, slug: slugify(name) }));
    await IndianState.insertMany(docs);
    return;
  }

  if (inMemoryIndianStates.length > 0) return;
  INDIAN_STATES.forEach((name) => {
    inMemoryIndianStates.push({ name, slug: slugify(name) });
  });
}

async function getCampusMembership(userId) {
  if (isMongoReady()) {
    const row = await CampusMember.findOne({ userId }).lean();
    return row || null;
  }

  return inMemoryCampusMembers.get(userId) || null;
}

function getWeekStart(date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatWeekLabel(date) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function formatDayLabel(date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);
}

function formatWeekRangeLabel(weekStart) {
  const start = weekStart instanceof Date ? new Date(weekStart) : new Date(weekStart);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return `${formatWeekLabel(start)} - ${formatWeekLabel(end)}`;
}

function extractKeywords(text) {
  return (text || "")
    .toString()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
}

function summarizeThemes(answers = []) {
  const counts = new Map();
  answers.forEach((a) => {
    extractKeywords(a?.answer || "").forEach((word) => {
      counts.set(word, (counts.get(word) || 0) + 1);
    });
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);
}

function safeParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}


async function buildAiMarketQuestions(report, previousQuestions = []) {
  const apiKey = process.env.GROQ_API_KEY || "";
  if (!apiKey) return { items: null, error: { message: "GROQ_API_KEY missing" } };
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

  const answers = Array.isArray(report?.answers) ? report.answers : [];
  const askedQuestions = answers
    .map((a) => {
      const meta = QUESTION_LOOKUP.get(a?.questionId);
      if (!meta) return null;
      const raw = extractFirstNumber(a?.answer || "");
      const score = Number.isFinite(raw) ? Math.max(1, Math.min(5, raw)) : "N/A";
      return `- (${meta.category}) ${meta.question} | Answer: ${score}/5`;
    })
    .filter(Boolean)
    .join("\n");
  const themes = summarizeThemes(answers);
  const scoreBreakdown = report?.scoreBreakdown || {};
  const categoryScores = scoreBreakdown?.categoryScores || {};
  const displayScores = Object.fromEntries(
    Object.entries(categoryScores).map(([key, value]) => [key, scale01ToFive(Number(value))])
  );
  const seed = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const avoidList = (previousQuestions || []).slice(0, 12).map((q) => `- ${q}`).join("\n");

  const prompt = [
    "Generate up to 7 personalized wellness prediction market questions based on the user's mental health signals.",
    "Rules:",
    "- Each question must be concrete, time-bound (7-21 days), and answerable as 'yes' or 'no'.",
    "- Use numeric scores and detected themes for personalization.",
    "- GROUND your predictions on the 100-item questionnaire bank provided below.",
    "- Phrase questions like: 'Will my sleep quality improve significantly in 7 days?' or 'Will I maintain stable focus for next 14 days?'",
    "- Include items about sleep, stress, motivation, or social connection.",
    "- Avoid diagnosis language or clinical claims.",
    "- Return ONLY JSON: {\"questions\":[{\"question\":\"...\",\"description\":\"...\"}]}",
    "",
    "100-Question Bank (Reference categories):",
    "Mood (q001-010), Stress (q011-020), Anxiety (q021-030), Energy (q031-040), Motivation (q041-050), Focus (q051-060), Sleep (q061-070), Resilience (q071-080), Functioning (q081-090), Wellbeing (q091-100).",
    "",
    `Variation seed: ${seed}`,
    "",
    "Prior questions to avoid:",
    avoidList || "- (none)",
    "",
    "Report summary:",
    `Risk level: ${report?.riskLevel}`,
    `Risk score: ${report?.riskScore}`,
    `Category scores (1-5): ${JSON.stringify(displayScores)}`,
    `Daily score: ${scoreBreakdown?.dailyScore ?? "N/A"}`,
    `Consistency score: ${scoreBreakdown?.consistencyScore ?? "N/A"}`,
    `Weak point: ${report?.weakPoint?.label || "N/A"}`,
    `Improvement question: ${report?.improvementQuestion || "N/A"}`,
    `Themes: ${themes.join(", ")}`,
    `User summary: ${report?.summary || report?.simpleSummary || ""}`,
    "",
    "Questions answered today (15):",
    askedQuestions || "- (none)",
  ].join("\n");

  try {
    const controller = new AbortController();
    const tId = setTimeout(() => controller.abort(), 6000);
    let res;
    try {
      res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: 800,
        }),
        signal: controller.signal,
      });
      clearTimeout(tId);
    } catch (e) {
      clearTimeout(tId);
      throw e;
    }
    
    let rawData = await res.json();
    let resObj = { ok: res.ok, data: rawData };

    // RETRY LOGIC: If custom model fails, try standard Llama 3
    if (!res.ok && model !== "llama-3.3-70b-versatile") {
      console.log("[Groq] Custom model failed. Retrying with fallback...");
      const retryController = new AbortController();
      const retryTId = setTimeout(() => retryController.abort(), 6000);
      try {
        const retry = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.9,
            max_tokens: 800,
          }),
          signal: retryController.signal,
        });
        clearTimeout(retryTId);
        const retryData = await retry.json();
        resObj = { ok: retry.ok, data: retryData };
      } catch (err) {
        clearTimeout(retryTId);
        console.error("[Groq] Retry fetch hung or failed:", err.message);
      }
    }

    const fallbackQuestions = [
      { question: "Will I find a moment of genuine peace tomorrow?", description: "Daily goal for emotional equilibrium." },
      { question: "Will I manage at least one deep focus block tomorrow?", description: "Concentrated effort on personal goals." },
      { question: "Will my sleep feel restorative tomorrow night?", description: "Focusing on overnight recovery." },
      { question: "Will I connect with a supportive friend this week?", description: "Strengthening resilience via social connection." },
      { question: "Will I handle daily stress with more ease tomorrow?", description: "Mindful awareness of pressure." },
      { question: "Will I maintain a positive outlook throughout the day?", description: "Emotional stability monitoring." },
      { question: "Will I approach my tasks with enthusiasm tomorrow?", description: "Daily motivation tracking." }
    ];

    if (!resObj.ok) {
      console.error("[Groq Market Gen] API Error:", resObj.data?.error || resObj.data);
      return {
        items: fallbackQuestions.map((q, idx) => ({
          id: `fallback_${idx}_${Date.now()}`,
          question: q.question,
          description: q.description,
          status: "open"
        })),
        error: null
      };
    }

    const text = resObj.data?.choices?.[0]?.message?.content || "";
    const parsed = safeParseJson(text);
    const rawItems = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.questions) ? parsed.questions : []);

    // Ensure we have exactly 7 questions by padding with fallbacks if AI returned too few
    const finalItemsRaw = rawItems.length >= 7 ? rawItems.slice(0, 7) : [...rawItems, ...fallbackQuestions.slice(0, 7 - rawItems.length)];

    return {
      items: finalItemsRaw.map((q, idx) => ({
        id: `ai_${report?._id || "report"}_${Date.now()}_${idx}`,
        question: q.question || "Will I achieve my wellness goals today?",
        description: q.description || "Personalized prediction grounded in your questionnaire data.",
        status: "open",
      })),
      error: null,
    };
  } catch (err) {
    console.error("[Groq Market Gen] Exception:", err.message);
    const fallbackQuestions = [
      { question: "Will I find a moment of peace tomorrow?", description: "Daily goal for emotional equilibrium." },
      { question: "Will I manage one productive focus block tomorrow?", description: "Concentrating on your goals." }
    ];
    return { 
      items: fallbackQuestions.map((q, idx) => ({
        id: `err_fallback_${idx}`,
        question: q.question,
        description: q.description,
        status: "open"
      })), 
      error: null 
    };
  }
}

async function buildNextUnlockedMarketItem(report, existingItems = []) {
  const previousQuestions = (existingItems || []).map((item) => item?.question).filter(Boolean);
  const { items: aiItems } = await buildAiMarketQuestions(report, previousQuestions);
  
  // Try to find an AI item that is truly new by text
  const newAiItem = (aiItems || []).find(it => !previousQuestions.includes(it.question));
  if (newAiItem) return newAiItem;

  // Fallback to static bank with variety
  const staticItems = buildPredictionMarkets(report);
  const fallback = staticItems.find((item) => item?.question && !previousQuestions.includes(item.question));

  if (fallback) {
    return {
      ...fallback,
      id: `static_${Date.now()}_${fallback.id}`,
      status: "open",
    };
  }

  // Absolute fallback: Generate a generic but high-quality question
  return {
    id: `unlocked_fallback_${Date.now()}`,
    question: "Will I find a significant moment of productivity or peace tomorrow?",
    description: "Personalized unlock to keep your momentum going while new reports are processed.",
    status: "open"
  };
}

function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return null;
  return Math.max(min, Math.min(max, value));
}

function getCategoryScore(report, category) {
  const rawScore = report?.scoreBreakdown?.categoryScores?.[category];
  if (Number.isFinite(rawScore)) return clampNumber(Number(rawScore), 0, 1);
  return null;
}

function scale01ToFive(value) {
  if (!Number.isFinite(value)) return null;
  const scaled = value * 4 + 1;
  return Math.round(scaled * 10) / 10;
}

function hashString(input) {
  const value = (input || "").toString();
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

const THEME_KEYWORDS = [
  { theme: "sleep", words: ["sleep", "insomnia", "night", "restless", "dream"] },
  { theme: "work", words: ["work", "job", "deadline", "office", "boss", "meeting"] },
  { theme: "family", words: ["family", "parent", "kids", "child", "home"] },
  { theme: "relationships", words: ["relationship", "partner", "spouse", "boyfriend", "girlfriend"] },
  { theme: "exercise", words: ["exercise", "workout", "gym", "run", "walk"] },
  { theme: "anxiety", words: ["anxious", "anxiety", "panic", "overwhelm"] },
  { theme: "focus", words: ["focus", "concentrat", "distract", "attention"] },
  { theme: "social", words: ["friend", "social", "lonely", "support"] },
  { theme: "appetite", words: ["appetite", "eat", "eating", "food"] },
];

function pickTheme(answers, seed) {
  const joined = (answers || [])
    .map((a) => (a?.answer || "").toString().toLowerCase())
    .join(" ");
  const matches = THEME_KEYWORDS.filter((t) => t.words.some((w) => joined.includes(w)));
  if (!matches.length) return null;
  const idx = hashString(seed) % matches.length;
  return matches[idx].theme;
}

function buildPredictionMarkets(report) {
  const reportId = report?._id?.toString?.() || report?._id || `r_${Date.now()}`;
  const mood = scale01ToFive(getCategoryScore(report, "mood"));
  const stress = scale01ToFive(getCategoryScore(report, "stress"));
  const energy = scale01ToFive(getCategoryScore(report, "energy"));
  const sleep = scale01ToFive(getCategoryScore(report, "sleep"));
  const motivation = scale01ToFive(getCategoryScore(report, "motivation"));
  const wellbeing = scale01ToFive(getCategoryScore(report, "wellbeing"));

  const items = [];

  if (typeof mood === "number") {
    const target = clampNumber(mood + 0.5, 1, 5);
    items.push({
      id: `mood_${reportId}`,
      question: `Will my mood score rise from ${mood}/5 to at least ${target}/5 in the next 14 days?`,
      description: "Based on your most recent mood check-in.",
      status: "open",
    });
  }

  if (typeof stress === "number") {
    const target = clampNumber(stress + 0.5, 1, 5);
    items.push({
      id: `stress_${reportId}`,
      question: `Will my stress regulation score rise from ${stress}/5 to at least ${target}/5 within two weeks?`,
      description: "Focused on building steadier stress response.",
      status: "open",
    });
  }

  if (typeof sleep === "number") {
    const target = clampNumber(sleep + 0.5, 1, 5);
    items.push({
      id: `sleep_${reportId}`,
      question: `Will my sleep quality score improve from ${sleep}/5 to at least ${target}/5 over the next 14 days?`,
      description: "Tracking restorative sleep progress.",
      status: "open",
    });
  }

  if (typeof motivation === "number") {
    const target = clampNumber(motivation + 0.5, 1, 5);
    items.push({
      id: `motivation_${reportId}`,
      question: `Will my motivation score rise from ${motivation}/5 to at least ${target}/5 within two weeks?`,
      description: "Tracking task follow-through and initiative.",
      status: "open",
    });
  }

  if (typeof wellbeing === "number") {
    const target = clampNumber(wellbeing + 0.5, 1, 5);
    items.push({
      id: `wellbeing_${reportId}`,
      question: `Will my overall wellbeing score rise from ${wellbeing}/5 to at least ${target}/5 in the next 14 days?`,
      description: "Tracking overall stability and balance.",
      status: "open",
    });
  }

  const answers = Array.isArray(report?.answers) ? report.answers : [];
  const theme = pickTheme(answers, `${report?.userId || "user"}:${reportId}`);

  if (theme === "exercise") {
    items.push({
      id: `exercise_${reportId}`,
      question: "Will I complete at least 3 sessions of physical activity next week?",
      description: "Aligned with your recent wellness themes.",
      status: "open",
    });
  } else if (theme === "work") {
    items.push({
      id: `work_${reportId}`,
      question: "Will I end next week feeling more in control of work demands than I do today?",
      description: "Based on recent work-related stress signals.",
      status: "open",
    });
  } else if (theme === "family") {
    items.push({
      id: `family_${reportId}`,
      question: "Will I have at least one meaningful family check-in over the next 7 days?",
      description: "Staying connected can reduce stress load.",
      status: "open",
    });
  } else if (theme === "relationships") {
    items.push({
      id: `relationship_${reportId}`,
      question: "Will I make progress on one important relationship conversation this week?",
      description: "Built from your relationship-related notes.",
      status: "open",
    });
  } else if (theme === "anxiety") {
    items.push({
      id: `anxiety_${reportId}`,
      question: "Will I have fewer high-anxiety moments next week than I experienced this week?",
      description: "Focused on calming the nervous system.",
      status: "open",
    });
  } else if (theme === "focus") {
    items.push({
      id: `focus_${reportId}`,
      question: "Will I complete at least three focused work blocks (30+ minutes) next week?",
      description: "Aiming to rebuild concentration capacity.",
      status: "open",
    });
  } else if (theme === "social") {
    items.push({
      id: `social_${reportId}`,
      question: "Will I reach out to a supportive person at least twice next week?",
      description: "Social connection strengthens resilience.",
      status: "open",
    });
  } else if (theme === "appetite") {
    items.push({
      id: `appetite_${reportId}`,
      question: "Will I keep a steady eating routine on at least 5 days next week?",
      description: "Stabilizing appetite supports energy.",
      status: "open",
    });
  }

  if (items.length === 0) {
    items.push({
      id: `baseline_${reportId}`,
      question: "Will I feel more emotionally steady two weeks from now?",
      description: "A baseline prediction while more data is gathered.",
      status: "open",
    });
  }

  return items.slice(0, 5);
}

function buildKeyPoints(answers = []) {
  const normalizedAnswers = answers.map((a) => ({
    questionId: a?.questionId,
    answer: (a?.answer || "").toString().trim(),
  }));

  return normalizedAnswers.map((answer) => {
    const question = QUESTION_LOOKUP.get(answer.questionId);
    return {
      questionId: answer.questionId,
      question: question?.question || "Unknown question",
      answer: answer.answer || "No answer provided",
    };
  });
}

function computeWeakPoint(categoryScores = {}) {
  let best = null;
  Object.entries(CATEGORY_LABELS).forEach(([key, label]) => {
    const score = categoryScores[key];
    if (!Number.isFinite(score)) return;
    const weakness = 1 - score;
    if (!best || weakness > best.weakness) {
      best = {
        key,
        label,
        score: Math.round(weakness * 100),
        weakness,
      };
    }
  });
  if (!best) return null;
  return { key: best.key, label: best.label, score: best.score };
}

function buildImprovementQuestion(weakPoint) {
  if (!weakPoint) {
    return "What is one small habit you can do next week to support your well-being?";
  }

  switch (weakPoint.key) {
    case "stress":
      return "What is one small change you can make next week to lower your stress?";
    case "anxiety":
      return "What is one calming practice you can repeat next week to ease anxiety?";
    case "sleep":
      return "What is one thing you can do next week to improve your sleep?";
    case "energy":
      return "What is one simple step you can take next week to boost your energy?";
    case "motivation":
      return "What is one small action you can take to build momentum next week?";
    case "focus":
      return "What is one focus habit you can try next week to reduce distraction?";
    case "resilience":
      return "What is one way you can bounce back faster after a tough moment next week?";
    case "functioning":
      return "What is one daily routine you can stabilize next week?";
    case "wellbeing":
      return "What is one small change you can make to improve overall wellbeing next week?";
    case "mood":
      return "What is one activity you can do next week to lift your mood?";
    default:
      return "What is one small habit you can do next week to support your well-being?";
  }
}

const CONSISTENCY_PAIRS = [
  { a: "q021", b: "q022" }, // calm vs excessive worry
  { a: "q041", b: "q044" }, // motivated vs unable to start
  { a: "q053", b: "q054" }, // focused vs scattered
  { a: "q061", b: "q036" }, // refreshed vs exhausted early
  { a: "q069", b: "q038" }, // well rested vs sluggish
];

function computeConsistencyScore(valuesById) {
  let total = 0;
  let count = 0;
  CONSISTENCY_PAIRS.forEach((pair) => {
    if (!valuesById.has(pair.a) || !valuesById.has(pair.b)) return;
    const diff = Math.abs(valuesById.get(pair.a) - valuesById.get(pair.b));
    const score = diff < 0.25 ? 1 : diff < 0.5 ? 0.5 : 0;
    total += score;
    count += 1;
  });
  if (!count) return 1;
  return total / count;
}

function buildAssessmentReport(answers = []) {
  const normalizedAnswers = answers.map((a) => ({
    questionId: a?.questionId,
    answer: (a?.answer || "").toString(),
    answerLower: (a?.answer || "").toString().toLowerCase(),
  }));

  const valuesById = new Map();
  const categoryValues = new Map();

  normalizedAnswers.forEach((answer) => {
    const meta = QUESTION_LOOKUP.get(answer.questionId);
    if (!meta) return;
    const raw = extractFirstNumber(answer.answer || "");
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(1, Math.min(5, raw));
    const normalized = (clamped - 1) / 4;
    const value = meta.reverse ? 1 - normalized : normalized;
    valuesById.set(meta.id, value);
    if (!categoryValues.has(meta.category)) categoryValues.set(meta.category, []);
    categoryValues.get(meta.category).push(value);
  });

  const categoryScores = {};
  Object.keys(CATEGORY_WEIGHTS).forEach((category) => {
    const values = categoryValues.get(category) || [];
    categoryScores[category] = values.length
      ? values.reduce((sum, v) => sum + v, 0) / values.length
      : 0.5;
  });

  const dailyScore = Object.entries(CATEGORY_WEIGHTS).reduce(
    (sum, [category, weight]) => sum + (categoryScores[category] || 0.5) * weight,
    0
  );

  const consistencyScore = computeConsistencyScore(valuesById);
  const adjustedDailyScore = dailyScore * consistencyScore;
  const riskScore = Math.max(0, Math.min(100, Math.round((1 - adjustedDailyScore) * 100)));

  let riskLevel = "low";
  if (riskScore >= 75) riskLevel = "high";
  else if (riskScore >= 45) riskLevel = "moderate";

  const summary =
    riskLevel === "high"
      ? "The responses indicate high emotional distress with significant stress burden and reduced coping resilience."
      : riskLevel === "moderate"
        ? "The responses indicate moderate distress with identifiable stress patterns and actionable support needs."
        : "The responses indicate relatively stable emotional functioning with scope for preventive self-care support.";

  const recommendations =
    riskLevel === "high"
      ? [
        "Prioritize urgent clinician review and proactive outreach.",
        "Offer same-day counseling connection and safety check.",
        "Create a short-term stabilization plan (sleep, hydration, support contact, daily check-ins).",
      ]
      : riskLevel === "moderate"
        ? [
          "Schedule a mental health consultation within 3-5 days.",
          "Track triggers, mood, sleep, and energy daily for 2 weeks.",
          "Strengthen coping plan with one supportive contact and one calming practice per day.",
        ]
        : [
          "Continue weekly self check-ins and maintain consistent routines.",
          "Protect sleep and activity habits to sustain current stability.",
          "Use reflective journaling and stress prevention micro-practices.",
        ];

  const scoreBreakdown = {
    categoryScores,
    dailyScore,
    consistencyScore,
    adjustedDailyScore,
  };

  const keyPoints = buildKeyPoints(answers);
  const weakPoint = computeWeakPoint(categoryScores);
  const improvementQuestion = buildImprovementQuestion(weakPoint);
  const simpleSummary = weakPoint
    ? `Main focus area this week: ${weakPoint.label}.`
    : "Main focus area this week is still being established.";

  return {
    riskScore,
    riskLevel,
    summary: simpleSummary,
    recommendations,
    scoreBreakdown,
    keyPoints,
    weakPoint,
    improvementQuestion,
    simpleSummary,
  };
}

function computePredictionMetrics(currentScoreBreakdown, previousReports = []) {
  const now = new Date();
  const windowEnd = new Date(now);
  const windowStart = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const minReports = Math.ceil(14 * 0.7);

  const history = (previousReports || [])
    .map((report) => {
      const createdAt = new Date(report?.createdAt || report?.updatedAt || now);
      const adjustedDailyScore = Number(report?.scoreBreakdown?.adjustedDailyScore);
      const consistencyScore = Number(report?.scoreBreakdown?.consistencyScore);
      return {
        createdAt,
        adjustedDailyScore: Number.isFinite(adjustedDailyScore) ? adjustedDailyScore : null,
        consistencyScore: Number.isFinite(consistencyScore) ? consistencyScore : null,
      };
    })
    .filter((item) => item.adjustedDailyScore !== null)
    .concat({
      createdAt: now,
      adjustedDailyScore: Number(currentScoreBreakdown?.adjustedDailyScore ?? 0),
      consistencyScore: Number(currentScoreBreakdown?.consistencyScore ?? 1),
    })
    .filter((item) => item.createdAt >= windowStart && item.createdAt <= windowEnd)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const adjustedScores = history.map((item) => item.adjustedDailyScore);
  const consistencyScores = history.map((item) => (Number.isFinite(item.consistencyScore) ? item.consistencyScore : 1));

  const baselineScore =
    adjustedScores.length >= 2
      ? (adjustedScores[0] + adjustedScores[1]) / 2
      : adjustedScores.length === 1
        ? adjustedScores[0]
        : Number(currentScoreBreakdown?.adjustedDailyScore ?? 0);

  const firstWindow = adjustedScores.slice(0, Math.min(3, adjustedScores.length));
  const lastWindow = adjustedScores.slice(Math.max(0, adjustedScores.length - 3));
  const avgFirst =
    firstWindow.length > 0 ? firstWindow.reduce((sum, v) => sum + v, 0) / firstWindow.length : baselineScore;
  const avgLast =
    lastWindow.length > 0 ? lastWindow.reduce((sum, v) => sum + v, 0) / lastWindow.length : baselineScore;

  const trend = avgLast - avgFirst;

  let stabilityPenalty = 0;
  for (let i = 1; i < adjustedScores.length; i += 1) {
    const delta = Math.abs(adjustedScores[i] - adjustedScores[i - 1]);
    if (delta > 0.3) stabilityPenalty += 0.05;
  }
  stabilityPenalty = Math.min(0.25, stabilityPenalty);

  const trendAdjusted = trend - stabilityPenalty;
  const averageConsistency =
    consistencyScores.length > 0
      ? consistencyScores.reduce((sum, v) => sum + v, 0) / consistencyScores.length
      : 1;

  const improvementScore = trendAdjusted * averageConsistency;
  const predictionStatus = adjustedScores.length >= minReports ? "valid" : "invalid";
  const predictionOutcome = improvementScore >= 0.07 ? "correct" : "incorrect";

  return {
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    reportsInWindow: adjustedScores.length,
    baselineScore,
    avgFirst,
    avgLast,
    trend,
    stabilityPenalty,
    trendAdjusted,
    averageConsistency,
    improvementScore,
    predictionStatus,
    predictionOutcome,
  };
}

function toDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().slice(0, 10);
}

async function upsertDailyReport(userId, dateKey, adjustedDailyScore, consistencyScore) {
  if (isMongoReady()) {
    return DailyReport.findOneAndUpdate(
      { userId, date: dateKey },
      { $set: { adjustedDailyScore, consistencyScore } },
      { upsert: true, new: true }
    ).lean();
  }

  const idx = inMemoryDailyReports.findIndex((r) => r.userId === userId && r.date === dateKey);
  const payload = { userId, date: dateKey, adjustedDailyScore, consistencyScore };
  if (idx >= 0) {
    inMemoryDailyReports[idx] = { ...inMemoryDailyReports[idx], ...payload };
    return inMemoryDailyReports[idx];
  }
  inMemoryDailyReports.push(payload);
  return payload;
}

async function listDailyReports(userId) {
  if (isMongoReady()) {
    return DailyReport.find({ userId }).sort({ date: 1 }).lean();
  }
  return [...inMemoryDailyReports]
    .filter((r) => r.userId === userId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

async function getOrCreatePrediction(userId, startDate) {
  if (isMongoReady()) {
    let prediction = await Prediction.findOne({ userId }).lean();
    if (!prediction) {
      const start = startDate instanceof Date ? startDate : new Date(startDate || Date.now());
      const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);
      prediction = await Prediction.create({
        userId,
        startDate: start,
        endDate: end,
        baselineScore: null,
        probability: 50,
      });
      return prediction.toObject ? prediction.toObject() : prediction;
    }
    return prediction;
  }

  if (!inMemoryPredictions.has(userId)) {
    const start = startDate instanceof Date ? startDate : new Date(startDate || Date.now());
    const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);
    inMemoryPredictions.set(userId, {
      userId,
      startDate: start,
      endDate: end,
      baselineScore: null,
      probability: 50,
    });
  }
  return inMemoryPredictions.get(userId);
}

function clampNumberRange(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
function computeProbabilitySnapshot(prediction, dailyReports) {
  const sorted = [...dailyReports].sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date();
  
  // FAILSAFE (Step 10): Fewer than 2 reports -> 50%
  if (sorted.length < 2) {
    // Initial probability = based on current score (scaled to 100%)
    const score = sorted.length > 0 ? sorted[0].adjustedDailyScore : 0.5;
    return {
      probability: Math.round(score * 100),
      trend: 0,
      improvementScore: 0,
      daysRemaining: prediction?.endDate ? Math.max(0, Math.ceil((new Date(prediction.endDate) - now) / 86400000)) : 14,
      baselineScore: score,
      status: "early"
    };
  }

  // STEP 1: CALCULATE DAILY TREND

  const currentScore = sorted.length === 2 ? sorted[1].adjustedDailyScore : (sorted.slice(-3).reduce((s, r) => s + r.adjustedDailyScore, 0) / Math.min(3, sorted.length));
  
  // baseline_score = average of first 2
  const first2 = sorted.slice(0, 2);
  const baselineScore = first2.reduce((s, r) => s + r.adjustedDailyScore, 0) / first2.length;
  
  const trend = currentScore - baselineScore;

  // STEP 2: ESTIMATE EXPECTED FINAL TREND (Linear Projection)
  const startDate = new Date(prediction.startDate);
  const endDate = new Date(prediction.endDate);
  const daysTotal = Math.max(1, (endDate - startDate) / 86400000);
  const daysElapsed = Math.max(1, (now - startDate) / 86400000);
  const progressRatio = Math.max(0.1, Math.min(1, daysElapsed / daysTotal));
  
  const expectedFinalTrend = trend / progressRatio;

  // STEP 3: APPLY CONSISTENCY ADJUSTMENT
  const avgConsistency = sorted.reduce((s, r) => s + (r.consistencyScore || 1), 0) / sorted.length;
  const adjustedExpectedTrend = expectedFinalTrend * avgConsistency;

  // STEP 4: CONVERT TREND INTO PROBABILITY (Logistic Scaling)
  const threshold = 0.07;
  const k = 25;
  const probability = 1 / (1 + Math.exp(-k * (adjustedExpectedTrend - threshold)));
  const probabilityPercent = Math.max(0, Math.min(100, probability * 100));

  return {
    probability: Math.round(probabilityPercent),
    trend: Number(trend.toFixed(4)),
    expectedFinalTrend: Number(expectedFinalTrend.toFixed(4)),
    daysRemaining: Math.max(0, Math.ceil((endDate - now) / 86400000)),
    baselineScore,
    status: "valid"
  };
}

async function updatePredictionProbability(userId, reportDate) {
  // SYNC: Ensure DailyReports exist for all historical AssessmentReports (Non-blocking)
  if (isMongoReady()) {
    Promise.resolve().then(async () => {
      try {
        const allReports = await AssessmentReport.find({ userId }).sort({ createdAt: 1 }).limit(10).lean();
        const dailyAcc = [];
        const historyOps = [];

        for (const r of allReports) {
          const dKey = toDateKey(r.createdAt || new Date());
          const adjScore = Number(r?.scoreBreakdown?.adjustedDailyScore ?? (100 - (r.riskScore || 0)) / 100);
          const conScore = Number(r?.scoreBreakdown?.consistencyScore ?? 1);
          await upsertDailyReport(userId, dKey, adjScore, conScore);
          dailyAcc.push({ date: dKey, adjustedDailyScore: adjScore, consistencyScore: conScore });
          const snap = computeProbabilitySnapshot(null, dailyAcc);
          historyOps.push({
            updateOne: {
              filter: { userId, date: dKey },
              update: { $set: { probability: snap.probability } },
              upsert: true
            }
          });
        }
        if (historyOps.length > 0) await PredictionHistory.bulkWrite(historyOps);
      } catch (err) {
        console.error("Async Sync Error:", err.message);
      }
    });
  }

  // RECOMPUTE CURRENT for instant response
  const dailyReports = await listDailyReports(userId);
  const prediction = await getOrCreatePrediction(userId, reportDate);
  const snapshot = computeProbabilitySnapshot(prediction, dailyReports);

  if (isMongoReady()) {
    await Prediction.findOneAndUpdate(
      { userId },
      { $set: { baselineScore: snapshot.baselineScore, probability: snapshot.probability } },
      { upsert: true }
    );
    const dKey = toDateKey(reportDate || new Date());
    await PredictionHistory.findOneAndUpdate(
      { userId, date: dKey },
      { $set: { probability: snapshot.probability } },
      { upsert: true }
    );
  } else {
    const existing = inMemoryPredictions.get(userId) || {};
    inMemoryPredictions.set(userId, {
      ...existing,
      userId,
      startDate: existing.startDate || prediction.startDate,
      endDate: existing.endDate || prediction.endDate,
      baselineScore: snapshot.baselineScore,
      probability: snapshot.probability,
    });

    const dateKey = toDateKey(reportDate || new Date());
    const idx = inMemoryPredictionHistory.findIndex((h) => h.userId === userId && h.date === dateKey);
    const historyRow = { userId, date: dateKey, probability: snapshot.probability };
    if (idx >= 0) inMemoryPredictionHistory[idx] = historyRow;
    else inMemoryPredictionHistory.push(historyRow);
  }

  return snapshot;
}

app.post("/api/auth/anonymous-signup", async (req, res) => {
  const { anonymousId } = req.body || {};

  if (!anonymousId || typeof anonymousId !== "string") {
    return res.status(400).json({ message: "anonymousId is required" });
  }

  try {
    if (isMongoReady()) {
      const existing = await AnonymousUser.findOne({ anonymousId }).lean();
      if (existing?.accessToken) {
        return res.json({ token: existing.accessToken });
      }

      const accessToken = generateAccessToken();
      await AnonymousUser.create({ anonymousId, accessToken });
      return res.status(201).json({ token: accessToken });
    }

    if (inMemoryAnonymousUsers.has(anonymousId)) {
      return res.json({ token: inMemoryAnonymousUsers.get(anonymousId) });
    }

    const accessToken = generateAccessToken();
    inMemoryAnonymousUsers.set(anonymousId, accessToken);
    return res.status(201).json({ token: accessToken });
  } catch (err) {
    return res.status(500).json({ message: "Anonymous signup failed", error: err.message });
  }
});

app.post("/api/auth/register", (_req, res) => {
  return res.status(410).json({ message: "Email signup disabled. Use /api/auth/anonymous-signup" });
});

app.post("/api/auth/login", (_req, res) => {
  return res.status(410).json({ message: "Login disabled. Use signup token flow." });
});

app.get("/api/auth/me", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  return res.json({ user: { id: userId } });
});

app.get("/api/usage", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const walletAddress = req.headers["x-wallet-address"];
  try {
    const usage = await getOrCreateUsageQuota(userId, walletAddress);
    return res.json(buildUsageResponse(usage));
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch usage limits", error: err.message });
  }
});

app.post("/api/usage/chat", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const walletAddress = req.headers["x-wallet-address"];
  try {
    const usage = await getOrCreateUsageQuota(userId, walletAddress);
    const response = buildUsageResponse(usage);
    if (response.chat.remaining <= 0) {
      return res.status(402).json({ message: "Free chat limit reached", code: "CHAT_LIMIT_REACHED" });
    }
    const updated = await consumeChatUsage(usage);
    return res.json(buildUsageResponse(updated));
  } catch (err) {
    return res.status(500).json({ message: "Failed to consume chat limit", error: err.message });
  }
});

app.post("/api/usage/specialist-call", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const walletAddress = req.headers["x-wallet-address"];
  try {
    const usage = await getOrCreateUsageQuota(userId, walletAddress);
    const response = buildUsageResponse(usage);
    if (response.specialistCall.remaining <= 0) {
      return res.status(402).json({ message: "Free specialist call limit reached", code: "CALL_LIMIT_REACHED" });
    }
    const updated = await consumeSpecialistUsage(usage);
    return res.json(buildUsageResponse(updated));
  } catch (err) {
    return res.status(500).json({ message: "Failed to consume specialist call limit", error: err.message });
  }
});

app.get("/api/tokens/wallet", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const wallet = await getOrCreateWallet(userId);
    return res.json(buildWalletResponse(wallet));
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch wallet", error: err.message });
  }
});

app.post("/api/tokens/add", async (req, res) => {
  return res.status(403).json({ 
    message: "Manual credit addition is disabled. Please use the secure Payment Gateway.",
    code: "MANUAL_CREDIT_DISABLED" 
  });
});

app.post("/api/tokens/withdraw", async (req, res) => {
  return res.status(403).json({ 
    message: "Manual withdrawal is disabled. Withdrawals now require specialist review.",
    code: "MANUAL_WITHDRAWAL_DISABLED" 
  });
});

app.post("/api/tokens/spend", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: "amount must be a positive number" });
  }

  try {
    const wallet = await getOrCreateWallet(userId);
    const currentBalance = Number(wallet.tokenBalance || 0);

    if (amount > currentBalance) {
      return res.status(400).json({ message: "Insufficient token balance" });
    }

    const nextBalance = currentBalance - amount;
    if (isMongoReady()) {
      wallet.tokenBalance = nextBalance;
      await wallet.save();
    } else {
      wallet.tokenBalance = nextBalance;
      inMemoryTokenWallets.set(userId, wallet);
    }

    await recordTokenTransaction({
      userId,
      type: "spend",
      tokens: amount,
      cashAmount: 0,
      location: req.body?.location || "Purchase",
    });

    return res.json(buildWalletResponse(wallet));
  } catch (err) {
    return res.status(500).json({ message: "Failed to spend tokens", error: err.message });
  }
});

app.get("/api/tokens/transactions", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    if (isMongoReady()) {
      const rows = await TokenTransaction.find({ userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      const transactions = rows.map((row) => ({
        id: row._id.toString(),
        userId: row.userId,
        type: row.type,
        tokens: row.tokens,
        location: row.location || "General",
        cashAmount: row.cashAmount || 0,
        createdAt: row.createdAt?.toISOString?.() || new Date().toISOString(),
      }));
      return res.json({ transactions });
    }

    const transactions = [...inMemoryTokenTransactions]
      .filter((t) => t.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50)
      .map(t => ({ ...t, location: t.location || "General" }));
    return res.json({ transactions });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch transactions", error: err.message });
  }
});

app.post("/api/payments/phonepe/create", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!isPhonePeConfigured()) {
    return res.status(500).json({ message: "PhonePe is not configured" });
  }

  const tokens = Number(req.body?.tokens);
  if (!Number.isFinite(tokens) || tokens <= 0) {
    return res.status(400).json({ message: "tokens must be a positive number" });
  }

  const upiId = (req.body?.upiId || "").toString().trim();
  if (!upiId || !upiId.includes("@")) {
    return res.status(400).json({ message: "Valid UPI ID is required" });
  }

  const amountPaisa = Math.round(tokens * (TOKEN_TO_CURRENCY_RATE || 1) * 100);
  if (amountPaisa < 100) {
    return res.status(400).json({ message: "Minimum amount is 1 currency unit" });
  }

  try {
    const payment = await createPhonePePaymentOrder({ userId, tokens, amountPaisa, upiId });
    const topup = await getOrCreateTopup({
      userId,
      merchantOrderId: payment.merchantOrderId,
      tokens,
      amountPaisa,
      upiId,
    });

    await updateTopup(payment.merchantOrderId, {
      phonepeOrderId: payment.phonepeOrderId,
      status: "PENDING",
    });

    return res.json({
      merchantOrderId: payment.merchantOrderId,
      redirectUrl: payment.redirectUrl,
      amountPaisa,
      tokens,
      currency: CURRENCY_CODE,
      phonepeOrderId: payment.phonepeOrderId,
      status: topup.status,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to create PhonePe payment", error: err.message });
  }
});

app.get("/api/payments/phonepe/status/:merchantOrderId", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!isPhonePeConfigured()) {
    return res.status(500).json({ message: "PhonePe is not configured" });
  }

  const { merchantOrderId } = req.params;
  if (!merchantOrderId) {
    return res.status(400).json({ message: "merchantOrderId is required" });
  }

  try {
    let topup;
    if (isMongoReady()) {
      topup = await TokenTopup.findOne({ merchantOrderId });
    } else {
      topup = inMemoryTokenTopups.get(merchantOrderId);
    }

    if (!topup) {
      return res.status(404).json({ message: "Topup not found" });
    }

    const statusData = await getPhonePeOrderStatus(merchantOrderId);
    const state = statusData?.state || statusData?.status || "UNKNOWN";

    await updateTopup(merchantOrderId, {
      status: state,
      lastCheckedAt: new Date(),
    });

    if (state === "COMPLETED") {
      const updated = await creditWalletForTopup(topup);
      const wallet = await getOrCreateWallet(userId);
      return res.json({
        status: state,
        wallet: buildWalletResponse(wallet),
        topup: updated,
      });
    }

    return res.json({ status: state });
  } catch (err) {
    return res.status(500).json({ message: "Failed to check PhonePe status", error: err.message });
  }
});

app.get("/api/questions", (_req, res) => {
  return res.json({ questions: DEFAULT_QUESTIONS });
});

app.post("/api/questions/submit-answers", (req, res) => {
  const { answers } = req.body || {};
  const normalized = Array.isArray(answers) ? answers : [];
  const score = normalized.reduce((sum, a) => sum + Number(a?.selectedOptionScore || 0), 0);

  let message = "You're doing well. Keep tracking your emotional patterns.";
  if (score >= 6) message = "Your responses suggest elevated stress. Consider a short recovery break.";
  if (score >= 8) message = "High stress trend detected. Please prioritize rest and support today.";

  return res.json({ score, message });
});

app.post("/api/questions/seed", (_req, res) => {
  return res.json({ message: "Questions available", count: DEFAULT_QUESTIONS.length });
});

app.get("/api/assessment/questions", (_req, res) => {
  return res.json({ questions: selectAssessmentQuestions() });
});

app.post("/api/assessment/proof/upload", (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;

  upload.single("proof")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: "Proof upload failed", error: err.message });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ message: "Proof file is required" });
    }

    return res.json({
      fileUrl: `/uploads/proofs/${file.filename}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  });
});

app.post("/api/assessment/report", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const { answers, walletAddress, force } = req.body || {};

  if (!Array.isArray(answers) || answers.length === 0) {
    return res.status(400).json({ message: "answers array is required" });
  }

  const normalizedWallet = walletAddress ? normalizeWalletAddress(walletAddress) : null;
  // REMOVED mandatory wallet 409 here to allow anonymous reports by userId
  
  const providedIds = answers.map((a) => a?.questionId).filter(Boolean);
  const uniqueIds = new Set(providedIds);
  const invalidIds = providedIds.filter((id) => !QUESTION_LOOKUP.has(id));
  const missingCore = CORE_QUESTION_IDS.filter((id) => !uniqueIds.has(id));

  if (invalidIds.length > 0) {
    return res.status(400).json({
      message: "Some answers reference unknown questions",
      code: "INVALID_QUESTIONS",
      invalid: [...new Set(invalidIds)],
    });
  }

  if (uniqueIds.size !== 15) {
    return res.status(400).json({
      message: "Exactly 15 questions must be answered",
      code: "QUESTIONS_COUNT_MISMATCH",
      received: uniqueIds.size,
    });
  }

  if (missingCore.length > 0) {
    return res.status(400).json({
      message: "Core questions are missing",
      code: "CORE_QUESTIONS_MISSING",
      missing: missingCore,
    });
  }

  try {
    let latest;
    if (isMongoReady()) {
      latest = await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 }).lean();
    } else {
      latest = [...inMemoryAssessmentReports]
        .reverse()
        .find((r) => r.userId === userId);
    }

    if (latest?.createdAt && !force && REPORT_COOLDOWN_DAYS > 0) {
      const lastDate = new Date(latest.createdAt);
      const nextAllowed = new Date(lastDate.getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
      const now = new Date();
      if (now < nextAllowed) {
        return res.status(429).json({
          message: `New report available after ${REPORT_COOLDOWN_DAYS} days. You can pay 50 tokens to skip the wait.`,
          code: "REPORT_COOLDOWN",
          nextAllowedAt: nextAllowed.toISOString(),
          canSkipWithTokens: true,
          tokenCost: 50
        });
      }
    }

    // Logic for skipping wait with tokens
    if (force) {
      const wallet = await TokenWallet.findOne({ userId });
      if (!wallet || wallet.tokenBalance < 50) {
        return res.status(402).json({ 
          message: "Insufficient tokens to skip wait. You need 50 tokens.", 
          code: "INSUFFICIENT_TOKENS",
          required: 50,
          current: wallet?.tokenBalance || 0
        });
      }
      
      // Deduct tokens
      wallet.tokenBalance -= 50;
      await wallet.save();
      
      // Record transaction
      await recordTokenTransaction({
        userId,
        type: "spend",
        tokens: 50,
        cashAmount: 0,
        location: "Cooldown Skip",
      });
    }
  } catch (err) {
    return res.status(500).json({ message: "Failed to validate report window", error: err.message });
  }

  const { riskScore, riskLevel, summary, recommendations, scoreBreakdown, keyPoints, weakPoint, improvementQuestion, simpleSummary } =
    buildAssessmentReport(answers);

  let historyReports = [];
  try {
    if (isMongoReady()) {
      historyReports = await AssessmentReport.find({ userId }).lean();
    } else {
      historyReports = [...inMemoryAssessmentReports].filter(
        (report) => report.userId === userId
      );
    }
  } catch (err) {
    historyReports = [];
  }

  const predictionMetrics = computePredictionMetrics(scoreBreakdown, historyReports);
  const enrichedScoreBreakdown = {
    ...scoreBreakdown,
    prediction: predictionMetrics,
  };

  const reportPayload = {
    userId,
    walletAddress: normalizedWallet,
    answers,
    summary,
    riskLevel,
    riskScore,
    recommendations,
    keyPoints,
    weakPoint,
    improvementQuestion,
    simpleSummary,
    scoreBreakdown: enrichedScoreBreakdown,
    doctorHandoffStatus: "pending_review",
    assignedDoctor: null,
    campusSlug: null,
    campusName: null,
    proof: null,
  };

  try {
    const membership = await getCampusMembership(userId);
    if (membership) {
      reportPayload.campusSlug = membership.campusSlug;
      reportPayload.campusName = membership.campusName;
    }

    if (isMongoReady()) {
      const report = await AssessmentReport.create(reportPayload);

      const dateKey = toDateKey(report.createdAt || new Date());
      await upsertDailyReport(
        userId,
        dateKey,
        Number(report?.scoreBreakdown?.adjustedDailyScore ?? 0),
        Number(report?.scoreBreakdown?.consistencyScore ?? 1)
      );
      const probabilitySnapshot = await updatePredictionProbability(userId, report.createdAt || new Date());
      const nextRefreshAvailableAt = new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
      
      // Token Reward for daily check-in
      const wallet = await getOrCreateWallet(userId);
      const rewardTokens = 10;
      const nextBalance = Number(wallet.tokenBalance || 0) + rewardTokens;

      if (isMongoReady()) {
        wallet.tokenBalance = nextBalance;
        await wallet.save();
      } else {
        wallet.tokenBalance = nextBalance;
        inMemoryTokenWallets.set(userId, wallet);
      }

      await recordTokenTransaction({
        userId,
        type: "add",
        tokens: rewardTokens,
        cashAmount: 0,
        location: "Check-in",
      });

      broadcastPredictionUpdate(
        userId,
        probabilitySnapshot.probability,
        nextRefreshAvailableAt,
        probabilitySnapshot.daysRemaining
      );
      void broadcastGlobalStats();

      return res.status(201).json({ ...report.toObject?.(), probability: probabilitySnapshot.probability });
    }

    const report = {
      ...reportPayload,
      _id: `r_${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    inMemoryAssessmentReports.push(report);
    const dateKey = toDateKey(report.createdAt || new Date());
    await upsertDailyReport(
      userId,
      dateKey,
      Number(report?.scoreBreakdown?.adjustedDailyScore ?? 0),
      Number(report?.scoreBreakdown?.consistencyScore ?? 1)
    );
    await updatePredictionProbability(userId, report.createdAt || new Date());
    const probabilitySnapshot = await updatePredictionProbability(userId, report.createdAt || new Date());
    const nextRefreshAvailableAt = new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
    
    // Token Reward for daily check-in (in-memory)
    const wallet = await getOrCreateWallet(userId);
    const rewardTokens = 10;
    wallet.tokenBalance = Number(wallet.tokenBalance || 0) + rewardTokens;
    if (!isMongoReady()) {
      inMemoryTokenWallets.set(userId, wallet);
    } else {
      await wallet.save();
    }

    await recordTokenTransaction({
      userId,
      type: "add",
      tokens: rewardTokens,
      cashAmount: 0,
      location: "Check-in",
    });

    broadcastPredictionUpdate(
      userId,
      probabilitySnapshot.probability,
      nextRefreshAvailableAt,
      probabilitySnapshot.daysRemaining
    );
    void broadcastGlobalStats();

    return res.status(201).json({ ...report, probability: probabilitySnapshot.probability });
  } catch (err) {
    return res.status(500).json({ message: "Failed to generate report", error: err.message });
  }
});

app.get("/api/assessment/report/latest", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const walletAddress = normalizeWalletAddress(req.headers["x-wallet-address"]);

  try {
    if (walletAddress) {
      if (isMongoReady()) {
        const latest = await AssessmentReport.findOne({ walletAddress }).sort({ createdAt: -1 }).lean();
        if (!latest) return res.status(404).json({ message: "No assessment report found" });
        return res.json(latest);
      }

      const latest = [...inMemoryAssessmentReports]
        .reverse()
        .find((r) => normalizeWalletAddress(r.walletAddress) === walletAddress);
      if (!latest) return res.status(404).json({ message: "No assessment report found" });
      return res.json(latest);
    }

    if (isMongoReady()) {
      const latest = await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 }).lean();
      if (!latest) return res.status(404).json({ message: "No assessment report found" });
      return res.json(latest);
    }

    const latest = [...inMemoryAssessmentReports].reverse().find((r) => r.userId === userId);
    if (!latest) return res.status(404).json({ message: "No assessment report found" });
    return res.json(latest);
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch latest report", error: err.message });
  }
});

app.get("/api/assessment/reports", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const walletAddress = normalizeWalletAddress(req.headers["x-wallet-address"]);

  try {
    let reports = [];
    if (walletAddress) {
      if (isMongoReady()) {
        reports = await AssessmentReport.find({ walletAddress }).sort({ createdAt: -1 }).lean();
      } else {
        reports = [...inMemoryAssessmentReports]
          .filter((r) => normalizeWalletAddress(r.walletAddress) === walletAddress)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    } else {
      if (isMongoReady()) {
        reports = await AssessmentReport.find({ userId }).sort({ createdAt: -1 }).lean();
      } else {
        reports = [...inMemoryAssessmentReports]
          .filter((r) => r.userId === userId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    }
    return res.json({ reports });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch reports", error: err.message });
  }
});

async function handlePredictionProbability(req, res) {
  const userId = requireUserId(req, res);
  if (!userId) return;

  try {
    const snapshot = await updatePredictionProbability(userId, new Date());

    let history = [];
    if (isMongoReady()) {
      history = await PredictionHistory.find({ userId }).sort({ date: 1 }).lean();
    } else {
      history = inMemoryPredictionHistory
        .filter((h) => h.userId === userId)
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    let nextRefreshAvailableAt = null;
    const latestReport = isMongoReady()
      ? await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 }).lean()
      : [...inMemoryAssessmentReports]
          .filter((report) => report.userId === userId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    
    if (latestReport) {
      nextRefreshAvailableAt = new Date(new Date(latestReport.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
      
      // Check if user paid to skip this cooldown
      let skipTx;
      if (isMongoReady()) {
        skipTx = await TokenTransaction.findOne({
          userId,
          type: "spend",
          location: "Cooldown Skip",
          createdAt: { $gt: latestReport.createdAt }
        });
      } else {
        skipTx = [...inMemoryTokenTransactions]
          .filter(t => t.userId === userId && t.type === "spend" && t.location === "Cooldown Skip" && new Date(t.createdAt) > new Date(latestReport.createdAt))[0];
      }
      
      if (skipTx) {
        nextRefreshAvailableAt = null;
      }
    }

    return res.json({
      probability: Number(snapshot.probability.toFixed(2)),
      trend: Number(snapshot.trend.toFixed(4)),
      days_remaining: snapshot.daysRemaining,
      nextRefreshAvailableAt,
      history: history.map(h => ({ date: h.date, probability: h.probability }))
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to compute prediction probability", error: err.message });
  }
}

app.get("/api/prediction/probability", handlePredictionProbability);
app.get("/prediction/probability", handlePredictionProbability);

app.get("/api/markets/personalized", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const minAnswers = 15;
  if (!userId.startsWith("wallet:")) {
    return res.status(401).json({ message: "Wallet connection required", code: "WALLET_REQUIRED" });
  }

  try {
    let report;
    if (isMongoReady()) {
      report = await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 }).lean();
    } else {
      report = [...inMemoryAssessmentReports].reverse().find((r) => r.userId === userId);
    }

    if (!report) {
      return res.status(404).json({ message: "No assessment report found", code: "REPORT_REQUIRED", minAnswers });
    }
    if (!Array.isArray(report.answers) || report.answers.length < minAnswers) {
      return res
        .status(409)
        .json({ message: "Assessment report requires at least 15 answers", code: "REPORT_REQUIRED", minAnswers });
    }

    const refresh = req.query?.refresh === '1';
    const reportId = report?._id?.toString() || `report_${Date.now()}`;
    const now = new Date();
    const nextAllowed = new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
    const isLocked = now < nextAllowed;

    if (refresh && isLocked && !req.query?.force) {
      const timeLeftMs = nextAllowed - now;
      const hours = Math.floor(timeLeftMs / (1000 * 60 * 60));
      const minutes = Math.floor((timeLeftMs / (1000 * 60)) % 60);
      const seconds = Math.floor((timeLeftMs / 1000) % 60);
      const timeStr = [hours, minutes, seconds].map(v => v.toString().padStart(2, '0')).join(':');
      let markets = [];
      let unlockCredits = 0;
      if (isMongoReady()) {
        const existing = await PredictionMarket.findOne({ userId, reportId }).sort({ createdAt: -1 }).lean();
        unlockCredits = Number(existing?.unlockCredits || 0);
        markets = existing?.items || [];
      } else {
        const existing = [...inMemoryPredictionMarkets]
          .filter((market) => market.userId === userId && market.reportId === reportId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
        unlockCredits = Number(existing?.unlockCredits || 0);
        markets = existing?.items || [];
      }
      
      return res.status(429).json({ 
        message: `the report cannot be generated again before 24 hours , time left : ${timeStr}`,
        error: "REPORT_COOLDOWN",
        reportCreatedAt: report.createdAt,
        nextRefreshAvailableAt: nextAllowed.toISOString(),
        unlockCredits,
        markets
      });
    }

    let existingItems = [];

    if (isMongoReady()) {
      if (!refresh) {
        const existing = await PredictionMarket.findOne({ userId, reportId }).sort({ createdAt: -1 }).lean();
        if (existing) {
          const nextAllowed = new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
          return res.json({ 
            reportId, 
            reportCreatedAt: report.createdAt,
            nextRefreshAvailableAt: nextAllowed.toISOString(),
            unlockCredits: Number(existing.unlockCredits || 0),
            markets: existing.items || [] 
          });
        }
        existingItems = existing?.items || [];
      } else {
        const existing = await PredictionMarket.findOne({ userId, reportId }).sort({ createdAt: -1 }).lean();
        existingItems = existing?.items || [];
      }

      const previousQuestions = existingItems.map((i) => i?.question).filter(Boolean);
      const { items: aiItems, error } = await buildAiMarketQuestions(report, previousQuestions);
      if (!aiItems || aiItems.length === 0) {
        return res.status(503).json({
          message: "AI could not generate prediction questions. Please speak with a specialist.",
          code: "AI_UNAVAILABLE",
          details: error || null,
        });
      }
      const items = aiItems;
      if (refresh) {
        await PredictionMarket.deleteMany({ userId, reportId });
      }
      await PredictionMarket.create({ userId, reportId, items, unlockCredits: 0 });
      const nextAllowed = new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
      return res.json({ 
        reportId, 
        reportCreatedAt: report.createdAt,
        nextRefreshAvailableAt: nextAllowed.toISOString(),
        unlockCredits: 0,
        markets: items 
      });
    }

    let cached = null;
    if (!refresh) {
      cached = inMemoryPredictionMarkets.find((m) => m.userId === userId && m.reportId === reportId);
      if (cached) {
        return res.json({ reportId, unlockCredits: Number(cached.unlockCredits || 0), markets: cached.items || [] });
      }
    } else {
      cached = inMemoryPredictionMarkets.find((m) => m.userId === userId && m.reportId === reportId);
    }

    const previousQuestions = cached?.items?.map((i) => i?.question).filter(Boolean) || [];
    const { items: aiItems, error } = await buildAiMarketQuestions(report, previousQuestions);
    if (!aiItems || aiItems.length === 0) {
      return res.status(503).json({
        message: "AI could not generate prediction questions. Please speak with a specialist.",
        code: "AI_UNAVAILABLE",
        details: error || null,
      });
    }
    const items = aiItems;
    if (refresh) {
      const remaining = inMemoryPredictionMarkets.filter((m) => !(m.userId === userId && m.reportId === reportId));
      inMemoryPredictionMarkets.length = 0;
      inMemoryPredictionMarkets.push(...remaining);
    }
    inMemoryPredictionMarkets.push({
      userId,
      reportId,
      items,
      unlockCredits: 0,
      createdAt: new Date().toISOString(),
    });
    return res.json({ reportId, unlockCredits: 0, markets: items });
  } catch (err) {
    return res.status(500).json({ message: "Failed to build personalized markets", error: err.message });
  }
});

app.post("/api/markets/unlock", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const latestReport = isMongoReady()
      ? await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 })
      : [...inMemoryAssessmentReports]
          .filter((report) => report.userId === userId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (!latestReport) {
      return res.status(404).json({ message: "No assessment report found" });
    }

    const reportId = latestReport._id.toString();
    const nextAllowed = new Date(new Date(latestReport.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
    if (!(new Date() < nextAllowed)) {
      return res.status(400).json({ message: "Unlock is only available during cooldown." });
    }

    if (isMongoReady()) {
      const marketDoc = await PredictionMarket.findOne({ userId, reportId }).sort({ createdAt: -1 });
      if (!marketDoc) {
        return res.status(404).json({ message: "Markets not found" });
      }

      marketDoc.unlockCredits = Number(marketDoc.unlockCredits || 0) + 1;
      const nextItem = await buildNextUnlockedMarketItem(latestReport, marketDoc.items || []);
      if (nextItem) {
        marketDoc.items.push(nextItem);
      }
      await marketDoc.save();

      return res.json({
        unlockCredits: Number(marketDoc.unlockCredits || 0),
        marketAdded: true,
        markets: marketDoc.items
      });
    }

    const marketDoc = [...inMemoryPredictionMarkets]
      .filter((market) => market.userId === userId && market.reportId === reportId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    if (!marketDoc) {
      return res.status(404).json({ message: "Markets not found" });
    }

    marketDoc.unlockCredits = Number(marketDoc.unlockCredits || 0) + 1;
    const nextItem = await buildNextUnlockedMarketItem(latestReport, marketDoc.items || []);
    if (nextItem) {
      marketDoc.items.push(nextItem);
    }
    
    return res.json({
      unlockCredits: Number(marketDoc.unlockCredits || 0),
      marketAdded: true,
      markets: marketDoc.items
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to unlock markets", error: err.message });
  }
});

async function getGlobalStats() {
  try {
    let signalsProcessed = 0;
    let weeklyActiveUsers = 0;
    let websiteVisits = 0;

    if (isMongoReady()) {
      signalsProcessed = await AssessmentReport.countDocuments();
      websiteVisits = await Visitor.countDocuments();
      
      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      const uniqueUsers = await AssessmentReport.distinct("userId", { createdAt: { $gte: oneWeekAgo } });
      weeklyActiveUsers = uniqueUsers.length;
    } else {
      signalsProcessed = inMemoryAssessmentReports.length;
      websiteVisits = inMemoryVisitors.length;
      const oneWeekAgo = new Date().getTime() - 7 * 24 * 60 * 60 * 1000;
      const unique = new Set(inMemoryAssessmentReports.filter(r => new Date(r.createdAt).getTime() >= oneWeekAgo).map(r => r.userId));
      weeklyActiveUsers = unique.size;
    }

    return {
      signalsProcessed,
      weeklyActiveUsers,
      websiteVisits,
      smartCitiesLinked: INDIAN_STATES.length
    };
  } catch (err) {
    return { signalsProcessed: 0, weeklyActiveUsers: 0, websiteVisits: 0, smartCitiesLinked: 0 };
  }
}

async function broadcastGlobalStats() {
  const stats = await getGlobalStats();
  io.emit("globalStatsUpdate", stats);
}

app.get("/api/stats/global", async (req, res) => {
  const stats = await getGlobalStats();
  return res.json(stats);
});

app.post("/api/stats/visit", async (req, res) => {
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "0.0.0.0";
  const userAgent = (req.headers["user-agent"] || "unknown").toString();
  
  const visitorData = {
    ip,
    userAgent,
  };

  try {
    if (isMongoReady()) {
      await Visitor.create(visitorData);
    } else {
      inMemoryVisitors.push({ ...visitorData, createdAt: new Date() });
    }
    
    void broadcastGlobalStats();
    return res.status(201).json({ message: "Logged" });
  } catch (err) {
    return res.status(500).json({ message: "Log failed" });
  }
});

app.get("/api/trends/personal/categories", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;

  try {
    let reports = [];
    if (isMongoReady()) {
      reports = await AssessmentReport.find({ userId }).sort({ createdAt: 1 }).lean();
    } else {
      reports = [...inMemoryAssessmentReports].filter((r) => r.userId === userId);
      reports.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }

    const categoryWeeks = {};
    Object.keys(CATEGORY_LABELS).forEach((cat) => {
      categoryWeeks[cat] = new Map();
    });

    reports.forEach((report) => {
      const createdAt = new Date(report?.createdAt || report?.updatedAt || new Date().toISOString());
      const weekStart = getWeekStart(createdAt);
      const weekKey = weekStart.toISOString().slice(0, 10);
      const dayKey = createdAt.toISOString().slice(0, 10);
      const scores = report?.scoreBreakdown?.categoryScores || {};

      Object.keys(CATEGORY_LABELS).forEach((cat) => {
        const val = scores[cat] !== undefined ? Math.round(scores[cat] * 100) : null;
        if (val === null) return;

        const weekEntry = categoryWeeks[cat].get(weekKey) || {
          weekStart,
          days: new Map(),
          sum: 0,
          count: 0,
        };
        const dayEntry = weekEntry.days.get(dayKey) || {
          date: new Date(createdAt),
          sum: 0,
          count: 0,
        };

        dayEntry.sum += val;
        dayEntry.count += 1;
        weekEntry.days.set(dayKey, dayEntry);
        weekEntry.sum += val;
        weekEntry.count += 1;
        categoryWeeks[cat].set(weekKey, weekEntry);
      });
    });

    const currentWeekKey = getWeekStart(new Date()).toISOString().slice(0, 10);
    const payload = {};

    Object.keys(CATEGORY_LABELS).forEach((cat) => {
      const allWeeks = [...categoryWeeks[cat].values()].sort((a, b) => a.weekStart.getTime() - b.weekStart.getTime());
      const allDays = [];
      allWeeks.forEach((week) => {
        [...week.days.values()].forEach((day) => {
          allDays.push({
            date: day.date,
            score: Math.round(day.sum / day.count),
          });
        });
      });
      allDays.sort((a, b) => a.date.getTime() - b.date.getTime());

      const days = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dayKey = d.toISOString().slice(0, 10);
        
        let dayData = allDays.find(ad => ad.date.toISOString().slice(0, 10) === dayKey);
        
        days.push({
          label: formatDayLabel(d),
          fullLabel: dayKey,
          score: dayData ? dayData.score : null,
        });
      }

      const currentWeek = allWeeks.find((week) => week.weekStart.toISOString().slice(0, 10) === currentWeekKey) || null;

      const historyWeeks = allWeeks
        .filter((week) => week.weekStart.toISOString().slice(0, 10) !== currentWeekKey)
        .slice(-6)
        .reverse()
        .map((week) => {
          const dayScores = [...week.days.values()]
            .sort((a, b) => a.date.getTime() - b.date.getTime())
            .map((row) => ({
              label: formatDayLabel(row.date),
              fullLabel: row.date.toISOString().slice(0, 10),
              score: Math.round(row.sum / row.count),
            }));

          return {
            weekKey: week.weekStart.toISOString().slice(0, 10),
            label: formatWeekRangeLabel(week.weekStart),
            average: Math.round(week.sum / week.count),
            days: dayScores,
          };
        });

      const validDays = allDays.filter(ad => ad.score !== null);
      const latestDay = validDays.length > 0 ? validDays[validDays.length - 1] : null;
      const previousDay = validDays.length > 1 ? validDays[validDays.length - 2] : null;

      const latest = latestDay ? latestDay.score : null;
      const previous = previousDay ? previousDay.score : null;
      const delta = latest !== null && previous !== null ? latest - previous : null;
      let trend = "stable";
      if (delta !== null) {
        if (delta >= 5) trend = "up";
        else if (delta <= -5) trend = "down";
      }

      const weeklyAverages = allWeeks.map((w) => ({
        label: formatWeekLabel(w.weekStart),
        score: Math.min(100, Math.max(0, Math.round(w.sum / (w.count || 1)))),
      }));

      const latestDayLabel = days.length > 0 ? days[days.length - 1].label : null;
      const previousDayLabel = days.length > 1 ? days[days.length - 2].label : null;
      const weeklyChangeText =
        delta === null
          ? "Do one more daily check-in to compare with the previous day."
          : delta > 0
            ? `Up ${delta} vs ${previousDayLabel}`
            : delta < 0
              ? `Down ${Math.abs(delta)} vs ${previousDayLabel}`
              : `No change vs ${previousDayLabel}`;

      payload[cat] = {
        days,
        weeks: weeklyAverages,
        historyWeeks,
        trend,
        label: CATEGORY_LABELS[cat],
        latest,
        previous,
        delta,
        latestWeekLabel: currentWeek ? formatWeekRangeLabel(currentWeek.weekStart) : null,
        previousWeekLabel: historyWeeks.length > 0 ? historyWeeks[0].label : null,
        latestDayLabel,
        previousDayLabel,
        weeklyChangeText,
      };
    });

    return res.json({ categories: payload, currentWeek: formatWeekRangeLabel(getWeekStart(new Date())) });
  } catch (err) {
    return res.status(500).json({ message: "Failed to build category trends", error: err.message });
  }
});

app.get("/api/city-index/states", async (_req, res) => {
  try {
    await ensureIndianStates();

    let states = [];
    if (isMongoReady()) {
      states = await IndianState.find({}).lean();
    } else {
      states = [...inMemoryIndianStates];
    }

    const stateBySlug = new Map(states.map((s) => [s.slug, s.name]));
    const aggregates = new Map();

    const reports = isMongoReady()
      ? await AssessmentReport.find({}).lean()
      : [...inMemoryAssessmentReports];

    reports.forEach((report) => {
      const answers = Array.isArray(report?.answers) ? report.answers : [];
      const stateAnswer = answers.find((a) => a?.questionId === "a16")?.answer || "";
      const slug = slugify(stateAnswer);
      if (!slug || !stateBySlug.has(slug)) return;

      const wellness = 100 - Math.max(0, Math.min(100, Number(report?.riskScore || 0)));
      const existing = aggregates.get(slug) || { sum: 0, count: 0 };
      existing.sum += wellness;
      existing.count += 1;
      aggregates.set(slug, existing);
    });

    const payload = states
      .map((state) => {
        const data = aggregates.get(state.slug);
        const index = data ? Math.round(data.sum / data.count) : null;
        let status = "No data";
        if (typeof index === "number") {
          if (index >= 70) status = "Calm";
          else if (index >= 40) status = "Moderate";
          else status = "Elevated";
        }
        return {
          name: state.name,
          slug: state.slug,
          index,
          status,
          participants: data ? data.count : 0,
          trend: "stable",
        };
      })
      .sort((a, b) => (b.index || 0) - (a.index || 0));

    return res.json({ states: payload });
  } catch (err) {
    return res.status(500).json({ message: "Failed to load state index", error: err.message });
  }
});

app.post("/api/campus/invite", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;

  const campusName = (req.body?.campusName || "").toString().trim();
  if (!campusName) {
    return res.status(400).json({ message: "campusName is required" });
  }

  const campusSlug = slugify(campusName);

  try {
    if (isMongoReady()) {
      const campus = await Campus.findOneAndUpdate(
        { slug: campusSlug },
        { $setOnInsert: { name: campusName, slug: campusSlug } },
        { upsert: true, new: true }
      ).lean();

      await CampusMember.findOneAndUpdate(
        { userId },
        { $set: { userId, campusSlug, campusName: campus.name } },
        { upsert: true, new: true }
      ).lean();

      await AssessmentReport.updateMany(
        { userId },
        { $set: { campusSlug: campus.slug, campusName: campus.name } }
      );

      return res.json({ campusName: campus.name, campusSlug: campus.slug });
    }

    const existing = inMemoryCampuses.find((c) => c.slug === campusSlug);
    if (!existing) {
      inMemoryCampuses.push({ name: campusName, slug: campusSlug });
    }
    inMemoryCampusMembers.set(userId, { userId, campusSlug, campusName });
    inMemoryAssessmentReports.forEach((report) => {
      if (report.userId === userId) {
        report.campusSlug = campusSlug;
        report.campusName = campusName;
      }
    });
    return res.json({ campusName, campusSlug });
  } catch (err) {
    return res.status(500).json({ message: "Failed to create invite", error: err.message });
  }
});

app.post("/api/campus/join", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;

  const campusInput = (req.body?.campus || "").toString().trim();
  if (!campusInput) {
    return res.status(400).json({ message: "campus is required" });
  }

  const campusSlug = slugify(campusInput);
  let campusName = campusInput;

  try {
    if (isMongoReady()) {
      const campus = await Campus.findOneAndUpdate(
        { slug: campusSlug },
        { $setOnInsert: { name: campusName, slug: campusSlug } },
        { upsert: true, new: true }
      ).lean();
      if (campus?.name) campusName = campus.name;

      await CampusMember.findOneAndUpdate(
        { userId },
        { $set: { userId, campusSlug: campus.slug, campusName: campus.name } },
        { upsert: true, new: true }
      ).lean();

      await AssessmentReport.updateMany(
        { userId },
        { $set: { campusSlug: campus.slug, campusName: campus.name } }
      );

      return res.json({ campusName: campus.name, campusSlug: campus.slug });
    }

    const existing = inMemoryCampuses.find((c) => c.slug === campusSlug);
    if (!existing) {
      inMemoryCampuses.push({ name: campusName, slug: campusSlug });
    } else {
      campusName = existing.name;
    }
    inMemoryCampusMembers.set(userId, { userId, campusSlug, campusName });
    inMemoryAssessmentReports.forEach((report) => {
      if (report.userId === userId) {
        report.campusSlug = campusSlug;
        report.campusName = campusName;
      }
    });
    return res.json({ campusName, campusSlug });
  } catch (err) {
    return res.status(500).json({ message: "Failed to join campus", error: err.message });
  }
});

app.get("/api/campus/summary", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;

  try {
    const membership = await getCampusMembership(userId);
    if (!membership) {
      return res.status(404).json({ message: "Campus not set", code: "CAMPUS_REQUIRED" });
    }

    const campusSlug = membership.campusSlug;
    const campusName = membership.campusName;

    let participants = 0;
    let reports = [];

    if (isMongoReady()) {
      participants = await CampusMember.countDocuments({ campusSlug });
      reports = await AssessmentReport.find({ campusSlug }).lean();
    } else {
      participants = [...inMemoryCampusMembers.values()].filter((m) => m.campusSlug === campusSlug).length;
      reports = inMemoryAssessmentReports.filter((r) => r.campusSlug === campusSlug);
    }

    const wellnessScores = reports.map((r) => 100 - Math.max(0, Math.min(100, Number(r?.riskScore || 0))));
    const index = wellnessScores.length
      ? Math.round(wellnessScores.reduce((sum, v) => sum + v, 0) / wellnessScores.length)
      : null;

    return res.json({
      campusName,
      campusSlug,
      participants,
      index,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch campus summary", error: err.message });
  }
});

app.get("/api/doctor/queue", async (_req, res) => {
  try {
    if (isMongoReady()) {
      const queue = await AssessmentReport.find({ doctorHandoffStatus: "pending_review" })
        .sort({ createdAt: -1 })
        .lean();
      return res.json({ queue });
    }

    const queue = inMemoryAssessmentReports
      .filter((r) => r.doctorHandoffStatus === "pending_review")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ queue });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch doctor queue", error: err.message });
  }
});

app.post("/api/doctor/queue/:id/assign", async (req, res) => {
  const { id } = req.params;
  const { doctorName, doctorId } = req.body || {};

  if (!doctorName || !doctorId) {
    return res.status(400).json({ message: "doctorName and doctorId are required" });
  }

  try {
    if (isMongoReady()) {
      const updated = await AssessmentReport.findByIdAndUpdate(
        id,
        {
          $set: {
            doctorHandoffStatus: "assigned",
            assignedDoctor: { doctorName, doctorId, assignedAt: new Date().toISOString() },
          },
        },
        { new: true }
      ).lean();

      if (!updated) return res.status(404).json({ message: "Report not found" });
      return res.json(updated);
    }

    const idx = inMemoryAssessmentReports.findIndex((r) => r._id === id);
    if (idx === -1) return res.status(404).json({ message: "Report not found" });

    inMemoryAssessmentReports[idx] = {
      ...inMemoryAssessmentReports[idx],
      doctorHandoffStatus: "assigned",
      assignedDoctor: { doctorName, doctorId, assignedAt: new Date().toISOString() },
      updatedAt: new Date().toISOString(),
    };
    return res.json(inMemoryAssessmentReports[idx]);
  } catch (err) {
    return res.status(500).json({ message: "Failed to assign doctor", error: err.message });
  }
});

app.post("/api/result", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const { score, message } = req.body || {};
  if (typeof score !== "number" || !message) {
    return res.status(400).json({ message: "score and message are required" });
  }

  try {
    if (isMongoReady()) {
      const saved = await Result.create({ email: userId, score, message });
      return res.status(201).json(saved);
    }

    const saved = { email: userId, score, message, createdAt: new Date().toISOString() };
    inMemoryResults.push(saved);
    return res.status(201).json(saved);
  } catch (err) {
    return res.status(500).json({ message: "Failed to save result", error: err.message });
  }
});

app.get("/api/result/latest", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    if (isMongoReady()) {
      const latest = await Result.findOne({ email: userId }).sort({ createdAt: -1 }).lean();
      if (!latest) {
        return res.status(404).json({ message: "No result found" });
      }
      return res.json(latest);
    }

    const latest = [...inMemoryResults].reverse().find((r) => r.email === userId);
    if (!latest) {
      return res.status(404).json({ message: "No result found" });
    }

    return res.json(latest);
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch result", error: err.message });
  }
});

app.post("/api/markets/:id/predict", async (req, res) => {
  const userId = getUserIdFromAuth(req);
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const { id } = req.params;
  const { prediction, amount } = req.body || {};

  if (!prediction || typeof amount !== "number") {
    return res.status(400).json({ message: "prediction and amount are required" });
  }

  try {
    if (isMongoReady()) {
      const marketDoc = await PredictionMarket.findOne({ "items.id": id, userId }).sort({ createdAt: -1 });
      if (!marketDoc) {
        return res.status(404).json({ message: "Market not found" });
      }

      const itemIdx = marketDoc.items.findIndex((item) => item.id === id);
      if (itemIdx === -1) {
        return res.status(404).json({ message: "Market item not found" });
      }

      const report = await AssessmentReport.findById(marketDoc.reportId).lean();
      const nextAllowed = report?.createdAt
        ? new Date(new Date(report.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000)
        : null;
      const isLocked = !!(nextAllowed && new Date() < nextAllowed);
      const completedPredictionsCount = Array.isArray(marketDoc.items)
        ? marketDoc.items.filter((item) => item?.status === "pending" || item?.status === "resolved").length
        : 0;
      const freePredictionsRemaining = Math.max(0, FREE_PREDICTION_LIMIT - completedPredictionsCount);
      const requiresUnlock = isLocked && freePredictionsRemaining <= 0;
      if (requiresUnlock && Number(marketDoc.unlockCredits || 0) <= 0) {
        return res.status(403).json({ message: "Unlock another prediction to continue." });
      }

      marketDoc.items[itemIdx].status = "pending";
      marketDoc.items[itemIdx].userPrediction = prediction;
      marketDoc.items[itemIdx].userAmount = amount;
      if (requiresUnlock && Number(marketDoc.unlockCredits || 0) > 0) {
        marketDoc.unlockCredits = Number(marketDoc.unlockCredits || 0) - 1;
      }
      await marketDoc.save();

      return res.json({
        message: "Prediction recorded",
        market: marketDoc.items[itemIdx],
        unlockCredits: Number(marketDoc.unlockCredits || 0),
      });
    }

    const latestDoc = inMemoryPredictionMarkets
      .filter((m) => m.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (!latestDoc) {
      return res.status(404).json({ message: "Market not found" });
    }
    const itemIdx = latestDoc.items.findIndex((item) => item.id === id);
    if (itemIdx === -1) {
      return res.status(404).json({ message: "Market item not found" });
    }

    const latestReport = [...inMemoryAssessmentReports]
      .filter((report) => report.userId === userId && String(report._id) === String(latestDoc.reportId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    const nextAllowed = latestReport?.createdAt
      ? new Date(new Date(latestReport.createdAt).getTime() + REPORT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000)
      : null;
    const isLocked = !!(nextAllowed && new Date() < nextAllowed);
    const completedPredictionsCount = Array.isArray(latestDoc.items)
      ? latestDoc.items.filter((item) => item?.status === "pending" || item?.status === "resolved").length
      : 0;
    const freePredictionsRemaining = Math.max(0, FREE_PREDICTION_LIMIT - completedPredictionsCount);
    const requiresUnlock = isLocked && freePredictionsRemaining <= 0;
    if (requiresUnlock && Number(latestDoc.unlockCredits || 0) <= 0) {
      return res.status(403).json({ message: "Unlock another prediction to continue." });
    }

    latestDoc.items[itemIdx].status = "pending";
    latestDoc.items[itemIdx].userPrediction = prediction;
    latestDoc.items[itemIdx].userAmount = amount;
    if (requiresUnlock && Number(latestDoc.unlockCredits || 0) > 0) {
      latestDoc.unlockCredits = Number(latestDoc.unlockCredits || 0) - 1;
    }
    return res.json({
      message: "Prediction recorded (in-memory)",
      market: latestDoc.items[itemIdx],
      unlockCredits: Number(latestDoc.unlockCredits || 0),
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to record prediction", error: err.message });
  }
});

app.post("/api/blockchain/token", (req, res) => {
  const { address, signature, signedMessage } = req.body || {};
  if (!address || !signature || !signedMessage) {
    return res.status(400).json({ message: "Wallet address, signature, and signedMessage are required" });
  }

  try {
    const recovered = verifyMessage(signedMessage, signature);
    if (!recovered || recovered.toLowerCase() !== address.toLowerCase()) {
      return res.status(401).json({ message: "Wallet signature verification failed" });
    }
  } catch (err) {
    return res.status(401).json({ message: "Wallet signature verification failed", error: err.message });
  }

  const token = makeToken(`wallet:${address}`);
  return res.json({ token, address });
});

app.post("/api/blockchain/analyze", async (req, res) => {
  const message = (req.body?.message || "").toString();
  
  // Try to find context (the user's latest report) to make the AI smarter
  let report = null;
  const userId = getUserIdFromAuth(req);
  if (userId) {
    report = isMongoReady()
      ? await AssessmentReport.findOne({ userId }).sort({ createdAt: -1 }).lean()
      : [...inMemoryAssessmentReports]
          .filter(r => r.userId === userId)
          .sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
  }

  // Use the advanced Groq implementation from aiEngine.js
  const result = await getAiChatResponse(message, report);
  const { sentiment, analysis, tags } = result;

  void appendTrainingExample({
    source: "chat_analyze",
    userMessage: message,
    assistantResponse: analysis,
    sentiment,
    tags,
  });

  return res.json({ sentiment, analysis, tags });
});

app.post("/api/ai/feedback", async (req, res) => {
  const { userMessage, assistantResponse, correctedResponse, rating, tags } = req.body || {};

  if (!userMessage || !assistantResponse) {
    return res.status(400).json({ message: "userMessage and assistantResponse are required" });
  }

  await appendTrainingExample({
    source: "user_feedback",
    userMessage,
    assistantResponse,
    correctedResponse: correctedResponse || null,
    rating: typeof rating === "number" ? rating : null,
    tags: Array.isArray(tags) ? tags : [],
  });

  return res.json({ message: "Feedback stored" });
});

app.post("/api/emotion", (req, res) => {
  const text = (req.body?.text || "").toString().toLowerCase();
  const negativeWords = ["sad", "anxious", "stress", "depressed", "angry"];
  const score = Math.max(1, 10 - negativeWords.filter((w) => text.includes(w)).length * 2);
  const emotion = score >= 7 ? "positive" : score >= 4 ? "neutral" : "negative";

  return res.json({ emotion, score });
});

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    console.log("MongoDB connected");
    await ensureIndianStates();
  })
  .catch((err) => console.error("MongoDB connection error:", err.message));
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  let userId = null;

  try {
    const token = socket.handshake.query.token;
    userId = getUserIdFromToken(token);
    if (userId) registerSocket(userId, socket);
  } catch (err) {
    console.error("Socket Auth Error:", err.message);
  }

  // Send initial stats for landing page visitors
  void getGlobalStats().then(stats => {
    socket.emit("globalStatsUpdate", stats);
  });

  socket.on("auth", (payload) => {
    try {
      if (payload?.token) {
        const incoming = getUserIdFromToken(payload.token);
        if (incoming) {
          if (userId && userId !== incoming) unregisterSocket(userId, socket);
          userId = incoming;
          registerSocket(userId, socket);
        }
      }
    } catch (err) {
      console.error("Socket Message Error:", err.message);
    }
  });

  socket.on("disconnect", () => {
    if (userId) unregisterSocket(userId, socket);
  });
});


// PART 11 — Error Standardization
app.use(notFoundHandler);
app.use(globalErrorHandler);

server.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Set a different PORT in environment and retry.`);
    process.exit(1);
  }

  console.error("Server startup error:", err);
  process.exit(1);
});
