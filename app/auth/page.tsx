'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { OtpPinInput } from '@/components/auth/OtpPinInput';
import { ClearancePassCard } from '@/components/auth/ClearancePassCard';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

type AuthTab = 'login' | 'signup' | 'otp';
type OAuthProviderId = 'google' | 'linkedin_oidc' | 'x';

const TAB_ORDER: Record<AuthTab, number> = {
  login: 0,
  signup: 1,
  otp: 2,
};

const SECTORS = [
  { id: 'ENGINEERING', label: 'Engineering' },
  { id: 'COMPUTERS', label: 'Computers & AI' },
  { id: 'MEDICAL SUPPORT', label: 'Medical & Bio' },
  { id: 'BUSINESS', label: 'Business' },
  { id: 'MEDIA', label: 'Media & Design' },
  { id: 'AUTOMOBILE', label: 'Automobile & EV' },
];

const STAGES = ['Class 10–12', 'Entrance Prep', 'Undergraduate', 'Postgrad / Pro'];

function evaluatePasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9!@#$%^&*(),.?":{}|<>]/.test(pw)) score += 1;

  const labels = ['Too Short', 'Fair', 'Good', 'Strong', 'Very Strong'];
  const barColors = [
    'bg-red-400',
    'bg-amber-400',
    'bg-yellow-300',
    'bg-emerald-400',
    'bg-cloud',
  ];

  return {
    score,
    label: pw.length === 0 ? 'Enter password' : labels[score],
    barColor: barColors[score],
    hasMinLength: pw.length >= 6,
    hasMix: /[A-Z]/.test(pw) || /[0-9!@#$%^&*(),.?":{}|<>]/.test(pw),
  };
}

export default function AuthPage() {
  const router = useRouter();

  const [tab, setTab] = useState<AuthTab>('login');
  const [forgotMode, setForgotMode] = useState(false);
  const [returnTab, setReturnTab] = useState<AuthTab>('login');
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');

  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProviderId | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestRegister, setSuggestRegister] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // User form fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sector, setSector] = useState('ENGINEERING');
  const [stage, setStage] = useState('Class 10–12');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // OTP & Forgot Password recovery state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [timer, setTimer] = useState(30);
  const [recoveryCodeVerified, setRecoveryCodeVerified] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const newPasswordStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);
  const newPasswordsMatch = Boolean(
    newPassword && confirmNewPassword && newPassword === confirmNewPassword
  );

  useEffect(() => {
    let mounted = true;

    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const search = window.location.search;
      const urlParams = new URLSearchParams(search);
      const isRecoveryUrl =
        urlParams.get('recovery') === '1' ||
        urlParams.get('type') === 'recovery' ||
        hash.includes('type=recovery');

      if (isRecoveryUrl) {
        setForgotMode(true);
        setOtpSent(true);
        setRecoveryCodeVerified(true);
        setSuccessMsg('Recovery link verified. Enter your new password below.');
        return;
      }

      if (hash && (hash.includes('access_token') || hash.includes('refresh_token'))) {
        router.replace('/sectors');
        return;
      }

      if (search) {
        const oauthErr =
          urlParams.get('oauth_error') ||
          urlParams.get('error_description') ||
          urlParams.get('error');
        if (oauthErr && mounted) {
          setErrorMsg(oauthErr);
        }

        const code = urlParams.get('code');
        if (code) {
          supabase.auth.getSession().then(({ data: { session } }) => {
            if (!mounted) return;
            if (session) {
              localStorage.removeItem('nexoraGuestMode');
              router.replace('/sectors');
            } else {
              supabase.auth.exchangeCodeForSession(code).then(({ data, error }) => {
                if (!mounted) return;
                if (!error && data.session) {
                  localStorage.removeItem('nexoraGuestMode');
                  router.replace('/sectors');
                }
              });
            }
          });
        }
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session) {
        localStorage.removeItem('nexoraGuestMode');
        router.replace('/sectors');
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setForgotMode(true);
        setOtpSent(true);
        setRecoveryCodeVerified(true);
        setSuccessMsg('Recovery verified. Set your new password below.');
        return;
      }
      if (session) {
        localStorage.removeItem('nexoraGuestMode');
        router.replace('/sectors');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!otpSent || timer <= 0) return;
    const interval = setInterval(() => setTimer((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(interval);
  }, [otpSent, timer]);

  const handleTabChange = (nextTab: AuthTab) => {
    setSlideDir(TAB_ORDER[nextTab] >= TAB_ORDER[tab] ? 'right' : 'left');
    setForgotMode(false);
    setTab(nextTab);
    setErrorMsg(null);
    setSuggestRegister(false);
    setSuccessMsg(null);
    setOtpSent(false);
    setOtpCode('');
    setRecoveryCodeVerified(false);
  };

  const openForgotPassword = (originTab: AuthTab) => {
    setSlideDir('right');
    setReturnTab(originTab);
    setForgotMode(true);
    setErrorMsg(null);
    setSuggestRegister(false);
    setSuccessMsg(null);
    setOtpSent(false);
    setOtpCode('');
    setRecoveryCodeVerified(false);
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const closeForgotPassword = () => {
    setSlideDir('left');
    setForgotMode(false);
    setTab(returnTab);
    setErrorMsg(null);
    setSuggestRegister(false);
    setSuccessMsg(null);
    setOtpSent(false);
    setOtpCode('');
    setRecoveryCodeVerified(false);
  };

  const handleOAuthLogin = async (provider: OAuthProviderId) => {
    setOauthLoading(provider);
    setLoading(true);
    setErrorMsg(null);
    setSuggestRegister(false);
    try {
      const callbackUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback`
          : 'http://localhost:3000/auth/callback';

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl,
          ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
        },
      });
      if (error) throw error;
    } catch (err: any) {
      const labels: Record<OAuthProviderId, string> = {
        google: 'Google',
        linkedin_oidc: 'LinkedIn',
        x: 'X',
      };
      setErrorMsg(err.message || `Could not start ${labels[provider]} sign-in.`);
      setLoading(false);
      setOauthLoading(null);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuggestRegister(false);
    setSuccessMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setLoading(true);

    try {
      if (tab === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes('invalid login credentials')) {
            setSuggestRegister(true);
            throw new Error(
              'No account found for this email, or the password is incorrect. New to Nexora? Please register first before signing in.'
            );
          }
          if (msg.includes('email not confirmed')) {
            throw new Error(
              'Please confirm your email using the verification link sent to your inbox, then sign in.'
            );
          }
          throw error;
        }

        if (data.session) {
          localStorage.removeItem('nexoraGuestMode');
          setSuccessMsg('Signed in! Redirecting to your Nexora workspace...');
          router.replace('/sectors');
        }
      } else if (tab === 'signup') {
        const cleanName = name.trim();
        if (cleanName.length < 2) {
          setErrorMsg('Please enter your full name.');
          setLoading(false);
          return;
        }

        if (!isEmailValid) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          return;
        }

        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }

        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          setLoading(false);
          return;
        }

        const cleanPhone = phone.trim();
        const { data: signUpData, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: cleanName,
              phone_number: cleanPhone,
              sector,
              stage,
              workspace_mode: 'PERSONAL',
            },
          },
        });

        if (error) throw error;

        if (
          signUpData.user &&
          Array.isArray(signUpData.user.identities) &&
          signUpData.user.identities.length === 0
        ) {
          setErrorMsg('An account with this email already exists. Please sign in instead.');
          setLoading(false);
          return;
        }

        if (typeof window !== 'undefined') {
          localStorage.setItem('activeSector', sector);
        }

        if (signUpData.user?.id && signUpData.session) {
          await supabase.from('profiles').upsert({
            id: signUpData.user.id,
            full_name: cleanName,
            email: cleanEmail,
            sector,
            ...(cleanPhone ? { phone_number: cleanPhone } : {}),
          });
        }

        fetch('/api/notify/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            name: cleanName,
            sector,
          }),
        }).catch((err) => console.error('Notification dispatch error:', err));

        if (signUpData.session) {
          localStorage.removeItem('nexoraGuestMode');
          setSuccessMsg('Account created! Taking you to Nexora Personal...');
          router.replace('/sectors');
          return;
        }

        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (!signInErr && signInData.session) {
          localStorage.removeItem('nexoraGuestMode');
          setSuccessMsg('Account created! Taking you to Nexora Personal...');
          router.replace('/sectors');
        } else {
          setSuccessMsg(
            'Account created! Check your inbox to confirm your email, then come back to sign in.'
          );
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOTP = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuggestRegister(false);
    setSuccessMsg(null);

    try {
      if (forgotMode) {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/auth?recovery=1`,
        });
        if (error) throw error;
        setOtpSent(true);
        setOtpCode('');
        setTimer(30);
        setSuccessMsg(`Reset code sent to ${cleanEmail}. Check your inbox.`);
      } else {
        // Enforce registration first on OTP login so unregistered emails must sign up
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          const msg = error.message.toLowerCase();
          if (
            msg.includes('signups not allowed') ||
            msg.includes('user not found') ||
            msg.includes('not registered') ||
            error.status === 400 ||
            error.status === 422
          ) {
            setSuggestRegister(true);
            throw new Error(
              'No account found for this email. Please register first, then sign in with Instant OTP.'
            );
          }
          throw error;
        }
        setOtpSent(true);
        setOtpCode('');
        setTimer(30);
        setSuccessMsg(`6-digit verification code sent to ${cleanEmail}.`);
      }
    } catch (err: any) {
      if (err.status === 429) {
        setErrorMsg('Too many email requests. Please wait a moment or sign in with your password.');
      } else {
        setErrorMsg(err.message || 'Could not send verification code.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, '');

    if (cleanCode.length < 6) {
      setErrorMsg('Please enter all 6 digits of your code.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuggestRegister(false);

    try {
      if (forgotMode) {
        const { error } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanCode,
          type: 'recovery',
        });
        if (error) throw error;
        setRecoveryCodeVerified(true);
        setSuccessMsg('Code verified. Create your new password below.');
        return;
      }

      const candidateTypes: Array<'email' | 'magiclink' | 'signup'> = [
        'email',
        'magiclink',
        'signup',
      ];
      let lastError: any = null;
      let verified = false;

      for (const otpType of candidateTypes) {
        const { error } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanCode,
          type: otpType,
        });
        if (!error) {
          verified = true;
          break;
        }
        lastError = error;
      }

      if (!verified && lastError) throw lastError;

      localStorage.removeItem('nexoraGuestMode');
      setSuccessMsg('Code verified! Taking you into Nexora...');
      router.replace('/sectors');
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid or expired code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('Password must contain at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      localStorage.removeItem('nexoraGuestMode');
      setSuccessMsg('Password saved! Redirecting to dashboard...');
      setTimeout(() => router.replace('/dashboard'), 900);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not save new password.');
    } finally {
      setLoading(false);
    }
  };

  const handleCapsLockCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const activeVisualMode = forgotMode ? 'forgot' : tab;

  return (
    <div className="relative min-h-[88vh] flex items-center justify-center p-4 py-8 sm:py-12 overflow-hidden">
      {/* Subtle Architectural Dotted + Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 auth-dotted-grid-bg z-0"
      />

      <div className="relative z-10 w-full max-w-5xl glass-panel rounded-3xl border border-forest-700 overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Welcome & Return Companion Panel */}
        <div className="lg:col-span-5 bg-forest-950/75 border-b lg:border-b-0 lg:border-r border-forest-800 p-6 sm:p-8 lg:p-9">
          <ClearancePassCard mode={activeVisualMode} name={name} />
        </div>

        {/* Right Interactive Auth Workspace */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between overflow-hidden">
          <div>
            {/* Top 3-Tab Sliding Switcher */}
            {!forgotMode ? (
              <div className="mb-6">
                <SlidingTabs
                  ariaLabel="Authentication mode"
                  layout="grid"
                  variant="cloud"
                  rounded="2xl"
                  size="md"
                  value={tab}
                  onChange={(id) => handleTabChange(id as AuthTab)}
                  items={[
                    { id: 'login', label: 'Sign In' },
                    { id: 'signup', label: 'Register' },
                    { id: 'otp', label: 'Instant OTP' },
                  ]}
                />
              </div>
            ) : (
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-forest-800">
                <button
                  type="button"
                  onClick={closeForgotPassword}
                  className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest-300 hover:text-cloud transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to {returnTab === 'signup' ? 'Register' : 'Sign In'}</span>
                </button>
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-cloud px-2.5 py-1 rounded-full bg-forest-900 border border-forest-700">
                  Forgot Password
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-red-300 text-xs font-semibold flex flex-col gap-2 leading-relaxed"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
                {suggestRegister && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => handleTabChange('signup')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cloud text-forest-950 text-[11px] font-bold hover:bg-cloud-bright transition cursor-pointer"
                    >
                      <span>Register First</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mb-5 p-3.5 rounded-xl bg-emerald-400/10 border border-emerald-400/35 text-emerald-300 text-xs font-semibold flex items-start gap-2.5 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Logo-Only Quick Social Auth Dock */}
            {!forgotMode && (tab === 'login' || tab === 'signup') && (
              <div className="space-y-3 mb-6">
                <div className="grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => handleOAuthLogin('google')}
                    disabled={loading}
                    aria-label="Continue with Google"
                    title="Continue with Google"
                    className="h-12 rounded-xl bg-forest-900 hover:bg-forest-800 border border-forest-700 hover:border-cloud/50 flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 cursor-pointer"
                  >
                    {oauthLoading === 'google' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-cloud" />
                    ) : (
                      <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.4l3.7 2.9C6.5 7.4 9 5 12 5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.6 14.7c-.2-.7-.4-1.5-.4-2.7s.2-2 .4-2.7L1.9 6.4C.7 8.8 0 10.8 0 12s.7 3.2 1.9 5.6l3.7-2.9z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.3L1.9 16c1.8 3.8 5.6 7 10.1 7z"
                        />
                      </svg>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOAuthLogin('linkedin_oidc')}
                    disabled={loading}
                    aria-label="Continue with LinkedIn"
                    title="Continue with LinkedIn"
                    className="h-12 rounded-xl bg-forest-900 hover:bg-forest-800 border border-forest-700 hover:border-cloud/50 flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 cursor-pointer"
                  >
                    {oauthLoading === 'linkedin_oidc' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-cloud" />
                    ) : (
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#0A66C2" aria-hidden="true">
                        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                      </svg>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOAuthLogin('x')}
                    disabled={loading}
                    aria-label="Continue with X"
                    title="Continue with X"
                    className="h-12 rounded-xl bg-forest-900 hover:bg-forest-800 border border-forest-700 hover:border-cloud/50 text-foreground flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 cursor-pointer"
                  >
                    {oauthLoading === 'x' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-cloud" />
                    ) : (
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <div className="flex-1 h-px bg-forest-800" />
                  <span className="font-mono text-[10px] font-bold uppercase text-forest-400 tracking-widest">
                    OR CONTINUE WITH EMAIL
                  </span>
                  <div className="flex-1 h-px bg-forest-800" />
                </div>
              </div>
            )}

            {/* SIGN IN */}
            {!forgotMode && tab === 'login' && (
              <div
                key="panel-login"
                className={slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'}
              >
                <form onSubmit={handleEmailAuth} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full forest-input rounded-xl pl-10 pr-10 py-3 text-sm placeholder:text-forest-400/70"
                        required
                      />
                      {isEmailValid && (
                        <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400" />
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="text-xs font-bold text-forest-300 uppercase tracking-wider"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => openForgotPassword('login')}
                        className="text-xs font-semibold text-cloud/85 hover:text-cloud hover:underline transition cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={handleCapsLockCheck}
                        placeholder="Enter your password"
                        className="w-full forest-input rounded-xl pl-10 pr-11 py-3 text-sm placeholder:text-forest-400/70"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-forest-400 hover:text-cloud transition cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="mt-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Caps Lock is on
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 mt-2 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing In...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-forest-400">
                    <button
                      type="button"
                      onClick={() => handleTabChange('otp')}
                      className="hover:text-cloud transition cursor-pointer"
                    >
                      Prefer code login? <span className="text-cloud font-semibold">Instant OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('signup')}
                      className="hover:text-cloud transition cursor-pointer"
                    >
                      New user? <span className="text-cloud font-semibold">Create Account</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* UNIFIED REGISTER FORM (NO SUB-STEPS) */}
            {!forgotMode && tab === 'signup' && (
              <div
                key="panel-signup"
                className={slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'}
              >
                <form onSubmit={handleEmailAuth} className="space-y-4">
                  {/* Name & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="signup-name"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="signup-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="w-full forest-input rounded-xl pl-10 pr-4 py-2.5 text-sm placeholder:text-forest-400/70"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-email"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="signup-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full forest-input rounded-xl pl-10 pr-9 py-2.5 text-sm placeholder:text-forest-400/70"
                          required
                        />
                        {isEmailValid && (
                          <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Phone & Current Stage */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="signup-phone"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="signup-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="w-full forest-input rounded-xl pl-10 pr-4 py-2.5 text-sm placeholder:text-forest-400/70"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-stage"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Current Stage
                      </label>
                      <div className="relative">
                        <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400 pointer-events-none" />
                        <select
                          id="signup-stage"
                          value={stage}
                          onChange={(e) => setStage(e.target.value)}
                          className="w-full forest-input rounded-xl pl-10 pr-4 py-2.5 text-sm cursor-pointer"
                        >
                          {STAGES.map((item) => (
                            <option key={item} value={item} className="bg-forest-950 text-foreground">
                              {item}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Field / Sector Interest Pills */}
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
                      <Compass className="w-3.5 h-3.5" />
                      <span>Choose Your Field</span>
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {SECTORS.map((item) => {
                        const selected = sector === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSector(item.id)}
                            className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                              selected
                                ? 'bg-cloud text-forest-950 border-cloud'
                                : 'bg-forest-950 border-forest-800 text-forest-300 hover:border-forest-600 hover:text-cloud'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Password & Confirm Password */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="signup-password"
                          className="text-xs font-bold text-forest-300 uppercase tracking-wider"
                        >
                          Password
                        </label>
                        <span className="font-mono text-[10px] font-bold uppercase text-cloud">
                          {passwordStrength.label}
                        </span>
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="signup-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          onKeyUp={handleCapsLockCheck}
                          placeholder="Min. 6 characters"
                          className="w-full forest-input rounded-xl pl-10 pr-10 py-2.5 text-sm placeholder:text-forest-400/70"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-forest-400 hover:text-cloud transition cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-confirm"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Confirm Password
                      </label>
                      <div className="relative">
                        <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="signup-confirm"
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className="w-full forest-input rounded-xl pl-10 pr-10 py-2.5 text-sm placeholder:text-forest-400/70"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-forest-400 hover:text-cloud transition cursor-pointer"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Live Strength Meter + Rule Chips */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            passwordStrength.score >= level ? passwordStrength.barColor : 'bg-forest-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      {[
                        { ok: passwordStrength.hasMinLength, text: '6+ characters' },
                        { ok: passwordStrength.hasMix, text: 'Uppercase or number' },
                        { ok: passwordsMatch, text: 'Passwords match' },
                      ].map((rule) => (
                        <span
                          key={rule.text}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border transition-all ${
                            rule.ok
                              ? 'bg-emerald-400/10 border-emerald-400/40 text-emerald-300'
                              : 'bg-forest-950 border-forest-800 text-forest-400'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{rule.text}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-forest-400">
                    <button
                      type="button"
                      onClick={() => handleTabChange('login')}
                      className="hover:text-cloud transition cursor-pointer"
                    >
                      Already have an account? <span className="text-cloud font-semibold">Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openForgotPassword('signup')}
                      className="hover:text-cloud hover:underline transition cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* INSTANT OTP LOGIN */}
            {!forgotMode && tab === 'otp' && (
              <div
                key={`panel-otp-${otpSent ? 'verify' : 'send'}`}
                className={`space-y-5 ${slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'}`}
              >
                {!otpSent ? (
                  <form onSubmit={handleSendOTP} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="otp-name"
                          className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                        >
                          Full Name
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                          <input
                            id="otp-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Your name"
                            className="w-full forest-input rounded-xl pl-10 pr-4 py-3 text-sm placeholder:text-forest-400/70"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="otp-email"
                          className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                        >
                          Registered Email
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                          <input
                            id="otp-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full forest-input rounded-xl pl-10 pr-10 py-3 text-sm placeholder:text-forest-400/70"
                            required
                          />
                          {isEmailValid && (
                            <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400" />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* How Instant OTP Works Card */}
                    <div className="rounded-2xl bg-forest-950/90 border border-forest-800 p-4 space-y-3">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-forest-400">
                        HOW INSTANT OTP WORKS
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="rounded-xl bg-forest-900/75 border border-forest-800 p-3">
                          <div className="font-mono text-[10px] font-bold text-cloud">STEP 01</div>
                          <div className="font-semibold text-foreground mt-1">Enter Email</div>
                          <p className="text-[11px] text-forest-400 mt-0.5 leading-snug">
                            Use the email you registered with on Nexora.
                          </p>
                        </div>
                        <div className="rounded-xl bg-forest-900/75 border border-forest-800 p-3">
                          <div className="font-mono text-[10px] font-bold text-cloud">STEP 02</div>
                          <div className="font-semibold text-foreground mt-1">Get 6-Digit Code</div>
                          <p className="text-[11px] text-forest-400 mt-0.5 leading-snug">
                            Check your inbox for your one-time sign-in code.
                          </p>
                        </div>
                        <div className="rounded-xl bg-forest-900/75 border border-forest-800 p-3">
                          <div className="font-mono text-[10px] font-bold text-cloud">STEP 03</div>
                          <div className="font-semibold text-foreground mt-1">Instant Access</div>
                          <p className="text-[11px] text-forest-400 mt-0.5 leading-snug">
                            Enter the 6 digits and continue without typing a password.
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !isEmailValid}
                      className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>Send Verification Code</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-forest-400">
                      <button
                        type="button"
                        onClick={() => handleTabChange('signup')}
                        className="hover:text-cloud transition cursor-pointer"
                      >
                        Don&apos;t have an account?{' '}
                        <span className="text-cloud font-semibold">Register First</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTabChange('login')}
                        className="hover:text-cloud transition cursor-pointer"
                      >
                        Sign in with password &rarr;
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOTP} className="space-y-5">
                    <div className="rounded-xl bg-forest-950 border border-forest-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-forest-400">
                          SENT TO
                        </div>
                        <div className="text-xs font-semibold text-cloud truncate">{email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="text-xs font-bold text-forest-300 hover:text-cloud underline shrink-0 cursor-pointer"
                      >
                        Change email
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold text-forest-300 uppercase tracking-wider">
                          Enter 6-Digit Verification Code
                        </span>
                        <span className="font-mono text-xs font-bold text-cloud tabular-nums">
                          {timer > 0 ? `${timer}s` : 'Ready to resend'}
                        </span>
                      </div>

                      <OtpPinInput value={otpCode} onChange={setOtpCode} disabled={loading} idPrefix="login-otp" />

                      <div className="h-1 w-full rounded-full bg-forest-800 overflow-hidden mt-3">
                        <div
                          className="h-full bg-cloud/75 transition-all duration-1000 linear"
                          style={{ width: `${(timer / 30) * 100}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otpCode.length < 6}
                      className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      <span>Verify &amp; Sign In</span>
                    </button>

                    <div className="flex items-center justify-center pt-1">
                      <button
                        type="button"
                        disabled={timer > 0 || loading}
                        onClick={() => handleSendOTP()}
                        className="text-xs font-bold text-cloud hover:underline disabled:text-forest-500 flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{timer > 0 ? `Resend code in ${timer}s` : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* INLINE FORGOT PASSWORD (TRIGGERED FROM SIGN IN / REGISTER) */}
            {forgotMode && (
              <div
                key={`panel-forgot-${otpSent ? (recoveryCodeVerified ? 'reset' : 'otp') : 'email'}`}
                className={`space-y-5 ${slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'}`}
              >
                {!otpSent ? (
                  <form onSubmit={handleSendOTP} className="space-y-4">
                    <div>
                      <label
                        htmlFor="forgot-email"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Registered Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="forgot-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full forest-input rounded-xl pl-10 pr-10 py-3 text-sm placeholder:text-forest-400/70"
                          required
                        />
                        {isEmailValid && (
                          <CheckCircle2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !isEmailValid}
                      className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      <span>Send Reset Code</span>
                    </button>
                  </form>
                ) : !recoveryCodeVerified ? (
                  <form onSubmit={handleVerifyOTP} className="space-y-5">
                    <div className="rounded-xl bg-forest-950 border border-forest-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-forest-400">
                          SENT TO
                        </div>
                        <div className="text-xs font-semibold text-cloud truncate">{email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                          setErrorMsg(null);
                        }}
                        className="text-xs font-bold text-forest-300 hover:text-cloud underline shrink-0 cursor-pointer"
                      >
                        Edit email
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold text-forest-300 uppercase tracking-wider">
                          Enter 6-Digit Reset Code
                        </span>
                        <span className="font-mono text-xs font-bold text-cloud tabular-nums">
                          {timer > 0 ? `${timer}s` : 'Expired'}
                        </span>
                      </div>
                      <OtpPinInput value={otpCode} onChange={setOtpCode} disabled={loading} idPrefix="rec-otp" />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otpCode.length < 6}
                      className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      <span>Verify Code</span>
                    </button>

                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        disabled={timer > 0 || loading}
                        onClick={() => handleSendOTP()}
                        className="text-xs font-bold text-cloud hover:underline disabled:text-forest-500 flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{timer > 0 ? `Resend in ${timer}s` : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleUpdatePassword} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="forgot-new-pw"
                          className="text-xs font-bold text-forest-300 uppercase tracking-wider"
                        >
                          New Password
                        </label>
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cloud">
                          {newPasswordStrength.label}
                        </span>
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="forgot-new-pw"
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full forest-input rounded-xl pl-10 pr-11 py-3 text-sm placeholder:text-forest-400/70"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-forest-400 hover:text-cloud transition cursor-pointer"
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="forgot-confirm-pw"
                        className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-forest-400" />
                        <input
                          id="forgot-confirm-pw"
                          type={showNewPassword ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Repeat new password"
                          className="w-full forest-input rounded-xl pl-10 pr-4 py-3 text-sm placeholder:text-forest-400/70"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !newPasswordStrength.hasMinLength || !newPasswordsMatch}
                      className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      <span>Save New Password</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-forest-800/70 flex items-center justify-between text-[11px] font-mono text-forest-400">
            <span>NEXORA PERSONAL ACCOUNT</span>
            <span>ENCRYPTED AUTH</span>
          </div>
        </div>
      </div>
    </div>
  );
}
