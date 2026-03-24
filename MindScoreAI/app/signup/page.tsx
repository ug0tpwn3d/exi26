'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { UserPlus } from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL

function createAnonymousId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `anon_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export default function SignupPage() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const existingToken = localStorage.getItem('authToken')
    if (existingToken) {
      setToken(existingToken)
    }
  }, [])

  const handleGenerateToken = async () => {
    setError('')
    setCopied(false)

    if (!API_URL) {
      setError('Backend URL not configured')
      return
    }

    if (token) return

    let anonymousId = localStorage.getItem('anonymousId')
    if (!anonymousId) {
      anonymousId = createAnonymousId()
      localStorage.setItem('anonymousId', anonymousId)
    }

    setIsLoading(true)
    try {
      const res = await fetch(`${API_URL}/api/auth/anonymous-signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anonymousId }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.message || 'Token generation failed')
      }

      localStorage.setItem('authToken', data.token)
      document.cookie = `authToken=${data.token}; path=/; max-age=31536000; SameSite=Strict`
      setToken(data.token)
    } catch (err) {
      if (err instanceof TypeError) {
        setError('Unable to reach backend. Start backend at http://localhost:5000 and try again.')
      } else {
        setError(err instanceof Error ? err.message : 'Token generation failed')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleCopyToken = async () => {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
    } catch {
      setError('Copy failed. Please save the token manually.')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
      <Card className="w-full max-w-md p-8 relative overflow-hidden rounded-[2rem] border border-border/40 bg-card/80 backdrop-blur-3xl shadow-2xl">
        {/* Oblique Glass Reflection */}
        <div className="absolute inset-0 bg-gradient-to-tr from-white/20 via-transparent to-white/10 pointer-events-none" />
        
        <div className="relative z-10">
          <div className="flex justify-center mb-6">
            <div className="p-3 bg-gradient-to-br from-primary/30 to-accent/30 rounded-2xl border border-white/10 shadow-[0_0_15px_rgba(99,102,241,0.3)]">
              <UserPlus className="w-6 h-6 text-primary" />
            </div>
          </div>

          <h1 className="text-2xl font-black text-center mb-2 tracking-tight text-foreground drop-shadow-sm">Anonymous Signup</h1>
        <p className="text-center text-muted-foreground mb-6">
          Anonymous profile is created once. Continue to proceed.
        </p>

        {!token && (
          <Button
            type="button"
            className="w-full mb-4 h-11 font-semibold shadow-md shadow-primary/20"
            onClick={handleGenerateToken}
            disabled={isLoading}
          >
            {isLoading ? 'Preparing Profile...' : 'Start Anonymous Profile'}
          </Button>
        )}

        {token && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/40 bg-muted/30 backdrop-blur-md px-4 py-3 space-y-2 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-transparent to-accent/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
              <p className="text-xs text-muted-foreground/80 font-medium">Your token</p>
              <p className="font-mono text-xs break-all text-foreground/90 font-bold">{token}</p>
            </div>
            <div className="space-y-3">
              <Button type="button" variant="outline" className="w-full h-11 font-bold border-border/40 bg-background/50 hover:bg-muted/50" onClick={handleCopyToken}>
                {copied ? 'Token Copied' : 'Copy Token'}
              </Button>
              <Button type="button" className="btn-primary w-full h-11 font-black shadow-[0_0_20px_rgba(99,102,241,0.4)]" onClick={() => router.push('/connect-wallet')}>
                Continue
              </Button>
            </div>
          </div>
        )}

        <div className="mt-8 rounded-xl border border-border/40 bg-muted/20 backdrop-blur-md px-4 py-3 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white/5 pointer-events-none" />
          <p className="text-xs text-muted-foreground/80 text-center font-medium relative z-10">
            Note: this anonymous profile is local to your browser.
          </p>
        </div>

        {error && (
          <p className="text-sm font-bold text-red-400 mt-4 text-center bg-red-500/10 py-2 rounded-lg border border-red-500/20">{error}</p>
        )}
        </div>
      </Card>
    </div>
  )
}
