import { generateTallyKeyPair } from './crypto';
//
// TWO MODES:
//   - Demo mode (no VITE_VEILVOTE_CONTRACT): polls live in localStorage.
//     Fully functional end to end — create, vote (sealed ballots), tally,
//     verify — so the app can be tried without any deployment. The UI labels
//     this "Demo mode" everywhere; demo ballots only exist in this browser.
//   - Live mode (contract address set): polls live on the VeilVote contract
//     on X Layer testnet (1952). See src/App.tsx for the on-chain reads and
//     writes (wagmi/viem). Poll metadata is still mirrored to localStorage
//     for display, because reading the full poll list from chain events
//     needs an indexer the demo does not run.

export interface PollRecord {
  id: number;
  question: string;
  options: string[];
  /** Unix seconds. */
  deadline: number;
  /** "x25519:..." public key of the tally key holder — published, not secret. */
  tallyKey: string;
  creator: string;
  /** On-chain vote count (demo: derived from manifests length). */
  voteCount: number;
  closed: boolean;
  /** Manifest hashes of cast ballots (public audit trail). */
  manifests: string[];
  /** Voter addresses that already voted (prevents double-voting in demo). */
  voters: string[];
  /** Published by the tally key holder after the deadline. */
  publishedResults?: {
    counts: number[];
    /** Anonymized ballots: option indices only, voter linkage stripped. */
    anonymizedBallots: number[];
    publishedAt: number;
  };
  /** The creator's tally secret key — stored ONLY in the creator's browser
   *  (demo convenience). Never sent anywhere. In live mode the creator
   *  keeps it in their own notes; the app never stores it on-chain. */
  tallySecretKey?: string;
}

const POLLS_KEY = 'veil-vote-polls-v1';
const SEEDED_KEY = 'veil-vote-seeded-v1';

function loadPolls(): PollRecord[] {
  try {
    const raw = localStorage.getItem(POLLS_KEY);
    return raw ? (JSON.parse(raw) as PollRecord[]) : [];
  } catch {
    return [];
  }
}

function savePolls(polls: PollRecord[]): void {
  localStorage.setItem(POLLS_KEY, JSON.stringify(polls));
}

export function getPolls(): PollRecord[] {
  return loadPolls();
}

export function getPoll(id: number): PollRecord | undefined {
  return loadPolls().find((p) => p.id === id);
}

export function upsertPoll(poll: PollRecord): void {
  const polls = loadPolls();
  const i = polls.findIndex((p) => p.id === poll.id);
  if (i >= 0) polls[i] = poll;
  else polls.push(poll);
  savePolls(polls);
}

/** Seed one example poll on first run so the demo is immediately usable.
 *  Clearly marked as an example in the UI. The tally keypair is generated
 *  for real (a fake key would fail the sealed-box public-key check), and
 *  its secret is stored with the poll so the example can be tallied. */
export function seedExamplePoll(): void {
  if (localStorage.getItem(SEEDED_KEY)) return;
  localStorage.setItem(SEEDED_KEY, '1');
  if (loadPolls().length > 0) return;
  const kp = generateTallyKeyPair();
  const example: PollRecord = {
    id: 0,
    question: 'Example poll — which feature should VeilVote build next?',
    options: ['DeWEB hosting', 'More languages', 'Quadratic voting'],
    deadline: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
    tallyKey: kp.publicKeyString,
    creator: 'example',
    voteCount: 0,
    closed: false,
    manifests: [],
    voters: [],
    tallySecretKey: kp.secretKeyHex,
  };
  savePolls([example]);
}

export function nextPollId(): number {
  const polls = loadPolls();
  return polls.length === 0 ? 0 : Math.max(...polls.map((p) => p.id)) + 1;
}

export function pollIsOpen(poll: PollRecord): boolean {
  return !poll.closed && Date.now() / 1000 <= poll.deadline;
}
