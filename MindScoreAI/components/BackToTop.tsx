'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ArrowUp } from 'lucide-react'

export function BackToTop() {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const toggleVisibility = () => {
      const scrolled = document.documentElement.scrollTop || document.body.scrollTop || window.scrollY
      if (scrolled > 300) {
        setIsVisible(true)
      } else {
        setIsVisible(false)
      }
    }

    window.addEventListener('scroll', toggleVisibility, { passive: true })
    // Also attach to document body in case of overflow scroll layouts
    document.body.addEventListener('scroll', toggleVisibility, { passive: true })
    
    return () => {
      window.removeEventListener('scroll', toggleVisibility)
      document.body.removeEventListener('scroll', toggleVisibility)
    }
  }, [])

  const scrollToTop = () => {
    const scrollOpts: ScrollToOptions = { top: 0, left: 0, behavior: 'smooth' }
    window.scrollTo(scrollOpts)
    document.body.scrollTo(scrollOpts)
    document.documentElement.scrollTo(scrollOpts)
  }

  if (!isVisible) return null

  return (
    <Button
      size="icon"
      onClick={scrollToTop}
      style={{ position: 'fixed', right: '3rem', bottom: '4rem', zIndex: 9999, left: 'auto' }}
      className="w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-[0_4px_20px_rgba(99,102,241,0.6)] flex items-center justify-center animate-in fade-in zoom-in duration-300 hover:scale-[1.15] active:scale-95"
      aria-label="Back to top"
    >
      <ArrowUp className="w-6 h-6 stroke-[3px]" />
    </Button>
  )
}
