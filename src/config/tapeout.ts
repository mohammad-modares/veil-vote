// TapeOut tally-circuit configuration slot.
//
// The public tally is computed by a TapeOut circuit (an adder/counter over
// one-hot ballot inputs). TapeOut circuits are designed on the tapeout.net
// canvas — a browser UI, no code — and "taped out" on-chain as a circuit NFT
// under a processor contract. There is NO officially documented eval()/netlist
// ABI (see research-tapeout.md), so this app does NOT pretend to call the
// circuit on-chain. Instead:
//   1. The circuit's processor address + circuit ID are recorded here once
//      the user designs the tally circuit on tapeout.net (user-side step).
//   2. The Verify view re-evaluates the tally in the browser with the same
//      adder logic the circuit implements, over the published anonymized
//      ballots, and shows whether the published tally matches.
//   3. Until the circuit is designed, this config is EMPTY and the UI says
//      so plainly — nothing is faked.
//
// Fill these in after designing the tally circuit on https://tapeout.net/.
// The submission form asks for exactly these two values.
export const TALLY_CIRCUIT = {
  /** Processor contract address on X Layer mainnet (196), e.g. 0x... */
  processorAddress: '' as string,
  /** Circuit ID (token ID of the circuit NFT under the processor) */
  circuitId: '' as string,
  /** Human description of what the circuit computes */
  description:
    'Public adder/counter circuit: sums one-hot ballot vectors into per-option counts.',
  /** Where the circuit was designed */
  designedOn: 'https://tapeout.net/',
};

export const TALLY_CIRCUIT_CONFIGURED =
  TALLY_CIRCUIT.processorAddress.length > 0 &&
  TALLY_CIRCUIT.circuitId.length > 0;

/** Official TapeOut contracts on X Layer mainnet (196) — from the official
 *  TapeKit README "Mainnet constants" (see research-tapeout.md). */
export const TAPEOUT_CONTRACTS = {
  processorFactory: '0x1f09DAeFA827f02CBb40967cc91b259763760761',
  containerOpener: '0x536adD8F30f03b69f6fbF29d425A816A0dC50106',
  siteRegistry: '0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6',
  domainBinding: '0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9',
} as const;
