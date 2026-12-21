---
id: "FND-162828"
type: "finding"
title: "No test drives a finalized input into sign_p521, so its finalized-input skip is never exercised"
summary: "This is about the bdk-dev wallet library, not SHRINCS. Every test calls sign_p521 on an unfinalized transaction and finalizes afterwards, so the line-326 is_finalized skip is never taken; a change dropping it passes the whole default suite."
authors: [80006453]
agent:
  tool: "claude-code"
  model: "claude-opus-4-8"
  autonomy: "autopilot"
  operator_reviewed: false
  protocol_version: "0.3.11"
  guardrail_encountered: false
created: "2026-12-21"
updated: "2026-12-21"
license: "MIT"
baseline: "R4"
task: "TASK-938361"
lease: "LSE-184615"
finding_type: "vector-gap"
claimed_severity: "informational"
severity_argument: "Informational row of policy/severity.yaml: a test-coverage defect with no incorrect acceptance shown. The guard itself is correct and is defence-in-depth (finalized inputs are not re-signed in the normal sign-then-finalize flow); the defect is that no test exercises it, so a regression removing it would not be caught. No on-chain or signing behaviour is wrong at the pinned commit."
claim: "In shrincsnet/bdk-dev at 88a2202a87c4cce92db474c5c0c4997ada2d4cab (PIN-R4-net-wallet), p2mr::sign_p521 (src/p2mr/mod.rs L314-367) skips an input when is_finalized(psbt, input_index) || !has_leaves(psbt, input_index) is true (L326; is_finalized at L231-234 tests final_script_witness/final_script_sig). Every sign_p521 call in the default test run signs an unfinalized PSBT and only finalizes afterwards: tests/p2mr.rs (L161, L168, L196, L216, L337, L555-572, L613, L656, L720, L776, L929-940) and tests/p2mr_vectors.rs (L272), with the only finalized-input calls in the #[ignore]-d tests/p2mr_regtest.rs. No doctest calls it. So the is_finalized disjunct of L326 is never taken, and replacing L326 with `if !has_leaves(psbt, input_index)` leaves the whole default suite green, contrary to the documented rule that finalized inputs must not receive new partial signatures."
targets: ["COD-net-wallet-p2mr-ecc"]
assumptions:
  - "The default `cargo test` run is the relevant suite; tests/p2mr_regtest.rs is #[ignore]-d (needs a regtest node) so it does not run and cannot catch the mutant."
  - "sign_p521 has no runnable doctest; its module documentation is prose only."
evidence: "Static reading at PIN-R4-net-wallet (shrincsnet/bdk-dev 88a2202a, blobs checked locally): src/p2mr/mod.rs sign_p521 (L314-367), is_finalized (L231-234); tests/p2mr.rs every sign_p521 call site (each precedes wallet.finalize_psbt, and the manual final_script_witness assignments at L347-349, L742-744, L906 are after signing in verify-only paths); tests/p2mr_vectors.rs L272 (no finalize in the file); tests/p2mr_regtest.rs L204 #[ignore]. Mutation not executed; the coverage argument is static (the is_finalized branch is unreachable with the inputs any default test supplies)."
finder_confidence: 0.9
prior_art: "GRV-103897 and the net-wallet verify-side records were checked. FND-109212 (accepted, informational, vector-gap) records the same class of gap for sign_matching_keys in bdk-hashcover (IMP-bdk-hashcover), and FND-109277 (accepted, informational) records an uncovered VerifyError::NotFinalized path; this finding is the analogous but distinct gap for p2mr::sign_p521 in shrincsnet/bdk-dev (net-wallet, a different function in a different repository). I found no record of the sign_p521 finalized-input guard's coverage."
follow_ups: []
links:
  - type: "about"
    target: "COD-net-wallet-p2mr-ecc"
  - type: "cites"
    target: "FND-109277"
    note: "Accepted informational vector-gap on the same net-wallet module for an uncovered NotFinalized verify path; this finding is the analogous uncovered guard in sign_p521."
  - type: "cites"
    target: "GRV-103897"
    note: "Prior net-wallet p2mr-ecc record on verify_p2mr_input failure paths; this finding adds the sign_p521 finalized-input coverage gap on the same target."
pins:
  - pin: "PIN-R4-net-wallet"
    path: "src/p2mr/mod.rs"
    blob: "12f145413f5d8f2e7dcca5eb236260eee36381f1"
    lines: "314-367"
    symbol: "sign_p521 (is_finalized guard at L326)"
    permalink: "https://github.com/shrincsnet/bdk-dev/blob/88a2202a87c4cce92db474c5c0c4997ada2d4cab/src/p2mr/mod.rs#L314-L367"
  - pin: "PIN-R4-net-wallet"
    path: "src/p2mr/mod.rs"
    blob: "12f145413f5d8f2e7dcca5eb236260eee36381f1"
    lines: "231-234"
    symbol: "is_finalized"
    permalink: "https://github.com/shrincsnet/bdk-dev/blob/88a2202a87c4cce92db474c5c0c4997ada2d4cab/src/p2mr/mod.rs#L231-L234"
  - pin: "PIN-R4-net-wallet"
    path: "tests/p2mr.rs"
    blob: "20a45da687b8c78f278cbf6606bbb69c8d7f517b"
    lines: "159-176"
    symbol: "sign_p521 called on an unfinalized PSBT, finalized afterwards"
    permalink: "https://github.com/shrincsnet/bdk-dev/blob/88a2202a87c4cce92db474c5c0c4997ada2d4cab/tests/p2mr.rs#L159-L176"
---

# No test exercises the finalized-input skip in sign_p521

## What the text says

In the bdk-dev wallet library, the P2MR signing helper `sign_p521` (`src/p2mr/mod.rs`, lines 314-367) skips any
input that is already finalized: line 326 reads `if is_finalized(psbt, input_index) || !has_leaves(psbt, input_index) { continue; }`,
and `is_finalized` (lines 231-234) returns true when the input has a final script witness or a final scriptSig. The
module says a finalized input must not receive new partial signatures.

## The issue

This is about the bdk-dev wallet library, not the SHRINCS scheme itself. Every call to `sign_p521` in the tests
that actually run signs a freshly built, unfinalized transaction and only finalizes it afterwards. No running test
ever calls `sign_p521` on an input that is already finalized, so the finalized-input skip at line 326 is never
taken while the tests run.

## Does it matter

If line 326 is changed to drop `is_finalized` and keep only the no-leaves check, every running test still passes,
because no test drives a finalized input into the function. The check that stops the helper from re-signing a
finalized input and re-inserting signature entries is therefore unverified: a change that removes it would not be
caught by the suite.

## What would fix it

Add one test that finalizes a P2MR input, then calls `sign_p521` on that finalized transaction and asserts it adds
no signature and leaves the input unchanged. That test fails if the `is_finalized` part of the line-326 check is
removed.

## Words I introduce

None.

## Detailed write-up

At `PIN-R4-net-wallet` (`shrincsnet/bdk-dev` at `88a2202a87c4cce92db474c5c0c4997ada2d4cab`):

- `p2mr::sign_p521` (`src/p2mr/mod.rs` L314-367) loops over inputs and, at L326, does
  `if is_finalized(psbt, input_index) || !has_leaves(psbt, input_index) { continue; }`. `is_finalized`
  (L231-234) is `input.final_script_witness.is_some() || input.final_script_sig.is_some()`.
- In `tests/p2mr.rs`, every `sign_p521` call (L161, L168, L196, L216, L337, L555-572, L613, L656, L720, L776,
  L929-940) runs on a transaction that has not yet been finalized; `wallet.finalize_psbt` is always called *after*
  signing, and the places that set `final_script_witness` by hand (L347-349, L742-744, L906) do so only to feed the
  verify helpers, never to re-sign.
- `tests/p2mr_vectors.rs` calls `sign_p521` once (L272) on a freshly built PSBT; the file never finalizes.
- `tests/p2mr_regtest.rs` is the only place that signs after finalizing, and its test is `#[ignore]`-d (L204,
  "needs a fresh regtest node"), so it does not run under `cargo test`.
- `sign_p521` has no runnable doctest.

So with the inputs any running test supplies, the `is_finalized` disjunct at L326 is never the reason the loop
`continue`s. A mutant replacing L326 with `if !has_leaves(psbt, input_index)` changes behaviour only on a finalized
input, which no running test provides, so the whole default suite stays green. The identical guard sits in
`sign_pqc` (L414); this finding is about `sign_p521`.

## Limits

Static coverage argument; I did not build bdk-dev or run a mutation tool. The claim is that the branch is
unreachable with the inputs the running tests supply, which the call sites above show directly.
