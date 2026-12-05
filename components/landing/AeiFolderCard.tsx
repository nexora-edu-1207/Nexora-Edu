'use client';

import React from 'react';
import { ResponsiveStage } from '@/components/ui/ResponsiveStage';

interface AeiFolderCardProps {
  onClick?: () => void;
}

/**
 * Full-bleed right-anchored matte Pitch Black Forest folder held by hand,
 * entering seamlessly from the right viewport edge and scrolling to the AEI Workflow.
 */
export function AeiFolderCard({ onClick }: AeiFolderCardProps) {
  const handleNavigate = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (onClick) {
      onClick();
      return;
    }
    const target = document.getElementById('aei-pillars');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <a
      href="#aei-pillars"
      onClick={handleNavigate}
      aria-label="Inspect AEI Workflow — Adaptive Educational Intelligence"
      className="group relative block w-full select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cloud/60"
    >
      <ResponsiveStage designWidth={540} fillWidth>
        <div
          className="relative w-[540px] origin-right transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.015]"
          style={{ aspectRatio: '1024 / 870' }}
        >
          {/* Photorealistic Matte Forest Folder + Hand Entering From Right Screen Edge */}
          <img
            src="/nexora-hand-folder.png"
            alt="Hand extending from edge holding matte Pitch Black Forest Nexora AEI folder"
            className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_26px_45px_rgba(0,0,0,0.8)]"
          />

          {/* Top-Right Back Tab Domain Label */}
          <div
            className="absolute flex items-center justify-center pointer-events-none"
            style={{ top: '2.4%', left: '61.5%', width: '21%', height: '4.8%' }}
          >
            <span className="font-mono text-[10px] font-medium tracking-wider text-cloud/85">
              //nexoraedu.co.in
            </span>
          </div>

          {/* Top-Right Front Folder Face: Crisp Nexora Logo */}
          <div
            className="absolute flex items-center justify-center pointer-events-none"
            style={{ top: '19.5%', right: '21.5%', width: '68px', height: '68px' }}
          >
            <img
              src="/logo.png"
              alt="Nexora Emblem"
              className="w-16 h-16 object-contain opacity-95 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform duration-300"
            />
          </div>

          {/* Front Left Face: AEI Wordmark + Stacked Core Copy */}
          <div
            className="absolute flex flex-col justify-between pointer-events-none"
            style={{ left: '13.5%', top: '22%', bottom: '39.5%', width: '32%' }}
          >
            <div className="font-display text-[3.4rem] font-bold tracking-[-0.04em] leading-none text-cloud group-hover:text-cloud-bright transition-colors">
              AEI
            </div>

            <div className="space-y-0.5 text-[15px] font-medium leading-[1.22] tracking-tight text-cloud/90">
              <div>Adaptive</div>
              <div>Educational</div>
              <div>Intelligence</div>
              <div>Personal</div>
            </div>
          </div>
        </div>
      </ResponsiveStage>
    </a>
  );
}
