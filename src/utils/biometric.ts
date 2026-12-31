import { safeGet, safeRemove, safeSet } from './storage';
import type { Role, UserSession } from '../types';

const BIOMETRIC_CRED_KEY = 'campus_bite_biometric_cred';

export interface StoredBiometricCredential {
  credentialIdB64: string;
  email: string;
  name: string;
  role: Role;
  verified: boolean;
  enabledAt: string;
}

export interface BiometricSupportStatus {
  supported: boolean;
  reason?: string;
}

export type BiometricResult =
  | { ok: true; session: UserSession; credential: StoredBiometricCredential }
  | { ok: false; error: string };

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function randomChallenge(size = 32): ArrayBuffer {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes.buffer as ArrayBuffer;
}

async function emailToUserIdBuffer(email: string): Promise<ArrayBuffer> {
  const normalized = (email || 'campus-bite-user').trim().toLowerCase();
  const encoded = new TextEncoder().encode(normalized);
  if (globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle.digest('SHA-256', encoded);
  }
  return encoded.slice(0, 32).buffer as ArrayBuffer;
}

function friendlyWebAuthnError(err: unknown, mode: 'enroll' | 'verify'): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (name === 'NotAllowedError') {
    if (msg.toLowerCase().includes('publickey-credentials') || msg.toLowerCase().includes('feature')) {
      return 'Biometric prompt is blocked inside this preview frame. Open Campus Bite in a new browser tab to use Face ID, Touch ID, or Fingerprint.';
    }
    return mode === 'enroll'
      ? 'Biometric setup was cancelled or timed out. Please try again and approve the device prompt.'
      : 'Biometric verification was cancelled or did not match. Please try again or sign in with your password.';
  }
  if (name === 'SecurityError') {
    return 'Biometric authentication requires a secure HTTPS page opened directly in your browser (not an embedded frame).';
  }
  if (name === 'NotSupportedError') {
    return 'This device or browser does not support built-in biometric login.';
  }
  if (name === 'InvalidStateError') {
    return 'A biometric passkey is already registered for this account on this device.';
  }
  return mode === 'enroll'
    ? 'Could not enable biometric login on this device. Please ensure screen lock or biometrics are turned on.'
    : 'Biometric sign-in failed. Please use your password or Google Sign-In.';
}

export function getStoredBiometricCredential(): StoredBiometricCredential | null {
  const saved = safeGet<Partial<StoredBiometricCredential> | null>(BIOMETRIC_CRED_KEY, null);
  if (
    !saved ||
    typeof saved !== 'object' ||
    typeof saved.credentialIdB64 !== 'string' ||
    !saved.credentialIdB64 ||
    typeof saved.email !== 'string' ||
    !saved.email
  ) {
    return null;
  }
  const role: Role = saved.role === 'faculty' || saved.role === 'others' ? saved.role : 'student';
  return {
    credentialIdB64: saved.credentialIdB64,
    email: saved.email,
    name: typeof saved.name === 'string' && saved.name ? saved.name : saved.email.split('@')[0],
    role,
    verified: Boolean(saved.verified),
    enabledAt: typeof saved.enabledAt === 'string' ? saved.enabledAt : new Date().toISOString(),
  };
}

export function isBiometricEnabled(): boolean {
  return getStoredBiometricCredential() !== null;
}

export function disableBiometricLogin(): void {
  safeRemove(BIOMETRIC_CRED_KEY);
}

export async function checkBiometricSupport(): Promise<BiometricSupportStatus> {
  if (typeof window === 'undefined' || !window.isSecureContext) {
    return {
      supported: false,
      reason: 'Biometric login requires a secure (HTTPS) connection.',
    };
  }
  if (!window.PublicKeyCredential || !navigator.credentials?.create || !navigator.credentials?.get) {
    return {
      supported: false,
      reason: 'This browser does not support built-in biometric authentication (WebAuthn).',
    };
  }
  try {
    const available = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: 'No built-in fingerprint, Face ID, or device lock authenticator was detected on this device.',
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: 'Unable to check biometric support on this browser.',
    };
  }
}

export async function enableBiometricLogin(session: UserSession): Promise<BiometricResult> {
  const email = (session.email || '').trim().toLowerCase();
  if (!email) {
    return {
      ok: false,
      error: 'Please sign in with an email account before enabling biometric login.',
    };
  }

  const support = await checkBiometricSupport();
  if (!support.supported) {
    return {
      ok: false,
      error: support.reason || 'Biometric login is not supported on this device.',
    };
  }

  try {
    const userId = await emailToUserIdBuffer(email);
    const created = (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(32),
        rp: { name: 'Campus Bite' },
        user: {
          id: userId,
          name: email,
          displayName: session.name || email,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!created || !created.rawId) {
      return { ok: false, error: 'Biometric setup did not complete. Please try again.' };
    }

    const credentialIdB64 = bytesToBase64Url(new Uint8Array(created.rawId));
    const stored: StoredBiometricCredential = {
      credentialIdB64,
      email,
      name: session.name || email.split('@')[0],
      role: session.role,
      verified: session.verified,
      enabledAt: new Date().toISOString(),
    };
    safeSet(BIOMETRIC_CRED_KEY, stored);

    return {
      ok: true,
      credential: stored,
      session: {
        role: stored.role,
        name: stored.name,
        email: stored.email,
        verified: stored.verified,
      },
    };
  } catch (err) {
    return { ok: false, error: friendlyWebAuthnError(err, 'enroll') };
  }
}

export async function verifyBiometricLogin(): Promise<BiometricResult> {
  const stored = getStoredBiometricCredential();
  if (!stored) {
    return {
      ok: false,
      error: 'Biometric login is not enabled on this device yet. Sign in first and turn it on in Settings.',
    };
  }

  const support = await checkBiometricSupport();
  if (!support.supported) {
    return {
      ok: false,
      error: support.reason || 'Biometric login is unavailable on this browser.',
    };
  }

  try {
    const rawCredId = base64UrlToBytes(stored.credentialIdB64);
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomChallenge(32),
        allowCredentials: [
          {
            id: rawCredId.buffer as ArrayBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion || !assertion.rawId) {
      return { ok: false, error: 'Biometric verification did not return a valid response.' };
    }

    const returnedId = bytesToBase64Url(new Uint8Array(assertion.rawId));
    if (returnedId !== stored.credentialIdB64) {
      return { ok: false, error: 'Biometric credential did not match this device.' };
    }

    return {
      ok: true,
      credential: stored,
      session: {
        role: stored.role,
        name: stored.name,
        email: stored.email,
        verified: stored.verified,
      },
    };
  } catch (err) {
    return { ok: false, error: friendlyWebAuthnError(err, 'verify') };
  }
}
