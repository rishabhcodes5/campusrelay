import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, parseFirestoreUserMessage } from './firebase';
import { BLUEPRINT_LIMITS } from '../types/marketplace';
import type { UserProfile } from '../types/marketplace';

export type AuthProviderKind = 'email' | 'google' | 'phone';

export function formatAuthErrorMessage(error: unknown, provider?: AuthProviderKind): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was canceled. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in pop-up. Please allow pop-ups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This site domain is not yet authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      if (provider === 'email') {
        return 'Email/Password sign-in is currently turned off for this app. Turn it on in Firebase Console → Authentication → Sign-in method, or sign in with Google for now.';
      }
      if (provider === 'phone') {
        return 'Phone number sign-in is currently turned off for this app. Turn it on in Firebase Console → Authentication → Sign-in method, or sign in with Google for now.';
      }
      if (provider === 'google') {
        return 'Google sign-in is currently turned off for this app. Turn it on in Firebase Console → Authentication → Sign-in method.';
      }
      return 'This sign-in method is currently turned off for this app. Turn it on in Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Switch to Sign in instead.';
    case 'auth/weak-password':
      return 'Please choose a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid phone number including country code (for example, +91 9876543210).';
    case 'auth/missing-phone-number':
      return 'Please enter your phone number to receive a verification code.';
    case 'auth/invalid-verification-code':
      return 'That verification code is incorrect. Please check the SMS and try again.';
    case 'auth/code-expired':
      return 'That verification code expired. Please request a new code.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a minute and try again.';
    case 'auth/billing-not-enabled':
      return 'SMS sign-in requires billing enabled on the Firebase project (or configured test phone numbers in Firebase Console).';
    case 'auth/captcha-check-failed':
      return 'Verification check failed. Please refresh the page and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/network-request-failed':
      return 'Network error while contacting sign-in servers. Check your connection and try again.';
    default: {
      if (code) {
        return `Sign-in failed (${code.replace('auth/', '')}). Please try again.`;
      }
      return 'Unable to sign in right now. Please try again.';
    }
  }
}

export interface ProfileSyncResult {
  profile: UserProfile | null;
  error?: string;
}

export const YEAR_OPTIONS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
  'Postgraduate',
  'PhD / Other',
] as const;

export function isProfileComplete(profile: UserProfile | null): boolean {
  return Boolean(
    profile &&
      profile.displayName?.trim() &&
      profile.major?.trim() &&
      profile.campusYear?.trim() &&
      profile.collegeName?.trim()
  );
}

export function isGoogleAuthUser(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((info) => info.providerId === 'google.com');
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<ProfileSyncResult> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return { profile: null };
    }
    return { profile: snap.data() as UserProfile };
  } catch (err) {
    console.error('Profile fetch error:', err);
    return {
      profile: null,
      error: parseFirestoreUserMessage(err),
    };
  }
}

export function buildDefaultDisplayName(user: User, preferredName?: string): string {
  const fromPreferred = (preferredName || '').trim();
  if (fromPreferred) return fromPreferred.slice(0, BLUEPRINT_LIMITS.maxDisplayName);

  const fromAuth = (user.displayName || '').trim();
  if (fromAuth) return fromAuth.slice(0, BLUEPRINT_LIMITS.maxDisplayName);

  const emailLocal = (user.email || '').split('@')[0]?.trim();
  if (emailLocal) return emailLocal.slice(0, BLUEPRINT_LIMITS.maxDisplayName);

  if (user.phoneNumber) {
    const tail = user.phoneNumber.replace(/\D/g, '').slice(-4);
    if (tail) return `Student ${tail}`;
  }

  return 'Student';
}

export async function syncUserProfileToFirestore(
  user: User,
  options?: {
    preferredName?: string;
    preferredPhone?: string;
    major?: string;
    campusYear?: string;
    collegeName?: string;
    updateIfExists?: boolean;
  }
): Promise<ProfileSyncResult> {
  const userRef = doc(db, 'users', user.uid);
  const cleanMajor = (options?.major || '').trim().slice(0, 80);
  const cleanYear = (options?.campusYear || '').trim().slice(0, 32);
  const cleanCollege = (options?.collegeName || '').trim().slice(0, BLUEPRINT_LIMITS.maxCollegeName);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (options?.updateIfExists) {
        const nextName = buildDefaultDisplayName(user, options.preferredName || existing.displayName);
        const updates: Partial<UserProfile> & { updatedAt: unknown } = {
          displayName: nextName,
          major: cleanMajor || existing.major || '',
          campusYear: cleanYear || existing.campusYear || '',
          collegeName: cleanCollege || existing.collegeName || '',
          updatedAt: serverTimestamp(),
        };
        await updateDoc(userRef, updates);
        return {
          profile: {
            ...existing,
            displayName: nextName,
            major: updates.major || '',
            campusYear: updates.campusYear || '',
            collegeName: updates.collegeName || '',
          },
        };
      }
      return { profile: existing };
    }

    const payload: UserProfile = {
      uid: user.uid,
      displayName: buildDefaultDisplayName(user, options?.preferredName),
      campusEmail: (user.email || '').slice(0, 160),
      major: cleanMajor,
      campusYear: cleanYear,
      collegeName: cleanCollege,
      phone: (options?.preferredPhone || user.phoneNumber || '').slice(0, BLUEPRINT_LIMITS.maxPhone),
      dormAddress: '',
    };

    await setDoc(userRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { profile: payload };
  } catch (err) {
    console.error('Profile sync error:', err);
    return {
      profile: null,
      error: parseFirestoreUserMessage(err),
    };
  }
}
