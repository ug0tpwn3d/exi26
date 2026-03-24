import * as React from "react"
import { useState, useCallback } from "react"

const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'default' | 'outline' | 'ghost'
    size?: 'default' | 'sm' | 'icon' | 'lg'
  }
>(({ className, variant = 'default', size = 'default', onClick, children, ...props }, ref) => {
  const [isAnimating, setIsAnimating] = useState(false)

  const handleClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    setIsAnimating(true)
    setTimeout(() => setIsAnimating(false), 500)
    if (onClick) onClick(e)
  }, [onClick])

  const baseStyles = 'inline-flex items-center justify-center rounded-2xl font-black transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 relative overflow-hidden group hover:scale-[1.05] active:scale-[0.95]'
  
  const variants = {
    default: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_10px_20px_-10px_rgba(99,102,241,0.5)] hover:shadow-[0_15px_30px_-5px_rgba(99,102,241,0.6)]',
    outline: 'border border-input bg-background/50 hover:bg-accent hover:text-accent-foreground backdrop-blur-sm shadow-sm',
    ghost: 'hover:bg-accent hover:text-accent-foreground',
  }

  const sizes = {
    default: 'h-11 px-6 py-2 text-sm',
    icon: 'h-11 w-11',
    sm: 'h-9 px-4 text-xs',
    lg: 'h-14 px-10 py-3 text-base',
  }

  // CSS mask to restrict the spinning conical gradient to the border edges exclusively.
  const neonMask: React.CSSProperties = {
    WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
    padding: '2px', // Width of the neon pipe
  }

  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className || ''}`}
      ref={ref}
      onClick={handleClick}
      {...props}
    >
      {isAnimating && (
        <div 
          className="absolute inset-0 z-50 pointer-events-none rounded-[inherit]"
          style={neonMask}
        >
          <div className="absolute top-1/2 left-1/2 w-[300%] aspect-square -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_60%,#F4FF5C_100%)] animate-[spin_0.2s_linear_infinite]" />
        </div>
      )}
      {children}
    </button>
  )
})
Button.displayName = "Button"

export { Button }
