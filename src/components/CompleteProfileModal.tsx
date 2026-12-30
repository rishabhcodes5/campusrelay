import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { deleteUser, signOut, updateProfile } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { syncUserProfileToFirestore, YEAR_OPTIONS } from '../lib/authHelpers';
import { BLUEPRINT_LIMITS } from '../types/marketplace';
import type { UserProfile } from '../types/marketplace';
import { RippleButton } from './MotionPrimitives';

interface CompleteProfileModalProps {
  user: User;
  existingProfile: UserProfile | null;
  onComplete: (savedProfile: UserProfile) => void;
  onCancel: () => void;
}

export function CompleteProfileModal({
  user,
  existingProfile,
  onComplete,
  onCancel,
}: CompleteProfileModalProps) {
  const [fullName, setFullName] = useState(
    () => (existingProfile?.displayName || user.displayName || '').slice(0, BLUEPRINT_LIMITS.maxDisplayName)
  );
  const [department, setDepartment] = useState(() => (existingProfile?.major || '').slice(0, 80));
  const [campusYear, setCampusYear] = useState(() => (existingProfile?.campusYear || '').slice(0, 32));
  const [collegeName, setCollegeName] = useState(
    () => (existingProfile?.collegeName || '').slice(0, BLUEPRINT_LIMITS.maxCollegeName)
  );

  const [busy, setBusy] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFullName(
      (existingProfile?.displayName || user.displayName || '').slice(0, BLUEPRINT_LIMITS.maxDisplayName)
    );
    setDepartment((existingProfile?.major || '').slice(0, 80));
    setCampusYear((existingProfile?.campusYear || '').slice(0, 32));
    setCollegeName((existingProfile?.collegeName || '').slice(0, BLUEPRINT_LIMITS.maxCollegeName));
    setError('');
  }, [user.uid, user.displayName, existingProfile]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim().slice(0, BLUEPRINT_LIMITS.maxDisplayName);
    const cleanDept = department.trim().slice(0, 80);
    const cleanYear = campusYear.trim().slice(0, 32);
    const cleanCollege = collegeName.trim().slice(0, BLUEPRINT_LIMITS.maxCollegeName);

    if (!cleanName) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanDept) {
      setError('Please enter your department or branch.');
      return;
    }
    if (!cleanYear) {
      setError('Please select your year.');
      return;
    }
    if (!cleanCollege) {
      setError('Please enter your college name.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (cleanName && user.displayName !== cleanName) {
        try {
          await updateProfile(user, { displayName: cleanName });
        } catch {
          // Display name is still stored in Firestore below
        }
      }

      const result = await syncUserProfileToFirestore(user, {
        preferredName: cleanName,
        major: cleanDept,
        campusYear: cleanYear,
        collegeName: cleanCollege,
        updateIfExists: true,
      });

      if (result.error || !result.profile) {
        setError(result.error || 'Could not save your details right now. Please try again.');
        return;
      }

      onComplete(result.profile);
    } catch {
      setError('Could not save your details right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelAndSignOut = async () => {
    setCanceling(true);
    setError('');
    try {
      const isFreshUnprofiledAccount =
        !existingProfile &&
        Boolean(user.metadata.creationTime) &&
        user.metadata.creationTime === user.metadata.lastSignInTime;

      if (isFreshUnprofiledAccount) {
        try {
          await deleteUser(user);
        } catch {
          // If recent-login check blocks deletion, still sign out cleanly below
        }
      }

      try {
        await signOut(auth);
      } catch {
        // User may already have been deleted above
      }
      onCancel();
    } finally {
      setCanceling(false);
    }
  };

  const verifiedEmail = user.email || existingProfile?.campusEmail || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-profile-title"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#2B241E]/55 p-4 backdrop-blur-[4px]"
    >
      <div className="my-auto w-full max-w-lg rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] p-6 shadow-[0_24px_56px_-20px_rgba(43,36,30,0.35)] sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-[#2F4A3A] uppercase">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Google Account Verified</span>
        </div>

        <h2
          id="complete-profile-title"
          className="mt-2 font-display text-2xl font-medium tracking-tight text-[#2B241E]"
        >
          Complete your account
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#65594E]">
          Add your campus details below to finish creating your CampusRelay account.
        </p>

        {verifiedEmail && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#C7D9CB] bg-[#EEF4EE]/75 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.06em] text-[#4E6954] uppercase">
                Verified Email
              </p>
              <p className="truncate text-sm font-medium text-[#234B32]">{verifiedEmail}</p>
            </div>
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#4E6954]" aria-hidden="true" />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#E3B8B2] bg-[#FDF2F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#8E352E]"
          >
            <p className="break-words">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="google-onboard-name" className="text-xs font-semibold text-[#2B241E]">
              Name <span className="text-[#8E352E]">*</span>
            </label>
            <input
              id="google-onboard-name"
              type="text"
              autoComplete="name"
              required
              disabled={busy || canceling}
              maxLength={BLUEPRINT_LIMITS.maxDisplayName}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/60 px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="google-onboard-dept" className="text-xs font-semibold text-[#2B241E]">
                Department <span className="text-[#8E352E]">*</span>
              </label>
              <input
                id="google-onboard-dept"
                type="text"
                required
                disabled={busy || canceling}
                maxLength={80}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Computer Science"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/60 px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="google-onboard-year" className="text-xs font-semibold text-[#2B241E]">
                Year <span className="text-[#8E352E]">*</span>
              </label>
              <select
                id="google-onboard-year"
                required
                disabled={busy || canceling}
                value={campusYear}
                onChange={(e) => setCampusYear(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/60 px-3 py-2.5 text-base text-[#2B241E] disabled:opacity-70 sm:text-sm"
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
            <label htmlFor="google-onboard-college" className="text-xs font-semibold text-[#2B241E]">
              College name <span className="text-[#8E352E]">*</span>
            </label>
            <input
              id="google-onboard-college"
              type="text"
              required
              disabled={busy || canceling}
              maxLength={BLUEPRINT_LIMITS.maxCollegeName}
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="e.g. National Institute of Technology"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DDD3C4] bg-[#F4EFE6]/60 px-3.5 py-2.5 text-base text-[#2B241E] placeholder:text-[#9A8E80] disabled:opacity-70 sm:text-sm"
            />
          </div>

          <RippleButton
            type="submit"
            disabled={busy || canceling}
            className="btn-kinetic mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#2F4A3A] px-5 py-3 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:opacity-60"
          >
            {busy ? (
              <span key="submitting" className="inline-flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
              </span>
            ) : (
              <span key="create" className="inline-flex items-center justify-center gap-2">
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            )}
          </RippleButton>

          <button
            type="button"
            disabled={busy || canceling}
            onClick={() => void handleCancelAndSignOut()}
            className="min-h-[42px] w-full rounded-xl border border-[#DDD3C4] bg-transparent px-4 py-2 text-xs font-semibold text-[#65594E] transition-colors hover:border-[#2B241E]/40 hover:text-[#2B241E] disabled:opacity-60"
          >
            <span>{canceling ? 'Canceling...' : 'Cancel & sign out'}</span>
          </button>
        </form>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#86786A]">
          <Lock className="h-3 w-3 shrink-0" />
          <span>Your email and phone number are never shown publicly.</span>
        </p>
      </div>
    </div>
  );
}
