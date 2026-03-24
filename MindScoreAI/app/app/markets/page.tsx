'use client'
export const dynamic = 'force-dynamic'

import { useEffect, useState, useRef } from 'react'
import { io, Socket } from 'socket.io-client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import {
  CheckCircle, ChevronLeft, ChevronRight, RefreshCw, X, Coins, Activity, Zap, ArrowLeft, AlertCircle, Clock
} from 'lucide-react'
import { ensureAnonymousProfile, getAuthHeaders, getTokenWallet, spendTokens } from '@/lib/api'
import { getWalletToken, getWalletAddress } from '@/lib/blockchain'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'

interface Market {
  id: string
  question: string
  description: string
  status: 'open' | 'pending' | 'resolved'
  userPrediction?: 'yes' | 'no'
  userAmount?: number
  result?: boolean
  insight?: string
  category?: string
  createdAt?: string
}

// ─── Countdown Timer Component ───────────────────────────────────────────────
function MarketCountdown({ targetDate }: { targetDate: string | null }) {
  const [timeLeft, setTimeLeft] = useState<string>('00:00:00')

  useEffect(() => {
    if (!targetDate) return

    const update = () => {
      const target = new Date(targetDate).getTime()
      const now = new Date().getTime()
      const diff = target - now
      if (diff <= 0) {
        setTimeLeft('00:00:00')
        return true
      }
      const hours = Math.floor(diff / (1000 * 60 * 60))
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
      const seconds = Math.floor((diff % (1000 * 60)) / 1000)
      setTimeLeft([hours, minutes, seconds].map(v => v.toString().padStart(2, '0')).join(':'))
      return false
    }

    if (update()) return
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)

    return () => clearInterval(timer)
  }, [targetDate])

  return <>{timeLeft}</>
}

// ─── Know More Modal ──────────────────────────────────────────────────────────
function KnowMoreModal({ market, onClose }: { market: Market; onClose: () => void }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
      <Card className="w-full max-w-2xl bg-card border border-border/70 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="relative p-8 space-y-6">
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-full hover:bg-muted transition-colors"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Activity className="w-6 h-6 text-primary" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Market Intelligence</span>
              <h2 className="text-2xl font-black">{market.question}</h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-6 border-y border-border/40">
            <div>
              <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Status</p>
              <span className="text-sm font-bold capitalize">{market.status}</span>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Category</p>
              <span className="text-sm font-bold capitalize">{market.category || 'Wellness'}</span>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Your Bet</p>
              <span className="text-sm font-bold capitalize">{market.userPrediction || 'N/A'}</span>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-muted-foreground mb-1">Tokens</p>
              <span className="text-sm font-bold">{market.userAmount || 0}</span>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-muted-foreground">Original Insight Pattern</h4>
            <p className="text-muted-foreground leading-relaxed italic">"{market.description}"</p>
          </div>

          {market.insight && (
            <div className="bg-primary/5 rounded-3xl p-6 border border-primary/10">
              <h4 className="text-sm font-black uppercase tracking-widest text-primary mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> Clinical Reasoning
              </h4>
              <p className="text-sm text-foreground leading-relaxed">{market.insight}</p>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Button onClick={onClose} className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest">
              Close Breakdown
            </Button>
          </div>
        </div>
      </Card>
    </div>,
    document.body
  )
}

function Sparkles({ className }: { className?: string }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
      <path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>
    </svg>
  )
}

function PredictionHistoryModal({ 
  markets, 
  onClose, 
  onKnowMore, 
  walletBalance,
  nextRefreshAt
}: { 
  markets: Market[]; 
  onClose: () => void; 
  onKnowMore: (m: Market) => void;
  walletBalance: number | null;
  nextRefreshAt: string | null;
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
      <Card className="w-full max-w-5xl bg-card border border-border/70 rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 h-[85vh] flex flex-col">
        <div className="p-8 border-b border-border/40 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-3xl font-black tracking-tight">Prediction History</h2>
            <p className="text-sm text-muted-foreground font-medium">Review and manage your past wellness bets.</p>
          </div>
          <button onClick={onClose} className="p-3 rounded-full hover:bg-muted transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          {markets.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
              <div className="w-16 h-16 rounded-[2rem] bg-muted flex items-center justify-center">
                <Clock className="w-8 h-8" />
              </div>
              <p className="font-bold">No history yet</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6 pb-4">
              {markets.map((m) => (
                <MarketCard
                  key={m.id}
                  market={m}
                  onPredict={() => {}}
                  onKnowMore={onKnowMore}
                  walletBalance={walletBalance}
                  nextRefreshAt={nextRefreshAt}
                />
              ))}
            </div>
          )}
        </div>

        <div className="p-8 border-t border-border/40 bg-muted/10 shrink-0">
          <Button onClick={onClose} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-base">
            Back to Live Markets
          </Button>
        </div>
      </Card>
    </div>,
    document.body
  )
}

// ─── Unlock Modal ─────────────────────────────────────────────────────────────
function UnlockModal({
  onConfirm,
  onClose,
  walletBalance,
}: {
  onConfirm: () => void
  onClose: () => void
  walletBalance: number | null
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null

  const cost = 50
  const balance = walletBalance ?? 0
  const canAfford = balance >= cost

  return createPortal(
    <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
      <Card className="w-full max-w-md bg-card border border-border/70 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="p-8 space-y-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-primary/10 flex items-center justify-center mx-auto border border-primary/20 shadow-inner group">
            <Zap className="w-8 h-8 text-primary group-hover:scale-110 transition-transform" />
          </div>
          <div className="space-y-3">
            <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Want to Make more predictions ?</h2>
            <div className="space-y-1">
              <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                The default limit is 7
              </p>
              <p className="text-sm font-bold text-primary uppercase tracking-widest leading-relaxed">
                extra questions before time limit cost 50 tokens per question
              </p>
            </div>
          </div>

          <div className="bg-muted/30 rounded-[1.5rem] p-5 flex justify-between items-center border border-border/40 shadow-sm">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60">Live Balance</span>
            <div className="flex items-center gap-2">
               <span className={`text-xl font-black tracking-tighter ${canAfford ? 'text-foreground' : 'text-rose-500'}`}>{balance}</span>
               <Zap className={`w-4 h-4 ${canAfford ? 'text-emerald-500' : 'text-rose-500'}`} />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Button
              disabled={!canAfford}
              onClick={onConfirm}
              className="w-full h-16 rounded-3xl font-black uppercase tracking-[0.15em] shadow-xl shadow-primary/20 bg-primary hover:bg-zinc-500 active:bg-zinc-600 text-white transition-all active:scale-[0.98] disabled:opacity-50"
            >
              Get Extra Question (50 TKN)
            </Button>
            <Button
              variant="ghost"
              onClick={onClose}
              className="w-full h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all"
            >
              Maybe Later
            </Button>
          </div>
          
          <div className="pt-2">
            <p className="text-[9px] text-muted-foreground/60 font-black uppercase tracking-widest leading-relaxed flex items-start gap-1 justify-center">
              <span>(*)</span>
              <span>extra cost is related only to the amount spent on prediction by the user</span>
            </p>
          </div>

          {!canAfford && (
            <p className="text-[10px] text-rose-500 font-black uppercase tracking-widest text-center animate-pulse">
              You need {cost - balance} more credits to unlock.
            </p>
          )}
        </div>
      </Card>
    </div>,
    document.body
  )
}


const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL

// ─── Market Card ──────────────────────────────────────────────────────────────
function MarketCard({
  market,
  onPredict,
  onKnowMore,
  walletBalance,
  nextRefreshAt,
}: {
  market: Market
  onPredict: (id: string, prediction: 'yes' | 'no', amount: number) => void
  onKnowMore: (market: Market) => void
  walletBalance: number | null
  nextRefreshAt: string | null
}) {
  const [selectedPrediction, setSelectedPrediction] = useState<'yes' | 'no' | null>(null)
  const [amount, setAmount] = useState([25])
  const [showInsufficientPopup, setShowInsufficientPopup] = useState(false)
  const router = useRouter()

  const handleCommit = () => {
    if (!selectedPrediction) return
    const balance = walletBalance ?? 0
    if (amount[0] > balance) {
      setShowInsufficientPopup(true)
      return
    }
    onPredict(market.id, selectedPrediction, amount[0])
  }

  if (market.status === 'resolved') {
    return (
      <Card className="p-6 rounded-3xl border border-border/70 shadow-xl bg-card/90 backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-4">
          <CheckCircle className={`w-5 h-5 ${market.result ? 'text-emerald-500' : 'text-muted-foreground'}`} />
          <span className="text-sm font-semibold text-muted-foreground tracking-wide">Historical Report</span>
        </div>
        <h3 className="text-lg font-semibold mb-3 leading-snug">{market.question}</h3>
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider mb-4 ${
          market.result
            ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
            : 'bg-muted text-muted-foreground border border-border'
        }`}>
          {market.result ? '✓ Prediction Correct!' : 'Keep Reflecting'}
        </div>
        <div className="flex gap-2 mt-auto">
          <Button 
            variant="outline" 
            onClick={() => onKnowMore(market)}
            className="flex-1 h-11 rounded-2xl text-[10px] font-black uppercase tracking-widest border-2"
          >
            Details
          </Button>
        </div>
      </Card>
    )
  }

  if (market.status === 'pending') {
    return (
      <Card className="p-6 rounded-3xl border border-border/70 shadow-lg bg-card/90 backdrop-blur-sm opacity-90 h-full flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <span className="text-sm font-semibold text-muted-foreground tracking-wide">Awaiting Results</span>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => onKnowMore(market)}
              className="text-[10px] font-black uppercase tracking-widest h-8 rounded-xl px-2 hover:bg-muted"
            >
              Details
            </Button>
          </div>
        </div>
        <h3 className="text-lg font-semibold mb-2 leading-snug line-clamp-1">{market.question}</h3>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed line-clamp-2 flex-grow">{market.description}</p>
        <div className="space-y-3">
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-muted/50 border border-border/40">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Prediction</span>
            <span className="font-bold capitalize text-foreground text-sm">{market.userPrediction} · {market.userAmount} tokens</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-amber-500/5 border border-amber-500/10">
            <span className="text-[10px] uppercase font-bold text-amber-500 tracking-wider">Result In</span>
            <span className="font-bold tabular-nums text-amber-500 text-sm">
              <MarketCountdown targetDate={nextRefreshAt} />
            </span>
          </div>
        </div>
      </Card>
    )
  }

  const balance = walletBalance ?? 0
  const notEnoughTokens = amount[0] > balance

  return (
    <Card className="p-6 rounded-3xl border border-border/70 shadow-xl bg-card/90 backdrop-blur-sm relative overflow-hidden">
      {/* Insufficient Tokens Popup */}
      {showInsufficientPopup && (
        <div className="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm rounded-3xl animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-card border border-border/70 rounded-3xl shadow-2xl p-6 animate-in slide-in-from-bottom-4 duration-300">
            <button
              onClick={() => setShowInsufficientPopup(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-5 mx-auto">
              <Coins className="w-7 h-7 text-amber-500" />
            </div>
            <h3 className="text-xl font-black text-center mb-2">Not Enough Tokens</h3>
            <p className="text-sm text-muted-foreground text-center leading-relaxed mb-6">
              You need <span className="font-bold text-foreground">{amount[0]} tokens</span> but your balance is{' '}
              <span className="font-bold text-amber-500">{balance} tokens</span>. Top up to keep predicting.
            </p>
            <div className="mb-6">
              <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1.5">
                <span>Current balance</span>
                <span>{balance} / {amount[0]} needed</span>
              </div>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-700"
                  style={{ width: `${Math.min(100, (balance / amount[0]) * 100)}%` }}
                />
              </div>
            </div>
            <Button
              onClick={() => router.push('/app/rewards')}
              className="w-full h-12 rounded-2xl font-black text-sm uppercase tracking-widest bg-amber-500 hover:bg-amber-400 text-black shadow-lg shadow-amber-500/30 mb-3"
            >
              <Coins className="w-4 h-4 mr-2" />
              Add Tokens
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push('/app/check-in')}
              className="w-full h-12 rounded-2xl font-black text-sm uppercase tracking-widest border-2"
            >
              <Zap className="w-4 h-4 mr-2" />
              Earn Free Tokens via Check-In
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          <span className="text-sm font-semibold text-muted-foreground tracking-wide">Open Market</span>
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => onKnowMore(market)}
          className="text-[10px] font-black uppercase tracking-widest h-8 rounded-xl px-3 hover:bg-muted"
        >
          Know More
        </Button>
      </div>
      <h3 className="text-xl font-bold mb-2 leading-snug">{market.question}</h3>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed line-clamp-2">{market.description}</p>

      <div className="grid grid-cols-2 gap-3 mb-6">
        <button
          onClick={() => setSelectedPrediction('yes')}
          className={`p-4 rounded-2xl border-2 transition-all duration-200 touch-manipulation ${
            selectedPrediction === 'yes'
              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
              : 'border-border bg-muted/40 hover:border-emerald-300'
          }`}
        >
          <span className="text-lg font-bold">Yes</span>
          <p className="text-xs text-muted-foreground mt-1">I believe I will</p>
        </button>
        <button
          onClick={() => setSelectedPrediction('no')}
          className={`p-4 rounded-2xl border-2 transition-all duration-200 touch-manipulation ${
            selectedPrediction === 'no'
              ? 'border-rose-500 bg-rose-500/10 text-rose-500'
              : 'border-border bg-muted/40 hover:border-rose-300'
          }`}
        >
          <span className="text-lg font-bold">No</span>
          <p className="text-xs text-muted-foreground mt-1">Not this time</p>
        </button>
      </div>

      {selectedPrediction && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Commit Amount</span>
              <div className="flex items-center gap-2">
                <span className={`text-lg font-bold ${notEnoughTokens ? 'text-amber-500' : 'text-primary'}`}>
                  {amount[0]} tokens
                </span>
                {notEnoughTokens && (
                  <span className="text-[10px] font-black uppercase text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    Low balance
                  </span>
                )}
              </div>
            </div>
            <Slider value={amount} onValueChange={setAmount} min={10} max={100} step={5} className="touch-manipulation" />
            <div className="flex justify-between text-xs text-muted-foreground mt-2">
              <span>10</span>
              <span className={`font-bold ${notEnoughTokens ? 'text-amber-500' : ''}`}>Balance: {balance}</span>
              <span>100</span>
            </div>
          </div>
          <Button
            onClick={handleCommit}
            className={`w-full h-14 rounded-2xl text-base font-black shadow-lg transition-all ${
              notEnoughTokens
                ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/30'
                : 'shadow-emerald-200'
            }`}
          >
            {notEnoughTokens ? (
              <><Coins className="w-4 h-4 mr-2" />Add Tokens to Commit</>
            ) : (
              'Commit to Prediction'
            )}
          </Button>
        </div>
      )}
    </Card>
  )
}

// ─── Interactive Probability Chart ────────────────────────────────────────────
interface ChartPoint {
  date: string
  probability: number
  label?: string
  annotationType?: 'report' | 'event'
}

function InteractiveProbabilityChart({ data }: { data: ChartPoint[] }) {
  const TIMEFRAMES = [
    { label: '7D', days: 7 },
    { label: '14D', days: 14 },
    { label: '1M', days: 30 },
    { label: '3M', days: 90 },
    { label: '6M', days: 180 },
    { label: '1Y', days: 365 },
  ]

  const [timeframeIdx, setTimeframeIdx] = useState(2)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  if (!data || data.length === 0) {
    return (
      <div className="h-64 w-full flex flex-col items-center justify-center rounded-3xl border border-dashed border-border/50 bg-muted/10 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-muted/50 flex items-center justify-center">
          <Activity className="w-6 h-6 text-muted-foreground" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">No chart data yet</p>
          <p className="text-xs text-muted-foreground mt-1">Complete a check-in to populate your graphs</p>
        </div>
      </div>
    )
  }

  const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val))
  const sorted = [...data]
    .filter(p => p?.date)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  const timeframe = TIMEFRAMES[clamp(timeframeIdx, 0, TIMEFRAMES.length - 1)]
  const visiblePoints = sorted.slice(-timeframe.days)
  const paddedPts = visiblePoints.length > 0 ? visiblePoints : sorted

  const values = paddedPts.map((p: any) => Number(p.probability ?? 0))
  const W = 700
  const H = 250
  const PAD = { left: 48, right: 16, top: 24, bottom: 40 }

  const xAt = (i: number) => {
    if (paddedPts.length <= 1) return PAD.left + (W - PAD.left - PAD.right) / 2
    return PAD.left + (i / Math.max(paddedPts.length - 1, 1)) * (W - PAD.left - PAD.right)
  }
  const yAt = (v: number) =>
    H - PAD.bottom - (v / 100) * (H - PAD.top - PAD.bottom)

  const baselineWindow = values.slice(0, Math.min(values.length, 5))
  const baseline = baselineWindow.reduce((a, b) => a + b, 0) / (baselineWindow.length || 1)
  const goal = clamp(baseline + 15, 0, 100)

  const latestVal = values[values.length - 1]
  const firstVal = values[0]
  const netChange = latestVal - firstVal

  // Build SVG path segments
  const segments: { x1: number; y1: number; x2: number; y2: number; up: boolean }[] = []
  for (let i = 1; i < values.length; i++) {
    segments.push({
      x1: xAt(i - 1), y1: yAt(values[i - 1]),
      x2: xAt(i), y2: yAt(values[i]),
      up: values[i] >= values[i - 1],
    })
  }

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const relX = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < paddedPts.length; i++) {
      const d = Math.abs(xAt(i) - relX)
      if (d < bestDist) { bestDist = d; best = i }
    }
    setHoverIdx(best)
  }

  const hoveredPt = hoverIdx !== null ? paddedPts[hoverIdx] : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-muted-foreground">Up</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-rose-500" />
            <span className="text-xs font-semibold text-muted-foreground">Down</span>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-muted/60 rounded-xl p-1">
          {TIMEFRAMES.map((tf, i) => (
            <button
              key={tf.label}
              onClick={() => setTimeframeIdx(i)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                timeframeIdx === i
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full rounded-2xl bg-gradient-to-br from-background via-background/95 to-muted/10 border border-border/50 overflow-hidden">
        <svg
          ref={svgRef}
          className="w-full"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          style={{ height: 240 }}
        >
          <defs>
            <linearGradient id="gradUp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="gradDown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.25" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map(v => (
            <line
              key={v}
              x1={PAD.left} y1={yAt(v)}
              x2={W - PAD.right} y2={yAt(v)}
              stroke="currentColor" strokeWidth="0.5" opacity="0.12" className="text-foreground"
            />
          ))}

          {/* Baseline & Goal */}
          <line x1={PAD.left} y1={yAt(baseline)} x2={W - PAD.right} y2={yAt(baseline)} stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="5 5" opacity="0.6" />
          <line x1={PAD.left} y1={yAt(goal)} x2={W - PAD.right} y2={yAt(goal)} stroke="#22c55e" strokeWidth="1.2" strokeDasharray="6 4" opacity="0.7" />

          {/* Line Segments */}
          {segments.map((seg, i) => (
            <line
              key={i} x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2}
              stroke={seg.up ? '#22c55e' : '#f43f5e'} strokeWidth="2.5" strokeLinecap="round"
            />
          ))}

          {/* Points */}
          {paddedPts.map((_, i) => {
            const up = i === 0 || values[i] >= values[i - 1]
            const isHovered = hoverIdx === i
            return (
              <circle
                key={i} cx={xAt(i)} cy={yAt(values[i])}
                r={isHovered ? 5.5 : 3.5} fill={up ? '#22c55e' : '#f43f5e'}
                stroke="var(--background)" strokeWidth="1.5"
                style={{ transition: 'r 0.15s ease' }}
              />
            )
          })}

          {/* Y Labels */}
          {[0, 25, 50, 75, 100].map(v => (
            <text key={v} x={PAD.left - 6} y={yAt(v) + 4} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.5" className="text-foreground">{v}%</text>
          ))}

          {/* Date Labels */}
          {[0, Math.floor((paddedPts.length - 1) / 2), paddedPts.length - 1]
            .filter((idx, pos, arr) => arr.indexOf(idx) === pos && idx < paddedPts.length)
            .map((idx) => {
              const d = paddedPts[idx]?.date
              if (!d) return null
              const label = new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              return (
                <text key={idx} x={xAt(idx)} y={H - PAD.bottom + 14} textAnchor={idx === 0 ? 'start' : idx === paddedPts.length - 1 ? 'end' : 'middle'} fontSize="9" fill="currentColor" opacity="0.5" className="text-foreground">
                  {label}
                </text>
              )
            })}
        </svg>

        {hoveredPt && hoverIdx !== null && (
          <div
            className="pointer-events-none absolute top-3 bg-card/95 backdrop-blur border border-border/60 rounded-xl px-3 py-2 shadow-lg text-xs"
            style={{
              left: `${Math.min(75, (xAt(hoverIdx) / W) * 100)}%`,
              transform: hoverIdx > paddedPts.length - 3 ? 'translateX(-100%)' : 'translateX(0)',
            }}
          >
            <p className="font-bold text-foreground">
              {hoveredPt.date ? new Date(hoveredPt.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
            </p>
            <p className={`font-black text-base ${values[hoverIdx] >= (values[Math.max(0, hoverIdx - 1)] ?? 0) ? 'text-emerald-500' : 'text-rose-500'}`}>
              {values[hoverIdx].toFixed(1)}%
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-muted/30 rounded-2xl p-3 text-center border border-border/30">
          <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Probability</p>
          <p className="text-xl font-black text-foreground">{latestVal.toFixed(1)}%</p>
        </div>
        <div className="bg-muted/30 rounded-2xl p-3 text-center border border-border/30">
          <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Total Change</p>
          <p className={`text-xl font-black ${netChange >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
            {netChange >= 0 ? '+' : ''}{netChange.toFixed(1)}%
          </p>
        </div>
        <div className="bg-muted/30 rounded-2xl p-3 text-center border border-border/30">
          <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Stability</p>
          <p className="text-xl font-black text-foreground">{paddedPts.length > 5 ? 'High' : 'Stable'}</p>
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function MarketsPage() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [marketList, setMarketList] = useState<Market[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'report_required' | 'auth_required' | 'wallet_required' | 'ai_unavailable' | 'error'>('idle')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null)
  const [history, setHistory] = useState<any[]>([])
  const [isSyncing, setIsSyncing] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [nextRefreshAt, setNextRefreshAt] = useState<string | null>(null)
  const [cooldownResolved, setCooldownResolved] = useState(false)
  const [selectedMarketForModal, setSelectedMarketForModal] = useState<Market | null>(null)
  const [showUnlockModal, setShowUnlockModal] = useState(false)
  const [isUnlocking, setIsUnlocking] = useState(false)
  const [now, setNow] = useState(new Date())
  const router = useRouter()

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const handleSyncMarkets = async () => {
    setIsSyncing(true)
    await Promise.all([loadProbability(), loadAssessmentHistory(), loadMarkets(true)])
    setIsSyncing(false)
  }

  const saveToCache = (key: string, data: any) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(data))
    }
  }

  const loadFromCache = (key: string) => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(key)
      if (saved) {
        try {
          return JSON.parse(saved)
        } catch {
          return null
        }
      }
    }
    return null
  }

  const mergeReportHistory = (existing: any[], reports: any[]) => {
    const map = new Map<string, any>()
    existing.forEach(p => { if (p.date) map.set(p.date, p) })
    reports.forEach(rpt => {
      const dateKey = rpt.createdAt ? new Date(rpt.createdAt).toISOString().slice(0, 10) : null
      if (!dateKey) return
      const score = typeof rpt.riskScore === 'number' ? Math.max(0, Math.min(100, 100 - rpt.riskScore)) : null
      if (score === null) return
      if (!map.has(dateKey)) {
        map.set(dateKey, {
          date: dateKey,
          probability: score,
          label: `Report #${String(rpt._id ?? '').slice(-4).toUpperCase()}`,
          annotationType: 'report',
        })
      }
    })
    return Array.from(map.values()).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  }

  const loadProbability = async () => {
    if (!BACKEND_URL) return
    try {
      await ensureAnonymousProfile()
      const res = await fetch(`${BACKEND_URL}/api/prediction/probability`, {
        method: 'GET',
        headers: getAuthHeaders(),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return
      if (typeof data?.days_remaining === 'number') {
        setDaysRemaining(data.days_remaining)
        saveToCache('msai_days_remaining', data.days_remaining)
      }
      if ('nextRefreshAvailableAt' in data && data.nextRefreshAvailableAt) {
        setNextRefreshAt(data.nextRefreshAvailableAt)
        saveToCache('msai_next_refresh_at', data.nextRefreshAvailableAt)
      }
      if (Array.isArray(data?.history)) {
        setHistory(prev => {
          const merged = mergeReportHistory([...prev, ...data.history], [])
          saveToCache('msai_market_history', merged)
          return merged
        })
      }
    } catch { /* ignore */ }
    finally {
      setCooldownResolved(true)
    }
  }

  const loadAssessmentHistory = async () => {
    if (!BACKEND_URL) return
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null
      const address = getWalletAddress()
      const authHdrs = token ? { Authorization: `Bearer ${token}` } : getAuthHeaders()
      const res = await fetch(`${BACKEND_URL}/api/assessment/reports`, {
        headers: {
          'Content-Type': 'application/json',
          ...authHdrs,
          ...(address ? { 'x-wallet-address': address } : {}),
        },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return
      const reports: any[] = Array.isArray(data.reports) ? data.reports : []
      setHistory(prev => {
        const merged = mergeReportHistory(prev, reports)
        saveToCache('msai_market_history', merged)
        return merged
      })
    } catch { /* ignore */ }
  }

  const processServerMarkets = (serverMarkets: Market[]) => {
    setMarketList(prev => {
      const historyMap = new Map<string, Market>()
      prev.forEach(m => { if (m.status !== 'open') historyMap.set(m.id, m) })
      const finalMap = new Map<string, Market>()
      serverMarkets.forEach((sm: Market) => {
        if (sm.status !== 'open') finalMap.set(sm.id, sm)
        else finalMap.set(sm.id, historyMap.has(sm.id) ? historyMap.get(sm.id)! : sm)
      })
      historyMap.forEach((m, id) => { if (!finalMap.has(id)) finalMap.set(id, m) })
      const merged = Array.from(finalMap.values())
      merged.sort((a, b) => {
        if (a.status === 'open' && b.status === 'open') return 0
        if (a.status === 'open') return -1
        if (b.status === 'open') return 1
        return 0
      })
      saveToCache('msai_market_list', merged)
      return merged
    })
  }

  const loadMarkets = async (forceRefresh = false) => {
    if (isSyncing) return
    setIsSyncing(true)

    if (!BACKEND_URL) {
      setStatus('error')
      setStatusMessage('Backend URL is not configured.')
      setIsSyncing(false)
      return
    }
    if (!forceRefresh && status !== 'ready') setStatus('loading')
    try {
      await ensureAnonymousProfile()
      try {
        const wallet = await getTokenWallet()
        const bal = Number(wallet?.tokenBalance || 0)
        setWalletBalance(bal)
        saveToCache('msai_wallet_balance', bal)
      } catch { /* ignore */ }
      const walletToken = getWalletToken()
      const walletAddress = getWalletAddress()
      if (!walletToken || !walletAddress) {
        setStatus('wallet_required')
        setIsSyncing(false)
        return
      }

      const res = await fetch(`${BACKEND_URL}/api/markets/personalized${forceRefresh ? '?refresh=1' : ''}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          ...getAuthHeaders(),
          'X-Wallet-Token': walletToken,
          'X-Wallet-Address': walletAddress,
        },
      })
      const data = await res.json().catch(() => ({}))
      
      if (res.status === 429) {
        if (data?.nextRefreshAvailableAt) {
          setNextRefreshAt(data.nextRefreshAvailableAt)
          saveToCache('msai_next_refresh_at', data.nextRefreshAvailableAt)
        }
        const lockedUnlockCredits = Number(data?.unlockCredits || 0)
        saveToCache('msai_unlock_credits', lockedUnlockCredits)
        
        const serverMarkets = Array.isArray(data?.markets) ? data.markets : []
        if (serverMarkets.length > 0) processServerMarkets(serverMarkets)
        
        setStatus('ready')
        setStatusMessage(null)
        setCooldownResolved(true)
        setIsSyncing(false)
        return
      }

      if (!res.ok) {
        if (res.status === 401) {
          const nextStatus = data?.code === 'WALLET_REQUIRED' ? 'wallet_required' : 'auth_required'
          if (marketList.length === 0) setStatus(nextStatus)
          else setStatusMessage(data?.code === 'WALLET_REQUIRED' ? 'Wallet connection required for fresh data.' : 'Authentication required for fresh data.')
          setIsSyncing(false)
          return
        }
        if (res.status === 404 || (res.status === 409 && data?.code === 'REPORT_REQUIRED')) {
          if (marketList.length === 0) setStatus('report_required')
          else setStatusMessage('New assessment required for fresh markets.')
          setCooldownResolved(true)
          setIsSyncing(false)
          return
        }
        if (marketList.length === 0) setStatus('error')
        setStatusMessage(data?.message || 'Failed to load fresh markets.')
        setCooldownResolved(true)
        setIsSyncing(false)
        return
      }
      
      if ('nextRefreshAvailableAt' in data && data.nextRefreshAvailableAt) {
        setNextRefreshAt(data.nextRefreshAvailableAt)
        saveToCache('msai_next_refresh_at', data.nextRefreshAvailableAt)
      }
      if (typeof data?.unlockCredits === 'number') {
        saveToCache('msai_unlock_credits', data.unlockCredits)
      }

      const serverMarkets = Array.isArray(data?.markets) ? data.markets : []
      processServerMarkets(serverMarkets)
      setStatus('ready')
      setStatusMessage(null)
      setCooldownResolved(true)
    } catch (err: any) {
      console.error('loadMarkets Error:', err)
      if (marketList.length === 0) setStatus('error')
      setStatusMessage(err.message || 'Market synchronization failed.')
    } finally {
      setIsSyncing(false)
    }
  }

  useEffect(() => {
    // Load from cache instantly
    const cachedMarkets = loadFromCache('msai_market_list')
    if (cachedMarkets) {
      setMarketList(cachedMarkets)
      setStatus('ready')
    }

    const cachedHistory = loadFromCache('msai_market_history')
    if (cachedHistory) setHistory(cachedHistory)

    const cachedDays = loadFromCache('msai_days_remaining')
    if (typeof cachedDays === 'number') setDaysRemaining(cachedDays)

    const cachedBalance = loadFromCache('msai_wallet_balance')
    if (typeof cachedBalance === 'number') setWalletBalance(cachedBalance)

    const cachedRefresh = loadFromCache('msai_next_refresh_at')
    if (cachedRefresh) setNextRefreshAt(cachedRefresh)

    const cachedUnlockCredits = loadFromCache('msai_unlock_credits')
    if (typeof cachedUnlockCredits === 'number' && !(cachedRefresh && new Date(cachedRefresh) > new Date())) {
      // Unused legacy credits
    }

    // Load fresh data
    void loadProbability()
    void loadAssessmentHistory()
    void loadMarkets()

    // Auto-refresh when waiting for a report
    const reportRequiredInterval = setInterval(() => {
      // Use functional state update or just check the ref-like current status
      // In Next.js client component state is available here directly in closure
      // but status might be stale in this effect. Actually it's better to add status to deps.
    }, 10000);

    return () => clearInterval(reportRequiredInterval);
  }, [])

  // Optimized refresh effect when status is report_required
  useEffect(() => {
    if (status !== 'report_required') return;
    
    const poller = setInterval(() => {
      console.log('🔄 Checking for new report to unlock markets...');
      void loadMarkets();
    }, 10000);
    
    return () => clearInterval(poller);
  }, [status]);

  useEffect(() => {
    if (!BACKEND_URL) return
    let socket: Socket | null = null
    const connect = async () => {
      try { await ensureAnonymousProfile() } catch { /* ignore */ }
      const auth = getAuthHeaders().Authorization || ''
      const token = auth.replace('Bearer ', '').trim()
      if (!token) return
      socket = io(BACKEND_URL, { query: { token } })
      socket.on('predictionProbabilityUpdate', (payload) => {
        if (typeof payload?.daysRemaining === 'number') {
          setDaysRemaining(payload.daysRemaining)
          saveToCache('msai_days_remaining', payload.daysRemaining)
        }
        if (payload?.nextRefreshAvailableAt) {
          setNextRefreshAt(payload.nextRefreshAvailableAt)
          saveToCache('msai_next_refresh_at', payload.nextRefreshAvailableAt)
        }
        if (typeof payload?.probability === 'number') {
          const today = new Date().toISOString().slice(0, 10)
          setHistory(prev => {
            const last = prev[prev.length - 1]
            const updated = last && last.date === today
              ? [...prev.slice(0, -1), { date: today, probability: payload.probability }]
              : [...prev, { date: today, probability: payload.probability }]
            saveToCache('msai_market_history', updated)
            return updated
          })
        }
      })
    }
    void connect()
    return () => { if (socket) socket.disconnect() }
  }, [])

  const handlePredict = (id: string, prediction: 'yes' | 'no', amount: number) => {
    if (walletBalance !== null && amount > walletBalance) {
      setStatusMessage('Insufficient tokens.')
      return
    }
    const commitPrediction = async () => {
      try {
        const walletToken = getWalletToken()
        const walletAddress = getWalletAddress()

        const spendResponse = await fetch(`${BACKEND_URL}/api/tokens/spend`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ amount, location: 'Market Prediction' }),
        })
        const spendData = await spendResponse.json().catch(() => ({}))
        if (!spendResponse.ok) {
          throw new Error(spendData?.message || 'Failed to spend tokens')
        }

        const predictResponse = await fetch(`${BACKEND_URL}/api/markets/${id}/predict`, {
          method: 'POST',
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json',
            ...(walletToken ? { 'X-Wallet-Token': walletToken } : {}),
            ...(walletAddress ? { 'X-Wallet-Address': walletAddress } : {}),
          },
          body: JSON.stringify({ prediction, amount })
        })
        const predictData = await predictResponse.json().catch(() => ({}))
        if (!predictResponse.ok) {
          throw new Error(predictData?.message || 'Failed to save prediction')
        }
        if (typeof predictData?.unlockCredits === 'number') {
          saveToCache('msai_unlock_credits', predictData.unlockCredits)
        }
      } catch (err) {
        console.error('Failed to report prediction to DB.', err)
        setStatusMessage(err instanceof Error ? err.message : 'Failed to save prediction.')
        return
      }

      setWalletBalance(p => {
        const nextBalance = typeof p === 'number' ? Math.max(0, p - amount) : p
        if (typeof nextBalance === 'number') saveToCache('msai_wallet_balance', nextBalance)
        return nextBalance
      })
      
      // Perform seamless mechanical swipe out
      setCurrentIndex(prev => prev + 1)
      
      setTimeout(() => {
        const carousel = document.getElementById('market-carousel')
        if (carousel) carousel.style.transition = 'none'
        
        setMarketList(prev => {
          const newList = prev.map(m =>
            m.id === id ? { ...m, status: 'pending' as const, userPrediction: prediction, userAmount: amount } : m
          )
          saveToCache('msai_market_list', newList)
          return newList
        })
        setCurrentIndex(prev => Math.max(0, prev - 1))
        
        setTimeout(() => {
          if (carousel) carousel.style.transition = ''
        }, 50)
      }, 700)
    }
    void commitPrediction()
  }

  const handleUnlockAndRefresh = async () => {
    if (!isCooldownLocked) {
      setShowUnlockModal(false)
      setNextRefreshAt(null)
      saveToCache('msai_next_refresh_at', null)
      setStatusMessage(null)
      await loadMarkets(true)
      return
    }

    try {
      setIsUnlocking(true)
      setShowUnlockModal(false)
      await spendTokens(50, 'Market Unlock')
      const response = await fetch(`${BACKEND_URL}/api/markets/unlock`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (data?.message === 'Unlock is only available during cooldown.') {
          setShowUnlockModal(false)
          setNextRefreshAt(null)
          saveToCache('msai_next_refresh_at', null)
          setStatusMessage(null)
          await loadMarkets(true)
          return
        }
        throw new Error(data?.message || 'Failed to unlock markets.')
      }
      const nextBalance = Number(data?.tokenBalance ?? walletBalance ?? 0)
      const nextUnlockCredits = Number(data?.unlockCredits || 0)
      setWalletBalance(() => {
        const updatedBalance = typeof walletBalance === 'number' ? Math.max(0, walletBalance - 50) : nextBalance
        saveToCache('msai_wallet_balance', updatedBalance)
        return updatedBalance
      })
      setCurrentIndex(0)
      saveToCache('msai_unlock_credits', nextUnlockCredits)
      setShowUnlockModal(false)
      setStatusMessage(null)
      if (Array.isArray(data?.markets) && data.markets.length > 0) {
        processServerMarkets(data.markets)
      } else {
        await loadMarkets(true)
      }
    } catch (err) {
      console.error(err)
      setStatusMessage(err instanceof Error ? err.message : 'Failed to unlock markets.')
    } finally {
      setIsUnlocking(false)
    }
  }

  const isCooldownLocked = !!(nextRefreshAt && now < new Date(nextRefreshAt))
  const historyMarkets = marketList.filter(m => m.status === 'pending' || m.status === 'resolved')
  
  const openMarkets = (cooldownResolved ? marketList : [])
    .filter(m => m.status === 'open')
    
  // No-op - removed isPredictionLocked

  useEffect(() => {
    if (openMarkets.length === 0) {
      setCurrentIndex(0)
      return
    }
    if (currentIndex > openMarkets.length - 1) {
      setCurrentIndex(0)
    }
  }, [currentIndex, openMarkets.length])

  // Manual sync function removed in favor of manual unlock flow.

  return (
    <div className="min-h-screen bg-transparent">
      <div className="px-6 py-8 max-w-6xl mx-auto space-y-10">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-10 w-10 rounded-full shrink-0 border border-border/40 hover:bg-muted/50">
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h1 className="text-5xl font-black tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                Markets
              </h1>
            </div>
            <p className="text-muted-foreground font-medium pl-14">
              Live odds based on your daily mental health signals.
            </p>
          </div>
          <Button onClick={handleSyncMarkets} variant="outline" className="rounded-2xl border-2 font-bold px-6 h-12 shadow-sm transition-all hover:bg-muted/50">
            <RefreshCw className={`w-4 h-4 mr-2 ${isSyncing ? 'animate-spin text-primary' : ''}`} />
            {isSyncing ? 'Syncing...' : 'Sync Markets'}
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chart Card */}
          <Card className="lg:col-span-2 p-8 rounded-[2.5rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-xl">
             <div className="flex items-center justify-between mb-6">
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Wellness Forecast</span>
                <div className="flex items-center gap-2">
                   <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                   <span className="text-[10px] font-black tracking-widest text-emerald-500">LIVE</span>
                </div>
             </div>
             <InteractiveProbabilityChart data={history} />
          </Card>

          {/* Side Cards */}
          <div className="space-y-4 flex flex-col justify-between h-full min-h-[500px]">
            <Card className="p-6 rounded-[2rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-xl flex flex-col justify-between h-[calc(33%-8px)]">
               <div>
                  <span className="text-[9px] font-black uppercase tracking-[0.3em] text-primary mb-3 block">Chance of Winning</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl font-black text-foreground">{history.length > 0 ? history[history.length - 1].probability : '--'}</span>
                    <span className="text-sm font-black uppercase text-muted-foreground">%</span>
                  </div>
               </div>
               <div className="h-1 w-full bg-muted/20 rounded-full overflow-hidden">
                 <div className="h-full bg-primary" style={{ width: `${history.length > 0 ? history[history.length - 1].probability : 0}%` }} />
               </div>
            </Card>

            <Card className="p-6 rounded-[2rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-xl flex flex-col justify-between h-[calc(33%-8px)]">
               <div>
                  <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-3 block">Market Expiry</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl font-black text-foreground">{typeof daysRemaining === 'number' ? daysRemaining : '--'}</span>
                    <span className="text-xs font-black uppercase text-muted-foreground">Days</span>
                  </div>
               </div>
               <div className="h-1 w-full bg-muted/20 rounded-full overflow-hidden">
                 <div className="h-full bg-amber-500" style={{ width: `${daysRemaining ? (daysRemaining / 21) * 100 : 0}%` }} />
               </div>
            </Card>

            <Card className="p-6 rounded-[2rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-xl flex flex-col justify-between h-[calc(33%-8px)]">
               <div>
                  <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-3 block">Balance</span>
                  <div className="flex items-center gap-3">
                    <span className="text-4xl font-black text-emerald-500">{walletBalance ?? 0}</span>
                    <Zap className="w-5 h-5 text-emerald-500" />
                  </div>
               </div>
               <Button onClick={() => router.push('/app/rewards')} className="w-full h-10 rounded-xl bg-primary text-white font-black uppercase tracking-widest text-[9px]">
                  Add Funds
               </Button>
            </Card>
          </div>
        </div>

        {/* Markets Controls */}
        {status === 'ready' && (
          <div className="space-y-16">
            
            <div className="flex flex-col items-center gap-12 px-2 text-center">
               <div className="space-y-2">
                 <h2 className="text-4xl font-black uppercase tracking-tighter">Wellness Hub</h2>
                 <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-loose">
                   Your personalized predicts derived from AI report (24h refresh)
                 </p>
               </div>

                {/* Prediction Controls: ONLY show if 0 open predictions available */}
                {status === 'ready' && openMarkets.length === 0 && (
                  <div className="flex flex-col items-center gap-6 animate-in fade-in zoom-in duration-500">
                    <Button 
                      onClick={() => setShowUnlockModal(true)}
                      disabled={isUnlocking}
                      className="group relative h-16 px-14 rounded-[2rem] transition-all duration-300 shadow-2xl flex items-center gap-4 overflow-hidden border-none bg-indigo-600 hover:bg-zinc-400 active:bg-zinc-500 shadow-indigo-500/20"
                    >
                      <Zap className="w-6 h-6 text-white" />
                      <span className="text-xl font-black uppercase tracking-[0.25em] text-white">
                        {isUnlocking ? 'Unlocking...' : 'Generate More Prediction'}
                      </span>
                    </Button>

                    {(() => {
                      const next = nextRefreshAt ? new Date(nextRefreshAt) : null
                      const timeLeft = next ? Math.max(0, next.getTime() - now.getTime()) : 0
                      const hours = Math.floor(timeLeft / (1000 * 60 * 60))
                      const minutes = Math.floor((timeLeft / (1000 * 60)) % 60)
                      const seconds = Math.floor((timeLeft / 1000) % 60)
                      const timeStr = [hours, minutes, seconds].map(v => v.toString().padStart(2, '0')).join(':')
                      
                      return (
                        <div className="flex flex-col items-center gap-4 w-full max-w-lg mt-4">
                          <div className="flex flex-col items-center gap-3">
                            <p className="text-sm font-black text-rose-500 uppercase tracking-[0.2em] text-center px-4 leading-relaxed">
                              Question limit exhausted | Next free in : {timeStr}
                            </p>
                            <div className="h-1 w-full bg-red-600 rounded-full shadow-[0_0_15px_rgba(220,38,38,0.5)]" />
                          </div>
                          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-80">
                            Pay 50 tokens to unlock 1 extra prediction now
                          </p>
                        </div>
                      )
                    })()}
                  </div>
                )}

               <div className="w-full flex items-center justify-between border-t-2 border-border/20 pt-12">
                 <div className="flex flex-col">
                   <h2 className="text-2xl font-black uppercase tracking-[0.4em] text-foreground/90">Prediction history</h2>
                   <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.3em] mt-2">Historical wellness tracking</p>
                 </div>
                 <Button 
                  onClick={() => setShowHistoryModal(true)}
                  variant="outline"
                  className="h-14 px-10 rounded-2xl border-2 font-black uppercase tracking-widest text-[11px] flex items-center gap-3 transition-all hover:bg-muted bg-card shadow-sm"
                 >
                   <Clock className="w-4 h-4 text-primary" />
                   View History ({historyMarkets.length})
                 </Button>
               </div>
            </div>

            {openMarkets.length > 0 && (
              <div className="space-y-6">
                 <div className="flex items-center justify-between px-2">
                    <h2 className="text-sm font-black uppercase tracking-[0.4em] text-foreground/70">Active Markets</h2>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))} className="p-2.5 rounded-xl border border-border/40 hover:bg-muted/50 transition-all">
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <span className="text-xs font-black px-2">{currentIndex + 1} / {openMarkets.length}</span>
                      <button onClick={() => setCurrentIndex(Math.min(openMarkets.length - 1, currentIndex + 1))} className="p-2.5 rounded-xl border border-border/40 hover:bg-muted/50 transition-all">
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                 </div>
                 <div className="relative overflow-hidden">
                    <div id="market-carousel" className="flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${currentIndex * 100}%)` }}>
                       {openMarkets.map(m => (
                         <div key={m.id} className="w-full flex-shrink-0 px-1">
                           <MarketCard 
                             market={m} 
                             onPredict={handlePredict} 
                             onKnowMore={setSelectedMarketForModal} 
                             walletBalance={walletBalance} nextRefreshAt={nextRefreshAt} 
                           />
                         </div>
                       ))}
                    </div>
                 </div>
              </div>
            )}
          </div>
        )}

        {selectedMarketForModal && (
          <KnowMoreModal 
            market={selectedMarketForModal} 
            onClose={() => setSelectedMarketForModal(null)} 
          />
        )}

        {showHistoryModal && (
          <PredictionHistoryModal
            markets={historyMarkets}
            onClose={() => setShowHistoryModal(false)}
            onKnowMore={(m) => { setSelectedMarketForModal(m); }}
            walletBalance={walletBalance}
            nextRefreshAt={nextRefreshAt}
          />
        )}

        {showUnlockModal && (
          <UnlockModal
            onConfirm={handleUnlockAndRefresh}
            onClose={() => setShowUnlockModal(false)}
            walletBalance={walletBalance}
          />
        )}

        {/* Non-Ready States */}
        {status !== 'ready' && (
          <Card className="p-20 rounded-[3rem] text-center border-2 border-dashed border-border/40 bg-card/20 backdrop-blur-3xl">
             <div className="max-w-md mx-auto space-y-6">
                <div className="w-20 h-20 rounded-3xl bg-muted/40 flex items-center justify-center mx-auto">
                   {status === 'loading' ? <RefreshCw className="w-10 h-10 animate-spin text-primary" /> : <AlertCircle className="w-10 h-10 text-muted-foreground/40" />}
                </div>
                <h2 className="text-3xl font-black tracking-tight">{status === 'loading' ? 'Loading Markets...' : 'Access Limited'}</h2>
                <p className="text-muted-foreground font-medium">
                   {status === 'report_required' ? 'Please complete your assessment to generate personalized markets.' :
                    status === 'wallet_required' ? 'Link your wallet to participate in markets.' :
                    statusMessage || 'Markets will appear here once your profile is synchronized.'}
                </p>
                <div className="pt-4">
                   {status === 'report_required' && <Button onClick={() => router.push('/app/check-in')} className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest">Start Assessment</Button>}
                   {status === 'wallet_required' && <Button onClick={() => router.push('/signup')} className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest">Connect Wallet</Button>}
                   {status === 'error' && <Button onClick={() => loadMarkets(true)} className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest">Retry</Button>}
                </div>
             </div>
          </Card>
        )}
      </div>
    </div>
  )
}
