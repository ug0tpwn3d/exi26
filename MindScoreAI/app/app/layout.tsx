'use client'

import { useState, useEffect, ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { MessageCircle, TrendingUp, BarChart3, Gift, Moon, Sun, FileText, LayoutDashboard } from 'lucide-react'
import { MindScoreAILogo } from '@/components/MindScoreAILogo'

const navItems = [
  { href: '/app', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/app/check-in', icon: MessageCircle, label: 'Check-In' },
  { href: '/app/markets', icon: TrendingUp, label: 'Markets' },
  { href: '/app/trends', icon: BarChart3, label: 'Trends' },
  { href: '/app/rewards', icon: Gift, label: 'Rewards' },
  { href: '/app/history', icon: FileText, label: 'History' },
]

function normalizePath(path: string) {
  return path !== '/' && path.endsWith('/') ? path.slice(0, -1) : path
}

function isNavItemActive(pathname: string, href: string) {
  const currentPath = normalizePath(pathname)
  const targetPath = normalizePath(href)
  return targetPath === '/app'
    ? currentPath === '/app'
    : currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
}

function ThemeToggle(): JSX.Element | null {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) return null

  return (
    <button
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="p-2.5 rounded-xl bg-muted/50 hover:bg-muted transition-all duration-300 touch-manipulation border border-border/40"
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}

export default function AppLayout({
  children,
}: {
  children: ReactNode
}) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col lg:flex-row relative selection:bg-primary/30">
      {/* Background Glows for App Shell */}
      <div className="pointer-events-none fixed -top-40 -left-40 h-[600px] w-[600px] rounded-full bg-primary/5 blur-[120px] animate-pulse" style={{ animationDuration: '8s' }} />
      <div className="pointer-events-none fixed bottom-0 right-0 h-[500px] w-[500px] rounded-full bg-emerald-500/5 blur-[100px] animate-pulse" style={{ animationDuration: '10s' }} />
      <div className="pointer-events-none fixed top-1/4 right-[20%] h-[400px] w-[400px] rounded-full bg-orange-500/5 blur-[110px] animate-pulse" style={{ animationDuration: '12s' }} />
      <div className="pointer-events-none fixed bottom-1/4 left-[30%] h-[450px] w-[450px] rounded-full bg-rose-500/5 blur-[130px] animate-pulse" style={{ animationDuration: '15s' }} />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border/40 bg-card/30 backdrop-blur-3xl z-40">
        <div className="flex flex-col h-full">
          {/* Logo Area */}
          <div className="p-8">
            <Link href="/" className="flex items-center gap-4 group">
              <MindScoreAILogo className="w-10 h-10 group-hover:scale-110 transition-transform duration-500 drop-shadow-2xl" />
              <div className="flex flex-col">
                <span className="font-black text-xl tracking-tighter leading-none bg-gradient-to-r from-primary to-indigo-500 bg-clip-text text-transparent">MindScoreAI</span>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mt-1">Wellness Dashboard</span>
              </div>
            </Link>
          </div>

          <div className="px-6 mb-4">
            <div className="h-px w-full bg-gradient-to-r from-transparent via-border/50 to-transparent" />
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-2">
            <div className="mb-4 px-4 text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground/60">Systems</div>
            {navItems.map((item) => {
              const isActive = isNavItemActive(pathname, item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-4 px-4 py-3.5 rounded-2xl text-sm font-black transition-all duration-300 group ${
                    isActive 
                      ? 'text-primary bg-primary/10 shadow-sm border border-primary/10' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  <item.icon className={`w-5 h-5 transition-transform duration-300 group-hover:scale-110 ${isActive ? 'text-primary' : 'opacity-60 group-hover:opacity-100'}`} />
                  <span className="tracking-tight">{item.label}</span>
                  {isActive && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_8px_rgba(99,102,241,0.5)]" />}
                </Link>
              )
            })}
          </nav>

          {/* User / Footer Area */}
          <div className="p-6 mt-auto">
            <div className="p-4 rounded-[1.5rem] bg-muted/30 border border-border/40 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Theme</span>
                  <span className="text-xs font-black text-foreground">Spectral Mode</span>
                </div>
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 lg:ml-72 pb-24 lg:pb-0 relative z-10 transition-all duration-500">
        <section className="max-w-[1200px] mx-auto min-h-screen p-6 sm:p-8 lg:p-12 animate-in fade-in duration-1000">
          {children}
        </section>
      </main>

      {/* Mobile Terminal Navigation */}
      <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-card/70 backdrop-blur-2xl border border-border/40 shadow-2xl rounded-3xl overflow-hidden">
        <div className="flex items-center justify-around px-4 py-3">
          {navItems.map((item) => {
            const isActive = isNavItemActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-2xl transition-all duration-300 ${
                  isActive
                    ? 'text-primary bg-primary/10'
                    : 'text-muted-foreground'
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span className="text-[8px] font-black uppercase tracking-widest">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
