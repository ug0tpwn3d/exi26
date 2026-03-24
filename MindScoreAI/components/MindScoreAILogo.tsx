export function MindScoreAILogo({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <img 
      src="/logo.png" 
      alt="MindScoreAI Logo" 
      className={`${className} object-contain rounded-full shadow-lg border border-border/20`}
    />
  );
}

import Link from 'next/link'

export function MindScoreAILogoText({ className = "" }: { className?: string }) {
  return (
    <Link href="/app" className={`flex items-center gap-3 transition-opacity hover:opacity-80 ${className}`}>
      <div className="p-2 rounded-xl bg-primary/10 border border-primary/20 shadow-inner">
        <MindScoreAILogo className="w-8 h-8" />
      </div>
      <span className="font-black text-xl tracking-tighter bg-gradient-to-r from-primary via-indigo-500 to-emerald-500 bg-clip-text text-transparent">
        MindScoreAI
      </span>
    </Link>
  );
}
