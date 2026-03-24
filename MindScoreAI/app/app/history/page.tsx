'use client'

import { useState, useEffect } from 'react'
import { FileText, ChevronRight, Clock, Calendar, TrendingUp, Shield, Activity, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getWalletAddress } from '@/lib/blockchain'
import { ReportModal } from '@/components/ReportModal'
import { useRouter } from 'next/navigation'

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL

function getWeekStart(dateInput: string | Date) {
  const d = new Date(dateInput)
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  d.setHours(0, 0, 0, 0)
  return d
}

function formatWeekRange(dateInput: string | Date) {
  const start = getWeekStart(dateInput)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString([], { month: 'short', day: 'numeric' })}`
}

export default function HistoryPage() {
  const [reports, setReports] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedReport, setSelectedReport] = useState<any>(null)
  const [showModal, setShowModal] = useState(false)
  const router = useRouter()

  useEffect(() => {
    fetchReports()
  }, [])

  const fetchReports = async () => {
    if (!BACKEND_URL) return
    setLoading(true)
    try {
      const token = localStorage.getItem('authToken')
      const address = getWalletAddress()
      
      const res = await fetch(`${BACKEND_URL}/api/assessment/reports?bypassCache=${Date.now()}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(address ? { 'x-wallet-address': address } : {}),
        },
        cache: 'no-store'
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Failed to fetch reports')
      setReports(data.reports || [])
    } catch (err: any) {
      console.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleOpenReport = (report: any) => {
    setSelectedReport(report)
    setShowModal(true)
  }

  const currentWeekKey = getWeekStart(new Date()).toISOString()
  const archivedWeeklyGroups = Object.values(
    reports.reduce((acc: Record<string, { weekKey: string; label: string; reports: any[]; avgRisk: number }>, report) => {
      const weekStart = getWeekStart(report.createdAt)
      const weekKey = weekStart.toISOString()
      if (weekKey === currentWeekKey) return acc

      if (!acc[weekKey]) {
        acc[weekKey] = {
          weekKey,
          label: formatWeekRange(report.createdAt),
          reports: [],
          avgRisk: 0,
        }
      }
      acc[weekKey].reports.push(report)
      return acc
    }, {})
  ).map((group: any) => ({
    ...group,
    avgRisk: Math.round(
      group.reports.reduce((sum: number, report: any) => sum + Number(report?.riskScore || 0), 0) / Math.max(group.reports.length, 1)
    ),
  })).sort((a: any, b: any) => new Date(b.weekKey).getTime() - new Date(a.weekKey).getTime())

  return (
    <div className="min-h-screen bg-transparent relative">
      {/* Colorful Mesh Background */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-mesh-colorful" />
      
      <div className="relative z-10 px-4 py-12 max-w-6xl mx-auto space-y-12 transition-all duration-1000 animate-in fade-in slide-in-from-bottom-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-10 w-10 rounded-full shrink-0 border border-border/40 hover:bg-muted/50">
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <h1 className="text-6xl font-black tracking-tighter text-foreground">
                History
              </h1>
            </div>
            <p className="text-sm font-black uppercase tracking-[0.3em] text-muted-foreground/80 pl-14">
              Your Longitudinal Wellness Archive
            </p>
          </div>
        </div>

        {/* Top Insights Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { label: 'Total Assessments', value: reports.length, icon: Activity, color: 'text-indigo-400', bg: 'bg-indigo-500/5' },
            { label: 'Mental Resilience', value: 'High', icon: Shield, color: 'text-emerald-400', bg: 'bg-emerald-500/5' },
            { label: 'Growth Streak', value: '12 Days', icon: TrendingUp, color: 'text-orange-400', bg: 'bg-orange-500/5' },
          ].map((stat) => (
            <Card key={stat.label} className="p-8 rounded-[2.5rem] border border-border/40 bg-card/30 backdrop-blur-3xl shadow-2xl group overflow-hidden">
               <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
               <div className="relative z-10 flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground/60">{stat.label}</span>
                  <p className="text-3xl font-black text-foreground tabular-nums">{stat.value}</p>
                </div>
                <div className={`p-4 rounded-2xl ${stat.bg} border border-white/10 group-hover:scale-110 transition-transform`}>
                  <stat.icon className={`w-6 h-6 ${stat.color}`} />
                </div>
               </div>
            </Card>
          ))}
        </div>

        {loading && reports.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-40 animate-pulse">
            <div className="w-20 h-20 rounded-full border-4 border-t-primary border-transparent animate-spin mb-6" />
            <p className="text-sm font-black uppercase tracking-widest text-muted-foreground">Initializing Archives...</p>
          </div>
        ) : reports.length === 0 ? (
          <Card className="p-20 text-center rounded-[3rem] border border-dashed border-border/60 bg-card/20 backdrop-blur-3xl">
            <div className="w-24 h-24 rounded-full bg-muted/20 flex items-center justify-center mx-auto mb-8">
              <FileText className="w-10 h-10 text-muted-foreground" />
            </div>
            <h3 className="text-3xl font-black mb-4">The Canvas is Empty</h3>
            <p className="text-muted-foreground mb-12 max-w-md mx-auto font-medium">Capture your first emotional assessment to start building your unique longitudinal history.</p>
            <Button onClick={() => window.location.href = '/app/check-in'} className="btn-primary h-16 px-12 text-lg shadow-2xl">
              Launch First Check-In
            </Button>
          </Card>
        ) : (
          <div className="space-y-12">
            {/* Weekly Groups Section */}
            {archivedWeeklyGroups.length > 0 && (
              <div className="space-y-6">
                <h2 className="text-sm font-black uppercase tracking-[0.4em] text-primary/60 ml-2">Archived Cycles</h2>
                <div className="grid gap-6 md:grid-cols-2">
                  {archivedWeeklyGroups.map((group: any) => (
                    <Card key={group.weekKey} className="p-8 rounded-[3rem] border border-border/40 bg-card/40 backdrop-blur-3xl shadow-xl group hover:border-primary/30 transition-all">
                      <div className="flex items-start justify-between mb-8">
                        <div>
                          <p className="text-2xl font-black tracking-tight">{group.label}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-muted-foreground/80">{group.reports.length} Signals Archived</span>
                          </div>
                        </div>
                        <div className="text-right p-4 rounded-3xl bg-primary/5 border border-primary/10">
                          <p className="text-4xl font-black tabular-nums transition-all group-hover:scale-110">{group.avgRisk}</p>
                          <p className="text-[8px] font-black uppercase tracking-widest text-primary mt-1">Metabolic Baseline</p>
                        </div>
                      </div>
                      <div className="space-y-3">
                        {group.reports.slice(0, 3).map((report: any) => (
                          <button
                            key={report._id}
                            onClick={() => handleOpenReport(report)}
                            className="w-full text-left rounded-2xl border border-border/20 bg-background/30 px-5 py-4 hover:bg-background/60 hover:translate-x-1 transition-all flex items-center justify-between gap-4 group/item"
                          >
                            <div className="flex items-center gap-4">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-xs font-bold">{new Date(report.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                              <div className="w-px h-3 bg-border" />
                              <span className="text-xs text-muted-foreground font-medium truncate max-w-[150px]">{report.simpleSummary || 'Encrypted report'}</span>
                            </div>
                            <ChevronRight className="w-4 h-4 text-muted-foreground group-hover/item:text-primary transition-colors" />
                          </button>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Main List */}
            <div className="space-y-6">
              <h2 className="text-sm font-black uppercase tracking-[0.4em] text-orange-500/60 ml-2">Recent Signals</h2>
              <div className="grid grid-cols-1 gap-4">
                {reports.map((report) => (
                  <div 
                    key={report._id} 
                    className="group relative overflow-hidden rounded-[2.5rem] border border-border/40 bg-card/60 backdrop-blur-3xl transition-all hover:bg-card/80 cursor-pointer shadow-lg hover:shadow-primary/5"
                    onClick={() => handleOpenReport(report)}
                  >
                    <div className={`absolute left-0 top-0 bottom-0 w-2 ${
                      report.riskLevel === 'low' ? 'bg-emerald-500' :
                      report.riskLevel === 'medium' ? 'bg-orange-500' :
                      'bg-rose-500'
                    }`} />
                    
                    <div className="p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex items-center gap-6">
                        <div className={`w-16 h-16 rounded-[1.5rem] flex items-center justify-center shrink-0 border transition-all group-hover:scale-110 ${
                          report.riskLevel === 'low' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' :
                          report.riskLevel === 'medium' ? 'bg-orange-500/10 border-orange-500/20 text-orange-500' :
                          'bg-rose-500/10 border-rose-500/20 text-rose-500'
                        }`}>
                          <FileText className="w-7 h-7" />
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <span className="font-black text-xl tracking-tighter">SIG_{report._id.substring(report._id.length - 6).toUpperCase()}</span>
                            <span className={`text-[9px] px-3 py-1 rounded-full font-black uppercase tracking-widest border ${
                              report.riskLevel === 'low' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                              report.riskLevel === 'medium' ? 'bg-orange-500/10 text-orange-500 border-orange-500/20' :
                              'bg-rose-500/10 text-rose-500 border-rose-500/20'
                            }`}>
                              {report.riskLevel} Tier
                            </span>
                          </div>
                          <div className="flex items-center gap-5 text-xs text-muted-foreground font-bold">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5" />
                              {new Date(report.createdAt).toLocaleDateString()}
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5" />
                              {new Date(report.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>
                      </div>

                      <Button className="h-12 px-6 rounded-2xl btn-standard gap-3 group-hover:border-primary/40 group-hover:text-primary transition-all font-black text-xs uppercase tracking-[0.2em]">
                        View Report
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ReportModal 
        isOpen={showModal} 
        onClose={() => setShowModal(false)} 
        report={selectedReport} 
      />
    </div>
  )
}
