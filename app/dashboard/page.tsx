'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Clock,
  ChevronRight,
  ChevronLeft,
  FileText,
  Mic,
  Lightbulb,
  BookOpen,
  CalendarPlus,
  Megaphone,
  CheckCircle2,
  ArrowUpRight,
  TrendingUp,
  Cpu,
  Circle
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { INITIAL_EVENTS } from '@/lib/data';
import { SECTOR_TREES } from '@/lib/sectorTrees';
import { useCyberToast } from '@/components/CyberToast';
import ResumeModal from '@/components/Modals/ResumeModal';
import InterviewModal from '@/components/Modals/InterviewModal';
import ExplainerModal from '@/components/Modals/ExplainerModal';
import NotesModal from '@/components/Modals/NotesModal';
import PlannerModal from '@/components/Modals/PlannerModal';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

const SECTOR_BACKGROUND_IMAGES: Record<string, string> = {
  ENGINEERING: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?q=80&w=2000&auto=format&fit=crop',
  'MEDICAL SUPPORT': 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?q=80&w=2000&auto=format&fit=crop',
  COMPUTERS: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=2000&auto=format&fit=crop',
  'SKILLED TRADES': 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?q=80&w=2000&auto=format&fit=crop',
  'MERCHANT NAVY': '/images/merchant_navy_engine.jpg',
  'FASHION & DESIGN': 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=2000&auto=format&fit=crop',
  BUSINESS: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?q=80&w=2000&auto=format&fit=crop',
  MEDIA: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=2000&auto=format&fit=crop',
  HOSPITALITY: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=2000&auto=format&fit=crop',
  AGRICULTURE: 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?q=80&w=2000&auto=format&fit=crop',
  AUTOMOBILE: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=2000&auto=format&fit=crop',
  CONSTRUCTION: 'https://images.unsplash.com/photo-1541888946425-d0fbb18086f6?q=80&w=2000&auto=format&fit=crop',
  'BEAUTY & WELLNESS': 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?q=80&w=2000&auto=format&fit=crop',
  'RETAIL & LOGISTICS': 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=2000&auto=format&fit=crop',
  AVIATION: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?q=80&w=2000&auto=format&fit=crop',
  SPORTS: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=2000&auto=format&fit=crop',
  LAW: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?q=80&w=2000&auto=format&fit=crop',
  VOCATIONAL: 'https://images.unsplash.com/photo-1581092334651-ddf26d9a09d0?q=80&w=2000&auto=format&fit=crop',
};

const getScheduleForSector = (sectorId: string) => {
  const normalized = (sectorId || 'ENGINEERING').toUpperCase();
  switch (normalized) {
    case 'ENGINEERING':
      return [
        { id: '1', time: '08:30 AM', title: 'Mathematics (Calculus & Vectors)', location: 'Hall 102' },
        { id: '2', time: '10:45 AM', title: 'Data Structures & Algorithms Lab', location: 'Lab Block 3' },
        { id: '3', time: '02:15 PM', title: 'Physics (Quantum & Telemetry)', location: 'Hall 104' },
      ];
    case 'MEDICAL SUPPORT':
      return [
        { id: '1', time: '09:00 AM', title: 'Clinical Biochemistry & Pathology', location: 'Lab Room 204' },
        { id: '2', time: '11:30 AM', title: 'Hematology Diagnostics Practice', location: 'Lab Block 1' },
        { id: '3', time: '03:00 PM', title: 'Anatomy & Physiology Lecture', location: 'Lecture Hall B' },
      ];
    case 'COMPUTERS':
      return [
        { id: '1', time: '08:30 AM', title: 'Web Frameworks & React Nodes', location: 'System Lab 1' },
        { id: '2', time: '10:45 AM', title: 'SQL & Database Indexing Lab', location: 'Server Block 2' },
        { id: '3', time: '02:15 PM', title: 'Network Security & Firewalls', location: 'Seminar Hall 3' },
      ];
    case 'SKILLED TRADES':
      return [
        { id: '1', time: '08:30 AM', title: 'Machine Workshop (Lathe Control)', location: 'Workshop B' },
        { id: '2', time: '11:00 AM', title: 'Industrial Electrical Relays Lab', location: 'Power Block 1' },
        { id: '3', time: '02:00 PM', title: 'Blueprint Reading & CAD Drafts', location: 'Drawing Room 2' },
      ];
    case 'MERCHANT NAVY':
      return [
        { id: '1', time: '07:30 AM', title: 'Physical Drills & Shipboard Safety', location: 'Drill Deck' },
        { id: '2', time: '10:00 AM', title: 'Celestial Navigation & Radar', location: 'Bridge Sim 1' },
        { id: '3', time: '02:30 PM', title: 'Marine Diesel Maintenance', location: 'Engine Lab' },
      ];
    case 'FASHION & DESIGN':
      return [
        { id: '1', time: '09:00 AM', title: 'Fashion Illustration & Draping', location: 'Studio 4' },
        { id: '2', time: '11:30 AM', title: 'Textile Fiber Testing Lab', location: 'Weaving Lab' },
        { id: '3', time: '02:30 PM', title: 'Digital Pattern Drafting (CAD)', location: 'Design Lab 2' },
      ];
    case 'BUSINESS':
      return [
        { id: '1', time: '08:30 AM', title: 'Financial Accounting & Ledgers', location: 'Hall 201' },
        { id: '2', time: '11:00 AM', title: 'Macroeconomics & Global Markets', location: 'Hall 105' },
        { id: '3', time: '02:00 PM', title: 'FinTech Startup Analytics Lab', location: 'Computer Block 4' },
      ];
    case 'MEDIA':
      return [
        { id: '1', time: '09:00 AM', title: 'Digital Cinematography & Lighting', location: 'Studio Floor A' },
        { id: '2', time: '11:45 AM', title: 'Non-Linear Video Editing Lab', location: 'VFX Suite 3' },
        { id: '3', time: '03:00 PM', title: 'Mass Communication Law & Ethics', location: 'Seminar Room 1' },
      ];
    case 'HOSPITALITY':
      return [
        { id: '1', time: '08:30 AM', title: 'Food Production & Culinary Arts', location: 'Kitchen Lab A' },
        { id: '2', time: '11:15 AM', title: 'Front Office Operations Simulator', location: 'PMS Lab' },
        { id: '3', time: '02:30 PM', title: 'Tourism Geography & Guest Service', location: 'Room 302' },
      ];
    case 'AGRICULTURE':
      return [
        { id: '1', time: '08:00 AM', title: 'Soil Fertility & Nutrient Testing', location: 'Agronomy Field' },
        { id: '2', time: '10:30 AM', title: 'Agri-Drone Telemetry & Spraying', location: 'Hangar Block' },
        { id: '3', time: '02:00 PM', title: 'Horticulture & Plant Pathology', location: 'Greenhouse 2' },
      ];
    default:
      return [
        { id: '1', time: '08:30 AM', title: 'Mathematics (Calculus & Vectors)', location: 'Hall 102' },
        { id: '2', time: '10:45 AM', title: 'Core Stream Technical Lab', location: 'Lab Block 3' },
        { id: '3', time: '02:15 PM', title: 'Applied Sciences & Field Telemetry', location: 'Hall 104' },
      ];
  }
};

export default function DashboardPage() {
  const router = useRouter();
  const toast = useCyberToast();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'Home' | 'Events'>('Home');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);

  const [profile, setProfile] = useState({
    fullName: 'Nexora Student',
    sector: 'ENGINEERING',
    stream: 'MPC',
    sub_path: 'Intermediate MPC'
  });

  const [schedule, setSchedule] = useState<any[]>([]);
  const [tasks, setTasks] = useState([
    { id: 't1', text: 'Review Calculus formula sheet for weekly assessment', done: true },
    { id: 't2', text: 'Run B.Tech lateral entry eligibility check in Colleges hub', done: false },
    { id: 't3', text: 'Upload 10th Marks Memo & Transfer Certificate to Vault', done: false },
    { id: 't4', text: 'Practice AI mock technical interview on mechatronics', done: false },
  ]);

  const [resumeOpen, setResumeOpen] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);

  const [isGuest, setIsGuest] = useState(false);

  const handleOpenTool = (toolSetter: (open: boolean) => void) => {
    if (isGuest) {
      toast.info('Registration Required', 'Register or Sign In to access interactive AEI toolkits.');
      router.push('/auth');
      return;
    }
    toolSetter(true);
  };

  useEffect(() => {
    if (localStorage.getItem('nexoraGuestMode') === 'true') {
      setIsGuest(true);
    }
    const cachedProfile = localStorage.getItem('userProfile');
    const cachedSector = localStorage.getItem('activeSector');
    const cachedStream = localStorage.getItem('activeStream');
    const cachedSubPath = localStorage.getItem('activeSubPath');

    if (cachedProfile) {
      try {
        const parsed = JSON.parse(cachedProfile);
        setProfile(parsed);
        setSchedule(getScheduleForSector(parsed.sector));
      } catch (e) {}
    } else if (cachedSector) {
      setProfile({
        fullName: 'Nexora Student',
        sector: cachedSector,
        stream: cachedStream || 'MPC',
        sub_path: cachedSubPath || ''
      });
      setSchedule(getScheduleForSector(cachedSector));
    }

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data) {
              const updatedProfile = {
                fullName: data.full_name || 'Nexora Student',
                sector: data.sector || 'ENGINEERING',
                stream: data.stream || 'MPC',
                sub_path: data.sub_path || ''
              };
              setProfile(updatedProfile);
              setSchedule(getScheduleForSector(updatedProfile.sector));
              localStorage.setItem('userProfile', JSON.stringify(updatedProfile));
              localStorage.setItem('activeSector', updatedProfile.sector);
              localStorage.setItem('activeStream', updatedProfile.stream);
              localStorage.setItem('activeSubPath', updatedProfile.sub_path);
            }
            setLoading(false);
          }, () => {
            setLoading(false);
          });
      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setLoading(false);
      } else {
        router.replace('/auth');
      }
    });
  }, [router]);

  const sectorKey = Object.keys(SECTOR_TREES).find(
    (k) => SECTOR_TREES[k].id.toLowerCase() === profile.sector.toLowerCase()
  ) || 'engineering';

  const sectorConfig = SECTOR_TREES[sectorKey] || SECTOR_TREES['engineering'];
  const sectorBgImage = SECTOR_BACKGROUND_IMAGES[profile.sector.toUpperCase()] || SECTOR_BACKGROUND_IMAGES.ENGINEERING;

  const slides = sectorConfig?.dashboard?.opportunities || [
    {
      id: 's1',
      title: 'JEE Main Phase 3 Portal Active',
      date: 'Aug 25, 2026',
      desc: 'Joint Entrance Examination portal is open for registration. Target elite NIT and IIT engineering blocks.',
      tag: 'CRITICAL',
      badgeColor: ''
    },
    {
      id: 's2',
      title: 'National Polytechnic Skill Matrix',
      date: 'Sep 02, 2026',
      desc: 'Annual evaluation for 2nd and 3rd year diploma students. Top rankers receive industry sponsorships.',
      tag: 'DIPLOMA GATE',
      badgeColor: ''
    },
    {
      id: 's3',
      title: 'Nexora AI Placement Assessment',
      date: 'Rolling',
      desc: 'Benchmark your aptitude, coding, and verbal skills to generate a verified industry credential token.',
      tag: 'PLACEMENT',
      badgeColor: ''
    }
  ];

  useEffect(() => {
    if (!slides || slides.length === 0 || isCarouselPaused) return;
    const timer = setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % Math.max(1, slides.length));
    }, 4500);
    return () => clearInterval(timer);
  }, [slides.length, isCarouselPaused]);

  const toggleTask = (taskId: string) => {
    setTasks(tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)));
  };

  const handleAddScheduleEvent = (newEvent: any) => {
    setSchedule((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
        time: newEvent.time || '10:00 AM',
        title: newEvent.title,
        location: newEvent.type || newEvent.location || 'Main Campus'
      }
    ]);
  };

  const studentFirstName = profile.fullName ? profile.fullName.split(' ')[0] : 'Nexora';
  const completedTaskCount = tasks.filter((t) => t.done).length;

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 rounded-2xl border-2 border-cloud border-t-transparent animate-spin" />
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-cloud">
          VERIFYING ACCESS AUTHORIZATION...
        </span>
      </div>
    );
  }

  const customTool1 = sectorConfig.dashboard.tools[0] || { name: 'ATS Resume & Portfolio Scanner', desc: 'Scan and benchmark your sector credentials against placement gates.' };
  const customTool2 = sectorConfig.dashboard.tools[1] || { name: 'Sector Mock Interviewer', desc: 'Simulate specialized technical and behavioral interviews with AI.' };
  const customTool3 = sectorConfig.dashboard.tools[2] || { name: 'Concept & Theorem Explainer', desc: 'Break down complex sector theorems and formulas into step-by-step guidance.' };
  const customTool4 = sectorConfig.dashboard.tools[3] || { name: 'Smart Sector Note Pad', desc: 'Draft sector observations and instantly save notes to your Document Vault.' };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-32 lg:pb-16 space-y-8 relative">
      {/* SUBTLE FOREST-TINTED AMBIENT BACKDROP */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 opacity-[0.05]" aria-hidden="true">
        <img
          src={sectorBgImage}
          alt=""
          className="w-full h-full object-cover object-center grayscale contrast-125 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-forest-950 via-forest-950/60 to-forest-950" />
      </div>

      {/* 1. COMMAND HEADER & CAPSULE SWITCHER */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-forest-700/70">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-black text-foreground tracking-tight">
              Welcome, {studentFirstName}
            </h1>
            <span className="px-2.5 py-1 rounded-full border border-cloud/40 bg-cloud/12 text-cloud font-mono text-[10px] font-bold tracking-wider uppercase">
              {profile.stream} TRACK
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-forest-600 bg-forest-900 text-forest-300 font-mono text-[10px] font-bold uppercase">
              <Cpu className="w-3 h-3 text-cloud" />
              <span>Personal AEI</span>
            </span>
          </div>
          <p className="text-xs text-forest-300 font-medium mt-1.5">
            Active Domain: <span className="font-bold text-cloud">{profile.sector}</span> • Placement Readiness Matrix Synced
          </p>
        </div>

        {/* HOME / EVENTS PHYSICAL SLIDING CAPSULE */}
        <SlidingTabs
          ariaLabel="Dashboard View"
          layout="inline"
          variant="cloud"
          rounded="pill"
          size="md"
          value={activeTab}
          onChange={(id) => setActiveTab(id as 'Home' | 'Events')}
          itemClassName="w-24 sm:w-28"
          className="self-start sm:self-auto shadow-lg"
          items={[
            { id: 'Home', label: 'HOME' },
            { id: 'Events', label: 'EVENTS' },
          ]}
        />
      </div>

      {activeTab === 'Home' ? (
        <div key="home-tab" className="space-y-8 animate-slide-left relative z-10">

          {/* 2. HERO ROW: ADMISSION RADAR + TODAY'S ROUTINE */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Opportunity Carousel */}
            <div
              className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8 relative overflow-hidden flex flex-col justify-between min-h-[300px] border border-forest-700 hover:border-cloud/30 transition-colors"
              onMouseEnter={() => setIsCarouselPaused(true)}
              onMouseLeave={() => setIsCarouselPaused(false)}
            >

              <div className="flex items-center justify-between gap-2 mb-3 relative z-10">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-cloud" />
                  <span className="font-mono text-[11px] font-bold tracking-widest uppercase text-cloud">
                    GLOBAL ADMISSION RADAR
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)}
                    aria-label="Previous opportunity"
                    className="w-9 h-9 rounded-xl bg-forest-850 border border-forest-700 hover:border-cloud/60 flex items-center justify-center text-foreground hover:text-cloud transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveSlideIndex((prev) => (prev + 1) % slides.length)}
                    aria-label="Next opportunity"
                    className="w-9 h-9 rounded-xl bg-forest-850 border border-forest-700 hover:border-cloud/60 flex items-center justify-center text-foreground hover:text-cloud transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden w-full my-auto py-2 z-10">
                <div
                  className="flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ transform: `translateX(-${activeSlideIndex * 100}%)` }}
                >
                  {slides.map((slide, idx) => (
                    <div key={slide.id || idx} className="w-full shrink-0 pr-2 space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold tracking-wider uppercase border border-cloud/40 bg-cloud/12 text-cloud">
                          {slide.tag || 'OPPORTUNITY'}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs font-mono text-forest-300">
                          <Clock className="w-3.5 h-3.5 text-cloud" />
                          <span>Deadline: {slide.date}</span>
                        </div>
                      </div>

                      <h2 className="font-display text-xl sm:text-2xl font-black text-foreground tracking-tight leading-snug">
                        {slide.title}
                      </h2>

                      <p className="text-xs sm:text-sm text-forest-300 font-medium leading-relaxed max-w-xl">
                        {slide.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 mt-2 border-t border-forest-700/70 relative z-10">
                <div className="flex items-center gap-2">
                  {slides.map((_, idx) => (
                    <button
                      key={idx}
                      aria-label={`Go to slide ${idx + 1}`}
                      onClick={() => setActiveSlideIndex(idx)}
                      className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                        idx === activeSlideIndex
                          ? 'w-7 bg-cloud'
                          : 'w-2 bg-forest-700 hover:bg-forest-400'
                      }`}
                    />
                  ))}
                </div>

                <Link
                  href="/colleges"
                  className="text-xs font-black tracking-wider text-cloud hover:text-cloud-bright flex items-center gap-1 hover:underline"
                >
                  <span>Explore Admissions</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Today's Routine */}
            <div className="lg:col-span-5 glass-panel rounded-3xl p-6 sm:p-7 relative overflow-hidden flex flex-col justify-between border border-forest-700 hover:border-cloud/40 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center border border-cloud/35 bg-cloud/12 text-cloud">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-display font-black text-sm text-foreground uppercase tracking-wider">
                        TODAY&apos;S ROUTINE
                      </h2>
                      <span className="font-mono text-[10px] font-bold text-forest-400 block">
                        {profile.sector} TIMETABLE
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => setPlannerOpen(true)}
                    className="px-3 py-1.5 min-h-[36px] rounded-xl text-[11px] font-black uppercase tracking-wider border border-cloud/40 bg-cloud/10 text-cloud hover:bg-cloud hover:text-forest-950 transition cursor-pointer"
                  >
                    + Add Class
                  </button>
                </div>

                <div className="space-y-2.5">
                  {schedule.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-forest-950/75 border border-forest-700/80 hover:border-cloud/40 transition flex items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <span className="text-xs font-bold text-foreground block truncate">{item.title}</span>
                        <div className="flex items-center gap-2 text-[11px] text-forest-400">
                          <span className="font-mono font-semibold text-cloud/90">{item.time}</span>
                          <span>•</span>
                          <span className="truncate">{item.location}</span>
                        </div>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-cloud shrink-0" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-forest-700/70 flex items-center justify-between text-xs font-medium text-forest-300">
                <span>Semester Routine Status</span>
                <span className="font-mono font-bold text-cloud">{schedule.length} Sessions Active</span>
              </div>
            </div>
          </div>

          {/* 3. TELEMETRY KPI STRIP */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {sectorConfig.dashboard.stats.map((stat, i) => (
              <div
                key={i}
                className="glass-card rounded-2xl p-4 sm:p-5 border border-forest-700/80 flex items-center justify-between hover:border-cloud/45 transition group"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-forest-400 tracking-wider block mb-1 truncate">
                    {stat.label}
                  </span>
                  <span className="font-display text-xl sm:text-2xl font-black text-foreground tabular-nums tracking-tight">
                    {stat.value}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-cloud/35 bg-cloud/12 text-cloud group-hover:bg-cloud group-hover:text-forest-950 transition-colors">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
            ))}
          </div>

          {/* 4. ACADEMIC & PLACEMENT ACCELERATORS */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-cloud">
                  {profile.sector} TOOLKITS
                </span>
                <h2 className="font-display text-xl font-black text-foreground tracking-tight">
                  Academic &amp; Placement Accelerators
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { tool: customTool1, icon: FileText, action: () => handleOpenTool(setResumeOpen), cta: 'Launch Tool' },
                { tool: customTool2, icon: Mic, action: () => handleOpenTool(setInterviewOpen), cta: 'Start Session' },
                { tool: customTool3, icon: Lightbulb, action: () => handleOpenTool(setExplainerOpen), cta: 'Explain Concept' },
                { tool: customTool4, icon: BookOpen, action: () => handleOpenTool(setNotesOpen), cta: 'Draft & Vault Sync' },
              ].map((entry, idx) => {
                const Icon = entry.icon;
                return (
                  <button
                    key={idx}
                    onClick={entry.action}
                    className="text-left glass-card glass-card-hover rounded-3xl p-5 group relative overflow-hidden flex flex-col justify-between cursor-pointer"
                  >
                    <div>
                      <div className="w-11 h-11 rounded-2xl flex items-center justify-center mb-4 border border-cloud/35 bg-cloud/12 text-cloud group-hover:bg-cloud group-hover:text-forest-950 transition-colors">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-display font-black text-sm text-foreground group-hover:text-cloud transition-colors line-clamp-1">
                        {entry.tool.name}
                      </h3>
                      <p className="text-xs text-forest-300 mt-1.5 leading-relaxed line-clamp-2">
                        {entry.tool.desc}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-forest-700/70 flex items-center justify-between text-[11px] font-bold text-cloud">
                      <span>{entry.cta}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. DAILY CHECKPOINTS & SCHEDULE PLANNER */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Checkpoints */}
            <div className="lg:col-span-7 glass-panel rounded-3xl p-6 border border-forest-700 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
                    ACTION CHECKPOINTS
                  </span>
                  <h3 className="font-display font-black text-base text-foreground">
                    Priority Readiness Queue
                  </h3>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-cloud/12 border border-cloud/35 text-cloud tabular-nums">
                  {completedTaskCount}/{tasks.length} Done
                </span>
              </div>

              <div className="space-y-2">
                {tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition flex items-center gap-3 cursor-pointer ${
                      task.done
                        ? 'bg-forest-950/60 border-forest-700/60 text-forest-400'
                        : 'bg-forest-850/80 border-forest-700 hover:border-cloud/45 text-foreground'
                    }`}
                  >
                    {task.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-cloud shrink-0" />
                    )}
                    <span className={`text-xs font-medium ${task.done ? 'line-through' : 'font-semibold'}`}>
                      {task.text}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Schedule Planner CTA */}
            <div className="lg:col-span-5 glass-panel rounded-3xl p-6 border border-cloud/30 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center border border-cloud/35 bg-cloud/12 text-cloud">
                  <CalendarPlus className="w-5 h-5" />
                </div>
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
                    ROUTINE ENGINE
                  </span>
                  <h3 className="font-display font-black text-lg text-foreground mt-0.5">
                    Academic Schedule Planner
                  </h3>
                  <p className="text-xs text-forest-300 leading-relaxed mt-1">
                    Manage semester lectures, lab slots, and upcoming exam checkpoints in one synchronized timetable.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setPlannerOpen(true)}
                className="w-full cyber-button-primary px-5 py-3.5 min-h-[48px] rounded-xl text-xs font-black flex items-center justify-center gap-2"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>ADD TO SCHEDULE</span>
              </button>
            </div>
          </div>

        </div>
      ) : (
        /* EVENTS TIMELINE FEED */
        <div key="events-tab" className="space-y-4 animate-slide-right relative z-10">
          <div className="mb-2">
            <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-cloud">
              LIVE RADAR
            </span>
            <h2 className="font-display text-xl font-black text-foreground tracking-tight">
              Campus &amp; Career Event Nodes
            </h2>
          </div>

          <div className="space-y-3.5">
            {INITIAL_EVENTS.map((evt) => (
              <div
                key={evt.id}
                className="glass-card rounded-3xl p-6 hover:border-cloud/45 transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-forest-950 border border-forest-700 flex flex-col items-center justify-center shrink-0 text-center">
                    <span className="font-mono text-[10px] font-bold text-forest-400 uppercase leading-none">
                      {evt.dateMon}
                    </span>
                    <span className="font-display text-lg font-black text-cloud leading-none mt-1">
                      {evt.dateNum}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-black text-foreground">{evt.title}</h3>
                      <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider border border-cloud/35 bg-cloud/12 text-cloud">
                        {evt.category}
                      </span>
                    </div>

                    <p className="text-xs text-forest-300 font-medium max-w-xl leading-relaxed">
                      {evt.description}
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-forest-400 pt-1 font-medium">
                      <span className="font-bold text-cloud">{evt.badge}</span>
                      <span>•</span>
                      <span>{evt.linkText}</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => toast.success('Event Registration Confirmed!', `Access pass for ${evt.title} has been synced with your Document Vault.`)}
                  className="cyber-button-primary px-5 py-3 min-h-[44px] rounded-xl text-xs font-black shrink-0 self-start sm:self-auto"
                >
                  REGISTER ACCESS
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL DIALOGS */}
      <ResumeModal isOpen={resumeOpen} onClose={() => setResumeOpen(false)} toolTitle={customTool1.name} sectorName={profile.sector} />
      <InterviewModal isOpen={interviewOpen} onClose={() => setInterviewOpen(false)} toolTitle={customTool2.name} sectorName={profile.sector} />
      <ExplainerModal isOpen={explainerOpen} onClose={() => setExplainerOpen(false)} toolTitle={customTool3.name} sectorName={profile.sector} />
      <NotesModal isOpen={notesOpen} onClose={() => setNotesOpen(false)} toolTitle={customTool4.name} sectorName={profile.sector} />
      <PlannerModal isOpen={plannerOpen} onClose={() => setPlannerOpen(false)} onAdd={handleAddScheduleEvent} />
    </div>
  );
}
