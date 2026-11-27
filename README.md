# VeilVote — private voting on X Layer

**X Layer TapeOut Accelerate hackathon entry** (OKX) — submit before 7 Dec 2026, 23:59 UTC.
Built solo by Mohammad Modares. Stack: Vite + React + TypeScript + wagmi/viem.

## What it is

VeilVote is a voting app where **ballots travel encrypted and the tally is a
public TapeOut circuit anyone can re-check**:

1. A poll creator makes a poll (question + 2–6 options + deadline). Creating a
   poll generates a tally keypair in the browser; the public key
   (`x25519:...`) is published with the poll, the secret key stays with the
   creator.
2. A voter connects a wallet and picks an option. The ballot is **E2E-encrypted
   client-side with TapeRelay** (X25519 sealed box from the official
   `@taperelay/client`) before anything leaves the browser. The voting contract
   records **that** the address voted plus the **manifest hash** of the sealed
   ballot — never the choice.
3. After the deadline, the creator decrypts the ballots with the tally secret
   key and publishes the **anonymized ballot list** (choices only, voter linkage
   stripped) plus the tally. In live mode the results file is published to
   TapeRelay and its manifest hash is anchored on-chain (`publishResults`).
4. Anyone can open the **Verify view**: it shows the TapeOut tally circuit
   (processor address + circuit ID), the published anonymized ballots, and a
   client-side re-evaluation of the tally using the same adder logic the
   circuit implements. Match / mismatch is shown explicitly.

## What it is NOT — read this before judging

- **TapeOut is not a privacy / zero-knowledge protocol.** All on-chain data in
  TapeOut is public; there are no shielded inputs, no ZK proofs, no verifier
  contract. An earlier draft of this project imagined "shielded votes through
  TapeOut privacy circuits" — that does not exist, and this app does not claim
  it. Full evidence: `../research-tapeout.md`.
- **Ballot secrecy lives in the encryption layer (TapeRelay), not in a
  circuit.** The tally circuit only verifies *public* tally logic.
- **The tally key holder CAN see ballots when decrypting.** VeilVote hides
  ballots from the public, not from the tally operator. True trustless
  tallying would need ZK proofs, which TapeOut does not provide. This limit is
  disclosed in the UI.
- **TapeRelay is in Alpha** (5 official nodes run by the TapeOut team).

## What is private vs public

| Item | Status |
|---|---|
| Individual ballot choice, in transit and in storage | Private — E2E-encrypted; only ciphertext leaves the browser |
| Who voted (address) | Public — needed to prevent double-voting |
| Encrypted ballot manifest hash | Public (on-chain) — audit trail that a ballot exists |
| Anonymized ballot list | Public after the deadline — needed to re-verify the tally |
| Tally circuit (netlist) + result | Public — anyone can re-evaluate |

## Run it

```bash
npm install
npm run dev        # demo mode: polls + ballots in this browser only
npm run build      # production build
```

Copy `.env.example` to `.env` to configure the live integrations:

| Variable | What it does |
|---|---|
| `VITE_VEILVOTE_CONTRACT` | Deployed VeilVote contract address (X Layer testnet). Without it the app runs in clearly-labelled **demo mode**. |
| `VITE_TAPERELAY_KEY` | TapeRelay developer key (`trk1_…`) from the TapeRelay console. Without it, sealed ballots are stored in the browser's localStorage instead of TapeRelay — the UI labels this **demo transport**. The key is read from the environment only; never commit `.env`. |

## Deploy the contract (user-side)

The app never deploys anything — no wallet access on the build side. Deploy
`contracts/VeilVote.sol` yourself with Remix + MetaMask on X Layer testnet
(chain 1952): full steps in [`contracts/DEPLOY.md`](contracts/DEPLOY.md).
Get testnet OKB (0.2/day) at https://web3.okx.com/xlayer/faucet.

## TapeRelay key (user-side)

1. Open the TapeRelay console (https://taperelay.com/) and create a developer
   key for a circuit (~0.08 OKB setup, per the official developer guide).
2. Put it in `.env` as `VITE_TAPERELAY_KEY=trk1_…` and restart the dev server.
3. Without a key the app still works end to end in demo transport — the same
   sealed-box crypto, local storage instead of TapeRelay, labelled as demo.

## Tally circuit (user-side)

Design the public adder/counter tally circuit on the tapeout.net canvas
(browser UI, no code), tape it out, then fill in the processor contract
address + circuit ID in `src/config/tapeout.ts`. The Verify view links to them.
Until then the config is empty and the UI says so — nothing pretends to call
a circuit that does not exist. (There is no officially documented circuit
`eval()` ABI, so the Verify view re-evaluates the adder logic in the browser
rather than faking an on-chain call.)

## Verified facts used

- X Layer testnet: chain **1952**, RPC `https://testrpc.xlayer.tech/terigon`,
  explorer `https://www.okx.com/web3/explorer/xlayer-test`, gas OKB.
- X Layer mainnet: chain **196**, RPC `https://rpc.xlayer.tech`.
- TapeOut contracts (mainnet 196, official TapeKit README): factory
  `0x1f09DAeFA827f02CBb40967cc91b259763760761`, container opener
  `0x536adD8F30f03b69f6fbF29d425A816A0dC50106`, SiteRegistry
  `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`.
- TapeRelay npm clients `@taperelay/client` + `@tapestore/client` v0.1.0-test.132.
- Full research with verification tiers and sources: `../research-tapeout.md`.

## Status

- **Real:** frontend, wallet connect (injected — MetaMask/OKX Wallet),
  X Layer chain config, voting contract (Solidity, compiles — see below),
  TapeRelay client wiring with the real npm packages, sealed-ballot crypto,
  in-browser tally re-evaluation, Verify view.
- **Stub / to be filled by the user:** tally-circuit processor address +
  circuit ID (design on tapeout.net); contract deployment (Remix); TapeRelay
  developer key.
- **Demo mode:** without a contract address or TapeRelay key the app runs
  fully in the browser with local storage, labelled as demo everywhere.

## License

MIT — see [LICENSE](LICENSE).
