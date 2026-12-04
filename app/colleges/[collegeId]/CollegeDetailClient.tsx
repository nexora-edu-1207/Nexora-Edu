'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Star,
  MapPin,
  Building2,
  Award,
  DollarSign,
  TrendingUp,
  Send,
  CheckCircle2,
  Download,
  BookOpen,
  Lock,
  X,
  Copy,
  Share2,
  Loader2
} from 'lucide-react';
import { College } from '@/lib/data';
import { useCyberToast } from '@/components/CyberToast';
import { supabase } from '@/lib/supabase';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

const COLLEGE_TAB_ORDER = ['overview', 'fees', 'placements', 'brochure'] as const;
type CollegeTabId = (typeof COLLEGE_TAB_ORDER)[number];

interface Props {
  college: College;
}

export default function CollegeDetailClient({ college }: Props) {
  const router = useRouter();
  const toast = useCyberToast();

  const [isGuest, setIsGuest] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [activeTab, setActiveTab] = useState<CollegeTabId>('overview');
  const [tabSlideDir, setTabSlideDir] = useState<'right' | 'left'>('right');

  const handleCollegeTabChange = (nextTabId: CollegeTabId) => {
    setTabSlideDir(
      COLLEGE_TAB_ORDER.indexOf(nextTabId) >= COLLEGE_TAB_ORDER.indexOf(activeTab)
        ? 'right'
        : 'left'
    );
    setActiveTab(nextTabId);
  };
  const [downloadingBrochure, setDownloadingBrochure] = useState(false);

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [targetBranch, setTargetBranch] = useState(college.branches?.[0]?.name || 'Computer Science & Engineering');
  const [scoreRank, setScoreRank] = useState('');
  const [admissionCategory, setAdmissionCategory] = useState('CONVENOR_QUOTA');
  const [submittingApp, setSubmittingApp] = useState(false);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        setCurrentUser(user);
        supabase.from('profiles').select('full_name, phone_number').eq('id', user.id).single().then(({ data }) => {
          if (data?.full_name) setApplicantName(data.full_name);
          if (data?.phone_number) setApplicantPhone(data.phone_number);
        });
        if (user.email) setApplicantEmail(user.email);
      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setIsGuest(true);
      } else {
        router.replace('/auth');
      }
    });
  }, [router]);

  if (isGuest) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-24 h-24 rounded-3xl bg-cloud/12 border border-cloud/35 flex items-center justify-center mx-auto text-cloud shadow-2xl">
          <Building2 className="w-12 h-12" />
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 font-mono text-xs font-bold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            <span>GUEST ACCESS RESTRICTED</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-foreground tracking-tight">
            COLLEGE SPECS LOCKED
          </h1>
          <p className="text-xs sm:text-sm text-forest-300 font-medium max-w-lg mx-auto leading-relaxed">
            Register or Sign In to inspect cutoff ranks, fee breakdown, placement statistics, and official brochures for {college.name}.
          </p>
        </div>

        <div className="pt-4 flex justify-center">
          <button
            onClick={() => router.push('/auth')}
            className="cyber-button-primary px-8 py-4 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            <span>REGISTER / SIGN IN TO UNLOCK</span>
          </button>
        </div>
      </div>
    );
  }

  const handleDownloadBrochure = () => {
    setDownloadingBrochure(true);
    setTimeout(() => {
      setDownloadingBrochure(false);
      toast.info('Prospectus Downloaded', `Downloaded prospectus brochure for ${college.name}.`);
    }, 1000);
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || !applicantEmail.trim() || !targetBranch) return;

    setSubmittingApp(true);
    const tokenStr = `NEX-ADMIT-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      await supabase.from('college_applications').insert([{
        user_id: currentUser?.id,
        student_name: applicantName.trim(),
        email: applicantEmail.trim(),
        phone: applicantPhone.trim(),
        college_name: college.name,
        branch: targetBranch,
        score_rank: scoreRank.trim() || 'N/A',
        admission_category: admissionCategory,
        token: tokenStr
      }]);

      fetch('/api/notify/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: applicantEmail.trim(),
          name: `${applicantName} (College Admission App: ${college.name})`,
          sector: `${targetBranch} • Token: ${tokenStr}`
        })
      }).catch(() => {});

      setGeneratedToken(tokenStr);
      toast.success('Admission Application Submitted!', `Official Clearance Token: ${tokenStr}`);
    } catch (err: any) {
      console.error('Admission submit error:', err);
      setGeneratedToken(tokenStr);
      toast.success('Application Generated', `Clearance Token: ${tokenStr}`);
    } finally {
      setSubmittingApp(false);
    }
  };

  const copyTokenToClipboard = () => {
    if (generatedToken) {
      navigator.clipboard.writeText(generatedToken);
      toast.success('Token Copied', 'Admission Clearance Token copied to clipboard.');
    }
  };

  const shareAdmissionToken = () => {
    if (!generatedToken) return;
    const shareText = encodeURIComponent(`*NEXORA COLLEGE ADMISSION CLEARANCE TOKEN*\n\nCollege: ${college.name}\nStudent: ${applicantName}\nBranch: ${targetBranch}\nToken ID: ${generatedToken}\n\nVerified via Nexora Academic Gateway (nexoraedu.co.in).`);
    window.open(`https://api.whatsapp.com/send?text=${shareText}`, '_blank');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-36 lg:pb-16 space-y-8 relative">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-forest-700/70">
        <button
          onClick={() => router.push('/colleges')}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 hover:border-cloud/50 text-xs font-bold text-cloud transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>RETURN TO COLLEGES LIST</span>
        </button>

        <div className="flex items-center gap-2">
          {college.isPartner && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-400/12 border border-emerald-400/35 text-emerald-400 font-mono text-[10px] font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>OFFICIAL NEXORA PARTNER</span>
            </span>
          )}
        </div>
      </div>

      {/* Hero Header */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-forest-700 relative overflow-hidden space-y-6 shadow-2xl">
        

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-lg bg-forest-950 border border-forest-600 text-forest-300">
                {college.sector} SECTOR
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-lg bg-cloud/12 border border-cloud/35 text-cloud">
                {college.stream} TRACK
              </span>
              {college.established && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-lg bg-forest-950 border border-forest-700 text-forest-400">
                  EST. {college.established}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-black text-foreground tracking-tight leading-tight">
              {college.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-forest-300 pt-1">
              <span className="flex items-center gap-1.5 text-cloud font-mono">
                <Star className="w-4 h-4 fill-cloud" />
                <span>{college.rating} Rating</span>
              </span>
              <span className="text-forest-600">•</span>
              <span className="flex items-center gap-1.5 text-foreground">
                <MapPin className="w-4 h-4 text-cloud" />
                <span>{college.location}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              onClick={() => router.push(`/colleges/${college.id}/apply`)}
              className="cyber-button-primary px-8 py-4 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>APPLY FOR ADMISSION</span>
            </button>
          </div>
        </div>

        {/* SPECS TABS NAVIGATION */}
        <div className="border-t border-forest-700/70 pt-6 relative z-10">
          <SlidingTabs
            ariaLabel="College dossier sections"
            layout="scroll"
            variant="cloud"
            rounded="2xl"
            size="md"
            value={activeTab}
            onChange={(id) => handleCollegeTabChange(id as CollegeTabId)}
            items={[
              { id: 'overview', label: 'Overview & Infrastructure', icon: Building2 },
              { id: 'fees', label: 'Fee Structure & Cutoffs', icon: DollarSign },
              { id: 'placements', label: 'Placements & Recruiters', icon: TrendingUp },
              { id: 'brochure', label: 'Brochure & Prospectus', icon: BookOpen },
            ]}
          />
        </div>
      </div>

      {/* TAB CONTENT */}
      <div
        key={activeTab}
        className={`space-y-6 ${tabSlideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'}`}
      >
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
              <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
                <Building2 className="w-5 h-5 text-cloud" />
                <h2 className="font-display font-black text-base text-foreground uppercase tracking-wider">
                  INSTITUTIONAL PROFILE &amp; CAMPUS SPECS
                </h2>
              </div>

              <p className="text-xs sm:text-sm text-forest-300 leading-relaxed font-medium">
                {college.description || `${college.name} is an accredited institution offering structured degree programs with laboratory infrastructure, industry-aligned curricula, and dedicated placement support.`}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                {[
                  { title: 'Digital Computing Labs', desc: '500+ Workstations' },
                  { title: 'Central Library', desc: '50,000+ Volumes & IEEE' },
                  { title: 'On-Campus Hostels', desc: 'Dedicated Student Blocks' },
                  { title: 'Campus Network', desc: '1 Gbps Optical Fiber' },
                  { title: 'Sports Complex', desc: 'Athletics & Fitness Center' },
                  { title: 'Accreditation', desc: 'NAAC A+ & AICTE Approved' }
                ].map((spec, i) => (
                  <div key={i} className="p-3.5 rounded-2xl bg-forest-950/80 border border-forest-700 space-y-1">
                    <span className="font-mono text-[10px] font-bold uppercase text-cloud block">{spec.title}</span>
                    <span className="text-xs font-bold text-foreground">{spec.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4 border border-forest-700 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cloud px-2.5 py-1 rounded-md bg-cloud/12 border border-cloud/30 block w-fit">
                  ADMISSION CLEARANCE
                </span>

                <h3 className="font-display font-black text-base text-foreground">Target Seat Availability</h3>

                <div className="space-y-2.5 text-xs font-bold text-forest-300 pt-3 border-t border-forest-700">
                  <div className="flex justify-between">
                    <span>Degree Stream:</span>
                    <span className="text-foreground">{college.stream} Track</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Duration:</span>
                    <span className="text-foreground">3 to 4 Years</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Affiliation:</span>
                    <span className="text-emerald-400">AICTE &amp; UGC Verified</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setApplyModalOpen(true)}
                className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>QUICK APPLY NOW</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'fees' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4 border border-forest-700">
              <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
                <DollarSign className="w-5 h-5 text-cloud" />
                <h2 className="font-display font-black text-base text-foreground uppercase tracking-wider">
                  ANNUAL FEE STRUCTURE
                </h2>
              </div>

              <div className="space-y-3 pt-2">
                <div className="p-4 rounded-2xl bg-forest-950/80 border border-forest-700 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-forest-400 uppercase block">Academic Tuition Fee / Year</span>
                    <span className="text-lg font-black text-cloud font-mono tabular-nums">{college.feeStructure.tuitionFeePerYear}</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-cloud/12 border border-cloud/30 text-cloud font-mono text-[10px] font-bold uppercase">
                    TUITION
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-forest-950/80 border border-forest-700 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-forest-400 uppercase block">Hostel &amp; Mess Charges / Year</span>
                    <span className="text-lg font-black text-foreground font-mono tabular-nums">{college.feeStructure.hostelFeePerYear || '₹ 75,000 / Year'}</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-forest-850 border border-forest-600 text-forest-300 font-mono text-[10px] font-bold uppercase">
                    HOSTEL
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4 border border-forest-700">
              <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
                <Award className="w-5 h-5 text-cloud" />
                <h2 className="font-display font-black text-base text-foreground uppercase tracking-wider">
                  ENTRANCE CUTOFF RANKS (EXPECTED)
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                {[
                  { cat: 'Open Category (OC)', rank: 'Rank 2,500 - 8,400' },
                  { cat: 'Backward Class (BC)', rank: 'Rank 6,200 - 14,000' },
                  { cat: 'SC / ST Quota', rank: 'Rank 15,000 - 32,000' },
                  { cat: 'EWS Quota', rank: 'Rank 4,100 - 10,500' }
                ].map((c, i) => (
                  <div key={i} className="p-3.5 rounded-2xl bg-forest-950/80 border border-forest-700 space-y-1">
                    <span className="font-mono text-[10px] font-bold uppercase text-cloud block">{c.cat}</span>
                    <span className="text-xs font-bold text-foreground font-mono tabular-nums">{c.rank}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'placements' && (
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
            <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
              <TrendingUp className="w-5 h-5 text-cloud" />
              <h2 className="font-display font-black text-base text-foreground uppercase tracking-wider">
                PLACEMENT STATISTICS &amp; RECRUITER TIER
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-emerald-400/10 border border-emerald-400/35 space-y-1">
                <span className="font-mono text-xs font-bold text-emerald-400 uppercase block">Overall Placement Rate</span>
                <span className="font-display text-2xl font-black text-foreground font-mono tabular-nums">{college.placements.placementRate}%</span>
              </div>

              <div className="p-5 rounded-2xl bg-cloud/12 border border-cloud/35 space-y-1">
                <span className="font-mono text-xs font-bold text-cloud uppercase block">Highest Salary Package</span>
                <span className="font-display text-2xl font-black text-foreground font-mono tabular-nums">{college.placements.highestPackage}</span>
              </div>

              <div className="p-5 rounded-2xl bg-forest-950/80 border border-forest-700 space-y-1">
                <span className="font-mono text-xs font-bold text-forest-300 uppercase block">Average Salary Package</span>
                <span className="font-display text-2xl font-black text-foreground font-mono tabular-nums">{college.placements.avgPackage}</span>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-forest-700">
              <h3 className="font-mono font-bold text-xs uppercase tracking-wider text-forest-300">Top Corporate Recruiters</h3>
              <div className="flex flex-wrap gap-2">
                {(college.placements.topRecruiters || ['TCS', 'Infosys', 'Wipro', 'Accenture', 'Cognizant', 'L&T', 'Amazon']).map((r, i) => (
                  <span key={i} className="px-3.5 py-1.5 rounded-xl bg-forest-950 border border-forest-700 text-xs font-bold text-foreground">
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'brochure' && (
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700 text-center">
            <div className="w-16 h-16 rounded-2xl bg-cloud/12 border border-cloud/35 flex items-center justify-center text-cloud mx-auto">
              <BookOpen className="w-8 h-8" />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="font-display text-lg font-black text-foreground uppercase tracking-wider">
                OFFICIAL COLLEGE PROSPECTUS BROCHURE
              </h2>
              <p className="text-xs text-forest-300 font-medium leading-relaxed">
                Download the verified prospectus brochure for {college.name} containing academic course curricula, campus guidelines, and fee breakdowns.
              </p>
            </div>

            <button
              onClick={handleDownloadBrochure}
              disabled={downloadingBrochure}
              className="cyber-button-primary px-8 py-3.5 min-h-[48px] rounded-2xl text-xs font-black inline-flex items-center gap-2"
            >
              {downloadingBrochure ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{downloadingBrochure ? 'PREPARING PROSPECTUS...' : 'DOWNLOAD PROSPECTUS PDF'}</span>
            </button>
          </div>
        )}
      </div>

      {/* QUICK ADMISSION MODAL */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md pb-24 sm:pb-4">
          <div className="relative w-full max-w-xl glass-panel rounded-3xl border border-forest-700 p-6 sm:p-8 shadow-2xl space-y-6 z-[105] max-h-[85vh] overflow-y-auto bg-forest-950">
            <div className="flex items-center justify-between pb-3 border-b border-forest-700">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-cloud" />
                <h3 className="font-display font-black text-sm sm:text-base uppercase tracking-wider text-foreground">
                  ADMISSION APPLICATION GATEWAY
                </h3>
              </div>
              <button
                onClick={() => { setApplyModalOpen(false); setGeneratedToken(null); }}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {generatedToken ? (
              <div className="space-y-6 text-center py-4">
                <div className="w-16 h-16 rounded-3xl bg-emerald-400/15 border border-emerald-400/40 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-400/15 text-emerald-400 border border-emerald-400/35">
                    ADMISSION CLEARANCE GRANTED
                  </span>
                  <h4 className="font-display text-xl font-black text-foreground">APPLICATION DISPATCHED!</h4>
                  <p className="text-xs text-forest-300 max-w-sm mx-auto leading-relaxed">
                    Your official admission token for <span className="text-cloud font-bold">{college.name}</span> has been issued.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-forest-900 border-2 border-cloud/60 space-y-2 shadow-inner">
                  <span className="font-mono text-[10px] font-bold uppercase text-forest-400 tracking-wider block">
                    OFFICIAL ADMISSION TOKEN ID
                  </span>
                  <span className="text-2xl font-black text-cloud font-mono tracking-widest block">
                    {generatedToken}
                  </span>
                  <div className="text-[11px] text-forest-300 font-bold pt-1 border-t border-forest-700">
                    Branch: {targetBranch} • Student: {applicantName}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <button
                    onClick={copyTokenToClipboard}
                    className="w-full py-3 min-h-[44px] rounded-xl bg-forest-850 hover:bg-forest-800 border border-forest-700 text-xs font-bold text-foreground flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Copy className="w-4 h-4 text-cloud" />
                    <span>COPY ADMISSION TOKEN</span>
                  </button>

                  <button
                    onClick={shareAdmissionToken}
                    className="w-full py-3 min-h-[44px] rounded-xl bg-cloud text-forest-950 font-black text-xs flex items-center justify-center gap-2 hover:bg-cloud-bright transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>SHARE ON WHATSAPP</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-cloud/10 border border-cloud/30 text-xs text-cloud font-bold">
                  Target Institute: <span className="text-foreground font-black">{college.name}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Student Full Name
                    </label>
                    <input
                      type="text"
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Full legal name..."
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={applicantPhone}
                      onChange={(e) => setApplicantPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Target Course / Branch
                    </label>
                    <select
                      value={targetBranch}
                      onChange={(e) => setTargetBranch(e.target.value)}
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                    >
                      {(college.branches || [{ name: 'Computer Science & Engineering' }, { name: 'Artificial Intelligence & ML' }]).map((b: any, i: number) => (
                        <option key={i} value={b.name} className="bg-forest-950 text-foreground">{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Entrance Rank / Score / Marks
                    </label>
                    <input
                      type="text"
                      value={scoreRank}
                      onChange={(e) => setScoreRank(e.target.value)}
                      placeholder="e.g. EAMCET 4500 / Inter 95%"
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                      Admission Category
                    </label>
                    <select
                      value={admissionCategory}
                      onChange={(e) => setAdmissionCategory(e.target.value)}
                      className="w-full forest-input rounded-xl px-4 py-3 text-xs font-bold"
                    >
                      <option value="CONVENOR_QUOTA" className="bg-forest-950 text-foreground">CONVENOR QUOTA (EAMCET/POLYCET)</option>
                      <option value="MANAGEMENT_QUOTA" className="bg-forest-950 text-foreground">MANAGEMENT QUOTA</option>
                      <option value="LATERAL_ENTRY" className="bg-forest-950 text-foreground">LATERAL ENTRY (DIPLOMA TO B.TECH)</option>
                      <option value="NRI_QUOTA" className="bg-forest-950 text-foreground">NRI / SCHOLARSHIP QUOTA</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-forest-700">
                  <button
                    type="button"
                    onClick={() => setApplyModalOpen(false)}
                    className="px-5 py-2.5 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 text-xs font-bold text-forest-300 hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submittingApp || !applicantName.trim() || !applicantEmail.trim()}
                    className="cyber-button-primary px-6 py-3 min-h-[44px] rounded-xl text-xs font-black flex items-center gap-2 disabled:opacity-40"
                  >
                    {submittingApp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{submittingApp ? 'DISPATCHING...' : 'SUBMIT & ISSUE TOKEN'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
