// Ambient declarations for the official TapeRelay / TapeStore clients.
// These packages ship as plain ESM (.mjs) with no bundled TypeScript types.
// Signatures below were verified against the installed sources:
//   node_modules/@taperelay/client/src/sealedbox.mjs  (sealBox, openBox)
//   node_modules/@taperelay/client/src/encrypted.mjs  (generateKeyPair, keyString, parseKeyString)
//   node_modules/@tapestore/client/src/tapestore-api.mjs (createTapeStore)
declare module '@taperelay/client' {
  export function generateKeyPair(opts?: {
    random?: () => Uint8Array;
  }): { secretKey: Uint8Array; publicKey: Uint8Array };
  export function keyString(publicKey: Uint8Array): string;
  export function parseKeyString(s: string): Uint8Array | null;
  export function sealBox(
    message: Uint8Array,
    recipientPublicKey: Uint8Array,
  ): Uint8Array;
  export function openBox(
    sealed: Uint8Array,
    publicKey: Uint8Array,
    secretKey: Uint8Array,
  ): Uint8Array | null;
}

declare module '@tapestore/client' {
  export interface TapeStoreUploadResult {
    manifest: string;
    name: string;
    contentType?: string;
    size: number;
    stored?: unknown;
    pending?: unknown;
    failed?: unknown;
    settled?: unknown;
  }
  export interface TapeStore {
    account: string;
    servers: string[];
    upload(
      input: Uint8Array,
      opts?: { name?: string; contentType?: string },
    ): Promise<TapeStoreUploadResult>;
    read(manifest: string): Promise<Uint8Array>;
    info(manifest: string): Promise<unknown>;
  }
  export function createTapeStore(options: {
    developerKey: string;
  }): TapeStore;
}
