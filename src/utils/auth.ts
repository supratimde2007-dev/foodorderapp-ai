import { evaluateEmail, formatNameFromEmail, safeGet, safeSet } from './storage';
import type { Role, UserSession } from '../types';

const ACCOUNTS_KEY = 'campus_bite_auth_accounts';
const ATTEMPTS_KEY = 'campus_bite_auth_attempts';

const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export interface StoredAccount {
  email: string; // normalized lowercase
  name: string;
  role: Role;
  verified: boolean;
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

interface FailedAttemptState {
  count: number;
  lockedUntil: number; // epoch ms
}

export interface PasswordRuleCheck {
  minLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Good' | 'Strong';
  valid: boolean;
}

export type AuthResult =
  | { ok: true; session: UserSession }
  | { ok: false; error: string; lockedSeconds?: number };

function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(password: string, saltHex: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser context.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_BITS
  );
  return bytesToHex(new Uint8Array(bits));
}

function loadAccounts(): Record<string, StoredAccount> {
  const saved = safeGet<Record<string, StoredAccount>>(ACCOUNTS_KEY, {});
  return saved && typeof saved === 'object' ? saved : {};
}

function saveAccounts(accounts: Record<string, StoredAccount>): void {
  safeSet(ACCOUNTS_KEY, accounts);
}

function loadAttempts(): Record<string, FailedAttemptState> {
  const saved = safeGet<Record<string, FailedAttemptState>>(ATTEMPTS_KEY, {});
  return saved && typeof saved === 'object' ? saved : {};
}

function saveAttempts(attempts: Record<string, FailedAttemptState>): void {
  safeSet(ATTEMPTS_KEY, attempts);
}

export function hasRegisteredAccounts(): boolean {
  return Object.keys(loadAccounts()).length > 0;
}

export function getLockoutRemainingSeconds(email: string): number {
  const key = normalizeEmail(email);
  if (!key) return 0;
  const attempts = loadAttempts();
  const entry = attempts[key];
  if (!entry || entry.lockedUntil <= Date.now()) return 0;
  return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
}

export function evaluatePasswordStrength(password: string): PasswordRuleCheck {
  const minLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecialOrLong = /[^A-Za-z0-9]/.test(password) || password.length >= 12;

  let score = 0;
  if (minLength) score += 1;
  if (hasLetter) score += 1;
  if (hasNumber) score += 1;
  if (hasSpecialOrLong && minLength) score += 1;

  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const label: PasswordRuleCheck['label'] =
    clamped >= 4 ? 'Strong' : clamped === 3 ? 'Good' : clamped === 2 ? 'Weak' : 'Too weak';

  return {
    minLength,
    hasLetter,
    hasNumber,
    score: clamped,
    label,
    valid: minLength && hasLetter && hasNumber,
  };
}

export async function registerAccount(params: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  selectedRole: Role;
}): Promise<AuthResult> {
  const emailKey = normalizeEmail(params.email);
  const evalResult = evaluateEmail(emailKey, params.selectedRole);

  if (!evalResult.valid) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const strength = evaluatePasswordStrength(params.password);
  if (!strength.valid) {
    return {
      ok: false,
      error: 'Password must be at least 8 characters and include both a letter and a number.',
    };
  }

  if (params.password !== params.confirmPassword) {
    return { ok: false, error: 'Passwords do not match. Please re-enter the same password.' };
  }

  const accounts = loadAccounts();
  if (accounts[emailKey]) {
    return {
      ok: false,
      error: 'An account with this email already exists. Please sign in instead.',
    };
  }

  try {
    const saltBytes = new Uint8Array(SALT_BYTES);
    globalThis.crypto.getRandomValues(saltBytes);
    const saltHex = bytesToHex(saltBytes);
    const hashHex = await derivePasswordHash(params.password, saltHex);

    const displayName = params.name.trim() || formatNameFromEmail(emailKey);
    const newAccount: StoredAccount = {
      email: emailKey,
      name: displayName,
      role: evalResult.effectiveRole,
      verified: evalResult.verified,
      saltHex,
      hashHex,
      createdAt: new Date().toISOString(),
    };

    accounts[emailKey] = newAccount;
    saveAccounts(accounts);

    return {
      ok: true,
      session: {
        role: newAccount.role,
        name: newAccount.name,
        email: newAccount.email,
        verified: newAccount.verified,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Could not securely create account. Please try again.',
    };
  }
}

export async function verifyAndSignIn(params: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const emailKey = normalizeEmail(params.email);
  const evalResult = evaluateEmail(emailKey, 'student');

  if (!evalResult.valid) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (!params.password) {
    return { ok: false, error: 'Please enter your password.' };
  }

  // Enforce lockout cooldown after repeated failed attempts
  const remainingLock = getLockoutRemainingSeconds(emailKey);
  if (remainingLock > 0) {
    return {
      ok: false,
      error: `Too many failed attempts. Please wait ${remainingLock}s before trying again.`,
      lockedSeconds: remainingLock,
    };
  }

  const accounts = loadAccounts();
  const account = accounts[emailKey];

  const recordFailure = (): AuthResult => {
    const attempts = loadAttempts();
    const prev = attempts[emailKey];
    const resetExpired = !prev || (prev.lockedUntil > 0 && prev.lockedUntil <= Date.now());
    const nextCount = resetExpired ? 1 : prev.count + 1;

    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      attempts[emailKey] = {
        count: nextCount,
        lockedUntil: Date.now() + LOCKOUT_MS,
      };
      saveAttempts(attempts);
      const secs = Math.ceil(LOCKOUT_MS / 1000);
      return {
        ok: false,
        error: `Too many failed attempts. Account sign-in is locked for ${secs}s.`,
        lockedSeconds: secs,
      };
    }

    attempts[emailKey] = { count: nextCount, lockedUntil: 0 };
    saveAttempts(attempts);
    const left = MAX_FAILED_ATTEMPTS - nextCount;
    return {
      ok: false,
      error: `Incorrect email or password. (${left} ${left === 1 ? 'attempt' : 'attempts'} remaining before temporary lock.)`,
    };
  };

  if (!account) {
    // Run a dummy derivation to avoid instant timing difference on missing email
    try {
      await derivePasswordHash(params.password, '00'.repeat(SALT_BYTES));
    } catch {
      // Ignore dummy failure
    }
    return recordFailure();
  }

  try {
    const computedHash = await derivePasswordHash(params.password, account.saltHex);
    if (!timingSafeEqualHex(computedHash, account.hashHex)) {
      return recordFailure();
    }

    // Clear failed attempts on valid sign-in
    const attempts = loadAttempts();
    if (attempts[emailKey]) {
      delete attempts[emailKey];
      saveAttempts(attempts);
    }

    return {
      ok: true,
      session: {
        role: account.role,
        name: account.name,
        email: account.email,
        verified: account.verified,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify credentials right now.',
    };
  }
}
