'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { FileText, X, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react'

interface ReportModalProps {
  isOpen: boolean
  onClose: () => void
  report: any
}

export function ReportModal({ isOpen, onClose, report }: ReportModalProps) {
  const [isVisible, setIsVisible] = useState(false)
  
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => setIsVisible(true), 50)
      return () => clearTimeout(timer)
    } else {
      setIsVisible(false)
    }
  }, [isOpen])
  
  if (!isOpen || !report) return null

  const getRiskIcon = (level: string) => {
    switch (level?.toLowerCase()) {
      case 'low':
        return <CheckCircle2 className="w-10 h-10 text-green-500" />
      case 'medium':
        return <AlertTriangle className="w-10 h-10 text-amber-500" />
      case 'high':
        return <AlertCircle className="w-10 h-10 text-red-500" />
      default:
        return <FileText className="w-10 h-10 text-primary" />
    }
  }

  const categoryScores = report?.scoreBreakdown?.categoryScores || {}
  const formatScore = (value: number) => (Number.isFinite(value) ? (value * 4 + 1).toFixed(1) : 'N/A')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className={`absolute inset-0 bg-background/80 backdrop-blur-md transition-opacity duration-300 ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />
      
      {/* Modal */}
      <div 
        className={`relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-card border border-border rounded-3xl shadow-2xl transition-all duration-500 ease-out ${
          isVisible ? 'scale-100 opacity-100 translate-y-0' : 'scale-95 opacity-0 translate-y-10'
        }`}
      >
        {/* Header */}
        <div className="sticky top-0 bg-card/90 backdrop-blur-md px-6 py-4 border-b flex items-center justify-between z-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Assessment Report</h2>
              <p className="text-xs text-muted-foreground">Generated on {new Date(report.createdAt || Date.now()).toLocaleDateString()}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Content */}
        <div className="p-6 md:p-8 space-y-8">
          {/* Summary Section */}
          <div className="flex flex-col md:flex-row gap-6 items-center md:items-start text-center md:text-left">
            <div className="w-20 h-20 rounded-3xl bg-muted/50 flex items-center justify-center shrink-0">
              {getRiskIcon(report.riskLevel)}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap justify-center md:justify-start gap-2 items-center">
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  report.riskLevel === 'low' ? 'bg-green-500/10 text-green-500' :
                  report.riskLevel === 'medium' ? 'bg-amber-500/10 text-amber-500' :
                  'bg-red-500/10 text-red-500'
                }`}>
                  {report.riskLevel} Risk
                </span>
                <span className="text-2xl font-bold">{report.riskScore}/100</span>
              </div>
              <p className="text-muted-foreground leading-relaxed italic">
                "{report.summary || report.simpleSummary}"
              </p>
            </div>
          </div>

          {/* Detailed Scores */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
              <p className="text-xs text-muted-foreground mb-1 uppercase tracking-tight font-semibold">Mood</p>
              <p className="text-2xl font-bold text-primary">{formatScore(categoryScores.mood)} <span className="text-sm font-normal text-muted-foreground">/ 5</span></p>
            </div>
            <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
              <p className="text-xs text-muted-foreground mb-1 uppercase tracking-tight font-semibold">Stress</p>
              <p className="text-2xl font-bold text-primary">{formatScore(categoryScores.stress)} <span className="text-sm font-normal text-muted-foreground">/ 5</span></p>
            </div>
            <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
              <p className="text-xs text-muted-foreground mb-1 uppercase tracking-tight font-semibold">Sleep</p>
              <p className="text-2xl font-bold text-primary">{formatScore(categoryScores.sleep)} <span className="text-sm font-normal text-muted-foreground">/ 5</span></p>
            </div>
          </div>

          {/* Recommendations */}
          <div className="space-y-4">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <div className="w-1.5 h-6 bg-primary rounded-full" />
              Recommended Next Steps
            </h3>
            <ul className="grid grid-cols-1 gap-3">
              {Array.isArray(report.recommendations) ? report.recommendations.map((rec: string, i: number) => (
                <li key={i} className="flex gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/10">
                  <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-xs font-bold text-primary">{i + 1}</span>
                  </div>
                  <span className="text-sm font-medium leading-tight">{rec}</span>
                </li>
              )) : (
                <li className="text-sm text-muted-foreground p-4 bg-muted/30 rounded-2xl italic">No specific recommendations available.</li>
              )}
            </ul>
          </div>


        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-card/90 backdrop-blur-md px-6 py-4 border-t z-20 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <Button onClick={onClose} variant="outline" className="flex-1 h-12 rounded-2xl font-bold">
              Got it, thanks!
            </Button>
            <Button 
                onClick={() => window.location.href = '/app/markets'} 
                className="flex-1 h-12 rounded-2xl font-bold bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-500/20"
            >
              View My Markets
            </Button>
          </div>
          <p className="text-[10px] text-center text-muted-foreground mt-3 uppercase tracking-tighter opacity-70">
            This report is for informational purposes and not a medical diagnosis.
          </p>
        </div>
      </div>
    </div>
  )
}
