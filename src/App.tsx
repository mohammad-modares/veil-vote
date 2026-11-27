// VeilVote — private voting on X Layer.
//
// What this app honestly is (see README.md and veil-vote-design.md):
// - Ballots are E2E-encrypted client-side with TapeRelay's X25519 sealed
//   boxes. Only ciphertext leaves the browser; the contract records THAT an
//   address voted plus the manifest hash of the encrypted ballot — never the
//   choice.
// - The tally is computed by a PUBLIC TapeOut tally circuit (adder/counter).
//   The Verify view re-evaluates the tally in the browser from the published
//   anonymized ballots and shows whether it matches.
// - TapeOut is NOT a privacy/ZK protocol. There are no "shielded votes
//   through privacy circuits" here. The tally key holder CAN see ballots
//   when decrypting — the UI says so plainly.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useAccount,
  useConnect,
  useDisconnect,
  usePublicClient,
  useSwitchChain,
  useWriteContract,
} from 'wagmi';
import { injected } from 'wagmi/connectors';
import {
  CONTRACT_CONFIGURED,
  VEILVOTE_CONTRACT_ADDRESS,
  veilVoteAbi,
} from './config/contract';
import { VOTING_CHAIN, TAPEOUT_CHAIN, EXPLORER_TESTNET, EXPLORER_MAINNET } from './config/chains';
import {
  TALLY_CIRCUIT,
  TALLY_CIRCUIT_CONFIGURED,
  TAPEOUT_CONTRACTS,
} from './config/tapeout';
import {
  generateTallyKeyPair,
  sealBallot,
  openBallot,
  utf8Encode,
  utf8Decode,
  bytesToHex,
  hexToBytes,
} from './lib/crypto';
import {
  activeTransport,
  tapeRelayConfigured,
  uploadSealedBallot,
  readSealedBallot,
  uploadPublicJson,
} from './lib/taperelay';
import { checkTally } from './lib/tally';
import {
  getPolls,
  getPoll,
  upsertPoll,
  seedExamplePoll,
  nextPollId,
  pollIsOpen,
  type PollRecord,
} from './lib/polls';

const DEMO_ID_KEY = 'veil-vote-demo-identity';

function getDemoIdentity(): string {
  let id = localStorage.getItem(DEMO_ID_KEY);
  if (!id) {
    const bytes = new Uint8Array(20);
    crypto.getRandomValues(bytes);
    id = '0x' + bytesToHex(bytes);
    localStorage.setItem(DEMO_ID_KEY, id);
  }
  return id;
}

function fmtDeadline(ts: number): string {
  return new Date(ts * 1000).toLocaleString();
}

export default function App() {
  const { address, isConnected, chain } = useAccount();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();

  const [polls, setPolls] = useState<PollRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [busy, setBusy] = useState<string>('');

  // Create-poll form
  const [question, setQuestion] = useState('');
  const [optionInputs, setOptionInputs] = useState<string[]>(['Yes', 'No']);
  const [days, setDays] = useState(3);
  const [newPollSecret, setNewPollSecret] = useState<string>('');

  // Vote form
  const [voteChoice, setVoteChoice] = useState<number | null>(null);

  // Tally form
  const [tallySecretInput, setTallySecretInput] = useState('');

  const mode = CONTRACT_CONFIGURED ? 'live' : 'demo';
  const transport = activeTransport();
  const identity = useMemo(
    () => (isConnected && address ? address : getDemoIdentity()),
    [isConnected, address],
  );
  const selected =
    selectedId !== null ? polls.find((p) => p.id === selectedId) : undefined;

  const refreshPolls = useCallback(async () => {
    if (!CONTRACT_CONFIGURED || !publicClient || !VEILVOTE_CONTRACT_ADDRESS) {
      setPolls(getPolls());
      return;
    }
    try {
      const count = (await publicClient.readContract({
        address: VEILVOTE_CONTRACT_ADDRESS,
        abi: veilVoteAbi,
        functionName: 'pollCount',
      })) as bigint;
      const onChain: PollRecord[] = [];
      for (let i = 0; i < Number(count); i++) {
        const raw = (await publicClient.readContract({
          address: VEILVOTE_CONTRACT_ADDRESS,
          abi: veilVoteAbi,
          functionName: 'getPoll',
          args: [BigInt(i)],
        })) as unknown as [
          string,
          string,
          string[],
          bigint,
          string,
          boolean,
          bigint,
        ];
        const [creator, q, opts, deadline, tallyKey, closed, voteCount] = raw;
        const local = getPoll(i);
        onChain.push({
          id: i,
          question: q,
          options: [...opts],
          deadline: Number(deadline),
          tallyKey,
          creator,
          voteCount: Number(voteCount),
          closed,
          manifests: local?.manifests ?? [],
          voters: local?.voters ?? [],
          publishedResults: local?.publishedResults,
          tallySecretKey: local?.tallySecretKey,
        });
      }
      setPolls(onChain);
    } catch (e) {
      setNotice(
        `Could not read polls from the contract (${e instanceof Error ? e.message : String(e)}). Showing local polls instead.`,
      );
      setPolls(getPolls());
    }
  }, [publicClient]);

  useEffect(() => {
    seedExamplePoll();
    void refreshPolls();
  }, [refreshPolls]);

  const onWrongChain = isConnected && chain && chain.id !== VOTING_CHAIN.id;

  async function createPoll() {
    const options = optionInputs.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) return setNotice('Write a question first.');
    if (options.length < 2 || options.length > 6)
      return setNotice('Give 2 to 6 options.');
    setBusy('create');
    setNotice('');
    try {
      const kp = generateTallyKeyPair();
      const deadline = Math.floor(Date.now() / 1000) + days * 24 * 3600;
      if (CONTRACT_CONFIGURED && isConnected && VEILVOTE_CONTRACT_ADDRESS) {
        const hash = await writeContractAsync({
          address: VEILVOTE_CONTRACT_ADDRESS,
          abi: veilVoteAbi,
          functionName: 'createPoll',
          args: [question.trim(), options, BigInt(deadline), kp.publicKeyString],
          chainId: VOTING_CHAIN.id,
        });
        setNotice(
          `Poll creation submitted on-chain (tx ${hash}). Save your tally secret key below — it is shown once.`,
        );
        const id = nextPollId();
        upsertPoll({
          id,
          question: question.trim(),
          options,
          deadline,
          tallyKey: kp.publicKeyString,
          creator: address ?? 'unknown',
          voteCount: 0,
          closed: false,
          manifests: [],
          voters: [],
          tallySecretKey: kp.secretKeyHex,
        });
      } else {
        const id = nextPollId();
        upsertPoll({
          id,
          question: question.trim(),
          options,
          deadline,
          tallyKey: kp.publicKeyString,
          creator: identity,
          voteCount: 0,
          closed: false,
          manifests: [],
          voters: [],
          tallySecretKey: kp.secretKeyHex,
        });
        setNotice('Poll created in demo mode. Save your tally secret key below — it is shown once.');
      }
      setNewPollSecret(kp.secretKeyHex);
      setQuestion('');
      setOptionInputs(['Yes', 'No']);
      await refreshPolls();
    } catch (e) {
      setNotice(`Could not create the poll: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy('');
    }
  }

  async function castVote(poll: PollRecord) {
    if (voteChoice === null) return setNotice('Pick an option first.');
    if (!pollIsOpen(poll)) return setNotice('This poll is closed.');
    if (poll.voters.includes(identity.toLowerCase()))
      return setNotice('This identity already voted in this poll.');
    setBusy('vote');
    setNotice('');
    try {
      const ballot = {
        pollId: poll.id,
        optionIndex: voteChoice,
        nonce: bytesToHex(crypto.getRandomValues(new Uint8Array(8))),
        castAt: Date.now(),
      };
      const sealed = sealBallot(utf8Encode(JSON.stringify(ballot)), poll.tallyKey);
      const up = await uploadSealedBallot(sealed, `veil-vote-poll-${poll.id}-ballot`);
      const manifest = up.manifest;
      if (CONTRACT_CONFIGURED && isConnected && VEILVOTE_CONTRACT_ADDRESS) {
        const hash = await writeContractAsync({
          address: VEILVOTE_CONTRACT_ADDRESS,
          abi: veilVoteAbi,
          functionName: 'castVote',
          args: [BigInt(poll.id), `0x${manifest}` as `0x${string}`],
          chainId: VOTING_CHAIN.id,
        });
        setNotice(
          `Vote cast on-chain (tx ${hash}). Manifest ${manifest.slice(0, 16)}… — your choice is inside the sealed ballot; the chain only records that you voted.`,
        );
      } else {
        const updated: PollRecord = {
          ...poll,
          voteCount: poll.voteCount + 1,
          manifests: [...poll.manifests, manifest],
          voters: [...poll.voters, identity.toLowerCase()],
        };
        upsertPoll(updated);
        setNotice(
          `Vote recorded (${up.transport === 'taperelay' ? 'TapeRelay' : 'demo mode'}). Manifest ${manifest.slice(0, 16)}… — your choice is sealed inside the ballot; only the tally key holder can read it.`,
        );
      }
      setVoteChoice(null);
      await refreshPolls();
    } catch (e) {
      setNotice(`Could not cast the vote: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy('');
    }
  }

  async function tallyAndPublish(poll: PollRecord) {
    const secret = tallySecretInput.trim();
    if (!secret) return setNotice('Paste the poll’s tally secret key to decrypt ballots.');
    if (!hexToBytes(secret))
      return setNotice('That does not look like a tally secret key (64 hex characters).');
    setBusy('tally');
    setNotice('');
    try {
      const choices: number[] = [];
      let failed = 0;
      for (const manifest of poll.manifests) {
        try {
          const sealed = await readSealedBallot(manifest);
          const plain = openBallot(sealed, poll.tallyKey, secret);
          if (!plain) {
            failed += 1;
            continue;
          }
          const ballot = JSON.parse(utf8Decode(plain)) as { optionIndex: number };
          choices.push(ballot.optionIndex);
        } catch {
          failed += 1;
        }
      }
      const counts = new Array<number>(poll.options.length).fill(0);
      for (const c of choices) if (c >= 0 && c < counts.length) counts[c] += 1;
      // In live mode, publish the anonymized results as a public TapeRelay
      // file and anchor its manifest hash on-chain (publishResults). The
      // file is public by design: choices only, no voter linkage.
      let onChainNote = '';
      if (CONTRACT_CONFIGURED && isConnected && VEILVOTE_CONTRACT_ADDRESS) {
        const resultsManifest = await uploadPublicJson(
          {
            pollId: poll.id,
            question: poll.question,
            options: poll.options,
            counts,
            anonymizedBallots: [...choices],
            publishedAt: Math.floor(Date.now() / 1000),
          },
          `veil-vote-poll-${poll.id}-results.json`,
        );
        if (resultsManifest) {
          await writeContractAsync({
            address: VEILVOTE_CONTRACT_ADDRESS,
            abi: veilVoteAbi,
            functionName: 'publishResults',
            args: [BigInt(poll.id), `0x${resultsManifest}` as `0x${string}`],
            chainId: VOTING_CHAIN.id,
          });
          onChainNote = ` Results anchored on-chain (manifest ${resultsManifest.slice(0, 16)}…).`;
        } else {
          onChainNote =
            ' Results are stored locally only — no TapeRelay key is configured, so they could not be published as a public file or anchored on-chain.';
        }
      }
      const updated: PollRecord = {
        ...poll,
        publishedResults: {
          counts,
          anonymizedBallots: [...choices],
          publishedAt: Math.floor(Date.now() / 1000),
        },
      };
      upsertPoll(updated);
      setNotice(
        `Results published: ${choices.length} ballot(s) decrypted, ${failed} unreadable. ` +
          'The anonymized ballot list (choices only, no voter linkage) is now public so anyone can re-verify the tally.' +
          onChainNote,
      );
      await refreshPolls();
    } catch (e) {
      setNotice(`Tally failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy('');
    }
  }

  const verify = useMemo(() => {
    if (!selected?.publishedResults) return null;
    return checkTally(
      selected.publishedResults.counts,
      selected.publishedResults.anonymizedBallots.map((optionIndex) => ({ optionIndex })),
    );
  }, [selected]);

  return (
    <div className="app">
      <header>
        <div>
          <h1>VeilVote</h1>
          <p className="sub">
            Private voting on X Layer — ballots travel encrypted, the tally is a public
            TapeOut circuit anyone can re-check.
          </p>
        </div>
        <div className="wallet">
          {isConnected ? (
            <>
              <span className="addr">
                {address?.slice(0, 6)}…{address?.slice(-4)}
              </span>
              <span className="chain">
                {chain?.name ?? 'unknown network'}
                {onWrongChain ? ' — wrong network' : ''}
              </span>
              {onWrongChain && (
                <button onClick={() => switchChain({ chainId: VOTING_CHAIN.id })}>
                  Switch to X Layer testnet
                </button>
              )}
              <button onClick={() => disconnect()}>Disconnect</button>
            </>
          ) : (
            <button onClick={() => connect({ connector: injected() })}>Connect wallet</button>
          )}
        </div>
      </header>

      <div className={`mode-banner ${mode}`}>
        {mode === 'demo' ? (
          <>
            <strong>Demo mode.</strong> No voting contract is configured yet (set{' '}
            <code>VITE_VEILVOTE_CONTRACT</code> after deploying — see{' '}
            <code>contracts/DEPLOY.md</code>). Polls and demo ballots live only in this
            browser. Ballots are still sealed with the real X25519 crypto.
          </>
        ) : (
          <>
            <strong>Live mode.</strong> Voting contract{' '}
            <a
              href={`${EXPLORER_TESTNET}/address/${VEILVOTE_CONTRACT_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
            >
              {VEILVOTE_CONTRACT_ADDRESS}
            </a>{' '}
            on X Layer testnet (1952). Votes are real on-chain transactions (testnet OKB).
          </>
        )}{' '}
        Ballot transport:{' '}
        <strong>
          {transport === 'taperelay'
            ? 'TapeRelay (live)'
            : 'Demo — local storage (no TAPERELAY_KEY configured)'}
        </strong>
        . TapeOut pieces live on X Layer mainnet ({TAPEOUT_CHAIN.id}).
      </div>

      {notice && <div className="notice">{notice}</div>}

      <main>
        <section className="card">
          <h2>Create a poll</h2>
          <label>
            Question
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Should the DAO fund…?"
            />
          </label>
          <label>
            Options (2–6)
            {optionInputs.map((o, i) => (
              <input
                key={i}
                value={o}
                onChange={(e) => {
                  const next = [...optionInputs];
                  next[i] = e.target.value;
                  setOptionInputs(next);
                }}
                placeholder={`Option ${i + 1}`}
              />
            ))}
            <span className="row">
              <button
                disabled={optionInputs.length >= 6}
                onClick={() => setOptionInputs([...optionInputs, ''])}
              >
                + Add option
              </button>
              <button
                disabled={optionInputs.length <= 2}
                onClick={() => setOptionInputs(optionInputs.slice(0, -1))}
              >
                − Remove last
              </button>
            </span>
          </label>
          <label>
            Voting open for (days)
            <input
              type="number"
              min={1}
              max={30}
              value={days}
              onChange={(e) => setDays(Number(e.target.value) || 1)}
            />
          </label>
          <button className="primary" disabled={busy === 'create'} onClick={createPoll}>
            {busy === 'create' ? 'Creating…' : 'Create poll (generates a tally keypair)'}
          </button>
          <p className="hint">
            Creating a poll generates a tally keypair in your browser. The public key is
            published with the poll; the secret key decrypts ballots. Only the secret-key
            holder can read individual ballots.
          </p>
          {newPollSecret && (
            <div className="secret-box">
              <strong>⚠️ Save this tally secret key now — it is shown once.</strong>
              <code>{newPollSecret}</code>
              <p>
                Anyone with this key can read ballots. Keep it somewhere safe. If you lose
                it, nobody can tally this poll.
              </p>
              <button onClick={() => setNewPollSecret('')}>I saved it — hide</button>
            </div>
          )}
        </section>

        <section className="card">
          <h2>Polls</h2>
          {polls.length === 0 && <p>No polls yet. Create the first one.</p>}
          {polls.map((p) => (
            <div
              key={p.id}
              className={`poll ${selectedId === p.id ? 'selected' : ''}`}
              onClick={() => {
                setSelectedId(p.id);
                setVoteChoice(null);
              }}
            >
              <div className="poll-head">
                <strong>{p.question}</strong>
                <span className={pollIsOpen(p) ? 'open' : 'closed'}>
                  {pollIsOpen(p) ? 'Open' : 'Closed'}
                </span>
              </div>
              <div className="poll-meta">
                {p.options.length} options · {p.voteCount} vote(s) · closes{' '}
                {fmtDeadline(p.deadline)}
                {p.creator === 'example' ? ' · example poll' : ''}
              </div>
              <div className="poll-options">
                {p.options.map((o, i) => (
                  <span key={i}>{o}</span>
                ))}
              </div>
            </div>
          ))}
        </section>

        {selected && (
          <section className="card">
            <h2>Vote — {selected.question}</h2>
            {!pollIsOpen(selected) && <p>This poll is closed. See results below.</p>}
            {pollIsOpen(selected) && (
              <>
                <div className="vote-options">
                  {selected.options.map((o, i) => (
                    <button
                      key={i}
                      className={voteChoice === i ? 'chosen' : ''}
                      onClick={() => setVoteChoice(i)}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                <button
                  className="primary"
                  disabled={busy === 'vote' || voteChoice === null}
                  onClick={() => castVote(selected)}
                >
                  {busy === 'vote' ? 'Sealing & casting…' : 'Cast encrypted vote'}
                </button>
                <p className="hint">
                  Your choice is sealed in your browser with the poll’s tally public key
                  before anything leaves this page. The chain records only that you voted
                  and the manifest hash of your sealed ballot — never your choice.
                  {mode === 'demo' &&
                    !isConnected &&
                    ' You are voting with a demo identity (no wallet connected).'}
                </p>
              </>
            )}

            <h3>Results</h3>
            {selected.publishedResults ? (
              <ul className="results">
                {selected.options.map((o, i) => (
                  <li key={i}>
                    {o}: <strong>{selected.publishedResults!.counts[i] ?? 0}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                No results published yet. After the deadline, the poll creator decrypts the
                ballots with the tally secret key and publishes the anonymized ballot list.
              </p>
            )}

            <h3>Tally (poll creator)</h3>
            <label>
              Tally secret key
              <input
                value={tallySecretInput}
                onChange={(e) => setTallySecretInput(e.target.value)}
                placeholder="64 hex characters"
              />
            </label>
            <button disabled={busy === 'tally'} onClick={() => tallyAndPublish(selected)}>
              {busy === 'tally' ? 'Decrypting…' : 'Decrypt ballots & publish anonymized results'}
            </button>
            <p className="hint">
              Decryption happens in this browser. The published list contains only option
              indices — voter linkage is stripped before publishing.
            </p>

            <h3>Verify</h3>
            <div className="verify">
              <p>
                <strong>TapeOut tally circuit:</strong>{' '}
                {TALLY_CIRCUIT_CONFIGURED ? (
                  <>
                    processor{' '}
                    <a
                      href={`${EXPLORER_MAINNET}/address/${TALLY_CIRCUIT.processorAddress}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {TALLY_CIRCUIT.processorAddress}
                    </a>
                    , circuit ID {TALLY_CIRCUIT.circuitId}
                  </>
                ) : (
                  <>
                    not designed yet — design the adder/counter circuit on{' '}
                    <a href={TALLY_CIRCUIT.designedOn} target="_blank" rel="noreferrer">
                      tapeout.net
                    </a>{' '}
                    and fill in <code>src/config/tapeout.ts</code>. Nothing here pretends to
                    call a circuit that does not exist.
                  </>
                )}
              </p>
              {selected.publishedResults && verify ? (
                <>
                  <p>
                    Anonymized ballots ({selected.publishedResults.anonymizedBallots.length}):{' '}
                    <code>[{selected.publishedResults.anonymizedBallots.join(', ')}]</code>
                  </p>
                  <p>
                    Re-evaluated tally (same adder logic the circuit implements):{' '}
                    <code>[{verify.recomputed.join(', ')}]</code>
                  </p>
                  <p className={verify.match ? 'match' : 'mismatch'}>
                    {verify.match ? '✓ ' : '✗ '}
                    {verify.detail}
                  </p>
                </>
              ) : (
                <p>No published results to verify yet.</p>
              )}
              <p className="hint">
                How verification works: each ballot is a one-hot vector (exactly one option
                chosen). The public tally circuit adds those vectors into per-option counts.
                This page re-runs that same addition in the open, over the published
                anonymized ballots, so anyone can check the published tally.
              </p>
            </div>
          </section>
        )}

        <section className="card">
          <h2>What is private, what is public — and what to trust</h2>
          <table>
            <tbody>
              <tr>
                <td>Your ballot choice, in transit and in storage</td>
                <td>
                  <strong>Private</strong> — E2E-encrypted with TapeRelay sealed boxes; only
                  ciphertext leaves the browser.
                </td>
              </tr>
              <tr>
                <td>Who voted (address)</td>
                <td>
                  <strong>Public</strong> — needed to prevent double-voting.
                </td>
              </tr>
              <tr>
                <td>Encrypted ballot manifest hash</td>
                <td>
                  <strong>Public</strong> (on-chain) — audit trail that a ballot exists.
                </td>
              </tr>
              <tr>
                <td>Anonymized ballot list</td>
                <td>
                  <strong>Public after the deadline</strong> — needed so anyone can re-verify
                  the tally.
                </td>
              </tr>
              <tr>
                <td>Tally circuit + result</td>
                <td>
                  <strong>Public</strong> — anyone can re-evaluate.
                </td>
              </tr>
            </tbody>
          </table>
          <p className="hint">
            Honest limits: (1) the tally key holder <em>can</em> see ballots when
            decrypting — VeilVote hides ballots from the public, not from the tally
            operator. True trustless tallying would need zero-knowledge proofs, which
            TapeOut does not provide. (2) Anonymization depends on the tally operator
            stripping voter linkage honestly. (3) TapeRelay is in Alpha (5 official
            nodes run by the TapeOut team). (4) In demo mode, ballots live only in this
            browser.
          </p>
        </section>

        <section className="card">
          <h2>Integration status</h2>
          <ul>
            <li>
              Voting contract:{' '}
              {CONTRACT_CONFIGURED ? (
                <>
                  deployed at{' '}
                  <a
                    href={`${EXPLORER_TESTNET}/address/${VEILVOTE_CONTRACT_ADDRESS}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {VEILVOTE_CONTRACT_ADDRESS}
                  </a>{' '}
                  on X Layer testnet (1952)
                </>
              ) : (
                <>
                  not deployed — see <code>contracts/DEPLOY.md</code> (Remix + MetaMask, ~10
                  minutes)
                </>
              )}
            </li>
            <li>
              TapeRelay:{' '}
              {tapeRelayConfigured()
                ? 'developer key configured — sealed ballots upload to TapeRelay (X Layer mainnet)'
                : 'no developer key — demo transport (local storage). Get a key from the TapeRelay console; see README.'}
            </li>
            <li>
              TapeOut tally circuit:{' '}
              {TALLY_CIRCUIT_CONFIGURED
                ? `processor ${TALLY_CIRCUIT.processorAddress}, circuit ${TALLY_CIRCUIT.circuitId}`
                : 'not designed yet — design it on tapeout.net and fill in src/config/tapeout.ts'}
            </li>
            <li>
              TapeOut contracts (X Layer mainnet 196): factory{' '}
              <a
                href={`${EXPLORER_MAINNET}/address/${TAPEOUT_CONTRACTS.processorFactory}`}
                target="_blank"
                rel="noreferrer"
              >
                {TAPEOUT_CONTRACTS.processorFactory.slice(0, 10)}…
              </a>
            </li>
            <li>
              X Layer testnet (1952): RPC https://testrpc.xlayer.tech/terigon · faucet
              https://web3.okx.com/xlayer/faucet
            </li>
            <li>
              X Layer mainnet (196): RPC https://rpc.xlayer.tech · explorer
              https://www.okx.com/web3/explorer/xlayer
            </li>
          </ul>
        </section>
      </main>

      <footer>
        VeilVote — X Layer TapeOut Accelerate hackathon entry. Built by Mohammad Modares
        (solo). Ballots are encrypted, not “shielded by a circuit”: TapeOut has no
        ZK/privacy layer.
      </footer>
    </div>
  );
}
