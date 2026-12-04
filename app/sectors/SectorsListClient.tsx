'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Compass,
  ArrowRight,
  Cpu,
  HeartPulse,
  Terminal,
  Wrench,
  Anchor,
  Palette,
  TrendingUp,
  Radio,
  Coffee,
  Sprout,
  Car,
  Building2,
  Sparkles,
  Truck
} from 'lucide-react';
import { SECTORS } from '@/lib/data';
import { supabase } from '@/lib/supabase';

const ICON_MAP: Record<string, any> = {
  Cpu,
  HeartPulse,
  Terminal,
  Wrench,
  Anchor,
  Palette,
  TrendingUp,
  Radio,
  Coffee,
  Sprout,
  Car,
  Building2,
  Sparkles,
  Truck
};

export default function SectorsListClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const cached = localStorage.getItem('userProfile') || localStorage.getItem('activeSector');
    if (cached) {
      setLoading(false);
    }

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setLoading(false);
      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setLoading(false);
      } else {
        router.replace('/auth');
      }
    });
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-2xl border-2 border-cloud border-t-transparent animate-spin mb-4" />
        <span className="font-mono text-xs font-bold tracking-widest text-cloud animate-pulse uppercase">
          VERIFYING ACCESS AUTHORIZATION...
        </span>
      </div>
    );
  }

  const handleSelectSector = async (sectorId: string) => {
    setSelectedSector(sectorId);
    setSyncing(true);

    try {
      localStorage.setItem('activeSector', sectorId);

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('profiles').upsert({
          id: user.id,
          sector: sectorId,
          updated_at: new Date()
        });
      }

      setTimeout(() => {
        const routeId = sectorId.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-');
        router.push(`/sectors/${routeId}`);
      }, 380);
    } catch (e) {
      console.error(e);
      router.push('/dashboard');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-20 space-y-10">
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cloud/12 border border-cloud/35 text-cloud font-mono text-xs font-bold tracking-widest uppercase">
          <Compass className="w-4 h-4" />
          <span>ONBOARDING CLEARANCE MATRIX</span>
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-black text-foreground tracking-tight">
          SELECT CAREER DOMAIN
        </h1>
        <p className="text-xs sm:text-sm text-forest-300 leading-relaxed font-medium">
          Choose your active academic sector. Each domain opens an AEI pathway resolver across MPC, BiPC, Polytechnic, and ITI routes.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {SECTORS.map((sector) => {
          const Icon = ICON_MAP[sector.icon] || Compass;
          const isSelected = selectedSector === sector.id;

          return (
            <button
              key={sector.id}
              onClick={() => handleSelectSector(sector.id)}
              disabled={syncing}
              className={`text-left rounded-3xl p-6 border transition-all duration-200 relative group overflow-hidden cursor-pointer ${
                isSelected
                  ? 'bg-forest-800 border-cloud shadow-xl scale-[1.02]'
                  : 'glass-card glass-card-hover border-forest-700/80'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center border border-cloud/35 bg-cloud/12 text-cloud group-hover:bg-cloud group-hover:text-forest-950 transition-colors">
                  <Icon className="w-6 h-6" />
                </div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-forest-300 px-2.5 py-1 rounded-lg bg-forest-950 border border-forest-700">
                  {sector.category}
                </span>
              </div>

              <h2 className="font-display font-black text-lg text-foreground group-hover:text-cloud transition-colors">
                {sector.name}
              </h2>
              <p className="text-xs text-forest-300 mt-1.5 line-clamp-2 leading-relaxed">
                {sector.description}
              </p>

              <div className="mt-5 pt-4 border-t border-forest-700/70 flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold text-cloud">
                  {sector.stats}
                </span>
                <div className="w-8 h-8 rounded-xl bg-forest-950 border border-forest-700 group-hover:bg-cloud group-hover:border-cloud group-hover:text-forest-950 flex items-center justify-center text-forest-300 transition">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
