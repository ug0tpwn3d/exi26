'use client'

import { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Wallet, ArrowDownRight, ArrowUpRight, Zap, Activity, ArrowLeft, ShieldCheck, AlertTriangle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { getTokenTransactions, getTokenWallet, getToken, isValidJWT } from '@/lib/api'
import PurchaseTokens from '@/components/PurchaseTokens'
import ConnectWalletButton from '@/components/ConnectWalletButton'

interface TokenWalletSummary {
  tokenBalance: number
  totalWithdrawn: number
  lastWithdrawalAt: string | null
  currency: string
  rate: number
  cashEquivalent: number
}

interface TokenTransaction {
  id: string
  type: 'add' | 'withdraw' | 'spend'
  tokens: number
  cashAmount: number
  location?: string
  createdAt: string
}





function AnimatedBalance({ balance }: { balance: number }) {
  const [displayBalance, setDisplayBalance] = useState(0)
  
  useEffect(() => {
    const duration = 1500
    const startTime = Date.now()
    
    const animate = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)
      const easeOut = 1 - Math.pow(1 - progress, 3)
      setDisplayBalance(Math.floor(easeOut * balance))
      
      if (progress < 1) {
        requestAnimationFrame(animate)
      }
    }
    
    requestAnimationFrame(animate)
  }, [balance])
  
  return <span>{displayBalance.toLocaleString()}</span>
}

function formatDate(timestamp: string) {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return 'Unknown date'
  return date.toLocaleString()
}

function TransactionRow({ transaction, currency }: { transaction: TokenTransaction; currency: string }) {
  const isAdd = transaction.type === 'add'
  const isSpend = transaction.type === 'spend'
  const isWithdraw = transaction.type === 'withdraw'
  const Icon = isAdd ? ArrowDownRight : (isSpend ? Zap : ArrowUpRight)
  
  let baseTitle = 'Credits Transaction'
  if (isAdd) baseTitle = 'Credits Added'
  else if (isSpend) baseTitle = 'Credits Spent'
  else if (isWithdraw) baseTitle = 'Credits Withdrawn'

  const locationLabel = transaction.location ? ` (${transaction.location})` : ''
  const fullTitle = `${baseTitle}${locationLabel}`

  const sign = isAdd ? '+' : '-'
  const tokensColor = isAdd ? 'text-emerald-500' : 'text-rose-500'
  const iconBg = isAdd ? 'bg-emerald-500/10 border-emerald-500/20' : (isSpend ? 'bg-primary/10 border-primary/20' : 'bg-rose-500/10 border-rose-500/20')
  const iconColor = isAdd ? 'text-emerald-500' : (isSpend ? 'text-primary' : 'text-rose-500')
  
  const cashLabel = isAdd || isSpend ? '' : `${currency} ${transaction.cashAmount.toFixed(2)}`

  return (
    <div className="flex items-center justify-between p-8 hover:bg-white/5 transition-colors">
      <div className="flex items-center gap-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${iconBg}`}>
          <Icon className={`w-6 h-6 ${iconColor}`} />
        </div>
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-foreground">{fullTitle}</p>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 mt-1">{formatDate(transaction.createdAt)}</p>
        </div>
      </div>
      <div className="text-right">
        <p className={`text-lg font-black tracking-tighter ${tokensColor}`}>
          {sign}{transaction.tokens} <span className="text-[10px] uppercase tracking-widest">Credits</span>
        </p>
        {cashLabel && <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/40 mt-1">{cashLabel}</p>}
      </div>
    </div>
  )
}



export default function RewardsPage() {
  const router = useRouter()
  const [wallet, setWallet] = useState<TokenWalletSummary | null>(null)
  const [transactions, setTransactions] = useState<TokenTransaction[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showPurchase, setShowPurchase] = useState(false)
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [hasSession, setHasSession] = useState(false)

  // Check for valid JWT session on mount
  useEffect(() => {
    setHasSession(isValidJWT(getToken()))
  }, [])

  const totalBalance = wallet?.tokenBalance ?? 0
  const totalAdded = transactions
    .filter(tx => tx.type === 'add')
    .reduce((sum, tx) => sum + tx.tokens, 0)
  const totalWithdrawnTokens = transactions
    .filter(tx => tx.type === 'withdraw')
    .reduce((sum, tx) => sum + tx.tokens, 0)
  const totalTransactions = transactions.length
  
  useEffect(() => {
    let active = true
    const loadWallet = async () => {
      setError(null)
      try {
        const [walletData, txData] = await Promise.all([getTokenWallet(), getTokenTransactions()])
        if (active) {
          setWallet(walletData)
          setTransactions(txData?.transactions || [])
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load wallet')
      } finally {
        // loading state removed
      }
    }

    loadWallet()
    return () => {
      active = false
    }
  }, [])

  // Removed manual token manipulation handlers for production security
  
  return (
    <div className="min-h-screen bg-transparent relative selection:bg-primary/30">
       <div className="pointer-events-none fixed inset-0 z-0 bg-mesh-colorful" />
       
       <div className="max-w-4xl mx-auto space-y-12 px-4 py-20 relative z-10 animate-in fade-in slide-in-from-bottom-8 duration-1000">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 border-b border-white/10 pb-12 transition-all">
          <div className="space-y-4">
            <div className="flex items-center gap-6">
              <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-12 w-12 rounded-full shrink-0 border border-white/10 hover:bg-white/5 bg-transparent">
                <ArrowLeft className="w-6 h-6" />
              </Button>
              <h1 className="text-7xl font-black tracking-tighter text-foreground leading-none">
                Rewards
              </h1>
            </div>
            <p className="text-sm font-black uppercase tracking-[0.4em] text-muted-foreground/60 flex items-center gap-3 pl-16">
              <Wallet className="w-4 h-4 text-primary" />
              Manage your credits and transaction history.
            </p>
          </div>
          {/* Session Status + Login */}
          <div className="flex items-center gap-4">
            {hasSession ? (
              <div className="flex items-center gap-2 px-5 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-black uppercase tracking-widest text-emerald-500">Session Active</span>
              </div>
            ) : (
              <div className="flex flex-col gap-3 items-end">
                <div className="flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/10 border border-amber-500/20">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-black uppercase tracking-widest text-amber-500">Login required for payments</span>
                </div>
                <ConnectWalletButton onLoginSuccess={() => setHasSession(true)} />
              </div>
            )}
          </div>
        </div>

        {/* Balance Card Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <Card className="lg:col-span-8 p-10 rounded-[3rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-2xl relative overflow-hidden group">
            <div className="absolute -top-20 -right-20 w-64 h-64 bg-primary/10 blur-[100px] rounded-full pointer-events-none" />
            <div className="relative z-10">
              <div className="flex items-center gap-4 mb-10">
                <div className="w-16 h-16 rounded-[1.5rem] bg-primary/10 flex items-center justify-center border border-primary/20 shadow-inner group-hover:scale-110 transition-transform duration-500">
                  <Wallet className="w-8 h-8 text-primary" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground/60 mb-1">Current Balance</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-6xl font-black tracking-tighter text-foreground">
                      <AnimatedBalance balance={totalBalance} />
                    </span>
                    <span className="text-2xl font-black text-muted-foreground/30">Credits</span>
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-6 pt-10 border-t border-white/10">
                {[
                  { label: 'Earned', value: `+${totalAdded}`, color: 'text-emerald-500' },
                  { label: 'Withdrawn', value: `-${totalWithdrawnTokens}`, color: 'text-rose-500' },
                  { label: 'Transactions', value: totalTransactions, color: 'text-foreground' }
                ].map(stat => (
                  <div key={stat.label} className="space-y-1">
                    <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground/50">{stat.label}</p>
                    <p className={`text-xl font-black ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-4 p-10 rounded-[3rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-2xl relative overflow-hidden group flex flex-col justify-between">
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
               <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground/60 mb-6 block">Credit Value</span>
               <div className="space-y-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl font-black tracking-tighter text-foreground">
                      {wallet?.rate ? wallet.rate.toFixed(2) : "1.00"}
                    </span>
                    <span className="text-sm font-black text-muted-foreground/40 uppercase">{wallet?.currency || 'INR'}/U</span>
                  </div>
               </div>
            </div>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
          <Button
            onClick={() => {
              setShowPurchase(!showPurchase)
              setShowWithdraw(false)
            }}
            className={`h-28 rounded-[2rem] font-black uppercase tracking-[.2em] transition-all border-2 text-2xl ${
              showPurchase 
                ? 'bg-primary text-primary-foreground border-primary shadow-2xl scale-105' 
                : 'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-700'
            }`}
          >
            {showPurchase ? 'Cancel' : 'Purchase Credits'}
          </Button>
          <Button
            onClick={() => {
              setShowWithdraw(!showWithdraw)
              setShowPurchase(false)
            }}
            className={`h-28 rounded-[2rem] font-black uppercase tracking-[.2em] transition-all border-2 text-2xl ${
              showWithdraw 
                ? 'bg-rose-500 text-white border-rose-500 shadow-2xl scale-105' 
                : 'bg-card/40 text-foreground border-border/40 hover:bg-rose-500/10 hover:border-rose-500/20'
            }`}
          >
            Withdraw
          </Button>
        </div>
        {showPurchase && (
          <div className="animate-in zoom-in-95 duration-500 mt-10">
             <div className="bg-card/40 backdrop-blur-3xl rounded-[3.5rem] p-4 border border-white/5 shadow-2xl overflow-hidden">
                <PurchaseTokens />
             </div>
             {error && <p className="text-sm font-black uppercase tracking-widest text-destructive text-center mt-6 animate-shake">{error}</p>}
          </div>
        )}

        {showWithdraw && (
          <div className="animate-in zoom-in-95 duration-500 mt-10">
             <div className="bg-card/40 backdrop-blur-3xl rounded-[3.5rem] p-10 border border-white/5 shadow-2xl text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-6 italic">Secure Withdrawal Request</p>
                <div className="flex flex-col gap-6 items-center">
                  <span className="text-xs font-black uppercase text-rose-400">Manual withdrawal via dashboard is temporarily disabled.</span>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/40 leading-relaxed max-w-sm">
                    For your security, rewards are now disbursed by wellness specialists within 24-48h of request review.
                  </p>
                  <Button className="mt-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-black uppercase tracking-widest h-12 rounded-xl px-10 pointer-events-none">
                    Review Required
                  </Button>
                </div>
             </div>
          </div>
        )}
        
        {/* Token Activity */}
        <Card className="rounded-[4rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-2xl overflow-hidden">
          <div className="p-10 border-b border-white/10 flex items-center justify-between">
             <div className="flex items-center gap-4">
                <Activity className="w-6 h-6 text-primary" />
                <h3 className="text-2xl font-black tracking-tighter uppercase">Transaction History</h3>
             </div>
             <div className="flex gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <div className="w-2 h-2 rounded-full bg-primary/40" />
                <div className="w-2 h-2 rounded-full bg-rose-500/40" />
             </div>
          </div>
          <div className="divide-y divide-white/5">
            {transactions.length === 0 && (
              <div className="p-24 text-center">
                <Zap className="w-12 h-12 text-muted-foreground/10 mx-auto mb-6" />
                <p className="text-xs font-black uppercase tracking-[0.6em] text-muted-foreground/20 italic">No transactions found</p>
              </div>
            )}
            {transactions.map((transaction) => (
              <TransactionRow key={transaction.id} transaction={transaction} currency={wallet?.currency || 'INR'} />
            ))}
          </div>
        </Card>
        
      </div>
    </div>
  )
}
