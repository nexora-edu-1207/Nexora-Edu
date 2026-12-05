'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

/**
 * Applies the subtle Nexora structural grid template on command screens
 * while leaving the Landing hero and Auth views cleanly dotted.
 */
export function GlobalGridBackdrop() {
  const pathname = usePathname();
  const isDottedScreen = pathname === '/' || pathname.startsWith('/auth');

  if (isDottedScreen) return null;

  return <div className="nexora-grid-overlay" />;
}
