'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { LogIn } from 'lucide-react'

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md p-8 text-center">
        <div className="flex justify-center mb-6">
          <div className="p-3 bg-primary/10 rounded-lg">
            <LogIn className="w-6 h-6 text-primary" />
          </div>
        </div>

        <h1 className="text-2xl font-bold mb-2">Login Disabled</h1>
        <p className="text-muted-foreground mb-6">
          This app runs in anonymous mode. Generate your token from signup.
        </p>

        <Link href="/signup" className="block">
          <Button className="w-full">Go To Anonymous Signup</Button>
        </Link>
      </Card>
    </div>
  )
}
