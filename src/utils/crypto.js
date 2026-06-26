// src/utils/crypto.js
// Secure hashing utilities using the Web Crypto API.
// Client-side apps cannot hide secrets completely, but we avoid storing
// plaintext passwords and keep credentials out of source code.

const APP_PEPPER = "ycm-celebration-hub-pepper-v1";

/**
 * Hash a password using SHA-256 with an application-specific pepper.
 * Returns a hex string suitable for storage.
 */
export async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + APP_PEPPER);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Generate a cryptographically random password for initial setup.
 */
export function generateRandomPassword(length = 10) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#%";
  const randomValues = new Uint32Array(length);
  crypto.getRandomValues(randomValues);
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[randomValues[i] % chars.length];
  }
  return result;
}

/**
 * Securely compare two strings to prevent timing attacks.
 */
export function secureCompare(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
