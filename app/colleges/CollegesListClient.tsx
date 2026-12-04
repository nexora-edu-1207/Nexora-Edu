'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Star,
  MapPin,
  Send,
  Lock,
  Building2
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { College, MOCK_COLLEGES } from '@/lib/data';
import { useCyberToast } from '@/components/CyberToast';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

const STREAMS = ['ALL', 'MPC', 'BiPC', 'Polytechnic', 'ITI'] as const;

export default function CollegesListClient() {
  const router = useRouter();
  const toast = useCyberToast();
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [activeStream, setActiveStream] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        supabase
          .from('profiles')
          .select('stream')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data?.stream) {
              setActiveStream(data.stream);
            }
            setLoading(false);
          }, () => {
            setLoading(false);
          });
      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setIsGuest(true);
        setLoading(false);
      } else {
        router.replace('/auth');
      }
    });

    const storedStream = localStorage.getItem('activeStream');
    if (storedStream) {
      setActiveStream(storedStream);
    }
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

  const allFilteredColleges = MOCK_COLLEGES.filter((col) => {
    const matchesStream = activeStream === 'ALL' || col.stream === activeStream;
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      col.name.toLowerCase().includes(q) ||
      col.shortName.toLowerCase().includes(q) ||
      col.location.toLowerCase().includes(q) ||
      col.mission.toLowerCase().includes(q) ||
      col.stream.toLowerCase().includes(q);
    return matchesStream && matchesQuery;
  });

  const displayedColleges = isGuest ? allFilteredColleges.slice(0, 3) : allFilteredColleges;

  const handleApply = (college: College) => {
    if (isGuest) {
      toast.info('Registration Required', 'Login or Register to submit college applications.');
      router.push('/auth');
      return;
    }
    router.push(`/colleges/${college.id}/apply`);
  };

  const handleInspectCollege = (collegeId: string) => {
    if (isGuest) {
      toast.info('Registration Required', 'Register or Sign In to view detailed college specs & cutoff analytics.');
      router.push('/auth');
      return;
    }
    router.push(`/colleges/${collegeId}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-32 lg:pb-16 space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-forest-700/70">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cloud/12 border border-cloud/35 text-cloud font-mono text-[11px] font-bold uppercase tracking-widest mb-2">
            <Building2 className="w-3.5 h-3.5" />
            <span>INSTITUTIONAL ADMISSION HUB</span>
            {isGuest && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[9px]">
                GUEST PREVIEW (3 COLLEGES)
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-black text-foreground tracking-tight">
            COLLEGES &amp; INSTITUTES
          </h1>
        </div>

        <div className="font-mono text-xs text-forest-300 bg-forest-900 border border-forest-700 px-3.5 py-2 rounded-xl self-start sm:self-auto tabular-nums">
          Showing <span className="text-cloud font-bold">{displayedColleges.length}</span> institutions
        </div>
      </div>

      {/* SEARCH AND STREAM FILTER BAR */}
      <div className="space-y-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-cloud" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search colleges"
            placeholder="Search colleges by name, location, or specialized stream..."
            className="w-full forest-input rounded-2xl pl-11 pr-4 py-3.5 text-sm placeholder:text-forest-400"
          />
        </div>

        <SlidingTabs
          ariaLabel="Filter by stream"
          layout="scroll"
          variant="cloud"
          rounded="xl"
          size="md"
          value={activeStream}
          onChange={setActiveStream}
          itemClassName="font-mono"
          items={STREAMS.map((s) => ({ id: s, label: s }))}
        />
      </div>

      {/* COLLEGES GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayedColleges.map((college) => (
          <div
            key={college.id}
            className="glass-card glass-card-hover rounded-3xl p-6 flex flex-col justify-between space-y-4 relative group overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md bg-cloud/12 border border-cloud/35 text-cloud">
                  {college.stream} TRACK
                </span>

                <span className="flex items-center gap-1 font-mono text-xs font-bold text-cloud tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-cloud text-cloud" />
                  <span>{college.rating}</span>
                </span>
              </div>

              <h2 className="font-display font-black text-lg text-foreground group-hover:text-cloud transition-colors line-clamp-1">
                {college.name}
              </h2>

              <div className="flex items-center gap-1.5 text-xs text-forest-400 mt-1">
                <MapPin className="w-3.5 h-3.5 text-cloud shrink-0" />
                <span className="truncate">{college.location}</span>
              </div>

              <p className="text-xs text-forest-300 mt-3 line-clamp-2 leading-relaxed">
                {college.mission}
              </p>
            </div>

            <div className="pt-4 border-t border-forest-700/70 flex items-center justify-between gap-2.5">
              <button
                onClick={() => handleInspectCollege(college.id)}
                className="flex-1 py-2.5 min-h-[44px] px-3 rounded-xl bg-forest-950 border border-forest-700 hover:border-cloud/50 text-xs font-bold text-cloud flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <span>Inspect Specs</span>
              </button>

              <button
                onClick={() => handleApply(college)}
                className="py-2.5 min-h-[44px] px-4 rounded-xl bg-cloud text-forest-950 hover:bg-cloud-bright font-black text-xs flex items-center justify-center gap-1.5 transition shadow-md cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* GUEST LOCKED OVERLAY CARD */}
      {isGuest && (
        <div className="glass-panel rounded-3xl p-8 border border-cloud/35 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-cloud/12 text-cloud border border-cloud/35 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-xl font-black text-foreground">
              250+ MORE COLLEGES &amp; CUTOFF ANALYTICS LOCKED
            </h3>
            <p className="text-xs text-forest-300 max-w-md mx-auto leading-relaxed">
              Register or Sign In to explore full institutional directories, seat matrices, fee structures, and placement analytics.
            </p>
          </div>
          <button
            onClick={() => router.push('/auth')}
            className="cyber-button-primary px-8 py-3.5 min-h-[48px] rounded-2xl text-xs font-black inline-flex items-center gap-2"
          >
            <Lock className="w-4 h-4" />
            <span>REGISTER / SIGN IN TO UNLOCK FULL DIRECTORY</span>
          </button>
        </div>
      )}
    </div>
  );
}
