import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Ticket,
  User as UserIcon,
} from 'lucide-react';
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

  return (
    <div className="max-w-md mx-auto my-6 sm:my-10">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-6 sm:p-8 flex flex-col gap-5">
        <div>
          {view === 'reset' && (
            <button
              type="button"
              onClick={() => switchLocalView('login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline mb-3 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          )}
          {activeLogo && (
            <div className="mb-3 flex items-center gap-2.5">
              {!logoLoadFailed ? (
                <img
                  key={activeLogo}
                  src={activeLogo}
                  alt={siteName}
                  onError={() => setLogoLoadFailed(true)}
                  className="h-9 w-auto max-w-[160px] object-contain"
                />
              ) : (
                <span className="px-2 py-1 rounded text-[11px] font-medium bg-rose-500/10 border border-rose-500/30 text-rose-500">
                  Active logo failed to load
                </span>
              )}
            </div>
          )}
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {view === 'register'
              ? 'Create your account'
              : view === 'reset'
              ? 'Reset password'
              : `Sign in to ${siteName}`}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {view === 'register'
              ? 'All countries supported — register with your mobile number or email.'
              : view === 'reset'
              ? 'Enter your email address to receive a password reset link.'
              : 'Sign in with your phone number (any country) or email.'}
          </p>
        </div>

        {/* Welcome Bonus Callout */}
        {view !== 'reset' && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Welcome bonus
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed">
                Get 100% up to KES 10,000 on your first deposit.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-medium text-emerald-700 dark:text-emerald-300 leading-relaxed"
          >
            {notice}
          </div>
        )}

        {view === 'reset' ? (
          <form onSubmit={handleSubmitCredentials} className="flex flex-col gap-4">
            <div>
              <label
                htmlFor="reset-identifier"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Email address or phone number
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                <Mail className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                <input
                  id="reset-identifier"
                  type="text"
                  required
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="name@example.com or +254712345678"
                  className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Email accounts receive an instant reset link. Phone-only accounts can change their
                password anytime in <span className="font-semibold">Profile → Password &amp; Security</span>{' '}
                while signed in.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? 'Sending reset link...' : 'Send Reset Link'}</span>
            </button>

            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                Need help? Contact 24/7 Support
              </button>
            )}
          </form>
        ) : (
          <>
            <form onSubmit={handleSubmitCredentials} className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="auth-country"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Country / Region
                </label>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 focus-within:ring-2 focus-within:ring-emerald-500">
                  <Globe className="w-4 h-4 text-emerald-500 mr-2.5 shrink-0" />
                  <select
                    id="auth-country"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code} className="bg-white dark:bg-slate-900">
                        {c.flag} {c.name} ({c.dialCode}) · {c.currency}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-phone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {view === 'register'
                    ? `Mobile money phone (${selectedCountry.dialCode}) or email`
                    : 'Phone number or email'}
                </label>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                  <Phone className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                  <input
                    id="auth-phone"
                    type="text"
                    required
                    value={phoneOrIdentifier}
                    onChange={(e) => setPhoneOrIdentifier(e.target.value)}
                    placeholder={`${selectedCountry.phonePlaceholder} or email@domain.com`}
                    className="w-full bg-transparent text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                {view === 'register' && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Works worldwide — use your mobile money / payout number or email
                  </p>
                )}
              </div>

              {view === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Full name (optional)
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                    <UserIcon className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                    <input
                      id="auth-name"
                      type="text"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. John Kamau"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Password
                  </label>
                  {view === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchLocalView('reset')}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                  <Lock className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={view === 'register' ? 'At least 6 characters' : 'Enter password'}
                    className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-2 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {view === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Confirm password
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                    <Lock className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {view === 'register' && (
                <div>
                  <label
                    htmlFor="auth-referral"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Referral code (optional — get KSh 10 each)
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
                    <Ticket className="w-4 h-4 text-emerald-500 mr-2.5 shrink-0" />
                    <input
                      id="auth-referral"
                      type="text"
                      maxLength={12}
                      value={referralCode}
                      onChange={(e) =>
                        setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder="e.g. SW4K9P2B"
                      className="w-full bg-transparent text-sm font-mono uppercase placeholder:normal-case text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 mt-1"
              >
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
              <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
              <span className="px-3 bg-white dark:bg-[#121A27] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Or
              </span>
              <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
            </div>

            {/* Alternative: Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={submitting || googleSubmitting}
              className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-900 dark:text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>
                {googleSubmitting
                  ? 'Connecting Google account...'
                  : 'Continue with Google'}
              </span>
            </button>
          </>
        )}

        <div className="text-center text-xs text-slate-600 dark:text-slate-400">
          {view === 'register' ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchLocalView('login')}
                className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          ) : (
            <>
              New to SwariBet?{' '}
              <button
                type="button"
                onClick={() => switchLocalView('register')}
                className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Create account
              </button>
            </>
          )}
        </div>

        {/* Trust Row */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Secure login
          </span>
          <span aria-hidden="true">·</span>
          <span>Mobile Money &amp; Bank</span>
          <span aria-hidden="true">·</span>
          <span>24/7 support</span>
        </div>
      </div>
    </div>
  );
};
