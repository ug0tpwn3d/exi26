'use client'

import { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MapPin, Share2, Search, ChevronDown, ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL

type Status = 'Calm' | 'Moderate' | 'Elevated' | 'No data'

interface StateIndex {
  name: string
  slug: string
  index: number | null
  status: Status
  participants: number
}

function getStatusColor(status: Status) {
  switch (status) {
    case 'Calm':
      return 'bg-green-500/10 text-green-600 dark:text-green-400'
    case 'Moderate':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
    case 'Elevated':
      return 'bg-red-400/10 text-red-500 dark:text-red-400'
    case 'No data':
      return 'bg-muted text-muted-foreground'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

function AnimatedRing({ value, size = 200 }: { value: number; size?: number }) {
  const [currentValue, setCurrentValue] = useState(0)
  
  useEffect(() => {
    const duration = 1500
    const startTime = Date.now()
    
    const animate = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)
      const easeOut = 1 - Math.pow(1 - progress, 3)
      setCurrentValue(Math.floor(easeOut * value))
      
      if (progress < 1) {
        requestAnimationFrame(animate)
      }
    }
    
    requestAnimationFrame(animate)
  }, [value])
  
  const circumference = 2 * Math.PI * 85
  const strokeDashoffset = circumference - (currentValue / 100) * circumference
  
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 200 200">
        {/* Background ring */}
        <circle
          cx="100"
          cy="100"
          r="85"
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          className="text-muted"
        />
        {/* Animated ring */}
        <circle
          cx="100"
          cy="100"
          r="85"
          fill="none"
          stroke="url(#ringGradient)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-100"
        />
        {/* Glow effect */}
        <circle
          cx="100"
          cy="100"
          r="85"
          fill="none"
          stroke="url(#ringGradient)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="blur-sm opacity-50"
        />
        <defs>
          <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7BC47F" />
            <stop offset="50%" stopColor="#7C6AE6" />
            <stop offset="100%" stopColor="#9F8CFF" />
          </linearGradient>
        </defs>
      </svg>
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-5xl font-bold">{currentValue}</span>
        <span className="text-muted-foreground">/100</span>
      </div>
    </div>
  )
}

export default function CityIndexPage() {
  const router = useRouter()
  const [states, setStates] = useState<StateIndex[]>([])
  const [selectedState, setSelectedState] = useState<StateIndex | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  
  useEffect(() => {
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    const loadStates = async () => {
      if (!BACKEND_URL) {
        setLoadError('Backend URL is not configured.')
        return
      }

      try {
        const res = await fetch(`${BACKEND_URL}/api/city-index/states`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.message || 'Failed to load state index.')
        }

        const list: StateIndex[] = Array.isArray(data?.states) ? data.states : []
        setStates(list)
        const withData = list.find((s) => typeof s.index === 'number') || list[0] || null
        setSelectedState(withData)
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load state index.')
      }
    }

    void loadStates()
  }, [])
  
  const filteredStates = states.filter(state => 
    state.name.toLowerCase().includes(searchQuery.toLowerCase())
  )
  
  const handleShare = async () => {
    if (!selectedState) return
    const shareData = {
      title: `${selectedState.name} Stress Index`,
      text: `${selectedState.name}'s current stress index is ${selectedState.index ?? 0}/100 (${selectedState.status}). Check yours on MindScoreAI!`,
      url: window.location.href,
    }
    
    if (navigator.share) {
      try {
        await navigator.share(shareData)
      } catch (err) {
        console.log('[v0] Share cancelled or failed')
      }
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`)
    }
  }
  
  return (
    <div className="px-4 py-6 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="h-10 w-10 rounded-full shrink-0 border border-border/40 hover:bg-muted/50 bg-transparent">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-4xl font-black tracking-tight">Regional Index</h1>
      </div>
      {/* Hero Card */}
      <Card 
        className={`p-8 rounded-3xl border-0 shadow-xl overflow-hidden relative mb-6 transition-all duration-[var(--motion-reveal)] ${
          isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5" />
        
        <div className="relative z-10">
          {/* State Selector */}
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-muted-foreground">State Stress Index</span>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Which state in India are you from?
            </p>
            
            <div className="relative">
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-muted/50 hover:bg-muted transition-colors touch-manipulation"
              >
                <span className="text-2xl font-bold">{selectedState?.name || 'Select a state'}</span>
                <ChevronDown className={`w-5 h-5 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {isDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 p-2 bg-card rounded-2xl shadow-xl border border-border z-20 max-h-64 overflow-y-auto">
                  <div className="p-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder="Search states..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    {filteredStates.map((state) => (
                      <button
                        key={state.slug}
                        onClick={() => {
                          setSelectedState(state)
                          setIsDropdownOpen(false)
                          setSearchQuery('')
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-xl hover:bg-muted transition-colors touch-manipulation ${
                          selectedState?.slug === state.slug ? 'bg-muted' : ''
                        }`}
                      >
                        <span className="font-medium">{state.name}</span>
                        <span className="text-muted-foreground">{state.index ?? '—'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          
          {/* Index Display */}
          <div className="flex flex-col items-center mb-8">
            <AnimatedRing value={selectedState?.index ?? 0} size={220} />
            
            <div className={`mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full ${getStatusColor(selectedState?.status || 'No data')}`}>
              <span className="w-2 h-2 rounded-full bg-current" />
              <span className="font-medium">{selectedState?.status || 'No data'}</span>
            </div>
            {selectedState?.status === 'No data' && (
              <p className="text-xs text-muted-foreground mt-2">No reports yet for this state.</p>
            )}
          </div>
          
          {/* Description */}
          <p className="text-center text-muted-foreground mb-6">
            {loadError
              ? loadError
              : selectedState
              ? `This index represents aggregated, anonymous wellness data from ${selectedState.name} residents. Higher scores indicate a calmer, more balanced community.`
              : 'Loading state data...'}
          </p>
          
          {/* Share Button */}
          <Button 
            onClick={handleShare}
            className="w-full h-14 rounded-2xl text-base font-medium shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
            disabled={!selectedState}
          >
            <Share2 className="w-5 h-5" />
            Share This Index
          </Button>
        </div>
      </Card>
      
      {/* Info Card */}
      <Card className="p-6 rounded-3xl border-0 shadow-lg">
        <h3 className="font-semibold mb-3">About the State Stress Index</h3>
        <div className="space-y-4 text-sm text-muted-foreground">
          <p>
            The State Stress Index aggregates anonymous check-in data from all users in a geographic area 
            to provide insight into community wellness trends.
          </p>
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor('Calm')}`}>Calm (70-100)</span>
              <span>Community is generally at ease</span>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor('Moderate')}`}>Moderate (40-69)</span>
              <span>Normal stress levels</span>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor('Elevated')}`}>Elevated (0-39)</span>
              <span>Higher than usual stress</span>
            </div>
          </div>
          <p className="text-xs">
            All data is completely anonymous. We never collect or store personally identifiable information.
          </p>
        </div>
      </Card>
    </div>
  )
}
