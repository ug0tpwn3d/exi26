'use client'

import { useState, useEffect, Suspense, useRef } from 'react'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MapPin, Users, TrendingUp, TrendingDown, Building2, Activity, ArrowLeft } from 'lucide-react'
import { ensureAnonymousProfile, getAuthHeaders } from '@/lib/api'
import { useRouter } from 'next/navigation'

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL

interface WeeklyPoint {
  label: string
  score: number | null
  avg?: number
}

function formatDateLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

interface StateIndex {
  name: string
  index: number | null
  status: string
  trend: string
}

interface CampusSummary {
  campusName: string
  campusSlug: string
  participants: number
  index: number | null
}



function TrendsInteractiveChart({ data }: { data: WeeklyPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  if (!data || data.length === 0) {
    return (
      <div className="h-64 w-full flex flex-col items-center justify-center rounded-3xl border border-dashed border-border/50 bg-muted/10 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-muted/50 flex items-center justify-center">
          <Activity className="w-6 h-6 text-muted-foreground/50" />
        </div>
        <p className="text-sm font-black uppercase tracking-widest text-muted-foreground/60">No Data Yet</p>
      </div>
    )
  }

  const PAD = { left: 50, right: 30, top: 40, bottom: 40 }
  const W = 650
  const H = 240
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  const xAt = (i: number) => {
    if (data.length <= 1) return PAD.left + chartW / 2
    return PAD.left + (i / (data.length - 1)) * chartW
  }

  const yAt = (val: number | null) => {
    const numericVal = val === null ? 0 : isNaN(val) ? 0 : val
    const clamped = Math.max(0, Math.min(100, numericVal))
    return PAD.top + chartH - (clamped / 100) * chartH
  }

  const segments: any[] = []
  const validPoints = data.map((d, i) => ({ ...d, i })).filter(d => d.score !== null)
  for (let idx = 0; idx < validPoints.length - 1; idx++) {
    const p1 = validPoints[idx]
    const p2 = validPoints[idx+1]
    segments.push({
      x1: xAt(p1.i), y1: yAt(p1.score!),
      x2: xAt(p2.i), y2: yAt(p2.score!),
    })
  }

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current || data.length === 0) return
    const rect = svgRef.current.getBoundingClientRect()
    const relX = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < data.length; i++) {
      const d = Math.abs(xAt(i) - relX)
      if (d < bestDist) { bestDist = d; best = i }
    }
    setHoverIdx(best)
  }

  return (
      <div className="relative w-full rounded-[2rem] bg-background/50 border border-white/5 overflow-hidden p-2">
        <svg
          ref={svgRef}
          className="w-full h-auto"
          viewBox={`0 0 ${W} ${H}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          style={{ maxHeight: 250 }}
        >
          {/* Horizontal Grid */}
          {[0, 25, 50, 75, 100].map(v => (
            <g key={v}>
              <line
                x1={PAD.left} y1={yAt(v)}
                x2={W - PAD.right} y2={yAt(v)}
                stroke="currentColor" strokeWidth="0.5" opacity="0.05" className="text-foreground"
              />
              <text x={PAD.left - 10} y={yAt(v) + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="currentColor" opacity="0.4" className="text-foreground">{v}%</text>
            </g>
          ))}

          {/* Threshold Baseline (65%) */}
          <line
            x1={PAD.left} y1={yAt(65)}
            x2={W - PAD.right} y2={yAt(65)}
            stroke="#10b981" strokeWidth="1.5" strokeDasharray="6 6" opacity="0.25"
          />

          {/* Guideline (Target 50%) */}
          <line
            x1={PAD.left} y1={yAt(50)}
            x2={W - PAD.right} y2={yAt(50)}
            stroke="white" strokeWidth="1" strokeDasharray="4 4" opacity="0.1"
          />

          {/* Connecting Line */}
          {segments.map((seg, i) => (
            <line
              key={i} x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2}
              stroke="#10b981" strokeWidth="3" strokeLinecap="round"
            />
          ))}

          {/* Points */}
          {data.map((d, i) => {
            if (d.score === null) return null
            const isHovered = hoverIdx === i
            return (
              <g key={i}>
                <circle
                  cx={xAt(i)} cy={yAt(d.score)}
                  r={isHovered ? 7 : 5} fill="#10b981"
                  stroke="#020617" strokeWidth="2"
                  style={{ transition: 'all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}
                />
              </g>
            )
          })}

          {/* Date Axis */}
          {data.map((d, idx) => {
            if (data.length > 7 && idx % 2 !== 0 && idx !== data.length-1) return null;
            // Use formatDateLabel if we have a full date string, otherwise use the label as-is
            const labelContent = (d as any).fullLabel ? formatDateLabel(new Date((d as any).fullLabel)) : d.label;
            return (
              <text 
                key={idx} x={xAt(idx)} y={H - PAD.bottom + 24} 
                textAnchor="middle" fontSize="10" fontWeight="800" fill="currentColor" opacity="0.4" className="text-foreground uppercase tracking-wider"
              >
                {labelContent}
              </text>
            )
          })}
        </svg>

        {hoverIdx !== null && data[hoverIdx] && data[hoverIdx].score !== null && (() => {
          const hovered = data[hoverIdx];
          return (
            <div
              className="pointer-events-none absolute top-4 bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl px-5 py-3 shadow-[0_8px_30px_rgb(0,0,0,0.5)] transition-all duration-300"
              style={{
                left: `${Math.min(75, (xAt(hoverIdx) / W) * 100)}%`,
                transform: hoverIdx > data.length - 2 ? 'translateX(-100%)' : 'translateX(10px)',
              }}
            >
              <p className="text-[10px] font-black tracking-[0.2em] text-emerald-500 uppercase mb-1">
                {hovered.label}
              </p>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">{hovered.score!.toFixed(0)}</span>
                <span className="text-sm font-bold text-white/40">%</span>
              </div>
            </div>
          );
        })()}
      </div>
  )
}

function TrendIcon({ trend }: { trend: string }) {
  if (trend === 'up') return <TrendingUp className="w-4 h-4 text-emerald-500" />
  if (trend === 'down') return <TrendingDown className="w-4 h-4 text-rose-500" />
  return <div className="w-4 h-4 flex items-center justify-center"><div className="w-2 h-0.5 bg-muted-foreground rounded" /></div>
}

export default function TrendsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-muted-foreground font-semibold">Loading trends...</div>}>
      <TrendsContent />
    </Suspense>
  )
}

interface CategoryTrend {
  days?: WeeklyPoint[]
  weeks: WeeklyPoint[]
  trend: 'up' | 'down' | 'stable'
  label: string
  latest: number | null
  delta?: number | null
  latestWeekLabel?: string | null
  weeklyChangeText?: string
}

function getTrendTone(trend: CategoryTrend['trend']) {
  if (trend === 'up') return { text: 'Improved', chip: 'text-emerald-500 bg-emerald-500/10' }
  if (trend === 'down') return { text: 'Down', chip: 'text-rose-500 bg-rose-500/10' }
  return { text: 'Stable', chip: 'text-muted-foreground bg-muted/20' }
}

function TrendsContent() {
  const [selectedTab, setSelectedTab] = useState<'personal' | 'city' | 'campus'>('personal')
  const [personalCategories, setPersonalCategories] = useState<Record<string, CategoryTrend>>({})
  const [stateIndex, setStateIndex] = useState<StateIndex[]>([])
  const [campusSummary, setCampusSummary] = useState<CampusSummary | null>(null)
  const [campusNameInput, setCampusNameInput] = useState('')
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const router = useRouter()

  const fetchCampusSummary = async () => {
    if (!BACKEND_URL) return
    try {
      await ensureAnonymousProfile()
      const res = await fetch(`${BACKEND_URL}/api/campus/summary`, { headers: getAuthHeaders() })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data?.code === 'CAMPUS_REQUIRED') { setCampusSummary(null); return }
        throw new Error(data?.message || 'Failed load.')
      }
      setCampusSummary(data)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    const loadPersonalData = async () => {
      if (!BACKEND_URL) return
      try {
        await ensureAnonymousProfile()
        const res = await fetch(`${BACKEND_URL}/api/trends/personal/categories`, { headers: getAuthHeaders() })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data?.categories) setPersonalCategories(data.categories)
      } catch { /* ignore */ }
    }
    void loadPersonalData()
    void fetchCampusSummary()
  }, [])

  useEffect(() => {
    const loadStates = async () => {
      if (!BACKEND_URL) return
      try {
        const res = await fetch(`${BACKEND_URL}/api/city-index/states`)
        const data = await res.json().catch(() => ({}))
        if (res.ok) setStateIndex(Array.isArray(data?.states) ? data.states : [])
      } catch { /* ignore */ }
    }
    void loadStates()
  }, [])

  const handleCreateInvite = async () => {
    if (!BACKEND_URL || !campusNameInput.trim()) return
    try {
      const res = await fetch(`${BACKEND_URL}/api/campus/invite`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ campusName: campusNameInput.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setInviteLink(`${window.location.origin}/app/trends?campus=${encodeURIComponent(data.campusName)}`)
      }
    } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen bg-transparent p-6 sm:p-10 max-w-6xl mx-auto space-y-10">
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-10 w-10 rounded-full shrink-0 border border-border/40 hover:bg-muted/50">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-5xl font-black tracking-tight">Trends</h1>
        </div>
        <p className="text-muted-foreground font-medium pl-14">Track your well-being over time across your daily metrics.</p>
      </div>

      {/* Tabs */}
      <div className="flex p-1 bg-muted/40 rounded-2xl border border-border/50">
        {[
          { id: 'personal', label: 'My Trends', icon: TrendingUp },
          { id: 'city', label: 'City Trends', icon: MapPin },
          { id: 'campus', label: 'Campus Trends', icon: Building2 },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setSelectedTab(tab.id as any)}
            className={`flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl text-xs font-bold transition-all ${
              selectedTab === tab.id ? 'bg-background shadow-md border border-border/50 ring-1 ring-black/5' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span className="uppercase tracking-widest">{tab.label}</span>
          </button>
        ))}
      </div>

      {selectedTab === 'personal' && (
        <div className="space-y-10">
          <div className="grid gap-6 sm:grid-cols-2">
            {Object.keys(personalCategories).length > 0 ? (
              Object.entries(personalCategories).map(([key, data]: [string, any]) => (
                <Card key={key} className="p-6 rounded-[2rem] border border-border/60 bg-card/60 backdrop-blur-md shadow-lg transition-transform hover:scale-[1.01]">
                   <div className="flex items-center justify-between mb-6">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-widest text-foreground/80">{data.label}</h3>
                        <p className="text-[10px] text-muted-foreground mt-0.5">Current Score</p>
                      </div>
                       <div className="flex items-center gap-2">
                         <TrendIcon trend={data.trend} />
                         <span className="text-3xl font-black">{data.latest ?? '—'}<span className="text-sm font-bold opacity-30 ml-0.5">{data.latest !== null ? '%' : ''}</span></span>
                       </div>
                    </div>
                    <div className="mb-6">
                      <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${getTrendTone(data.trend).chip}`}>
                        {getTrendTone(data.trend).text} {typeof data.delta === 'number' ? `(${data.delta > 0 ? '+' : ''}${data.delta})` : ''}
                      </span>
                    </div>
                   <TrendsInteractiveChart data={data.days && data.days.length > 0 ? data.days : data.weeks} />
                   <p className="text-xs text-muted-foreground mt-6 font-medium leading-relaxed italic">
                     {data.weeklyChangeText || 'Insufficient comparative data for detailed trend analysis.'}
                   </p>
                </Card>
              ))
            ) : (
                <Card className="col-span-full py-24 text-center border-dashed bg-muted/10">
                  <Activity className="w-10 h-10 text-muted-foreground/30 mx-auto mb-4" />
                  <h3 className="text-xl font-bold">Waiting for Data</h3>
                  <p className="text-muted-foreground text-sm mt-2">Perform more check-ins to unlock your personal trends.</p>
                </Card>
            )}
          </div>

          <Card className="p-8 rounded-[2rem] border border-border/60 bg-card/60 backdrop-blur-md">
             <h3 className="text-lg font-bold mb-6">Daily Insights</h3>
             <div className="space-y-4">
                {[
                  { text: 'Your sleep quality is directly affecting your morning focus levels.', color: 'bg-emerald-500' },
                  { text: 'Stress levels tend to rise slightly in the afternoons.', color: 'bg-amber-500' },
                  { text: 'Great job! Your consistency has improved by 20% this week.', color: 'bg-primary' },
                ].map((insight, i) => (
                  <div key={i} className="flex items-start gap-4 p-4 rounded-xl bg-muted/30 border border-border/40">
                    <div className={`w-2 h-2 rounded-full ${insight.color} mt-1.5 flex-shrink-0`} />
                    <p className="text-sm font-medium text-foreground/80">{insight.text}</p>
                  </div>
                ))}
             </div>
          </Card>
        </div>
      )}

      {selectedTab === 'city' && (
        <div className="space-y-8">
           <Link href="/app/city-index">
              <Card className="p-10 rounded-[2.5rem] border border-border/60 bg-gradient-to-br from-primary/10 to-transparent shadow-xl hover:shadow-2xl transition-all cursor-pointer group">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 rounded-2xl bg-primary/10">
                      <MapPin className="w-6 h-6 text-primary" />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-[0.2em] text-primary">City View</span>
                  </div>
                  <h3 className="text-4xl font-black mb-4 tracking-tight">Regional Trends</h3>
                  <p className="text-muted-foreground font-medium mb-8 max-w-lg">Observe average well-being levels across different cities and regions.</p>
                  <Button className="rounded-xl px-10 h-14 font-black text-sm uppercase tracking-widest shadow-xl shadow-primary/20">View Map</Button>
              </Card>
           </Link>

           <Card className="p-8 rounded-[2rem] border border-border/60 bg-card/40">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-8">Available States Data</h3>
              <div className="space-y-4">
                 {stateIndex.filter(state => state.index !== null).slice(0, 5).map((state, i) => (
                   <div key={state.name} className="flex items-center justify-between p-5 rounded-2xl bg-muted/20 border border-border/30 hover:bg-muted/30 transition-all">
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-bold text-muted-foreground w-6">{i+1}</span>
                        <div>
                          <p className="font-bold">{state.name}</p>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{state.status}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <TrendIcon trend={state.trend} />
                        <span className="text-2xl font-black">{state.index}</span>
                      </div>
                   </div>
                 ))}
              </div>
           </Card>
        </div>
      )}

      {selectedTab === 'campus' && (
        <div className="space-y-8">
           {campusSummary && (
             <Card className="p-8 rounded-[2.5rem] border border-border/70 bg-emerald-500/5 shadow-xl text-center md:text-left">
                <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                   <div>
                      <div className="flex items-center gap-3 justify-center md:justify-start mb-3">
                         <Building2 className="w-5 h-5 text-emerald-500" />
                         <span className="text-xs font-bold uppercase tracking-widest text-emerald-500">Campus Stats</span>
                      </div>
                      <h3 className="text-3xl font-black mb-2">{campusSummary.campusName}</h3>
                      <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                         <Users className="w-4 h-4" />
                         {campusSummary.participants} Active Members
                      </div>
                   </div>
                   <div className="text-center">
                      <p className="text-6xl font-black text-primary">{campusSummary.index ?? '—'}</p>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Group Score</p>
                   </div>
                </div>
             </Card>
           )}

           <Card className="p-12 rounded-[2.5rem] border border-border/60 text-center bg-muted/5">
              <h3 className="text-2xl font-bold mb-3">Invite Friends</h3>
              <p className="text-muted-foreground font-medium mb-10">Add your friends or school mates to see collective well-being trends.</p>
              
              {!inviteLink ? (
                <div className="max-w-sm mx-auto space-y-4">
                   <input
                     value={campusNameInput}
                     onChange={e => setCampusNameInput(e.target.value)}
                     placeholder="Enter Campus Name"
                     className="w-full h-14 rounded-xl border border-border bg-background px-6 font-bold focus:ring-2 ring-primary/20 outline-none"
                   />
                   <Button onClick={handleCreateInvite} className="w-full h-14 rounded-xl font-bold uppercase tracking-widest">Create Invite</Button>
                </div>
              ) : (
                <div className="max-w-sm mx-auto space-y-4">
                   <div className="p-4 rounded-xl bg-muted border border-border font-mono text-xs break-all mb-4">{inviteLink}</div>
                   <Button onClick={() => navigator.clipboard.writeText(inviteLink)} className="w-full h-14 rounded-xl font-bold uppercase tracking-widest">Copy Invite Link</Button>
                </div>
              )}
           </Card>
        </div>
      )}
    </div>
  )
}
