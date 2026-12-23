import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  User as UserIcon,
  UserPlus,
  Zap,
} from 'lucide-react';
import authHeroImg from '../assets/images/auth_stadium_athlete_1797940756376.jpg';
import {
  COUNTRY_OPTIONS,
  getCountryOption,
  isValidPhoneNumber,
  normalizePhoneForStorage,
  readSavedCountry,
  saveLocalCountry,
} from '../utils/phone';
import { withAssetVersion } from '../utils/assetVersion';

interface AuthViewProps {
  mode: 'login' | 'register';
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  initialReferralCode?: string;
  initialCountryCode?: string;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onPhoneSignup: (
    phoneNumber: string,
    password: string,
    displayName: string,
    referralCode?: string,
    countryCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPhoneLogin: (
    identifier: string,
    password: string,
    countryCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetPassword: (identifier: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onGoogleAuth: (
    phoneNumber: string,
    mode: 'login' | 'register',
    referralCode?: string,
    countryCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenSupport?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  mode,
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
  initialReferralCode = '',
  initialCountryCode,
  onSwitchMode,
  onPhoneSignup,
  onPhoneLogin,
  onResetPassword,
  onGoogleAuth,
  onOpenSupport,
}) => {
  const [view, setView] = useState<'login' | 'register' | 'reset'>(mode);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [countryCode, setCountryCode] = useState<string>(
    () => initialCountryCode || readSavedCountry()
  );
  const [phoneOrIdentifier, setPhoneOrIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const selectedCountry = getCountryOption(countryCode);
  const rawActiveLogo = (logoUrl || appLogoUrl || '').trim();
  const activeLogo = withAssetVersion(rawActiveLogo, brandVersion);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [activeLogo]);

  useEffect(() => {
    setView(mode);
    setError(null);
    setNotice(null);
  }, [mode]);

  useEffect(() => {
    if (initialReferralCode) {
      setReferralCode(initialReferralCode.toUpperCase());
    }
  }, [initialReferralCode]);

  useEffect(() => {
    saveLocalCountry(undefined, countryCode);
  }, [countryCode]);

  const normalizePhone = (raw: string) => normalizePhoneForStorage(raw, countryCode);

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (view === 'register') {
      const trimmedId = phoneOrIdentifier.trim();
      const isEmail = trimmedId.includes('@');
      const cleanId = isEmail ? trimmedId : normalizePhone(trimmedId);
      if (isEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId)) {
          setError('Enter a valid email address or mobile number.');
          return;
        }
      } else if (!isValidPhoneNumber(cleanId, countryCode)) {
        setError(
          `Enter a valid phone number (${selectedCountry.phonePlaceholder}) or email address.`
        );
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await onPhoneSignup(
          cleanId,
          password,
          displayName.trim(),
          referralCode.trim().toUpperCase() || undefined,
          countryCode
        );
        if (!res.ok) {
          setError(res.error || 'Could not create your account.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (view === 'login') {
      const trimmedId = phoneOrIdentifier.trim();
      const isEmail = trimmedId.includes('@');
      const cleanId = isEmail ? trimmedId : normalizePhone(trimmedId);

      if (!cleanId) {
        setError('Enter your phone number or email.');
        return;
      }
      if (!isEmail && !isValidPhoneNumber(cleanId, countryCode)) {
        setError(
          `Enter a valid phone number (${selectedCountry.phonePlaceholder}) or email address.`
        );
        return;
      }
      if (!password) {
        setError('Enter your password.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await onPhoneLogin(cleanId, password, countryCode);
        if (!res.ok) {
          setError(res.error || 'Could not sign in.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (view === 'reset') {
      const target = resetIdentifier.trim();
      if (!target) {
        setError('Enter your email address or phone number.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await onResetPassword(target);
        if (res.ok) {
          setNotice(
            res.message || 'Password reset instructions have been sent. Check your inbox.'
          );
        } else {
          setError(res.error || 'Could not start password reset.');
        }
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setNotice(null);
    const trimmedRaw = phoneOrIdentifier.trim();
    const isEmail = trimmedRaw.includes('@');
    const cleanPhone = isEmail ? '' : normalizePhone(trimmedRaw);
    if (trimmedRaw && !isEmail && !isValidPhoneNumber(cleanPhone, countryCode)) {
      setError(
        `Enter a valid phone number (${selectedCountry.phonePlaceholder}) or leave blank for Google Sign-In.`
      );
      return;
    }

    setGoogleSubmitting(true);
    try {
      const targetMode = view === 'register' ? 'register' : 'login';
      const passedPhone = cleanPhone && !cleanPhone.includes('@') ? cleanPhone : '';
      const res = await onGoogleAuth(
        passedPhone,
        targetMode,
        referralCode.trim().toUpperCase() || undefined,
        countryCode
      );
      if (!res.ok) {
        setError(res.error || 'Could not complete Google Sign-In.');
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const switchLocalView = (next: 'login' | 'register' | 'reset') => {
    setError(null);
    setNotice(null);
    if (next === 'reset') {
      setResetIdentifier(phoneOrIdentifier.trim());
      setView('reset');
      return;
    }
    setView(next);
    onSwitchMode(next);
  };

  const renderBrandWordmark = (size: 'lg' | 'sm' = 'lg') => (
    <div className="flex items-center gap-2.5 min-w-0">
      {activeLogo && !logoLoadFailed ? (
        <img
          src={activeLogo}
          alt={siteName}
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setLogoLoadFailed(true)}
          className={
            size === 'lg'
              ? 'h-9 w-auto max-w-[140px] object-contain shrink-0'
              : 'h-5 w-auto max-w-[90px] object-contain shrink-0'
          }
        />
      ) : null}
      <span
        className={`font-display font-black tracking-tight truncate ${
          size === 'lg' ? 'text-xl text-white' : 'text-xs text-slate-900 dark:text-white'
        }`}
      >
        {siteName === 'SwariBet' ? (
          <>
            Swari<span className="text-[#A3F500]">Bet</span>
          </>
        ) : (
          siteName
        )}
      </span>
    </div>
  );

  return (
    <div className="w-full max-w-[450px] mx-auto my-4 sm:my-8 px-1">
      <div className="sb-card-3d rounded-2xl overflow-hidden border border-[#30445F] bg-[#101F33] text-white">
        {/* Compact 3D Brand Header */}
        <div className="relative px-5 py-4 border-b border-[#30445F] bg-[#071426] overflow-hidden">
          <img
            src={authHeroImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-top opacity-25 select-none pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/85 to-[#14243A]/80"
          />
          <div className="relative flex items-center justify-between gap-3">
            <div>
              {renderBrandWordmark('lg')}
              <p className="text-[11px] font-semibold tracking-wider text-[#A3F500] mt-0.5">
                Your Game · Your Moment
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#14243A] border border-[#30445F] text-[10px] font-bold text-[#AAB6C8] inline-flex items-center gap-1 shrink-0">
              <Zap className="w-3 h-3 text-[#A3F500]" />
              Fast &amp; Secure
            </span>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-6 bg-[#101F33] flex flex-col gap-4">
          {view === 'reset' ? (
            <div>
              <button
                type="button"
                onClick={() => switchLocalView('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00B8FF] hover:underline mb-2.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
              <h1 className="text-xl font-black text-white tracking-tight">Reset Password</h1>
              <p className="text-xs text-[#AAB6C8] mt-1">
                Enter your email address or registered mobile number to recover access.
              </p>
            </div>
          ) : (
            <>
              {/* Segmented Sign In / Sign Up Bar */}
              <div className="grid grid-cols-2 gap-1 rounded-full border border-[#30445F] bg-[#071426] p-1">
                <button
                  type="button"
                  onClick={() => switchLocalView('login')}
                  className={`min-h-[40px] rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    view === 'login'
                      ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                      : 'text-[#AAB6C8] hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchLocalView('register')}
                  className={`min-h-[40px] rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    view === 'register'
                      ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                      : 'text-[#AAB6C8] hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>

              <div className="text-center">
                <h1 className="text-xl font-black text-white tracking-tight">
                  {view === 'register' ? 'Create Account' : 'Welcome Back!'}
                </h1>
                <p className="text-xs text-[#AAB6C8] mt-0.5">
                  {view === 'register'
                    ? `Join ${siteName} — Accounts start at KES 0.00 until deposit.`
                    : `Sign in to your ${siteName} account with phone or email.`}
                </p>
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs font-medium text-[#EF4444] leading-relaxed"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 text-xs font-medium text-[#22C55E] leading-relaxed"
            >
              {notice}
            </div>
          )}

          {view === 'reset' ? (
            <form onSubmit={handleSubmitCredentials} className="flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="reset-identifier"
                  className="block text-xs font-semibold text-[#AAB6C8] mb-1.5"
                >
                  Email address or phone number
                </label>
                <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3.5 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                  <Mail className="w-4 h-4 text-[#64748B] mr-2.5 shrink-0" />
                  <input
                    id="reset-identifier"
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="name@example.com or +254712345678"
                    className="w-full bg-transparent text-sm text-white placeholder:text-[#64748B] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#64748B] mt-1.5 leading-relaxed">
                  Email accounts receive an instant reset link. Phone-only accounts can update their
                  password anytime in <span className="text-[#AAB6C8] font-semibold">Profile → Account Security</span>.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="sb-btn-lime w-full min-h-[46px] px-4 rounded-xl disabled:opacity-60 text-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>{submitting ? 'Sending reset link...' : 'Send Reset Link'}</span>
              </button>

              {onOpenSupport && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="w-full min-h-[40px] px-4 rounded-xl border border-[#30445F] bg-[#14243A] text-xs font-semibold text-[#00B8FF] hover:border-[#00B8FF] transition-colors cursor-pointer"
                >
                  Need help? Contact 24/7 Support
                </button>
              )}
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmitCredentials} className="flex flex-col gap-3">
                <div>
                  <label
                    htmlFor="auth-country"
                    className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                  >
                    Country / Currency
                  </label>
                  <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[42px] focus-within:border-[#A3F500]">
                    <Globe className="w-4 h-4 text-[#A3F500] mr-2.5 shrink-0" />
                    <select
                      id="auth-country"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm text-white focus:outline-none cursor-pointer"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code} className="bg-[#071426] text-white">
                          {c.flag} {c.name} ({c.dialCode}) · {c.currency}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-phone"
                    className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                  >
                    {view === 'register'
                      ? `Mobile money phone (${selectedCountry.dialCode}) or Email`
                      : 'Phone number or Email'}
                  </label>
                  <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                    <Phone className="w-4 h-4 text-[#64748B] mr-2.5 shrink-0" />
                    <input
                      id="auth-phone"
                      type="text"
                      required
                      value={phoneOrIdentifier}
                      onChange={(e) => setPhoneOrIdentifier(e.target.value)}
                      placeholder={`${selectedCountry.phonePlaceholder} or email@domain.com`}
                      className="w-full bg-transparent text-sm font-mono text-white placeholder:text-[#64748B] focus:outline-none"
                    />
                  </div>
                </div>

                {view === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                    >
                      Full name (optional)
                    </label>
                    <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                      <UserIcon className="w-4 h-4 text-[#64748B] mr-2.5 shrink-0" />
                      <input
                        id="auth-name"
                        type="text"
                        maxLength={80}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. John Kamau"
                        className="w-full bg-transparent text-sm text-white placeholder:text-[#64748B] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                  >
                    Password
                  </label>
                  <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                    <Lock className="w-4 h-4 text-[#64748B] mr-2.5 shrink-0" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        view === 'register' ? 'At least 6 characters' : 'Enter password'
                      }
                      className="w-full bg-transparent text-sm text-white placeholder:text-[#64748B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="text-[#64748B] hover:text-white ml-2 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {view === 'login' && (
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="inline-flex items-center gap-2 text-[#AAB6C8] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#A3F500] cursor-pointer"
                      />
                      <span>Remember me</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => switchLocalView('reset')}
                      className="font-semibold text-[#00B8FF] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {view === 'register' && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                      >
                        Confirm password
                      </label>
                      <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                        <Lock className="w-4 h-4 text-[#64748B] mr-2.5 shrink-0" />
                        <input
                          id="auth-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full bg-transparent text-sm text-white placeholder:text-[#64748B] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-referral"
                        className="block text-[11px] font-semibold text-[#AAB6C8] mb-1"
                      >
                        Referral code (optional — get KSh 10 each)
                      </label>
                      <div className="flex items-center rounded-xl border border-[#30445F] bg-[#071426] px-3 min-h-[44px] focus-within:border-[#A3F500] focus-within:ring-1 focus-within:ring-[#A3F500]">
                        <Ticket className="w-4 h-4 text-[#FFB020] mr-2.5 shrink-0" />
                        <input
                          id="auth-referral"
                          type="text"
                          maxLength={12}
                          value={referralCode}
                          onChange={(e) =>
                            setReferralCode(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                            )
                          }
                          placeholder="e.g. SW4K9P2B"
                          className="w-full bg-transparent text-sm font-mono uppercase placeholder:normal-case text-white placeholder:text-[#64748B] focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleSubmitting}
                  className="sb-btn-lime w-full min-h-[46px] px-4 rounded-xl disabled:opacity-60 text-sm cursor-pointer flex items-center justify-center gap-2 mt-1"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {submitting
                      ? view === 'register'
                        ? 'Creating account...'
                        : 'Signing in...'
                      : view === 'register'
                      ? 'Create Account'
                      : 'Sign In'}
                  </span>
                </button>
              </form>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div className="border-t border-[#30445F] w-full" />
                <span className="px-3 bg-[#101F33] text-[10px] font-bold uppercase tracking-wider text-[#64748B] shrink-0">
                  Or continue with
                </span>
                <div className="border-t border-[#30445F] w-full" />
              </div>

              {/* Google Sign-In */}
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={submitting || googleSubmitting}
                className="w-full min-h-[44px] px-4 rounded-xl border border-[#30445F] bg-[#14243A] hover:bg-[#172A42] hover:border-[#00B8FF]/60 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2.5"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {googleSubmitting ? 'Connecting Google account...' : 'Continue with Google'}
                </span>
              </button>

              {/* Switch CTA Strip */}
              <div className="rounded-xl border border-[#30445F] bg-[#071426] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {view === 'register' ? `Already have an account?` : `New to ${siteName}?`}
                  </div>
                  <div className="text-[11px] text-[#A3F500]">
                    {view === 'register'
                      ? 'Sign in to access your wallet & bets.'
                      : 'Create your account in seconds.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => switchLocalView(view === 'register' ? 'login' : 'register')}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#14243A] border border-[#A3F500]/50 hover:bg-[#A3F500] text-[#A3F500] hover:text-[#071426] text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                >
                  <span>{view === 'register' ? 'Sign In' : 'Sign Up'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Bottom Compact Security Strip */}
        <div className="border-t border-[#30445F] bg-[#071426] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#AAB6C8]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
              <span>SSL Encrypted</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-[#FFB020] shrink-0" />
              <span>18+ Licensed</span>
            </span>
          </div>

          {onOpenSupport ? (
            <button
              type="button"
              onClick={onOpenSupport}
              className="inline-flex items-center gap-1 font-semibold text-[#00B8FF] hover:underline cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Need Help?</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#A3F500]" />
              <span>24/7 Support</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
