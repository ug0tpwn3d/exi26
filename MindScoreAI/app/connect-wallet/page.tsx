'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { generateWalletToken } from '@/lib/blockchain'
import { MindScoreAILogo } from '@/components/MindScoreAILogo'
import { ExternalLink } from 'lucide-react'

export default function WalletConnectPage() {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [metaMaskDetected, setMetaMaskDetected] = useState(false)
  const [detectedAccount, setDetectedAccount] = useState<string | null>(null)
  const router = useRouter()

  const getSignMessage = (address: string) =>
    `MindScoreAI wallet verification\nAddress: ${address}\nTime: ${new Date().toISOString()}`

  const getMetaMaskProvider = () => {
    const eth = window.ethereum
    if (!eth) return null
    if (eth.isMetaMask) return eth
    if (Array.isArray(eth.providers)) {
      return eth.providers.find((p: any) => p?.isMetaMask) || null
    }
    return null
  }

  useEffect(() => {
    const init = async () => {
      const provider = getMetaMaskProvider()
      if (!provider) return

      setMetaMaskDetected(true)
      try {
        const accounts = await provider.request({ method: 'eth_accounts' })
        if (Array.isArray(accounts) && accounts[0]) {
          setDetectedAccount(accounts[0])
        }
      } catch {
       
      }
    }

    void init()
  }, [])

  const handleMetaMaskConnect = async () => {
    setError('')
    try {
      const provider = getMetaMaskProvider()
      if (!provider) {
        setError('MetaMask not installed. Please install MetaMask browser extension.')
        return
      }

      setIsLoading(true)

      const accounts = await provider.request({
        method: 'eth_requestAccounts',
      })

      const address = accounts[0]
      setDetectedAccount(address)

      const signMessage = getSignMessage(address)
      const signature = await provider.request({
        method: 'personal_sign',
        params: [signMessage, address],
      })

      await generateWalletToken(address, signature, signMessage)
      router.push('/app/check-in')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect MetaMask'
      if (message.toLowerCase().includes('user rejected')) {
        setError('Signature request was rejected. Please approve it in MetaMask to continue.')
      } else {
        setError(message)
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-hidden bg-background">
      <div className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-primary/20 blur-3xl opacity-50 dark:opacity-20" />
      <div className="pointer-events-none absolute -bottom-20 -right-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl opacity-50 dark:opacity-20" />

      <Card className="w-full max-w-md p-8 relative overflow-hidden rounded-[2rem] border border-border/40 bg-card/80 backdrop-blur-3xl shadow-2xl">
        {/* Oblique Glass Reflection */}
        <div className="absolute inset-0 bg-gradient-to-tr from-white/20 via-transparent to-white/10 pointer-events-none" />
        
        <div className="relative z-10">
          <div className="flex justify-center mb-6">
            <MindScoreAILogo className="w-12 h-12" />
          </div>

          <h1 className="text-3xl font-black text-center mb-2 bg-gradient-to-r from-primary via-primary/80 to-accent bg-clip-text text-transparent tracking-tight">
            Connect Wallet
          </h1>
          <p className="text-center text-muted-foreground mb-8">
            Wallet connection is required to continue.
          </p>
          <p className="text-center text-muted-foreground/80 text-sm mb-4">
            MetaMask flow includes a signature prompt for authentication.
          </p>
          <p className="text-center text-muted-foreground/80 text-sm mb-6">
            Privacy notice: Your personal data and sensitive information are not stored.
          </p>

          <div className="mb-4 rounded-xl border border-border/40 bg-muted/40 backdrop-blur-md px-4 py-3 text-xs text-primary font-bold relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-transparent to-transparent opacity-50 pointer-events-none" />
            <span className="relative z-10">
              {metaMaskDetected
                ? detectedAccount
                  ? `MetaMask detected. Connected account: ${detectedAccount.slice(0, 8)}...${detectedAccount.slice(-6)}`
                  : 'MetaMask detected. Click connect to authorize this site.'
                : 'MetaMask not detected. Install MetaMask to continue.'}
            </span>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl mb-4 text-sm font-bold">
              {error}
            </div>
          )}

          <Button
            onClick={handleMetaMaskConnect}
            className="w-full h-11 font-black mb-4 text-primary-foreground shadow-[0_0_20px_rgba(99,102,241,0.4)] bg-primary hover:bg-primary/90 disabled:opacity-70 disabled:cursor-not-allowed"
            disabled={isLoading}
          >
            <ExternalLink className="w-4 h-4 mr-2" />
            {isLoading ? 'Connecting...' : detectedAccount ? 'Continue with MetaMask' : 'Connect with MetaMask'}
          </Button>

          <div className="mt-8 rounded-xl border border-border/40 bg-muted/30 backdrop-blur-md px-4 py-4 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white/5 pointer-events-none" />
            <p className="text-xs text-muted-foreground text-center font-medium relative z-10">
              <strong>Don't have a wallet?</strong> Download{' '}
              <a href="https://metamask.io" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-bold">
                MetaMask
              </a>
              {' '}to get started with Web3
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}

declare global {
  interface Window {
    ethereum?: any
  }
}
