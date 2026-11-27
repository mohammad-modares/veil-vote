// VeilVote voting-contract interface.
//
// The contract is minimal on purpose: it records THAT an address voted and
// the manifest hash of that address's encrypted ballot. It NEVER stores the
// vote choice on-chain — the choice only exists inside the E2E-encrypted
// ballot (see src/lib/taperelay.ts).
//
// Contract source: contracts/VeilVote.sol. Deploy it on X Layer testnet
// (1952) via Remix + MetaMask — see contracts/DEPLOY.md. The user deploys it;
// this app never deploys anything itself.
//
// Set VITE_VEILVOTE_CONTRACT to the deployed contract address to switch the
// app from demo mode (polls in localStorage) to live mode (polls on-chain).
// Until then the app runs in clearly-labelled demo mode.
import { parseAbi } from 'viem';

export const VEILVOTE_CONTRACT_ADDRESS = (
  import.meta.env.VITE_VEILVOTE_CONTRACT as string | undefined
)?.trim() as `0x${string}` | undefined;

export const CONTRACT_CONFIGURED = Boolean(VEILVOTE_CONTRACT_ADDRESS);

export const veilVoteAbi = parseAbi([
  'function createPoll(string question, string[] options, uint256 deadline, string tallyKey) returns (uint256)',
  'function castVote(uint256 pollId, bytes32 manifestHash)',
  'function closePoll(uint256 pollId)',
  'function publishResults(uint256 pollId, bytes32 resultsManifest)',
  'function getPoll(uint256 pollId) view returns (address creator, string question, string[] options, uint256 deadline, string tallyKey, bool closed, uint256 voteCount)',
  'function pollCount() view returns (uint256)',
  'function hasVoted(uint256 pollId, address voter) view returns (bool)',
  'function ballotManifest(uint256 pollId, address voter) view returns (bytes32)',
  'function resultsManifest(uint256 pollId) view returns (bytes32)',
  'event PollCreated(uint256 indexed pollId, address indexed creator, string question, uint256 deadline)',
  'event VoteCast(uint256 indexed pollId, address indexed voter, bytes32 manifestHash)',
  'event PollClosed(uint256 indexed pollId)',
  'event ResultsPublished(uint256 indexed pollId, bytes32 resultsManifest)',
]);
