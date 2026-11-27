# VeilVote — demo video script (~2.5 minutes, max 3:00)

**Voice:** English narration (ElevenLabs, same voice as the previous hackathon
demos). On-screen: the live app in demo mode. No AI-generated video — screen
recording of the real app only.

## 0:00–0:20 — Problem
> "Most on-chain votes are public. Anyone can see exactly how you voted —
> and in a small DAO, that changes how people vote. We need ballots that stay
> private, with a tally anyone can still check."

On screen: title card "VeilVote — private voting on X Layer".

## 0:20–0:50 — Solution (and the honest correction)
> "VeilVote encrypts each ballot in your browser with TapeRelay before it
> leaves the page. The contract records only that you voted, and the hash of
> your sealed ballot — never your choice. The tally runs through a public
> TapeOut circuit, so anyone can re-check it.
>
> One honest note: TapeOut is not a privacy protocol — all on-chain data is
> public. So ballot secrecy lives in the encryption layer, not in a circuit,
> and the tally operator can see ballots when decrypting. We say that plainly
> in the app, instead of pretending otherwise."

On screen: the app's "What is private, what is public" table; the mode banner.

## 0:50–1:30 — Walkthrough: create + vote
> "Create a poll — question, options, deadline. Creating it generates a tally
> keypair: the public key goes with the poll, the secret key is yours alone.
> Connect a wallet, pick an option, cast your vote. The ballot is sealed
> before it leaves the browser — what goes on-chain is only your address and
> the manifest hash."

On screen: create the example poll; connect wallet (or demo identity); cast a
vote; show the manifest hash in the confirmation.

## 1:30–2:10 — Tally + verify
> "After the deadline, the creator decrypts the ballots with the tally secret
> key and publishes the anonymized list — choices only, no voter linkage. Then
> anyone can open Verify: the published ballots, the public tally circuit,
> and a re-evaluation of the tally, right in the browser. If the numbers
> match, the tally is verified."

On screen: paste the tally secret key, publish results, open the Verify view,
show the match line.

## 2:10–2:30 — Stack + close
> "VeilVote runs on X Layer — the voting contract on testnet, TapeRelay and
> the TapeOut tally circuit on mainnet. Private ballots, public tally, and
> nothing hidden about what each layer can and cannot do."

On screen: integration status panel; repo link
github.com/mohammad-modares/veil-vote; "Built by Mohammad Modares".

## Recording notes
- Record the app in demo mode (no contract / TapeRelay key needed for the
  demo flow — the UI labels it as demo).
- Keep every shot to the real app; do not stage a TapeRelay upload or a
  circuit call that is not happening.
- If the contract is deployed before recording, re-record the vote step in
  live mode instead (same flow, real on-chain transaction).
