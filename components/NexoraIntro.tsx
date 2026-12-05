'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface NexoraIntroProps {
  onStartExit?: () => void;
  onComplete: () => void;
}

interface ParticleDef {
  left: string;
  top: string;
  delay: string;
  duration: string;
  size: string;
  opacity: number;
}

const BRAND_WORD = 'NEXORA';

export default function NexoraIntro({ onStartExit, onComplete }: NexoraIntroProps) {
  const [logoVisible, setLogoVisible] = useState(false);
  const [typedLen, setTypedLen] = useState(0);
  const [showSubscript, setShowSubscript] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setLogoVisible(true);
      setTypedLen(BRAND_WORD.length);
      setShowSubscript(true);
      const tStart = setTimeout(() => {
        setIsExiting(true);
        onStartExit?.();
      }, 450);
      const tDone = setTimeout(onComplete, 900);
      return () => {
        clearTimeout(tStart);
        clearTimeout(tDone);
      };
    }

    let cancelled = false;
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    // 1. Logo slides in smoothly on the left
    timers.push(setTimeout(() => !cancelled && setLogoVisible(true), 160));

    // 2. Write "NEXORA" letter-by-letter beside the logo
    for (let i = 1; i <= BRAND_WORD.length; i += 1) {
      timers.push(
        setTimeout(() => {
          if (!cancelled) setTypedLen(i);
        }, 420 + i * 165)
      );
    }

    // 3. Reveal "Powered By AEI" subscript directly beneath NEXORA beside logo
    timers.push(setTimeout(() => !cancelled && setShowSubscript(true), 1620));

    // 4. Begin smooth cross-fade into HomePage
    timers.push(
      setTimeout(() => {
        if (!cancelled) {
          setIsExiting(true);
          onStartExit?.();
        }
      }, 2700)
    );

    // 5. Complete unmount once cross-fade finishes
    timers.push(
      setTimeout(() => {
        if (!cancelled) onComplete();
      }, 3600)
    );

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [onStartExit, onComplete]);

  const particles: ParticleDef[] = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const seed = i * 137.508;
      return {
        left: `${(seed * 0.71) % 100}%`,
        top: `${(seed * 0.53) % 100}%`,
        delay: `${(i * 0.19) % 3}s`,
        duration: `${2.5 + ((i * 0.13) % 3)}s`,
        size: `${1 + (i % 3)}px`,
        opacity: 0.14 + (i % 4) * 0.08,
      };
    });
  }, []);

  const typingDone = typedLen >= BRAND_WORD.length;

  return (
    <div
      className={`nexora-intro-root${isExiting ? ' nexora-intro-exit' : ''}`}
      role="status"
      aria-label="Nexora — Adaptive Educational Intelligence"
    >
      <div className="nexora-bg-orb nexora-bg-orb-1" />
      <div className="nexora-bg-orb nexora-bg-orb-2" />
      <div className="nexora-grid-overlay" />

      <div className="nexora-particles">
        {particles.map((p, i) => (
          <span
            key={i}
            className="nexora-particle"
            style={{
              left: p.left,
              top: p.top,
              animationDelay: p.delay,
              animationDuration: p.duration,
              width: p.size,
              height: p.size,
              opacity: p.opacity,
            }}
          />
        ))}
      </div>

      {/* Horizontal Logo-Left + Animated Writing NEXORA + Powered By AEI Subscript Lockup */}
      <div className="relative z-10 px-6 flex items-center justify-center">
        <div className="flex items-center gap-4 sm:gap-6 md:gap-7">
          {/* Left Emblem: Enters from slight left offset */}
          <div
            className={`shrink-0 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              logoVisible
                ? 'opacity-100 translate-x-0 scale-100'
                : 'opacity-0 -translate-x-5 scale-90'
            }`}
          >
            <img
              src="/logo.png"
              alt="Nexora Logo"
              className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 object-contain drop-shadow-[0_14px_32px_rgba(0,0,0,0.75)]"
            />
          </div>

          {/* Right Brand Stack: Written NEXORA + Subscript "Powered By AEI" */}
          <div className="flex flex-col items-start text-left">
            {/* Zero-shift grid container reserving full NEXORA width during letter-by-letter write */}
            <div className="grid items-center">
              <span
                aria-hidden="true"
                className="col-start-1 row-start-1 font-title text-4xl sm:text-6xl md:text-7xl font-black tracking-[0.16em] leading-none opacity-0 select-none pointer-events-none"
              >
                {BRAND_WORD}
              </span>

              <h1 className="col-start-1 row-start-1 font-title text-4xl sm:text-6xl md:text-7xl font-black tracking-[0.16em] leading-none text-cloud flex items-center">
                <span>{BRAND_WORD.slice(0, typedLen)}</span>
                {logoVisible && !typingDone && (
                  <span
                    aria-hidden="true"
                    className="inline-block w-[3px] h-[0.82em] bg-cloud ml-1.5 rounded-full animate-pulse"
                  />
                )}
              </h1>
            </div>

            {/* Subscript Directly Underneath NEXORA Beside the Logo */}
            <div
              className={`mt-2 sm:mt-2.5 flex items-center gap-2 transition-all duration-700 ease-out ${
                showSubscript
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-2'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-mono text-[11px] sm:text-xs md:text-sm font-semibold tracking-[0.18em] uppercase text-forest-200">
                Powered By <span className="text-cloud font-bold">AEI</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="nexora-version-badge" aria-hidden="true">
        <span className="nexora-version-dot" />
        <span>NEXORAEDU.CO.IN</span>
      </div>
    </div>
  );
}
