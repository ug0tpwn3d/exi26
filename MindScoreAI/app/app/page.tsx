'use client'

import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MessageCircle, FileText, Activity, ArrowRight, Shield, ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'

export default function AppHomePage() {
  const router = useRouter()
  return (
    <div className="px-4 py-6 max-w-5xl mx-auto space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-card/85 backdrop-blur-sm p-6 sm:p-8 shadow-xl">
        <div className="absolute -top-14 -right-10 h-40 w-40 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative z-10">
          <p className="text-sm text-muted-foreground mb-2">Welcome back</p>
          <div className="flex items-center gap-4 mb-3">
            <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-10 w-10 rounded-full shrink-0 border border-border/40 hover:bg-muted/50 bg-transparent">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Your Wellness Command Center
            </h1>
          </div>
          <p className="text-muted-foreground max-w-2xl mb-6">
            Start a guided emotional assessment, generate a structured report, and continue care follow-up from one place.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/app/check-in">
              <Button className="h-11 rounded-2xl font-semibold px-5">
                Start Assessment
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/app/trends">
              <Button variant="outline" className="h-11 rounded-2xl font-semibold px-5 bg-transparent">
                View Trends
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="rounded-3xl border border-border/70 p-5 bg-card/85 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center mb-4">
            <MessageCircle className="w-5 h-5 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Guided Check-In</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Answer 15 focused questions to establish your emotional baseline.
          </p>
          <Link href="/app/check-in" className="text-sm text-primary font-medium">
            Open Check-In
          </Link>
        </Card>

        <Card className="rounded-3xl border border-border/70 p-5 bg-card/85 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-xl bg-secondary/30 flex items-center justify-center mb-4">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Clinical Report</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Generate a structured summary with risk level and recommended next steps.
          </p>
          <Link href="/app/check-in" className="text-sm text-primary font-medium">
            Generate Report
          </Link>
        </Card>

        <Card className="rounded-3xl border border-border/70 p-5 bg-card/85 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-xl bg-accent/20 flex items-center justify-center mb-4">
            <Activity className="w-5 h-5 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Progress Tracking</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Track mood trends and monitor wellness patterns over time.
          </p>
          <Link href="/app/trends" className="text-sm text-primary font-medium">
            See Trends
          </Link>
        </Card>
      </section>

      <Card className="rounded-3xl border border-border/70 p-5 sm:p-6 bg-muted/30">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold mb-1">Privacy-first workflow</h3>
            <p className="text-sm text-muted-foreground">
              This flow is designed for anonymous use. Personal identifiers are not required to complete assessment and report generation.
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}

