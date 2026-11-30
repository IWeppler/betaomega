import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Passwords of the accounts that register with email (docs/ROADMAP.md, C1). Only a scrypt hash is stored, with its own random salt and its
// parameters, so they can be raised later without breaking the stored ones: `scrypt$N$r$p$<salt>$<hash>`, base64url.

const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const MAX_MEMORY = 64 * 1024 * 1024;

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 200;

/** What a new password must meet, as a message for the person, or null when it is fine. */
export function passwordProblem(password: string) {
  if (password.length < MIN_PASSWORD) return `La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > MAX_PASSWORD) return `La contraseña puede tener hasta ${MAX_PASSWORD} caracteres.`;
  return null;
}

const derive = (password: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N: n, r, p, maxmem: MAX_MEMORY }, (error, key) => (error ? reject(error) : resolve(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** Whether `password` matches the stored hash. A malformed hash never matches. */
export async function verifyPassword(password: string, stored: string) {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt" || !/^[\w-]+$/.test(parts[4]) || !/^[\w-]+$/.test(parts[5])) return false;
  const [n, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  // Parameters out of range would make a stored row a way to burn the server's memory or time.
  if (!Number.isInteger(n) || n < 1024 || n > 1_048_576 || (n & (n - 1)) !== 0 || !(r >= 1 && r <= 32) || !(p >= 1 && p <= 16)) return false;
  const expected = Buffer.from(parts[5], "base64url");
  if (expected.length !== KEY_LENGTH) return false;
  const key = await derive(password, Buffer.from(parts[4], "base64url"), n, r, p);
  return timingSafeEqual(key, expected);
}
