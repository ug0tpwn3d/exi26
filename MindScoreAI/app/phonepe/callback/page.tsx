'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { checkPhonePePayment } from '@/lib/api'

export default function PhonePeCallbackPage() {
  const [status, setStatus] = useState<'loading' | 'success' | 'pending' | 'failed'>('loading')
  const [message, setMessage] = useState('Checking payment status...')

  useEffect(() => {
    let active = true
    const verify = async () => {
      const merchantOrderId = localStorage.getItem('phonepe_last_order_id')
      if (!merchantOrderId) {
        setStatus('failed')
        setMessage('Order reference not found.')
        return
      }

      try {
        const result = await checkPhonePePayment(merchantOrderId)
        if (!active) return
        if (result?.status === 'COMPLETED') {
          setStatus('success')
          setMessage('Payment successful. Tokens added to your wallet.')
          localStorage.removeItem('phonepe_last_order_id')
          return
        }
        if (result?.status === 'FAILED') {
          setStatus('failed')
          setMessage('Payment failed or cancelled.')
          return
        }
        setStatus('pending')
        setMessage('Payment is still pending. Please refresh in a minute.')
      } catch (err) {
        if (!active) return
        setStatus('failed')
        setMessage(err instanceof Error ? err.message : 'Failed to verify payment.')
      }
    }

    verify()
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="px-4 py-10 max-w-xl mx-auto">
      <h1 className="text-2xl font-bold mb-3">PhonePe Payment</h1>
      <p className="text-muted-foreground mb-6">{message}</p>
      <div className="flex gap-3">
        <Link href="/app/rewards">
          <Button className="h-11 rounded-2xl">Go to Rewards</Button>
        </Link>
        {status === 'pending' && (
          <Button
            variant="outline"
            className="h-11 rounded-2xl"
            onClick={() => window.location.reload()}
          >
            Refresh Status
          </Button>
        )}
      </div>
    </div>
  )
}
