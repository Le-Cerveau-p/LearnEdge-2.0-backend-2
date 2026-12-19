const HASH_ROUNDS = 29000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/=+$/g, "");
}

function base64ToBytes(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function buildDisplayName(email: string, fallback?: string | null): string {
  if (fallback && fallback.trim()) {
    return fallback.trim();
  }

  const localPart = email.split("@", 1)[0].replace(/[._]+/g, " ").trim();
  return localPart ? localPart.replace(/\b\w/g, (letter) => letter.toUpperCase()) : email;
}

export function normalizeAnswer(answer: string): string {
  return answer.trim().toUpperCase();
}

export function shuffleInPlace<T>(items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltBuffer = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations: HASH_ROUNDS,
    },
    key,
    256,
  );

  return [
    "pbkdf2-sha256",
    String(HASH_ROUNDS),
    bytesToBase64(salt),
    bytesToBase64(new Uint8Array(derivedBits)),
  ].join("$");
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  if (parts.length !== 4 || !["pbkdf2-sha256", "pbkdf2_sha256"].includes(parts[0])) {
    return false;
  }

  const rounds = Number(parts[1]);
  const salt = base64ToBytes(parts[2]);
  const expected = parts[3];

  if (!Number.isFinite(rounds) || rounds <= 0) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const saltBuffer = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations: rounds,
    },
    key,
    256,
  );

  return bytesToBase64(new Uint8Array(derivedBits)) === expected;
}
