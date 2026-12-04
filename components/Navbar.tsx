'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  GraduationCap,
  Sparkles,
  FolderLock,
  User,
  Compass,
  LogOut,
  Cpu
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useCyberToast } from '@/components/CyberToast';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useCyberToast();
  const [user, setUser] = useState<any>(null);
  const [activeSector, setActiveSector] = useState<string>('ENGINEERING');
  const [isGuest, setIsGuest] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    const guestMode = typeof window !== 'undefined' && localStorage.getItem('nexoraGuestMode') === 'true';
    setIsGuest(guestMode);

    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      if (user) {
        supabase
          .from('profiles')
          .select('sector')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data?.sector) setActiveSector(data.sector);
          });
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user || null);
    });

    const stored = typeof window !== 'undefined' ? localStorage.getItem('activeSector') : null;
    if (stored) setActiveSector(stored);

    return () => subscription.unsubscribe();
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        setIsKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      setIsKeyboardOpen(false);
    };

    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);

    if (window.visualViewport) {
      const initialHeight = window.visualViewport.height;
      const handleResize = () => {
        if (window.visualViewport) {
          setIsKeyboardOpen(window.visualViewport.height < initialHeight * 0.82);
        }
      };
      window.visualViewport.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('focusin', handleFocusIn);
        window.removeEventListener('focusout', handleFocusOut);
        window.visualViewport?.removeEventListener('resize', handleResize);
      };
    }

    return () => {
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('activeSector');
      localStorage.removeItem('nexoraGuestMode');
    }
    toast.info('Signed Out', 'Session terminated. Clearance returned to gateway.');
    router.push('/auth');
  };

  const showNav =
    pathname === '/dashboard' ||
    pathname.startsWith('/colleges') ||
    pathname === '/ai' ||
    pathname === '/vault' ||
    pathname === '/profile';

  if (!showNav) return null;

  const navItems = [
    { name: 'Dashboard', href: '/dashboard', icon: Home },
    { name: 'Colleges', href: '/colleges', icon: GraduationCap },
    { name: 'Nexora AI', href: '/ai', icon: Sparkles, isAi: true },
    { name: 'Vault', href: '/vault', icon: FolderLock },
    { name: 'Profile', href: '/profile', icon: User },
  ];

  const isRouteActive = (href: string) =>
    href === '/colleges' ? pathname.startsWith('/colleges') : pathname === href;

  return (
    <>
      {/* TOP COMMAND HEADER */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-forest-950/88 border-b border-forest-700/70 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">

          {/* Brand Identity */}
          <Link
            href="/dashboard"
            className="flex items-center gap-3 group min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cloud rounded-xl pr-2"
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <img src="/logo.png" alt="Nexora Logo" className="w-9 h-9 object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-title font-bold text-base tracking-[0.16em] text-foreground leading-none">
                  NEXORA
                </span>
              </div>
              <span className="text-[10px] tracking-[0.12em] font-semibold text-forest-300 flex items-center gap-1 mt-0.5">
                <Cpu className="w-2.5 h-2.5 text-cloud" />
                <span>Powered By AEI</span>
              </span>
            </div>
          </Link>

          {/* Desktop Primary Navigation (Adaptive: >= 1024px top bar) */}
          <nav aria-label="Primary navigation" className="hidden lg:block">
            <SlidingTabs
              ariaLabel="Primary navigation tabs"
              layout="inline"
              variant="cloud"
              rounded="xl"
              size="md"
              className="bg-forest-900/90 border-forest-700/70"
              itemClassName="normal-case tracking-wide"
              value={navItems.find((item) => isRouteActive(item.href))?.href || ''}
              items={navItems.map((item) => ({
                id: item.href,
                label: item.name,
                href: item.href,
                icon: item.icon,
                ariaCurrent: isRouteActive(item.href) ? 'page' : undefined,
              }))}
            />
          </nav>

          {/* Right Controls: Sector Switcher & Session Control */}
          <div className="flex items-center gap-2.5">
            <Link
              href="/sectors"
              className="flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 hover:border-cloud/50 transition text-xs font-bold text-foreground group"
              title="Switch Academic Sector"
            >
              <Compass className="w-4 h-4 text-cloud group-hover:rotate-45 transition-transform" />
              <span className="uppercase tracking-wider text-[11px] font-mono font-bold text-cloud max-w-[110px] truncate">
                {activeSector}
              </span>
            </Link>

            {user || isGuest ? (
              <button
                onClick={handleLogout}
                aria-label="Sign Out"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 hover:border-red-500/50 hover:bg-red-500/10 flex items-center justify-center text-forest-300 hover:text-red-400 transition cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <Link
                href="/auth"
                className="px-4 py-2 min-h-[44px] rounded-xl text-xs font-black tracking-wider uppercase bg-cloud text-forest-950 hover:bg-cloud-bright flex items-center justify-center transition shadow-md"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* MOBILE & TABLET FLOATING BOTTOM DOCK (< 1024px, <= 5 items, >= 44px targets) */}
      <div
        className={`lg:hidden fixed bottom-3 sm:bottom-5 left-0 right-0 z-50 flex justify-center px-3 sm:px-4 pointer-events-none transition-all duration-300 ${
          isKeyboardOpen ? 'opacity-0 translate-y-12 pointer-events-none' : 'opacity-100 translate-y-0'
        }`}
      >
        <nav
          aria-label="Mobile navigation"
          className="liquid-glass-dock pointer-events-auto w-full max-w-md px-2 py-2 grid grid-cols-5 items-center gap-1 shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);

            if (item.isAi) {
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center min-h-[48px] py-1.5 px-1 rounded-2xl transition-all duration-200 group ${
                    active
                      ? 'bg-cloud/15 border border-cloud/50'
                      : 'hover:bg-forest-800/70'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                      active
                        ? 'bg-cloud text-forest-950 shadow-md'
                        : 'bg-cloud/15 border border-cloud/35 text-cloud'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold tracking-tight mt-1 truncate max-w-full ${
                      active ? 'text-cloud font-black' : 'text-forest-300'
                    }`}
                  >
                    Nexora AI
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center min-h-[48px] py-1.5 px-1 rounded-2xl transition-all duration-200 group relative ${
                  active
                    ? 'bg-forest-800 border border-cloud/40 text-cloud'
                    : 'text-forest-400 hover:text-foreground hover:bg-forest-800/60'
                }`}
              >
                <div className="w-8 h-8 flex items-center justify-center">
                  <Icon
                    className={`w-5 h-5 transition-transform group-hover:scale-105 ${
                      active ? 'stroke-[2.4px] text-cloud' : 'stroke-[1.8px]'
                    }`}
                  />
                </div>
                <span
                  className={`text-[10px] tracking-tight truncate max-w-full ${
                    active ? 'font-black text-cloud' : 'font-semibold'
                  }`}
                >
                  {item.name}
                </span>

                {active && (
                  <span className="absolute -top-[1px] w-6 h-[2px] rounded-full bg-cloud" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
