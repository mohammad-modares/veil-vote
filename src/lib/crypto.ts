// Ballot cryptography — real primitives from the official TapeRelay client
// (@taperelay/client, X25519 sealed boxes). The same functions are used in
// both modes; only the TRANSPORT differs (TapeRelay vs local demo storage).
// See src/lib/taperelay.ts.
import {
  generateKeyPair,
  keyString,
  parseKeyString,
  sealBox,
  openBox,
} from '@taperelay/client';

export { keyString, parseKeyString };

/** A poll's tally keypair. The public key is published with the poll; the
 *  secret key stays with the poll creator (in their browser / their notes).
 *  Anyone can seal a ballot to the public key; only the secret-key holder
 *  can open ballots. */
export interface TallyKeyPair {
  secretKeyHex: string;
  publicKeyString: string; // "x25519:..." — published with the poll
}

export function generateTallyKeyPair(): TallyKeyPair {
  const { secretKey, publicKey } = generateKeyPair();
  return {
    secretKeyHex: bytesToHex(secretKey),
    publicKeyString: keyString(publicKey),
  };
}

/** Seal a ballot (plaintext JSON bytes) to the poll creator's public key.
 *  Returns the sealed bytes: ephemeral public key (32 bytes) + ciphertext.
 *  Only the holder of the matching secret key can open it. */
export function sealBallot(
  plaintext: Uint8Array,
  tallyPublicKeyString: string,
): Uint8Array {
  const recipient = parseKeyString(tallyPublicKeyString);
  if (!recipient) {
    throw new Error(
      'Invalid tally public key — expected the "x25519:..." string published with the poll.',
    );
  }
  return sealBox(plaintext, recipient);
}

/** Open a sealed ballot with the tally secret key. Returns null if the key
 *  is wrong or the ciphertext was tampered with. */
export function openBallot(
  sealed: Uint8Array,
  tallyPublicKeyString: string,
  secretKeyHex: string,
): Uint8Array | null {
  const publicKey = parseKeyString(tallyPublicKeyString);
  const secretKey = hexToBytes(secretKeyHex);
  if (!publicKey || !secretKey) return null;
  return openBox(sealed, publicKey, secretKey);
}

/** SHA-256 of bytes, as a lowercase hex string (used as the ballot manifest
 *  hash in demo mode, and to fingerprint sealed ballots anywhere). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().replace(/^0x/, '');
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function utf8Encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}
