'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ResponsiveStageProps {
  /** Base desktop layout width in px that preserves structural geometry. */
  designWidth: number;
  /** When true, scales proportionally both above and below designWidth to fill container cleanly. */
  fillWidth?: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * Renders full-width natively on desktop (>= designWidth), and proportionally scales
 * down the entire structural diagram on tablet/mobile viewports without breaking layout
 * or overflowing horizontally.
 */
export function ResponsiveStage({
  designWidth,
  fillWidth = false,
  children,
  className = '',
}: ResponsiveStageProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [metrics, setMetrics] = useState<{ scale: number; height: number | null }>({
    scale: 1,
    height: null,
  });

  const measure = useCallback(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const avail = outer.clientWidth;
    if (!avail) return;

    if (!fillWidth && avail >= designWidth) {
      setMetrics((prev) =>
        prev.scale === 1 && prev.height === null ? prev : { scale: 1, height: null }
      );
      return;
    }

    const nextScale = avail / designWidth;
    const naturalHeight = inner.scrollHeight;
    const scaledHeight = Math.ceil(naturalHeight * nextScale);

    setMetrics((prev) => {
      if (Math.abs(prev.scale - nextScale) < 0.002 && prev.height === scaledHeight) {
        return prev;
      }
      return { scale: nextScale, height: scaledHeight };
    });
  }, [designWidth, fillWidth]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const ro = new ResizeObserver(() => measure());
    ro.observe(outer);
    ro.observe(inner);
    window.addEventListener('resize', measure);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const isScaled = fillWidth ? Math.abs(metrics.scale - 1) > 0.002 : metrics.scale < 0.999;

  return (
    <div
      ref={outerRef}
      className={`w-full overflow-hidden ${className}`}
      style={isScaled && metrics.height !== null ? { height: `${metrics.height}px` } : undefined}
    >
      <div
        ref={innerRef}
        style={
          isScaled
            ? {
                width: `${designWidth}px`,
                transform: `scale(${metrics.scale})`,
                transformOrigin: 'top left',
              }
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}
