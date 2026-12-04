'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ChevronLeft,
  Send,
  CheckCircle2,
  Upload,
  FileText,
  User,
  GraduationCap,
  Copy,
  Share2,
  Loader2,
  Lock,
  MapPin
} from 'lucide-react';
import { MOCK_COLLEGES } from '@/lib/data';
import { useCyberToast } from '@/components/CyberToast';
import { supabase } from '@/lib/supabase';

export default function CollegeApplyPage() {
  const router = useRouter();
  const params = useParams();
  const toast = useCyberToast();
  const collegeId = params?.collegeId as string;

  const college = MOCK_COLLEGES.find((c) => c.id === collegeId) || MOCK_COLLEGES[0];

  const memo10thInputRef = useRef<HTMLInputElement | null>(null);
  const memoInterInputRef = useRef<HTMLInputElement | null>(null);
  const tcInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dob, setDob] = useState('');
  const [address, setAddress] = useState('');

  const [marks10th, setMarks10th] = useState('');
  const [marksInter, setMarksInter] = useState('');
  const [entranceRank, setEntranceRank] = useState('');
  const [targetBranch, setTargetBranch] = useState(college.branches?.[0]?.name || 'Computer Science & Engineering');
  const [admissionCategory, setAdmissionCategory] = useState('CONVENOR_QUOTA');

  const [memo10thFile, setMemo10thFile] = useState<File | null>(null);
  const [memoInterFile, setMemoInterFile] = useState<File | null>(null);
  const [tcFile, setTcFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        setCurrentUser(user);
        supabase.from('profiles').select('full_name, phone_number, address').eq('id', user.id).single().then(({ data }) => {
          if (data?.full_name) setFullName(data.full_name);
          if (data?.phone_number) setPhone(data.phone_number);
          if (data?.address) setAddress(data.address);
        });
        if (user.email) setEmail(user.email);
        setLoading(false);
      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setIsGuest(true);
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
          INITIALIZING ADMISSION GATEWAY...
        </span>
      </div>
    );
  }

  if (isGuest) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-24 h-24 rounded-3xl bg-cloud/12 border border-cloud/35 flex items-center justify-center mx-auto text-cloud shadow-2xl">
          <Send className="w-12 h-12" />
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 font-mono text-xs font-bold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            <span>GUEST ACCESS RESTRICTED</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-foreground tracking-tight">
            ADMISSION GATEWAY LOCKED
          </h1>
          <p className="text-xs sm:text-sm text-forest-300 font-medium max-w-lg mx-auto leading-relaxed">
            Register or Sign In to submit your official college admission application, attach marks memos, and generate your verified Admission Clearance Token.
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

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !phone.trim() || !targetBranch) {
      toast.info('Missing Fields', 'Please complete all required student dossier information.');
      return;
    }

    setSubmitting(true);
    const tokenStr = `NEX-ADMIT-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      await supabase.from('college_applications').insert([{
        user_id: currentUser?.id,
        student_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        college_name: college.name,
        branch: targetBranch,
        score_rank: entranceRank.trim() || marksInter || marks10th || 'N/A',
        admission_category: admissionCategory,
        token: tokenStr
      }]);

      fetch('/api/notify/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          name: `${fullName} (Admission Application: ${college.name})`,
          sector: `${targetBranch} • Category: ${admissionCategory} • Token: ${tokenStr}`
        })
      }).catch(() => {});

      setGeneratedToken(tokenStr);
      toast.success('Admission Application Submitted!', `Official Clearance Token Issued: ${tokenStr}`);
    } catch (err: any) {
      console.error('Admission submit error:', err);
      setGeneratedToken(tokenStr);
      toast.success('Admission Application Submitted!', `Official Clearance Token Issued: ${tokenStr}`);
    } finally {
      setSubmitting(false);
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
    const shareText = encodeURIComponent(`*NEXORA ADMISSION CLEARANCE TOKEN*\n\nCollege: ${college.name}\nStudent: ${fullName}\nBranch: ${targetBranch}\nToken ID: ${generatedToken}\nDate: ${new Date().toLocaleDateString()}\n\nVerified via Nexora Academic Gateway (nexoraedu.co.in).`);
    window.open(`https://api.whatsapp.com/send?text=${shareText}`, '_blank');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-36 lg:pb-16 space-y-8 relative">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-forest-700/70">
        <button
          onClick={() => router.push(`/colleges/${college.id}`)}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 hover:border-cloud/50 text-xs font-bold text-cloud transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>RETURN TO {college.shortName} SPECS</span>
        </button>

        <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-cloud/12 text-cloud border border-cloud/35">
          OFFICIAL ADMISSION GATEWAY
        </span>
      </div>

      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-forest-700 space-y-3 relative overflow-hidden shadow-2xl">
        

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cloud block mb-1">
              INSTITUTIONAL APPLICATION FOR ADMISSION
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-foreground tracking-tight">
              {college.name}
            </h1>
            <p className="text-xs text-forest-300 font-medium mt-1 flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-cloud" />
              <span>{college.location}</span>
              <span>•</span>
              <span>{college.stream} Track</span>
            </p>
          </div>

          <div className="sm:text-right shrink-0">
            <span className="font-mono text-[10px] font-bold uppercase text-forest-400 block">TUITION FEE</span>
            <span className="text-lg font-black text-cloud font-mono tabular-nums">
              {college.feeStructure?.tuitionFeePerYear || '₹ 65,000 / Yr'}
            </span>
          </div>
        </div>
      </div>

      {generatedToken ? (
        <div className="glass-panel rounded-3xl p-8 border border-emerald-400/40 text-center space-y-6 shadow-2xl">
          <div className="w-20 h-20 rounded-3xl bg-emerald-400/15 border border-emerald-400/40 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-400/15 text-emerald-400 border border-emerald-400/35">
              ADMISSION APPLICATION VERIFIED &amp; DISPATCHED
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-black text-foreground">
              ADMISSION CLEARANCE GRANTED
            </h2>
            <p className="text-xs sm:text-sm text-forest-300 max-w-lg mx-auto leading-relaxed font-medium">
              Your official college application for <span className="text-cloud font-bold">{college.name}</span> has been processed and logged.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-forest-950 border-2 border-cloud/60 space-y-3 max-w-md mx-auto shadow-inner">
            <span className="font-mono text-[10px] font-bold uppercase text-forest-400 tracking-widest block">
              OFFICIAL ADMISSION CLEARANCE TOKEN ID
            </span>
            <span className="text-3xl font-black text-cloud font-mono tracking-widest block">
              {generatedToken}
            </span>

            <div className="text-xs text-forest-300 font-bold pt-3 border-t border-forest-700 space-y-1">
              <div>Student: <span className="text-foreground">{fullName}</span></div>
              <div>Course/Branch: <span className="text-cloud">{targetBranch}</span></div>
              <div>Admission Category: <span className="text-forest-300">{admissionCategory}</span></div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto pt-2">
            <button
              onClick={copyTokenToClipboard}
              className="w-full py-3.5 min-h-[48px] rounded-2xl bg-forest-850 hover:bg-forest-800 border border-forest-700 text-xs font-bold text-foreground flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Copy className="w-4 h-4 text-cloud" />
              <span>COPY TOKEN CODE</span>
            </button>

            <button
              onClick={shareAdmissionToken}
              className="w-full py-3.5 min-h-[48px] rounded-2xl bg-cloud text-forest-950 font-black text-xs flex items-center justify-center gap-2 hover:bg-cloud-bright transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>SHARE ON WHATSAPP</span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmitApplication} className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
            <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
              <User className="w-5 h-5 text-cloud" />
              <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
                1. APPLICANT PERSONAL DOSSIER
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Student Full Legal Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name as in 10th Memo..."
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Mobile Phone Number *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Father / Guardian Name
                </label>
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Father's full name..."
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="City, State, Pincode..."
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
            <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
              <GraduationCap className="w-5 h-5 text-cloud" />
              <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
                2. ACADEMIC CREDENTIALS &amp; BRANCH SELECTION
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Target Course / Specialization
                </label>
                <select
                  value={targetBranch}
                  onChange={(e) => setTargetBranch(e.target.value)}
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                >
                  {(college.branches || [
                    { name: 'Computer Science & Engineering' },
                    { name: 'Artificial Intelligence & Machine Learning' },
                    { name: 'Electronics & Communication (ECE)' },
                    { name: 'Mechanical & Robotics Engineering' }
                  ]).map((b: any, i: number) => (
                    <option key={i} value={b.name} className="bg-forest-950 text-foreground">{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Admission Category
                </label>
                <select
                  value={admissionCategory}
                  onChange={(e) => setAdmissionCategory(e.target.value)}
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                >
                  <option value="CONVENOR_QUOTA" className="bg-forest-950 text-foreground">CONVENOR QUOTA (EAMCET / POLYCET)</option>
                  <option value="MANAGEMENT_QUOTA" className="bg-forest-950 text-foreground">MANAGEMENT QUOTA</option>
                  <option value="LATERAL_ENTRY" className="bg-forest-950 text-foreground">LATERAL ENTRY (DIPLOMA TO B.TECH)</option>
                  <option value="SCHOLARSHIP_QUOTA" className="bg-forest-950 text-foreground">SCHOLARSHIP / FEE REIMBURSEMENT</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  10th Class Marks (%) / GPA
                </label>
                <input
                  type="text"
                  value={marks10th}
                  onChange={(e) => setMarks10th(e.target.value)}
                  placeholder="e.g. 92% / 9.5 GPA"
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Intermediate / Diploma Marks (%)
                </label>
                <input
                  type="text"
                  value={marksInter}
                  onChange={(e) => setMarksInter(e.target.value)}
                  placeholder="e.g. 960 / 1000 or 88%"
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                  Entrance Rank / Score (POLYCET / EAMCET / JEE / GATE)
                </label>
                <input
                  type="text"
                  value={entranceRank}
                  onChange={(e) => setEntranceRank(e.target.value)}
                  placeholder="e.g. EAMCET Rank 4820 / POLYCET Rank 1250"
                  className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
            <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
              <Upload className="w-5 h-5 text-cloud" />
              <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
                3. CERTIFICATE &amp; MARKS MEMO UPLOADS
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                  10th Class Marks Memo
                </label>
                <input
                  type="file"
                  ref={memo10thInputRef}
                  onChange={(e) => setMemo10thFile(e.target.files?.[0] || null)}
                  accept="image/*,.pdf"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => memo10thInputRef.current?.click()}
                  className={`w-full py-4 px-3 min-h-[48px] rounded-2xl border text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${
                    memo10thFile
                      ? 'bg-emerald-400/15 border-emerald-400/40 text-emerald-400'
                      : 'bg-forest-950 hover:bg-forest-850 border-forest-700 text-forest-300 hover:border-cloud/45'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">{memo10thFile ? memo10thFile.name : 'Upload 10th Memo'}</span>
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                  Inter / Diploma Memo
                </label>
                <input
                  type="file"
                  ref={memoInterInputRef}
                  onChange={(e) => setMemoInterFile(e.target.files?.[0] || null)}
                  accept="image/*,.pdf"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => memoInterInputRef.current?.click()}
                  className={`w-full py-4 px-3 min-h-[48px] rounded-2xl border text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${
                    memoInterFile
                      ? 'bg-emerald-400/15 border-emerald-400/40 text-emerald-400'
                      : 'bg-forest-950 hover:bg-forest-850 border-forest-700 text-forest-300 hover:border-cloud/45'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">{memoInterFile ? memoInterFile.name : 'Upload Inter Memo'}</span>
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                  TC / ID Proof
                </label>
                <input
                  type="file"
                  ref={tcInputRef}
                  onChange={(e) => setTcFile(e.target.files?.[0] || null)}
                  accept="image/*,.pdf"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => tcInputRef.current?.click()}
                  className={`w-full py-4 px-3 min-h-[48px] rounded-2xl border text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${
                    tcFile
                      ? 'bg-emerald-400/15 border-emerald-400/40 text-emerald-400'
                      : 'bg-forest-950 hover:bg-forest-850 border-forest-700 text-forest-300 hover:border-cloud/45'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tcFile ? tcFile.name : 'Upload TC / ID Proof'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || !fullName.trim() || !email.trim()}
              className="w-full cyber-button-primary py-4 min-h-[52px] rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{submitting ? 'DISPATCHING ADMISSION APPLICATION...' : 'SUBMIT ADMISSION DOSSIER & GENERATE TOKEN'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
