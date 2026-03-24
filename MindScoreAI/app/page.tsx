'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { MessageCircle, BarChart3, TrendingUp, Shield, Users, MapPin, CheckCircle, Activity, ChevronLeft, ChevronRight, Sun, Moon } from 'lucide-react'
import { MindScoreAILogo } from '@/components/MindScoreAILogo'
import { io } from 'socket.io-client'

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL;

interface AnimatedCounterProps {
  target: number
  duration?: number
}

const AnimatedCounter = ({ target, duration = 2000 }: AnimatedCounterProps): JSX.Element => {
  const [count, setCount] = useState(target)
  const [prevTarget, setPrevTarget] = useState(target)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true)
        }
      },
      { threshold: 0.1 }
    )

    const element = document.getElementById('counter-section')
    if (element) observer.observe(element)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isVisible || target === prevTarget) {
      if (target !== count && !isVisible) setCount(target)
      return
    }

    let startTime: number
    const startValue = count
    const diff = target - startValue
    
    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime
      const progress = Math.min((currentTime - startTime) / duration, 1)
      setCount(Math.floor(startValue + (progress * diff)))
      if (progress < 1) {
        requestAnimationFrame(animate)
      } else {
        setPrevTarget(target)
      }
    }
    requestAnimationFrame(animate)
  }, [isVisible, target, duration, prevTarget])

  return <span>{count.toLocaleString()}</span>
}

const ThemeToggle = (): JSX.Element | null => {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  if (!mounted) return null

  return (
    <button
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="p-3 rounded-2xl bg-card hover:bg-muted transition-all duration-300 touch-manipulation border border-border/40 shadow-sm"
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  )
}

export default function LandingPage() {
  const [isLoaded, setIsLoaded] = useState(false)
  const [globalStats, setGlobalStats] = useState({ signalsProcessed: 0, weeklyActiveUsers: 0, websiteVisits: 0, smartCitiesLinked: 0 })
  const [cities, setCities] = useState<{ name: string; index: number; status: string; participants: number }[]>([])
  const [currentCityIndex, setCurrentCityIndex] = useState(0)
  const [isSliding, setIsSliding] = useState(false)

  const fetchStats = async () => {
    if (!BACKEND_URL) return;
    try {
      const gRes = await fetch(`${BACKEND_URL}/api/stats/global`);
      const gData = await gRes.json();
      if (gRes.ok) {
        setGlobalStats(gData);
        localStorage.setItem('msai_global_stats', JSON.stringify(gData));
      }

      const cRes = await fetch(`${BACKEND_URL}/api/city-index/states`);
      const cData = await cRes.json();
      if (cRes.ok && Array.isArray(cData.states)) {
        // Sort best score first, then take top 6 (best + top 5)
        const sorted = cData.states.filter((s: any) => s.index !== null).sort((a: any, b: any) => b.index - a.index);
        setCities(sorted.slice(0, 6));
      }
    } catch (err) { console.error(err); }
  };

  const logVisit = async () => {
    if (!BACKEND_URL) return;
    try {
      await fetch(`${BACKEND_URL}/api/stats/visit`, { method: 'POST' });
    } catch {}
  };

  useEffect(() => {
    setIsLoaded(true)
    
    // Load from cache safely on mount (Client-only)
    const saved = localStorage.getItem('msai_global_stats');
    if (saved) {
      try { 
        const parsed = JSON.parse(saved);
        setGlobalStats(parsed);
      } catch { /* ignore */ }
    }

    fetchStats()
    logVisit()

    if (!BACKEND_URL) return;
    const socket = io(BACKEND_URL, {
      transports: ['websocket'],
      upgrade: false
    });

    socket.on('globalStatsUpdate', (stats) => {
      setGlobalStats(stats);
      localStorage.setItem('msai_global_stats', JSON.stringify(stats));
    });

    return () => {
      socket.disconnect();
    };
  }, [])

  const nextCity = () => {
    if (isSliding || cities.length <= 1) return;
    setIsSliding(true);
    setTimeout(() => {
      setCurrentCityIndex((prev) => (prev + 1) % cities.length);
      setIsSliding(false);
    }, 400);
  };

  const prevCity = () => {
    if (isSliding || cities.length <= 1) return;
    setIsSliding(true);
    setTimeout(() => {
      setCurrentCityIndex((prev) => (prev - 1 + cities.length) % cities.length);
      setIsSliding(false);
    }, 400);
  };

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden relative selection:bg-primary/30">
      {/* Full Page Mesh Gradient */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-mesh-colorful opacity-60" />
      
      {/* Dynamic Background Glows */}
      <div className="pointer-events-none fixed -top-40 -left-40 h-[800px] w-[800px] rounded-full bg-primary/15 blur-[120px] animate-pulse duration-[10s] mix-blend-screen" />
      <div className="pointer-events-none fixed top-[30%] -right-40 h-[700px] w-[700px] rounded-full bg-orange-500/10 blur-[140px] animate-pulse duration-[15s] mix-blend-screen" />
      <div className="pointer-events-none fixed bottom-0 left-[-10%] h-[600px] w-[600px] rounded-full bg-emerald-500/10 blur-[100px] mix-blend-screen" />
      <div className="pointer-events-none fixed bottom-1/4 right-[10%] h-[500px] w-[500px] rounded-full bg-rose-500/10 blur-[130px] animate-pulse duration-[12s] mix-blend-screen" />

      {/* Floating Header */}
      <header className="fixed top-6 left-4 right-4 md:left-1/2 md:-translate-x-1/2 md:w-[calc(100%-2rem)] md:max-w-7xl z-50 bg-background/30 backdrop-blur-3xl border border-white/10 shadow-[0_8px_32px_0_rgba(31,38,135,0.07)] rounded-[2rem]">
        <div className="px-5 py-3 sm:px-8 sm:py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3.5 group">
            <MindScoreAILogo className="w-12 h-12 group-hover:scale-110 transition-transform duration-500 drop-shadow-2xl" />
            <span className="font-black text-2xl tracking-tighter hidden sm:block bg-gradient-to-r from-primary via-indigo-500 to-indigo-600 bg-clip-text text-transparent">MindScoreAI</span>
          </Link>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link href="/signup">
              <Button className="btn-primary px-8 h-11 text-sm tracking-wide rounded-2xl font-bold shadow-lg hover:shadow-xl transition-all">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-40 pb-20 px-4 sm:px-6 relative">
        <div 
          className={`max-w-5xl mx-auto text-center transition-all duration-1000 ease-out ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}
        >
          <div className="inline-flex items-center gap-3 rounded-full border border-primary/20 bg-primary/5 px-5 py-2 text-xs sm:text-sm mb-8 font-bold text-primary">
            <span className="h-2 w-2 rounded-full bg-primary animate-ping" />
            AI-Driven Emotional Intelligence
          </div>
          <h1 className="text-5xl sm:text-6xl lg:text-8xl font-black leading-[1.1] mb-8 tracking-tighter text-balance">
            Track Your Mind.{' '}
            <span className="bg-gradient-to-r from-primary via-indigo-500 to-emerald-500 bg-clip-text text-transparent">
              Unlock Your Potential.
            </span>
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground mb-12 max-w-2xl mx-auto leading-relaxed font-medium">
            Anonymous emotional intelligence that converts your data into growth, rewards, and precise clinical insights.
          </p>
          <div className="flex flex-col sm:flex-row gap-5 justify-center">
            <Link href="/signup">
              <Button 
                size="lg" 
                className="btn-primary w-full sm:w-auto px-10 h-16 text-xl font-bold shadow-2xl"
              >
                Start Anonymously
              </Button>
            </Link>
            <Link href="/demo">
              <Button 
                variant="outline" 
                size="lg" 
                className="btn-standard w-full sm:w-auto px-10 h-16 text-xl font-bold backdrop-blur-md"
              >
                Watch Demo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24 px-4 sm:px-6 relative">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16 space-y-4">
            <h2 className="text-sm font-black uppercase tracking-[0.3em] text-primary">The Workflow</h2>
            <p className="text-3xl sm:text-5xl font-bold tracking-tight">How MindScoreAI Evolves</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                icon: MessageCircle,
                title: 'Neural Chat',
                description: 'Engage with our empathetic neural engine that understands context, tone, and emotional subtext without ever knowing who you are.',
                color: 'from-blue-500/20 to-indigo-500/20',
                textColor: 'text-indigo-500'
              },
              {
                icon: BarChart3,
                title: 'Wellness Index',
                description: 'Get a multidimensional score of your mental health based on proprietary algorithms that filter noise from signal.',
                color: 'from-emerald-500/20 to-cyan-500/20',
                textColor: 'text-emerald-500'
              },
              {
                icon: TrendingUp,
                title: 'Growth Prediction',
                description: 'Predict your future state using advanced forecasting models. Hit your targets to unlock tokens and real-world value.',
                color: 'from-purple-500/20 to-pink-500/20',
                textColor: 'text-purple-500'
              },
            ].map((item, index) => (
              <Card 
                key={item.title}
                className={`doc-card border-none shadow-none group hover:bg-card transition-all duration-500 ${
                  isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
                }`}
                style={{ transitionDelay: `${index * 150}ms` }}
              >
                <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${item.color} flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500`}>
                  <item.icon className={`w-8 h-8 ${item.textColor}`} />
                </div>
                <h3 className="text-2xl font-bold mb-4">{item.title}</h3>
                <p className="text-muted-foreground leading-relaxed text-lg">{item.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* City Stress Index Carousel */}
      <section id="counter-section" className="py-24 px-4 sm:px-6 relative group/carousel">
        <div className="max-w-5xl mx-auto relative">
          
          {/* Navigation Arrows */}
          <button 
            onClick={prevCity}
            className="absolute left-[-20px] sm:left-[-60px] top-1/2 -translate-y-1/2 z-20 p-4 rounded-full bg-background/40 backdrop-blur-md border border-border/40 hover:bg-primary/20 hover:border-primary/40 transition-all opacity-0 group-hover/carousel:opacity-100 hidden sm:flex"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>
          
          <button 
            onClick={nextCity}
            className="absolute right-[-20px] sm:right-[-60px] top-1/2 -translate-y-1/2 z-20 p-4 rounded-full bg-background/40 backdrop-blur-md border border-border/40 hover:bg-primary/20 hover:border-primary/40 transition-all opacity-0 group-hover/carousel:opacity-100 hidden sm:flex"
          >
            <ChevronRight className="w-8 h-8" />
          </button>

          <div className="relative overflow-hidden rounded-[2.5rem]">
            {cities.length > 0 ? (
              <div 
                className={`transition-all duration-500 ease-in-out transform ${
                  isSliding ? 'opacity-0 translate-x-[-20px]' : 'opacity-100 translate-x-0'
                }`}
                key={cities[currentCityIndex]?.name}
              >
                <Card className="p-8 sm:p-16 rounded-[2.5rem] border border-border/40 shadow-2xl overflow-hidden relative group">
                  <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-emerald-500/10 opacity-50 group-hover:opacity-100 transition-opacity duration-1000" />
                  <div className="relative z-10 grid md:grid-cols-2 gap-12 items-center">
                    <div>
                      <div className="flex items-center gap-3 mb-8">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <MapPin className="w-6 h-6 text-primary" />
                        </div>
                        <span className="text-sm font-black uppercase tracking-widest text-muted-foreground">Regional Pulse</span>
                      </div>
                      <h3 className="text-5xl sm:text-6xl font-black mb-4 tracking-tighter">{cities[currentCityIndex].name}</h3>
                      <p className="text-xl text-muted-foreground leading-relaxed mb-8">
                        Live community emotional frequency. Powered by {cities[currentCityIndex].participants.toLocaleString()}+ anonymous local signals.
                      </p>
                      <div className={`inline-flex items-center gap-3 px-6 py-3 rounded-full font-black uppercase tracking-widest text-sm border ${
                        cities[currentCityIndex].status === 'Calm' 
                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                        : cities[currentCityIndex].status === 'Moderate'
                        ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                        : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                      }`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-current animate-pulse" />
                        {cities[currentCityIndex].status} Wellness Level
                      </div>
                    </div>
                    <div className="flex flex-col items-center justify-center bg-background/50 backdrop-blur-xl p-12 rounded-[2rem] border border-border/30 shadow-inner">
                      <div className="flex items-baseline gap-1">
                        <span className="text-8xl sm:text-9xl font-black tracking-tighter text-foreground">
                          <AnimatedCounter target={cities[currentCityIndex].index} key={cities[currentCityIndex].name} />
                        </span>
                        <span className="text-2xl font-bold text-muted-foreground">/100</span>
                      </div>
                      <p className="mt-4 font-black uppercase tracking-[0.2em] text-muted-foreground text-sm">Vitality Score</p>
                    </div>
                  </div>
                </Card>
              </div>
            ) : (
              <Card className="p-16 rounded-[2.5rem] border border-border/40 flex items-center justify-center text-muted-foreground font-black uppercase tracking-widest">
                Aggregating Live City Data...
              </Card>
            )}
          </div>
          
          {/* Dot Indicators */}
          <div className="flex justify-center gap-2 mt-8">
            {cities.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentCityIndex(i)}
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                  i === currentCityIndex ? 'bg-primary w-8' : 'bg-primary/20 hover:bg-primary/40'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Safety & Ethics */}
      <section className="py-24 px-4 sm:px-6 relative overflow-hidden">
        <div className="pointer-events-none absolute bottom-0 right-0 h-96 w-96 rounded-full bg-primary/5 blur-[100px]" />
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col lg:flex-row gap-16 items-center">
            <div className="flex-1 space-y-8">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 flex items-center justify-center shadow-inner">
                <Shield className="w-8 h-8 text-indigo-500" />
              </div>
              <h2 className="text-4xl sm:text-6xl font-black tracking-tighter leading-[1.1]">
                Your Safety is Our <br/><span className="text-primary">Encryption Priority.</span>
              </h2>
              <p className="text-xl text-muted-foreground leading-relaxed">
                We believe wellness cannot exist without privacy. Our architecture ensures that high-fidelity AI support never compromises your identity.
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  'Zero-knowledge Architecture',
                  'Differential Privacy models',
                  'Clinical-grade guardrails',
                  'Open-source safety weights',
                ].map((item) => (
                  <div key={item} className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border/50 font-bold text-muted-foreground">
                    <CheckCircle className="w-5 h-5 text-emerald-500" />
                    {item}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex-1 flex justify-center scale-110 lg:scale-125">
              <div className="relative">
                <div className="w-72 h-72 rounded-[3rem] bg-gradient-to-br from-primary/20 via-indigo-500/10 to-transparent flex items-center justify-center animate-spin">
                  <div className="w-56 h-56 rounded-[2.5rem] bg-gradient-to-tr from-primary/30 to-background flex items-center justify-center">
                    <Shield className="w-20 h-20 text-primary drop-shadow-2xl" />
                  </div>
                </div>
                <div className="absolute top-0 right-0 p-4 rounded-2xl bg-card border border-border/50 shadow-2xl animate-bounce">
                  <Activity className="w-6 h-6 text-emerald-500" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Social Proof */}
      <section className="py-24 px-4 sm:px-6 relative">
        <div className="max-w-5xl mx-auto text-center">
          <div className="flex flex-col items-center justify-center gap-4 mb-12">
            <div className="p-3 rounded-full bg-primary/10">
              <Users className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-sm font-black uppercase tracking-[0.4em] text-muted-foreground">Global Adoption</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-12">
            {[
              { value: globalStats.signalsProcessed, label: 'Signals Processed', color: 'text-indigo-500' },
              { value: globalStats.weeklyActiveUsers, label: 'Weekly Active Users', color: 'text-emerald-500' },
              { value: globalStats.websiteVisits, label: 'Website Visits', color: 'text-orange-500' },
              { value: globalStats.smartCitiesLinked, label: 'Smart Cities Linked', color: 'text-cyan-500' },
            ].map((stat) => (
              <div key={stat.label} className="group">
                <div className={`text-5xl sm:text-6xl font-black mb-4 tracking-tighter ${stat.color}`}>
                  <AnimatedCounter target={stat.value} key={stat.value} />
                  {stat.value >= 1000 ? 'k' : ''}
                </div>
                <div className="text-sm font-black uppercase tracking-widest text-muted-foreground group-hover:text-foreground transition-colors">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 px-4 sm:px-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-primary/5 -skew-y-3" />
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-5xl sm:text-7xl font-black mb-8 tracking-tighter leading-[1.1]">
            The Best Time to Start <br/>was <span className="text-primary underline decoration-emerald-500 underline-offset-8">Yesterday.</span>
          </h2>
          <p className="text-2xl text-muted-foreground mb-12 max-w-2xl mx-auto font-medium">
            Join thousands of users optimizing their mental vitality with anonymous, AI-powered intelligence.
          </p>
          <Link href="/signup">
            <Button 
              size="lg" 
              className="btn-primary px-12 h-18 text-2xl font-black rounded-3xl shadow-[0_20px_50px_rgba(99,102,241,0.3)] hover:shadow-[0_20px_70px_rgba(99,102,241,0.5)] transition-all"
            >
              Initialize Assessment Free
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="pt-6 pb-4 px-4 sm:px-6 border-t border-border/40 bg-card/30 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-4 group hover:opacity-80 transition-all">
            <MindScoreAILogo className="w-10 h-10 group-hover:rotate-12 transition-transform duration-500" />
            <span className="text-xl font-black tracking-tighter">MindScoreAI</span>
          </Link>
          <div className="relative group cursor-default">
            {/* Soft background glow spreading outwards - adjusted for Ivory background */}
            <div className="absolute inset-0 bg-primary/20 blur-[20px] scale-150 rounded-full opacity-60 animate-pulse duration-3000" />
            <p className="relative text-sm font-black text-foreground drop-shadow-[0_0_8px_rgba(0,0,0,0.05)] group-hover:drop-shadow-[0_0_12px_rgba(0,0,0,0.1)] transition-all duration-700 animate-[pulse_3s_ease-in-out_infinite]">
              Made with love by Team Forged Knights 🫶
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
