'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';

export interface SlidingTabItem {
  id: string;
  label: string;
  description?: string;
  href?: string;
  icon?: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  ariaCurrent?: 'page' | undefined;
}

interface SlidingTabsProps {
  items: SlidingTabItem[];
  value: string;
  onChange?: (id: string) => void;
  layout?: 'grid' | 'inline' | 'scroll';
  variant?: 'cloud' | 'subtle';
  rounded?: 'pill' | 'xl' | '2xl';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  itemClassName?: string;
  ariaLabel?: string;
}

const ROUNDED_CONTAINER: Record<NonNullable<SlidingTabsProps['rounded']>, string> = {
  pill: 'rounded-full',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
};

const ROUNDED_ITEM: Record<NonNullable<SlidingTabsProps['rounded']>, string> = {
  pill: 'rounded-full',
  xl: 'rounded-lg',
  '2xl': 'rounded-xl',
};

const SIZE_CLASSES: Record<NonNullable<SlidingTabsProps['size']>, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-[11px]',
  md: 'min-h-[42px] px-4 py-2 text-xs',
  lg: 'min-h-[48px] px-4 py-2.5 text-xs',
};

/**
 * Hardware-accelerated segmented slider measured against live DOM geometry
 * so the active pill glides accurately across fixed-grid, inline, or scrollable bars.
 */
export function SlidingTabs({
  items,
  value,
  onChange,
  layout = 'grid',
  variant = 'cloud',
  rounded = '2xl',
  size = 'md',
  className = '',
  itemClassName = '',
  ariaLabel,
}: SlidingTabsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});

  const [pill, setPill] = useState({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });
  const [animate, setAnimate] = useState(false);

  const measure = useCallback(() => {
    const activeEl = itemRefs.current[value];
    if (!activeEl) {
      setPill((prev) => ({ ...prev, ready: false }));
      return;
    }

    const next = {
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      ready: true,
    };

    setPill((prev) => {
      if (
        prev.ready &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.height === next.height
      ) {
        return prev;
      }
      return next;
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, items]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const ro = new ResizeObserver(() => measure());
    ro.observe(containerEl);
    Object.values(itemRefs.current).forEach((el) => {
      if (el) ro.observe(el);
    });

    window.addEventListener('resize', measure);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, items]);

  const gridStyle =
    layout === 'grid'
      ? { gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }
      : undefined;

  const layoutClass =
    layout === 'grid'
      ? 'grid w-full'
      : layout === 'inline'
      ? 'inline-flex items-center'
      : 'flex items-center overflow-x-auto scrollbar-none';

  const pillColorClass =
    variant === 'cloud'
      ? 'bg-cloud shadow-[0_2px_10px_rgba(0,0,0,0.45)]'
      : 'bg-cloud/15 border border-cloud/65';

  return (
    <div
      ref={containerRef}
      role={items.some((i) => i.href) ? undefined : 'tablist'}
      aria-label={ariaLabel}
      style={gridStyle}
      className={`relative p-1 bg-forest-950 border border-forest-700/80 gap-1 select-none ${ROUNDED_CONTAINER[rounded]} ${layoutClass} ${className}`}
    >
      {/* Floating Sliding Pill Indicator */}
      {pill.ready && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 z-0 ${ROUNDED_ITEM[rounded]} ${pillColorClass} ${
            animate ? 'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''
          }`}
          style={{
            width: `${pill.width}px`,
            height: `${pill.height}px`,
            transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          }}
        />
      )}

      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === value;

        const textClass =
          variant === 'cloud'
            ? isActive
              ? 'text-forest-950 font-bold'
              : 'text-forest-300 hover:text-foreground font-semibold'
            : isActive
            ? 'text-cloud font-bold'
            : 'text-forest-400 hover:text-foreground font-semibold';

        const sharedClasses = `relative z-10 flex items-center justify-center gap-1.5 tracking-wider uppercase transition-colors duration-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-cloud/50 focus-visible:ring-inset ${
          layout === 'scroll' ? 'shrink-0 whitespace-nowrap' : ''
        } ${ROUNDED_ITEM[rounded]} ${SIZE_CLASSES[size]} ${textClass} ${
          item.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
        } ${itemClassName}`;

        if (item.href) {
          return (
            <Link
              key={item.id}
              ref={(el) => {
                itemRefs.current[item.id] = el;
              }}
              href={item.href}
              aria-current={item.ariaCurrent ?? (isActive ? 'page' : undefined)}
              className={sharedClasses}
            >
              {Icon && (
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'stroke-[2.3px]' : 'stroke-[1.9px]'}`} />
              )}
              <span className="truncate">{item.label}</span>
            </Link>
          );
        }

        return (
          <button
            key={item.id}
            ref={(el) => {
              itemRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => {
              if (!item.disabled && onChange) {
                onChange(item.id);
                if (layout === 'scroll') {
                  itemRefs.current[item.id]?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                    inline: 'nearest',
                  });
                }
              }
            }}
            className={sharedClasses}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            {item.description ? (
              <span className="flex flex-col items-start text-left normal-case tracking-normal leading-tight py-0.5">
                <span className="font-display text-sm font-semibold">{item.label}</span>
                <span
                  className={`text-[11px] mt-0.5 ${
                    isActive
                      ? variant === 'cloud'
                        ? 'text-forest-800'
                        : 'text-forest-200'
                      : 'text-forest-400'
                  }`}
                >
                  {item.description}
                </span>
              </span>
            ) : (
              <span className="truncate">{item.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
