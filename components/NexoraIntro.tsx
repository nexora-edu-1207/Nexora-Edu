'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface NexoraIntroProps {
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

export default function NexoraIntro({ onComplete }: NexoraIntroProps) {
  const [phase, setPhase] = useState<'particles' | 'text' | 'tagline' | 'exit'>('particles');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('text'), 350);
    const t2 = setTimeout(() => setPhase('tagline'), 1550);
    const t3 = setTimeout(() => setPhase('exit'), 2700);
    const t4 = setTimeout(onComplete, 3550);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [onComplete]);

  const particles: ParticleDef[] = useMemo(() => {
    return Array.from({ length: 36 }, (_, i) => {
      const seed = i * 137.508;
      return {
        left: `${(seed * 0.71) % 100}%`,
        top: `${(seed * 0.53) % 100}%`,
        delay: `${(i * 0.19) % 3}s`,
        duration: `${2.5 + (i * 0.13) % 3}s`,
        size: `${1 + (i % 3)}px`,
        opacity: 0.16 + (i % 5) * 0.09,
      };
    });
  }, []);

  const letters = ['N', 'E', 'X', 'O', 'R', 'A'];
  const isExiting = phase === 'exit';
  const showCenter = phase !== 'particles';
  const showTagline = phase === 'tagline' || phase === 'exit';

  return (
    <div
      className={`nexora-intro-root${isExiting ? ' nexora-intro-exit' : ''}`}
      role="status"
      aria-label="Nexora — Loading"
    >
      <div className="nexora-bg-orb nexora-bg-orb-1" />
      <div className="nexora-bg-orb nexora-bg-orb-2" />
      <div className="nexora-bg-orb nexora-bg-orb-3" />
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

      {/* ── Main centre content ── */}
      <div className={`nexora-intro-center${showCenter ? ' nexora-intro-center-visible' : ''}`}>
        <img
          src="/logo.png"
          alt="Nexora"
          className="w-16 h-16 sm:w-20 sm:h-20 object-contain mb-5 opacity-95"
        />
        <div className="nexora-letters-wrap" aria-label="NEXORA">
          {letters.map((letter, i) => (
            <span
              key={i}
              className="nexora-letter"
              style={{ animationDelay: `${0.04 + i * 0.08}s` }}
              aria-hidden="true"
            >
              {letter}
            </span>
          ))}
        </div>

        <div className="nexora-underline" style={{ transitionDelay: '0.6s' }} />

        <div className="nexora-dot-row" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="nexora-dot"
              style={{ animationDelay: `${0.7 + i * 0.16}s` }}
            />
          ))}
        </div>

        <p className={`nexora-tagline${showTagline ? ' nexora-tagline-visible' : ''}`}>
          Adaptive Educational Intelligence
        </p>

        <p className={`nexora-subtagline${showTagline ? ' nexora-subtagline-visible' : ''}`}>
          Initializing Personal &amp; Campus AEI&hellip;
        </p>
      </div>

      <div className="nexora-version-badge" aria-hidden="true">
        <span className="nexora-version-dot" />
        <span>POWERED BY AEI &middot; NEXORAEDU.CO.IN</span>
      </div>
    </div>
  );
}
