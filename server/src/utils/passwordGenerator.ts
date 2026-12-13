import crypto from 'crypto';

// Excluded visually ambiguous characters (0, O, 1, l, I) for easier manual entry from email
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '@#$%&*!';
const ALL_CHARS = UPPER + LOWER + DIGITS + SYMBOLS;

function pickRandomChar(pool: string): string {
  return pool[crypto.randomInt(0, pool.length)];
}

/**
 * Generate a cryptographically secure, readable initial temporary password.
 * Guarantees at least one uppercase letter, lowercase letter, digit, and symbol.
 */
export function generateInitialPassword(length = 10): string {
  const safeLength = Math.max(8, Math.min(32, Math.floor(length)));

  const chars: string[] = [
    pickRandomChar(UPPER),
    pickRandomChar(LOWER),
    pickRandomChar(DIGITS),
    pickRandomChar(SYMBOLS),
  ];

  while (chars.length < safeLength) {
    chars.push(pickRandomChar(ALL_CHARS));
  }

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
