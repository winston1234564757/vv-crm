import type { UserRole } from "@/lib/roles";

export interface SavedPcProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  cipher: string;
  iv: string;
  lastLoginAt: number;
}

const PROFILES_STORAGE_KEY = "vv_pc_saved_profiles_v1";
const DEVICE_KEY_STORAGE_KEY = "vv_pc_device_key_v1";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getOrCreateDeviceKey(): Promise<CryptoKey | null> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return null;
  }

  let rawKeyBase64 = localStorage.getItem(DEVICE_KEY_STORAGE_KEY);
  if (!rawKeyBase64) {
    const rawBytes = window.crypto.getRandomValues(new Uint8Array(32));
    rawKeyBase64 = toBase64(rawBytes);
    localStorage.setItem(DEVICE_KEY_STORAGE_KEY, rawKeyBase64);
  }

  const keyBytes = fromBase64(rawKeyBase64);
  return window.crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptPassword(password: string): Promise<{ cipher: string; iv: string }> {
  const key = await getOrCreateDeviceKey();
  const encoded = new TextEncoder().encode(password);

  if (!key) {
    // Graceful fallback для не-HTTPS оточення (напр. LAN IP без TLS)
    return {
      cipher: toBase64(encoded),
      iv: "plain",
    };
  }

  const ivBuffer = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuffer);
  window.crypto.getRandomValues(iv);
  const encrypted = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );

  return {
    cipher: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
  };
}

export async function decryptPcProfilePassword(profile: SavedPcProfile): Promise<string> {
  if (profile.iv === "plain") {
    return new TextDecoder().decode(fromBase64(profile.cipher));
  }

  const key = await getOrCreateDeviceKey();
  if (!key) {
    throw new Error("Web Crypto API недоступний у цьому контексті");
  }

  const decrypted = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(profile.iv) },
    key,
    fromBase64(profile.cipher)
  );

  return new TextDecoder().decode(decrypted);
}

export function getSavedPcProfiles(): SavedPcProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPcProfile[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === "string" && typeof p.email === "string" && typeof p.cipher === "string")
      .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
  } catch {
    return [];
  }
}

export async function savePcProfile(input: {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  password: string;
}): Promise<SavedPcProfile[]> {
  const { cipher, iv } = await encryptPassword(input.password);
  const existing = getSavedPcProfiles().filter(
    (p) => p.id !== input.id && p.email.toLowerCase() !== input.email.toLowerCase()
  );

  const next: SavedPcProfile[] = [
    {
      id: input.id,
      email: input.email,
      fullName: input.fullName,
      role: input.role,
      cipher,
      iv,
      lastLoginAt: Date.now(),
    },
    ...existing,
  ];

  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function removeSavedPcProfile(id: string): SavedPcProfile[] {
  const next = getSavedPcProfiles().filter((p) => p.id !== id);
  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
  return next;
}
