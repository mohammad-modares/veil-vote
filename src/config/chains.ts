// X Layer chain configuration — values verified from the official OKX docs:
// https://web3.okx.com/onchainos/dev-docs/xlayer/developer/build-on-xlayer/network-information
// (see ../research-tapeout.md, Part 1). viem ships both chains built-in.
import { xLayer, xLayerTestnet } from 'viem/chains';

export { xLayer, xLayerTestnet };

// The voting contract lives on X Layer TESTNET (1952) — free gas via the
// official faucet (0.2 testnet OKB/day, https://web3.okx.com/xlayer/faucet).
// The same contract deploys unchanged to mainnet (196).
export const VOTING_CHAIN = xLayerTestnet;

// TapeOut pieces (tally circuit, TapeRelay) live on X Layer MAINNET (196).
export const TAPEOUT_CHAIN = xLayer;

export const EXPLORER_TESTNET = 'https://www.okx.com/web3/explorer/xlayer-test';
export const EXPLORER_MAINNET = 'https://www.okx.com/web3/explorer/xlayer';
