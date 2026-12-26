const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function randomHex(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, length);
}

/**
 * Generates an RFC4122 v4 UUID using Web Crypto API (safe in both browser & Cloudflare Workers).
 */
export function createUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = randomHex(32).split('');
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Ensures an identifier is a valid PostgreSQL UUID.
 * Existing UUIDs pass through unchanged; legacy string IDs (e.g. "ch_170000")
 * are deterministically mapped to a valid RFC4122 v4-shaped UUID so local IndexedDB
 * records sync cleanly to Supabase without duplicate creation or UUID syntax errors.
 */
export function ensureUuid(id: string): string {
  if (UUID_REGEX.test(id)) return id;

  const h1 = fnv1a32(id, 0x811c9dc5).toString(16).padStart(8, '0');
  const h2 = fnv1a32(`s2:${id}`, 0x9e3779b1).toString(16).padStart(8, '0');
  const h3 = fnv1a32(`s3:${id}`, 0x85ebca6b).toString(16).padStart(8, '0');
  const h4 = fnv1a32(`s4:${id}`, 0xc2b2ae35).toString(16).padStart(8, '0');
  const hex = `${h1}${h2}${h3}${h4}`.split('');
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}
