'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';

export default function Footer() {
  const pathname = usePathname();

  const hideFooter = ['/auth/callback', '/ai', '/vault'].includes(pathname);
  if (hideFooter) return null;

  return (
    <footer className="relative z-20 w-full border-t border-forest-700/60 bg-forest-950/92 backdrop-blur-xl py-6 mt-auto transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-4 text-xs text-forest-400 font-mono">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <img src="/logo.png" alt="Nexora Logo" className="w-6 h-6 object-contain" />
              <span className="font-title font-black tracking-widest text-foreground text-xs">
                NEXORA
              </span>
            </div>
            <span className="text-forest-600">•</span>
            <span className="flex items-center gap-1.5 text-emerald-400 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5" /> Verified AEI Academic Hub
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-forest-400">
            <span>© {new Date().getFullYear()} Nexora Education Technologies</span>
            <span className="text-forest-600">•</span>
            <span className="text-cloud font-bold">v2.0 AEI</span>
          </div>
        </div>

        <div className="sr-only">
          <p>
            Nexora (nexoraedu.co.in) is the Adaptive Educational Intelligence (AEI) platform unifying Nexora Personal and Nexora Campus.
          </p>
        </div>
      </div>
    </footer>
  );
}
