import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  fetchUserProfileFromFirestore,
  formatAuthErrorMessage,
  isProfileComplete,
  syncUserProfileToFirestore,
  YEAR_OPTIONS,
} from '../lib/authHelpers';
import { BLUEPRINT_LIMITS } from '../types/marketplace';
import type { UserProfile } from '../types/marketplace';
import { RippleButton } from './MotionPrimitives';

type AuthMethod = 'email' | 'google';
type EmailMode = 'signin' | 'signup';

// Temporarily hidden — flip to true to re-enable email OTP verification on signup
const REQUIRE_EMAIL_OTP = false;

function extractApiErrorMessage(payload: unknown, fallback: string, status?: number): string {
  if (!payload || typeof payload !== 'object') {
    return status ? `${fallback} (HTTP ${status})` : fallback;
  }
  const obj = payload as { error?: unknown; message?: unknown };
  if (typeof obj.error === 'string' && obj.error.trim()) {
    return obj.error.trim();
  }
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as { code?: unknown; message?: unknown };
    const code = nested.code !== undefined ? String(nested.code).trim() : '';
    const msg = typeof nested.message === 'string' ? nested.message.trim() : '';
    if (msg && code) return `${msg} (${code})`;
    if (msg) return msg;
    if (code) return `${fallback} (${code})`;
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return obj.message.trim();
  }
  return status ? `${fallback} (HTTP ${status})` : fallback;
}

function GoogleGlyph() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.8-.07-1.57-.2-2.31H12v4.37h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.68Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6v-3.1H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.18 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

interface LoginViewProps {
  onGoogleSignIn?: () => Promise<void>;
  onAuthSuccess?: (message: string) => void;
  onProfileSaved?: (profile: UserProfile) => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export function LoginView({
  onAuthSuccess,
  onProfileSaved,
  title = 'Sign in to CampusRelay',
  subtitle = 'Buy with confidence, manage your listings, and coordinate campus handovers privately.',
  compact = false,
}: LoginViewProps) {
  const [method, setMethod] = useState<AuthMethod>('google');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');

  // Sign-up & Email fields
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [campusYear, setCampusYear] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email OTP verification state (signup)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [providerDisabled, setProviderDisabled] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const resetOtpStep = () => {
    setOtpSent(false);
    setOtpCode('');
    setOtpToken('');
    setResendCooldown(0);
  };

  const switchMethod = (next: AuthMethod) => {
    setMethod(next);
    setError('');
    setProviderDisabled(false);
    setNotice('');
  };

  const switchEmailMode = (next: EmailMode) => {
    setEmailMode(next);
    resetOtpStep();
    setError('');
    setProviderDisabled(false);
    setNotice('');
  };

  const isOperationDisabledError = (err: unknown) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    return code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found';
  };

  const handleGoogleSubmit = async () => {
    setBusy(true);
    setError('');
    setProviderDisabled(false);
    setNotice('');
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const profileResult = await fetchUserProfileFromFirestore(credential.user.uid);
      if (profileResult.error) {
        setNotice(`Signed in, but profile sync had an issue: ${profileResult.error}`);
      } else if (profileResult.profile && isProfileComplete(profileResult.profile)) {
        onProfileSaved?.(profileResult.profile);
        onAuthSuccess?.('Welcome back.');
      }
      // For new or incomplete Google accounts, App.tsx opens CompleteProfileModal
      // to collect personal details before creating the account in Firestore.
    } catch (err) {
      setProviderDisabled(isOperationDisabledError(err));
      setError(formatAuthErrorMessage(err, 'google'));
    } finally {
      setBusy(false);
    }
  };

  const validateSignupFields = (): string | null => {
    if (!fullName.trim()) return 'Please enter your full name.';
    if (!department.trim()) return 'Please enter your department or branch.';
    if (!campusYear.trim()) return 'Please select your year.';
    if (!collegeName.trim()) return 'Please enter your college name.';
    if (!email.trim()) return 'Please enter your email address.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Please choose a password with at least 6 characters.';
    }
    return null;
  };

  const requestEmailOtp = async () => {
    const validationErr = validateSignupFields();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setBusy(true);
    setError('');
    setProviderDisabled(false);
    setNotice('');
    try {
      const response = await fetch('/api/auth/email-otp/send', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        if (response.status === 404 || response.status === 405) {
          setError(
            'The OTP email service is not active on this link yet. Please open the latest published app link or refresh and try again.'
          );
          return;
        }
        if (response.status === 401 || response.status === 403) {
          setError(
            'Your browser session expired on this link. Please refresh the page and click Send OTP again.'
          );
          return;
        }
        if (response.status === 502 || response.status === 504) {
          setError('The email server took too long to respond. Please try again in a moment.');
          return;
        }
        setError(`Could not reach the OTP email service (HTTP ${response.status}). Please refresh this page and try again.`);
        return;
      }
      const data = (await response.json().catch(() => ({}))) as {
        sent?: boolean;
        error?: unknown;
        message?: unknown;
        cooldownSeconds?: number;
        otpToken?: string;
      };
      if (!response.ok || !data.sent) {
        setError(
          extractApiErrorMessage(
            data,
            'Could not send OTP to that email address.',
            response.ok ? undefined : response.status
          )
        );
        if (typeof data.cooldownSeconds === 'number' && data.cooldownSeconds > 0) {
          setResendCooldown(data.cooldownSeconds);
        }
        return;
      }

      setOtpSent(true);
      setOtpCode('');
      setOtpToken(typeof data.otpToken === 'string' ? data.otpToken : '');
      setResendCooldown(typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 45);
      setNotice(
        `We sent a 6-digit OTP to ${email.trim()}. Check your inbox (and Spam/Promotions folder), then enter it below.`
      );
    } catch {
      setError('Unable to reach the verification server. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (emailMode === 'signin') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setError('Please enter your email address.');
        return;
      }
      if (password.length < 6) {
        setError('Please enter your password.');
        return;
      }

      setBusy(true);
      setError('');
      setProviderDisabled(false);
      setNotice('');
      try {
        const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        const syncResult = await syncUserProfileToFirestore(credential.user);
        if (syncResult.profile) {
          onProfileSaved?.(syncResult.profile);
        }
        if (syncResult.error) {
          setNotice(`Signed in, but profile sync had an issue: ${syncResult.error}`);
        } else {
          onAuthSuccess?.('Welcome back.');
        }
      } catch (err) {
        setProviderDisabled(isOperationDisabledError(err));
        setError(formatAuthErrorMessage(err, 'email'));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Signup step 1 (when OTP is enabled): send 6-digit OTP to email before account creation
    if (REQUIRE_EMAIL_OTP && !otpSent) {
      await requestEmailOtp();
      return;
    }

    // Validate mandatory signup fields
    const validationErr = validateSignupFields();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const cleanOtp = otpCode.replace(/\D/g, '');
    if (REQUIRE_EMAIL_OTP && cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setBusy(true);
    setError('');
    setProviderDisabled(false);
    setNotice('');
    try {
      if (REQUIRE_EMAIL_OTP) {
        const verifyResp = await fetch('/api/auth/email-otp/verify', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            code: cleanOtp,
            otpToken,
          }),
        });
        const verifyType = verifyResp.headers.get('content-type') || '';
        if (!verifyType.includes('application/json')) {
          setError('Verification service did not respond properly. Please refresh this page and try again.');
          setBusy(false);
          return;
        }
        const verifyData = (await verifyResp.json().catch(() => ({}))) as {
          verified?: boolean;
          error?: unknown;
          message?: unknown;
        };
        if (!verifyResp.ok || !verifyData.verified) {
          setError(
            extractApiErrorMessage(
              verifyData,
              'OTP verification failed. Please check the code and try again.',
              verifyResp.ok ? undefined : verifyResp.status
            )
          );
          setBusy(false);
          return;
        }
      }

      const cleanName = fullName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
      const cleanDept = department.trim().slice(0, 80);
      const cleanYear = campusYear.trim().slice(0, 32);
      const cleanCollege = collegeName.trim().slice(0, BLUEPRINT_LIMITS.maxCollegeName);

      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      try {
        await updateProfile(credential.user, { displayName: cleanName });
      } catch {
        // Profile name is still persisted in Firestore below
      }
      const syncResult = await syncUserProfileToFirestore(credential.user, {
        preferredName: cleanName,
        major: cleanDept,
        campusYear: cleanYear,
        collegeName: cleanCollege,
        updateIfExists: true,
      });
      if (syncResult.profile) {
        onProfileSaved?.(syncResult.profile);
      }
      if (syncResult.error) {
        setNotice(`Account created, but profile sync had an issue: ${syncResult.error}`);
      } else {
        onAuthSuccess?.(
          REQUIRE_EMAIL_OTP
            ? 'Email verified and account created. Welcome to CampusRelay.'
            : 'Account created. Welcome to CampusRelay.'
        );
      }
    } catch (err) {
      setProviderDisabled(isOperationDisabledError(err));
      setError(formatAuthErrorMessage(err, 'email'));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address above first, then click Forgot password.');
      return;
    }
    setBusy(true);
    setError('');
    setProviderDisabled(false);
    setNotice('');
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice('Password reset link sent. Check your inbox and spam folder.');
    } catch (err) {
      setProviderDisabled(isOperationDisabledError(err));
      setError(formatAuthErrorMessage(err, 'email'));
    } finally {
      setBusy(false);
    }
  };

  const authCard = (
    <div className="rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6] p-5 sm:p-7">
      <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
        Campus Account
      </p>
      <h2 className="mt-1 font-display text-xl font-semibold text-[#2B241E]">
        Choose how to sign in
      </h2>

      {/* 2-Method Segmented Switcher */}
      <div
        role="tablist"
        aria-label="Sign in method"
        className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]/85 p-1"
      >
        {(
          [
            { id: 'google', label: 'Google', Icon: null },
            { id: 'email', label: 'Email', Icon: Mail },
          ] as const
        ).map((item) => {
          const active = method === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchMethod(item.id)}
              className={`btn-tab-pill flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold sm:text-[13px] ${
                active
                  ? 'is-active bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                  : 'text-[#65594E] hover:text-[#2B241E]'
              }`}
            >
              {item.Icon ? <item.Icon className="h-3.5 w-3.5 shrink-0" /> : <GoogleGlyph />}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Feedback */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#E3B8B2] bg-[#FDF2F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#8E352E]"
        >
          <p className="break-words">{typeof error === 'string' ? error : 'Something went wrong. Please try again.'}</p>
          {providerDisabled && method !== 'google' && (
            <button
              type="button"
              onClick={() => switchMethod('google')}
              className="mt-2 font-semibold text-[#2F4A3A] underline decoration-[#2F4A3A]/50 underline-offset-2 hover:decoration-[#2F4A3A]"
            >
              Switch to Google sign-in →
            </button>
          )}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-[#C7D9CB] bg-[#EEF4EE] px-3.5 py-2.5 text-xs leading-relaxed text-[#234B32]"
        >
          <p className="break-words">{typeof notice === 'string' ? notice : String(notice)}</p>
        </div>
      )}

      {/* Email & Password Form */}
      {method === 'email' && (
        <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#DDD3C4] pb-2.5">
            <span className="text-xs font-medium text-[#65594E]">
              {emailMode === 'signin' ? 'Returning member' : 'New to CampusRelay'}
            </span>
            <button
              type="button"
              onClick={() => switchEmailMode(emailMode === 'signin' ? 'signup' : 'signin')}
              className="text-xs font-semibold text-[#2F4A3A] underline decoration-[#2F4A3A]/40 underline-offset-4 hover:decoration-[#2F4A3A]"
            >
              {emailMode === 'signin' ? 'Create account' : 'Have an account? Sign in'}
            </button>
          </div>

          {emailMode === 'signup' && (
            <>
              <div>
                <label htmlFor="auth-fullname" className="text-xs font-semibold text-[#2B241E]">
                  Name <span className="text-[#8E352E]">*</span>
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  required
                  disabled={otpSent}
                  maxLength={BLUEPRINT_LIMITS.maxDisplayName}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aarav Mehta"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-department" className="text-xs font-semibold text-[#2B241E]">
                    Department <span className="text-[#8E352E]">*</span>
                  </label>
                  <input
                    id="auth-department"
                    type="text"
                    required
                    disabled={otpSent}
                    maxLength={80}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="auth-year" className="text-xs font-semibold text-[#2B241E]">
                    Year <span className="text-[#8E352E]">*</span>
                  </label>
                  <select
                    id="auth-year"
                    required
                    disabled={otpSent}
                    value={campusYear}
                    onChange={(e) => setCampusYear(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-2.5 text-base text-[#2B241E] disabled:opacity-70 sm:text-sm"
                  >
                    <option value="">Select year</option>
                    {YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="auth-college" className="text-xs font-semibold text-[#2B241E]">
                  College name <span className="text-[#8E352E]">*</span>
                </label>
                <input
                  id="auth-college"
                  type="text"
                  required
                  disabled={otpSent}
                  maxLength={BLUEPRINT_LIMITS.maxCollegeName}
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="e.g. National Institute of Technology"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
                />
              </div>
            </>
          )}

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="auth-email" className="text-xs font-semibold text-[#2B241E]">
                Email address <span className="text-[#8E352E]">*</span>
              </label>
              {REQUIRE_EMAIL_OTP && emailMode === 'signup' && otpSent && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    resetOtpStep();
                    setError('');
                    setNotice('');
                  }}
                  className="text-[11px] font-semibold text-[#2F4A3A] hover:underline"
                >
                  Edit details
                </button>
              )}
            </div>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              disabled={emailMode === 'signup' && otpSent}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@college.edu"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="auth-password" className="text-xs font-semibold text-[#2B241E]">
                Password <span className="text-[#8E352E]">*</span>
              </label>
              {emailMode === 'signin' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleForgotPassword()}
                  className="text-[11px] font-medium text-[#2F4A3A] hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative mt-1.5">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                disabled={emailMode === 'signup' && otpSent}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={emailMode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                className="min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] py-2.5 pl-3.5 pr-11 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#86786A] hover:text-[#2B241E]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* OTP Verification Box revealed after clicking Send OTP */}
          {REQUIRE_EMAIL_OTP && emailMode === 'signup' && otpSent && (
            <div className="rounded-xl border border-[#C7D9CB] bg-[#EEF4EE]/65 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-email-otp" className="text-xs font-semibold text-[#234B32]">
                  Enter 6-digit email OTP <span className="text-[#8E352E]">*</span>
                </label>
                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  onClick={() => void requestEmailOtp()}
                  className="text-[11px] font-semibold text-[#2F4A3A] hover:underline disabled:text-[#86786A] disabled:no-underline"
                >
                  <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}</span>
                </button>
              </div>
              <input
                id="auth-email-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Paste 6-digit OTP"
                className="mt-2 min-h-[46px] w-full rounded-xl border border-[#B8CEBD] bg-[#FCF9F4] px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-[#2B241E] placeholder:text-sm placeholder:tracking-normal placeholder:text-[#9A8E80]"
              />
              <p className="mt-1.5 text-[11px] text-[#4E6954]">
                Copy the 6-digit OTP from your email, paste it above, and click Verify to create your account.
              </p>
            </div>
          )}

          <RippleButton
            type="submit"
            disabled={busy}
            className="btn-kinetic mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#2F4A3A] px-5 py-3 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:opacity-60"
          >
            {busy ? (
              <span key="loading" className="inline-flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
              </span>
            ) : (
              <span key="label" className="inline-flex items-center justify-center gap-2">
                <span>
                  {emailMode === 'signin'
                    ? 'Sign in with Email'
                    : REQUIRE_EMAIL_OTP
                      ? otpSent
                        ? 'Verify & Create Account'
                        : 'Send OTP'
                      : 'Create Account'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </span>
            )}
          </RippleButton>
        </form>
      )}

      {/* Google Sign-In Panel */}
      {method === 'google' && (
        <div className="mt-5">
          <p className="text-sm leading-relaxed text-[#65594E]">
            Sign in with one tap using your Google account to sync your listings, wishlist, orders, and chats across devices.
          </p>
          <RippleButton
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSubmit()}
            className="btn-kinetic mt-5 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#C7B9A5] bg-[#FCF9F4] px-5 py-3 text-sm font-semibold text-[#2B241E] hover:border-[#2F4A3A] disabled:opacity-60"
          >
            {busy ? (
              <span key="google-loading" className="inline-flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin text-[#2F4A3A]" />
              </span>
            ) : (
              <span key="google-label" className="inline-flex items-center justify-center gap-2.5">
                <GoogleGlyph />
                <span>Continue with Google</span>
                <ArrowRight className="h-4 w-4 text-[#65594E]" />
              </span>
            )}
          </RippleButton>
        </div>
      )}

      <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#86786A]">
        <Lock className="h-3 w-3 shrink-0" />
        <span>Your email and phone number are never shown publicly.</span>
      </p>
    </div>
  );

  if (compact) {
    return authCard;
  }

  return (
    <section className="animate-view-switch mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] p-6 shadow-[0_14px_32px_-20px_rgba(43,36,30,0.16)] sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Member Access
            </p>
            <h1 className="mt-2.5 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-4xl [text-wrap:balance]">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#65594E] sm:mt-4 sm:text-[15px]">
              {subtitle}
            </p>

            <ul className="mt-6 space-y-3.5 text-sm text-[#65594E] sm:mt-8">
              <li className="flex items-start gap-3">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>Instant alerts the moment someone orders your item.</span>
              </li>
              <li className="flex items-start gap-3">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>Settle prices and meetup spots in chat — numbers stay private.</span>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>One calm place for purchases, listings, and saved finds.</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-6">{authCard}</div>
        </div>
      </div>
    </section>
  );
}
