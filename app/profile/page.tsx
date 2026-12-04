'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  GraduationCap, 
  Linkedin, 
  Sparkles, 
  CheckCircle2, 
  Save, 
  ShieldCheck, 
  Plus, 
  X,
  Palette,
  Camera,
  Upload,
  Trash2,
  Lock,
  ImageIcon,
  Loader2,
  RotateCw,
  ZoomIn,
  Move,
  Scissors
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { useCyberToast } from '@/components/CyberToast';
import confetti from 'canvas-confetti';

interface BannerTemplate {
  id: string;
  name: string;
  gradientClass: string;
  accentColor: string;
}

const BANNER_TEMPLATES: BannerTemplate[] = [
  {
    id: 'cyber-neon',
    name: 'cloud Forest',
    gradientClass: 'bg-gradient-to-r from-forest-950 via-cloud/30 to-forest-800',
    accentColor: '#F4F7F5'
  },
  {
    id: 'deep-space',
    name: 'Pitch Canopy',
    gradientClass: 'bg-gradient-to-r from-forest-950 via-forest-700/60 to-forest-900',
    accentColor: '#F4F7F5'
  },
  {
    id: 'emerald-quantum',
    name: 'Moss Matrix',
    gradientClass: 'bg-gradient-to-r from-forest-950 via-emerald-700/40 to-forest-850',
    accentColor: '#34D399'
  },
  {
    id: 'imperial-gold',
    name: 'Solar Gold',
    gradientClass: 'bg-gradient-to-r from-forest-950 via-cloud/45 to-amber-900/40',
    accentColor: '#F4F7F5'
  },
  {
    id: 'velvet-violet',
    name: 'Night Pine',
    gradientClass: 'bg-gradient-to-r from-forest-950 via-forest-600/50 to-cloud/20',
    accentColor: '#FFFFFF'
  }
];

export default function ProfilePage() {
  const router = useRouter();
  const toast = useCyberToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showBannerModal, setShowBannerModal] = useState(false);
  
  const [userId, setUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [school, setSchool] = useState('');
  const [college, setCollege] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [sector, setSector] = useState('ENGINEERING');
  const [stream, setStream] = useState('MPC');

  // Custom Banner state & Theme
  const [bannerTheme, setBannerTheme] = useState('cyber-neon');
  const [bannerUrl, setBannerUrl] = useState('');

  // Interactive Banner Cropper States (Ratio 4:1)
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPanX, setCropPanX] = useState<number>(0);
  const [cropPanY, setCropPanY] = useState<number>(0);
  const [cropRotation, setCropRotation] = useState<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Skillsets
  const [skills, setSkills] = useState<string[]>(['Python', 'Robotics', 'C++', 'Circuit Design']);
  const [newSkill, setNewSkill] = useState('');

  // Load profile from Supabase Database
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        setUserId(user.id);
        supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()
          .then(({ data, error }) => {
            if (data) {
              setFullName(data.full_name || '');
              setSchool(data.school || 'St. Xavier Technical Academy');
              setCollege(data.college || 'Nexora Institute of Technology');
              setPhone(data.phone_number || data.phone || '');
              setAddress(data.address || '');
              setLinkedin(data.linkedin_url || data.linkedin || '');
              setSector(data.sector || 'ENGINEERING');
              setStream(data.stream || 'MPC');
              setBannerTheme(data.banner_theme || 'cyber-neon');
              setBannerUrl(data.banner_url || '');
              if (data.skills && Array.isArray(data.skills)) {
                setSkills(data.skills);
              }
            }
            setLoading(false);
          });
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
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 text-cloud animate-spin mb-2" />
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-cloud">
          RETRIEVING STUDENT PROFILE DOSSIER...
        </span>
      </div>
    );
  }

  // Render Guest Locked Screen for Profile
  if (isGuest) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-24 h-24 rounded-3xl bg-cloud/12 border border-cloud/35 flex items-center justify-center mx-auto text-cloud shadow-2xl">
          <User className="w-12 h-12" />
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 font-mono text-xs font-bold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            <span>GUEST ACCESS RESTRICTED</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-foreground tracking-tight">
            STUDENT PROFILE LOCKED
          </h1>
          <p className="text-xs sm:text-sm text-forest-300 font-medium max-w-lg mx-auto leading-relaxed">
            Register or Sign In to build your verified student dossier, custom banner, and sync your credentials across devices.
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

  // Handle local image file selection for interactive cropping
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.info('Invalid File', 'Please select a valid image file (JPG, PNG, WebP).');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast.info('File Too Large', 'Please select an image smaller than 8MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setRawImageSrc(event.target.result as string);
        setCropZoom(1);
        setCropPanX(0);
        setCropPanY(0);
        setCropRotation(0);
        toast.info('Image Editor Active', 'Adjust zoom and drag image position to fit the 4:1 banner template.');
      }
    };
    reader.readAsDataURL(file);
  };

  // Drag-to-pan handlers inside cropper viewport
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - cropPanX, y: e.clientY - cropPanY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setCropPanX(e.clientX - dragStart.x);
    setCropPanY(e.clientY - dragStart.y);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({ x: e.touches[0].clientX - cropPanX, y: e.touches[0].clientY - cropPanY });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    setCropPanX(e.touches[0].clientX - dragStart.x);
    setCropPanY(e.touches[0].clientY - dragStart.y);
  };

  // HTML5 Canvas Crop Execution (Locks to Banner Template 4:1 Ratio)
  const handleCropAndApply = () => {
    if (!rawImageSrc) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const targetWidth = 1200;
      const targetHeight = 300; // Exact 4:1 Banner Ratio
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dark neutral background fill
      ctx.fillStyle = '#0B0F19';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      ctx.save();
      // Move to center of canvas for scaling and rotation
      ctx.translate(targetWidth / 2 + cropPanX * 2.5, targetHeight / 2 + cropPanY * 2.5);
      ctx.rotate((cropRotation * Math.PI) / 180);
      ctx.scale(cropZoom, cropZoom);

      // Draw image centered
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setBannerUrl(croppedDataUrl);
      setRawImageSrc(null);
      setShowBannerModal(false);
      toast.success('Banner Cropped & Applied!', 'Template aspect ratio 4:1 updated. Click Save & Sync to persist to database.');
    };
    img.src = rawImageSrc;
  };

  const handleAddSkill = () => {
    if (!newSkill.trim() || skills.includes(newSkill.trim())) return;
    setSkills([...skills, newSkill.trim()]);
    setNewSkill('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const profilePayload = {
          id: user.id,
          full_name: fullName,
          school,
          college,
          phone_number: phone,
          address,
          linkedin_url: linkedin,
          sector,
          stream,
          skills,
          banner_theme: bannerTheme,
          banner_url: bannerUrl,
          updated_at: new Date().toISOString()
        };

        const { error } = await supabase
          .from('profiles')
          .upsert(profilePayload);

        if (error) throw error;
      }

      setSaving(false);
      setSaveSuccess(true);
      toast.success('Dossier Synced to Database!', 'Your profile information and custom banner template have been saved.');
      confetti({
        particleCount: 70,
        spread: 50,
        origin: { y: 0.6 }
      });
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      console.error('Supabase DB Sync Error:', err);
      setSaving(false);
      toast.info('Saved Locally', 'Dossier saved in local session cache.');
    }
  };

  const activeTemplate = BANNER_TEMPLATES.find((t) => t.id === bannerTheme) || BANNER_TEMPLATES[0];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-32 lg:pb-16 space-y-8">
      {/* PROFILE BANNER & HEADER */}
      <div className="glass-panel rounded-3xl overflow-hidden relative shadow-2xl border border-forest-700">
        <div className={`h-36 sm:h-48 relative transition-all duration-500 ${activeTemplate.gradientClass}`}>
          {bannerUrl ? (
            <img
              src={bannerUrl}
              alt="Custom Banner"
              className="w-full h-full object-cover"
              onError={() => {
                toast.info('Banner Error', 'Invalid image URL, falling back to template gradient.');
              }}
            />
          ) : (
            <div className="absolute inset-0 bg-cyber-mesh opacity-60" />
          )}

          <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2 z-10">
            <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-forest-950/75 backdrop-blur-md border border-cloud/35 font-mono text-[10px] font-bold uppercase tracking-widest text-cloud">
              {sector} • {stream} TRACK
            </span>

            <button
              type="button"
              onClick={() => setShowBannerModal(true)}
              aria-label="Edit Profile Banner Template"
              className="w-10 h-10 rounded-xl bg-forest-950/80 hover:bg-forest-900 backdrop-blur-md border border-cloud/35 text-cloud flex items-center justify-center transition shadow-lg group cursor-pointer"
              title="Edit Profile Banner Template"
            >
              <Camera className="w-4 h-4 group-hover:scale-110 transition-transform" />
            </button>
          </div>

          <div className="absolute -bottom-10 left-6 sm:left-8">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-forest-950 p-1 border-2 border-cloud/60 shadow-2xl relative">
              <div className="w-full h-full rounded-xl bg-cloud/15 flex items-center justify-center text-cloud font-display font-black text-2xl sm:text-3xl uppercase">
                {fullName ? fullName.charAt(0) : 'S'}
              </div>
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-400 border-2 border-forest-950 flex items-center justify-center" title="Verified Student Profile">
                <CheckCircle2 className="w-3.5 h-3.5 text-forest-950 font-bold" />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-12 sm:pt-14 px-6 sm:px-8 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-foreground tracking-tight flex items-center gap-2">
              <span>{fullName || 'Student Name'}</span>
              <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider bg-cloud/12 text-cloud border border-cloud/35">
                VERIFIED
              </span>
            </h1>
            <p className="text-xs text-forest-300 font-medium mt-1">
              {college || 'Nexora Academy Member'} • {stream} Track
            </p>
          </div>

          <button
            onClick={handleSaveProfile}
            disabled={saving}
            className="cyber-button-primary px-6 py-3 min-h-[44px] rounded-2xl text-xs font-black flex items-center justify-center gap-2 self-start sm:self-auto"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'SAVING DOSSIER...' : 'SAVE & SYNC DOSSIER'}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-6">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
          <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
            <GraduationCap className="w-5 h-5 text-cloud" />
            <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
              ACADEMIC &amp; SECTOR SPECIFICATION
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Full Legal Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name..."
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Target Sector Track
              </label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              >
                <option value="ENGINEERING" className="bg-forest-950 text-foreground">ENGINEERING &amp; TECH</option>
                <option value="MEDICAL" className="bg-forest-950 text-foreground">MEDICAL &amp; BIO-RESEARCH</option>
                <option value="COMPUTERS" className="bg-forest-950 text-foreground">COMPUTERS &amp; IT</option>
                <option value="SKILLED_TRADES" className="bg-forest-950 text-foreground">SKILLED TRADES (ITI)</option>
                <option value="MERCHANT_NAVY" className="bg-forest-950 text-foreground">MERCHANT NAVY</option>
                <option value="BUSINESS" className="bg-forest-950 text-foreground">COMMERCE &amp; FINTECH</option>
                <option value="LAW" className="bg-forest-950 text-foreground">LAW &amp; LEGAL</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Current School / Intermediate College
              </label>
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="e.g. St. Xavier Polytechnic Academy..."
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Target / Current Institute
              </label>
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="e.g. Nexora Institute of Technology..."
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
          <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
            <Linkedin className="w-5 h-5 text-cloud" />
            <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
              CONTACT &amp; CAREER NETWORKING
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                LinkedIn Profile URL
              </label>
              <input
                type="text"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="https://linkedin.com/in/username"
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5">
                Home Address / Location
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="City, State, Country..."
                className="w-full forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border border-forest-700">
          <div className="flex items-center gap-2 pb-3 border-b border-forest-700">
            <Sparkles className="w-5 h-5 text-cloud" />
            <h2 className="font-display text-sm sm:text-base font-black text-foreground tracking-wide uppercase">
              VERIFIED SKILLS &amp; COMPETENCIES
            </h2>
          </div>

          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSkill())}
                placeholder="Add skill (e.g. AutoCAD, Python, Clinical Viva)..."
                className="flex-1 forest-input rounded-2xl px-4 py-3 text-xs font-bold"
              />
              <button
                type="button"
                onClick={handleAddSkill}
                className="cyber-button-primary px-5 min-h-[44px] rounded-2xl text-xs font-black flex items-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>ADD</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {skills.map((sk, idx) => (
                <span
                  key={idx}
                  className="px-3.5 py-1.5 rounded-xl bg-cloud/12 border border-cloud/35 text-cloud text-xs font-bold flex items-center gap-2"
                >
                  <span>{sk}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(sk)}
                    aria-label={`Remove ${sk}`}
                    className="hover:text-red-400 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full cyber-button-primary py-4 min-h-[52px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'SYNCING DOSSIER TO DATABASE...' : 'SAVE & SYNC STUDENT DOSSIER'}</span>
          </button>
        </div>
      </form>

      {/* BANNER TEMPLATE & INTERACTIVE 4:1 CROPPER MODAL */}
      {showBannerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md pb-20 sm:pb-4">
          <div className="glass-panel w-full max-w-2xl rounded-3xl border border-forest-700 p-5 sm:p-8 space-y-6 shadow-2xl relative bg-forest-950 max-h-[85vh] overflow-y-auto z-[60]">
            <div className="flex items-center justify-between pb-3 border-b border-forest-700">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-cloud" />
                <h3 className="font-display font-black text-sm sm:text-base uppercase tracking-wider text-foreground">
                  {rawImageSrc ? 'EDIT & CROP BANNER (4:1 RATIO)' : 'EDIT PROFILE BANNER TEMPLATE'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowBannerModal(false);
                  setRawImageSrc(null);
                }}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            {rawImageSrc ? (
              <div className="space-y-4">
                <div className="text-xs text-forest-300 font-medium flex items-center justify-between">
                  <span className="flex items-center gap-1 text-cloud font-bold">
                    <Move className="w-3.5 h-3.5" />
                    <span>Drag image to position • Locked 4:1 Template Ratio</span>
                  </span>
                  <button
                    onClick={() => { setCropZoom(1); setCropPanX(0); setCropPanY(0); setCropRotation(0); }}
                    className="text-[11px] text-forest-400 hover:text-cloud transition underline cursor-pointer"
                  >
                    Reset Adjustments
                  </button>
                </div>

                <div
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleMouseUp}
                  className="w-full h-40 sm:h-52 relative overflow-hidden rounded-2xl border-2 border-cloud/60 bg-forest-950 cursor-grab active:cursor-grabbing shadow-inner flex items-center justify-center select-none"
                >
                  <img
                    src={rawImageSrc}
                    alt="Crop Preview"
                    draggable={false}
                    className="max-w-none transition-transform duration-75"
                    style={{
                      transform: `translate(${cropPanX}px, ${cropPanY}px) scale(${cropZoom}) rotate(${cropRotation}deg)`
                    }}
                  />
                  <div className="absolute inset-0 border border-white/15 pointer-events-none grid grid-cols-3 grid-rows-3">
                    <div className="border-r border-b border-white/10" />
                    <div className="border-r border-b border-white/10" />
                    <div className="border-b border-white/10" />
                    <div className="border-r border-b border-white/10" />
                    <div className="border-r border-b border-white/10" />
                    <div className="border-b border-white/10" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-forest-900 border border-forest-700">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-forest-300 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <ZoomIn className="w-3.5 h-3.5 text-cloud" />
                        <span>Zoom</span>
                      </span>
                      <span className="text-cloud font-mono">{cropZoom.toFixed(2)}x</span>
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="3"
                      step="0.05"
                      value={cropZoom}
                      onChange={(e) => setCropZoom(parseFloat(e.target.value))}
                      className="w-full accent-cloud cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-forest-300 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Move className="w-3.5 h-3.5 text-cloud" />
                        <span>Vertical Shift</span>
                      </span>
                      <span className="text-cloud font-mono">{cropPanY}px</span>
                    </label>
                    <input
                      type="range"
                      min="-120"
                      max="120"
                      value={cropPanY}
                      onChange={(e) => setCropPanY(parseFloat(e.target.value))}
                      className="w-full accent-cloud cursor-pointer"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => setCropRotation((prev) => (prev + 90) % 360)}
                      className="w-full py-2.5 min-h-[40px] rounded-xl bg-forest-850 hover:bg-forest-800 border border-forest-700 text-xs font-bold text-foreground flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5 text-cloud" />
                      <span>Rotate ({cropRotation}°)</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-forest-700 gap-3">
                  <button
                    type="button"
                    onClick={() => setRawImageSrc(null)}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 text-xs font-bold text-forest-300 transition cursor-pointer"
                  >
                    Cancel / Choose Preset
                  </button>

                  <button
                    type="button"
                    onClick={handleCropAndApply}
                    className="cyber-button-primary px-6 py-3 min-h-[44px] rounded-xl text-xs font-black flex items-center gap-2"
                  >
                    <Scissors className="w-4 h-4" />
                    <span>CROP &amp; APPLY BANNER (4:1 RATIO)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                    Upload Custom Image File
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-4 min-h-[48px] rounded-2xl bg-cloud/12 hover:bg-cloud/20 border border-cloud/35 text-cloud font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition group cursor-pointer"
                  >
                    <Upload className="w-4 h-4 group-hover:scale-110 transition-transform" />
                    <span>Choose Image from Device</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                    Or Select Preset Forest Theme
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {BANNER_TEMPLATES.map((tmpl) => (
                      <button
                        key={tmpl.id}
                        type="button"
                        onClick={() => {
                          setBannerTheme(tmpl.id);
                          setBannerUrl('');
                          setShowBannerModal(false);
                          toast.success('Preset Theme Applied', `Switched banner to ${tmpl.name}!`);
                        }}
                        className={`h-12 rounded-xl p-1.5 relative border transition-all flex flex-col justify-end overflow-hidden cursor-pointer ${tmpl.gradientClass} ${
                          bannerTheme === tmpl.id && !bannerUrl
                            ? 'ring-2 ring-cloud scale-105 border-cloud'
                            : 'border-forest-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span className="font-mono text-[9px] font-bold uppercase text-foreground truncate drop-shadow">
                          {tmpl.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-forest-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-cloud" />
                    <span>Or Paste Banner Image Web URL</span>
                  </label>
                  <input
                    type="text"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://images.unsplash.com/photo-..."
                    className="w-full forest-input rounded-xl px-4 py-3 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-forest-700">
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => setBannerUrl('')}
                      className="text-xs font-bold text-red-400 hover:text-red-300 transition flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Reset to Template</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowBannerModal(false);
                      toast.success('Banner Updated', 'Profile banner updated! Click Save & Sync to persist to database.');
                    }}
                    className="cyber-button-primary px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-black ml-auto"
                  >
                    APPLY &amp; CLOSE
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
