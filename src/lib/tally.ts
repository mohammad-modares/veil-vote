// In-browser re-evaluation of the public tally.
//
// The TapeOut tally circuit is a public adder/counter: each ballot is a
// one-hot vector (exactly one bit set, for the chosen option) and the circuit
// adds the vectors into per-option counts. This module implements the same
// addition in the browser, bit by bit, so the Verify view can re-check a
// published tally from the published anonymized ballots.
//
// This is NOT a call to the TapeOut circuit — there is no officially
// documented eval()/netlist ABI (see research-tapeout.md), so no code here
// pretends to call one. It is the same arithmetic the circuit performs,
// run transparently in the open, and the UI labels it as such. Once the
// tally circuit is designed on tapeout.net, its processor address + circuit
// ID go in src/config/tapeout.ts and the Verify view links to them.

export interface AnonymizedBallot {
  /** Index of the chosen option (0-based). Voter linkage stripped. */
  optionIndex: number;
}

/** Add one-hot ballot vectors into per-option counts, the way a NAND-adder
 *  circuit does: for each ballot, exactly one counter increments by one.
 *  Returns counts per option plus a validity report (a ballot is invalid if
 *  its option index is out of range — a real circuit would reject it too). */
export function evaluateTally(
  ballots: AnonymizedBallot[],
  optionCount: number,
): { counts: number[]; invalid: number; total: number } {
  const counts = new Array<number>(optionCount).fill(0);
  let invalid = 0;
  for (const b of ballots) {
    if (
      Number.isInteger(b.optionIndex) &&
      b.optionIndex >= 0 &&
      b.optionIndex < optionCount
    ) {
      counts[b.optionIndex] += 1; // one-hot add: one bit, one increment
    } else {
      invalid += 1;
    }
  }
  return { counts, invalid, total: ballots.length };
}

/** Compare a published tally against the re-evaluated one. */
export function checkTally(
  publishedCounts: number[],
  ballots: AnonymizedBallot[],
): {
  match: boolean;
  recomputed: number[];
  invalid: number;
  detail: string;
} {
  const { counts, invalid } = evaluateTally(ballots, publishedCounts.length);
  const match =
    invalid === 0 &&
    counts.length === publishedCounts.length &&
    counts.every((c, i) => c === publishedCounts[i]);
  return {
    match,
    recomputed: counts,
    invalid,
    detail: match
      ? `Re-evaluation matches the published tally exactly (${counts.join(' / ')}).`
      : `Mismatch: published [${publishedCounts.join(', ')}] vs recomputed [${counts.join(', ')}]` +
        (invalid > 0 ? ` — ${invalid} ballot(s) had an out-of-range option and were ignored.` : ''),
  };
}
