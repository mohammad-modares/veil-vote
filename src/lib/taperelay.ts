// TapeRelay transport for sealed ballots.
//
// REAL integration — the official npm clients, installed from the registry:
//   @taperelay/client  (sealBox/openBox/keypair — see src/lib/crypto.ts)
//   @tapestore/client  (createTapeStore — upload/read by manifest hash)
//
// Two modes, and the UI always says which one is active:
//
//   LIVE (TapeRelay): VITE_TAPERELAY_KEY is set (a developer key, `trk1_…`,
//     from the TapeRelay console — see README "TapeRelay key"). Sealed
//     ballots are uploaded to TapeRelay servers; the returned manifest hash
//     is what goes on-chain in castVote(). Only ciphertext ever leaves the
//     browser. TapeRelay is in Alpha on X Layer mainnet (5 official nodes).
//
//   DEMO: no key is configured. Ballots are sealed with the SAME X25519
//     sealed-box crypto, but stored in the browser's localStorage instead
//     of TapeRelay, and the manifest hash is the SHA-256 of the sealed
//     bytes. The UI labels this "Demo mode" everywhere. This is a transport
//     fallback, NOT a mock of TapeRelay — no code path pretends to be
//     TapeRelay when it is not.
//
// The developer key is read from the environment at build time
// (VITE_TAPERELAY_KEY). It must NEVER be committed to the repo — see
// .env.example.
import { createTapeStore } from '@tapestore/client';
import { base64ToBytes, bytesToBase64, sha256Hex } from './crypto';

export type BallotTransport = 'taperelay' | 'demo';

export interface BallotUpload {
  /** Manifest hash — the on-chain identifier of this ballot. */
  manifest: string;
  transport: BallotTransport;
}

const DEMO_PREFIX = 'veil-vote-ballot-';

export function tapeRelayConfigured(): boolean {
  return Boolean(
    (import.meta.env.VITE_TAPERELAY_KEY as string | undefined)?.trim(),
  );
}

export function activeTransport(): BallotTransport {
  return tapeRelayConfigured() ? 'taperelay' : 'demo';
}

/** Upload sealed ballot bytes and return the manifest hash.
 *  Throws a plain-language error if TapeRelay refuses the upload (bad or
 *  expired developer key, unreachable servers, …) — the caller surfaces it. */
export async function uploadSealedBallot(
  sealed: Uint8Array,
  name: string,
): Promise<BallotUpload> {
  const key = (import.meta.env.VITE_TAPERELAY_KEY as string | undefined)?.trim();
  if (key) {
    // Real TapeRelay upload. createTapeStore validates the key format and
    // throws a readable error if it is not a developer key for a circuit.
    const store = createTapeStore({ developerKey: key });
    const out = await store.upload(sealed, { name });
    return { manifest: out.manifest, transport: 'taperelay' };
  }
  // Demo mode: same sealed bytes, local storage, SHA-256 as manifest.
  const manifest = await sha256Hex(sealed);
  try {
    localStorage.setItem(DEMO_PREFIX + manifest, bytesToBase64(sealed));
  } catch {
    throw new Error(
      'Demo storage is full (browser localStorage). Clear old demo ballots or configure a TapeRelay key.',
    );
  }
  return { manifest, transport: 'demo' };
}

/** Read sealed ballot bytes back by manifest hash, from whichever transport
 *  stored them. In live mode this performs a real TapeRelay read (the
 *  manifest is verified against the stored objects by the client). */
export async function readSealedBallot(manifest: string): Promise<Uint8Array> {
  const key = (import.meta.env.VITE_TAPERELAY_KEY as string | undefined)?.trim();
  if (key) {
    const store = createTapeStore({ developerKey: key });
    return store.read(manifest);
  }
  const b64 = localStorage.getItem(DEMO_PREFIX + manifest);
  if (!b64) {
    throw new Error(
      `Demo ballot ${manifest.slice(0, 12)}… not found in this browser's local storage. ` +
        'Demo ballots only exist in the browser that cast them.',
    );
  }
  return base64ToBytes(b64);
}

/** Upload a PUBLIC file (e.g. the anonymized results JSON) to TapeRelay and
 *  return its manifest hash. This is the publication channel for results:
 *  the file is public by design (choices only, no voter linkage), and the
 *  manifest hash is what the contract records in publishResults(), making
 *  the publication tamper-evident. Requires a TapeRelay developer key;
 *  returns null without one (the caller then keeps results local and says so). */
export async function uploadPublicJson(
  value: unknown,
  name: string,
): Promise<string | null> {
  const key = (import.meta.env.VITE_TAPERELAY_KEY as string | undefined)?.trim();
  if (!key) return null;
  const store = createTapeStore({ developerKey: key });
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const out = await store.upload(bytes, { name, contentType: 'application/json' });
  return out.manifest;
}

/** Read a public JSON file back from TapeRelay by manifest hash. */
export async function readPublicJson<T>(manifest: string): Promise<T> {
  const key = (import.meta.env.VITE_TAPERELAY_KEY as string | undefined)?.trim();
  if (!key) throw new Error('No TapeRelay key configured.');
  const store = createTapeStore({ developerKey: key });
  const bytes = await store.read(manifest);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
