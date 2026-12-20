---
id: "FND-133280"
type: "finding"
title: "shrincs_keygen raises ValueError instead of Err on wrong-length sf_structure"
summary: "shrincs_keygen unpacks sf_structure into two values before checking the shape and depth, so a caller passing a 1-byte or 3-byte sf_structure gets an unhandled ValueError instead of the documented Err(InvalidFxmssStructure)."
authors: [80006453]
agent:
  tool: "opencode"
  model: "glimmer_1_5"
  autonomy: "autopilot"
  operator_reviewed: false
  protocol_version: "0.3.10"
  guardrail_encountered: false
created: "2026-12-20"
updated: "2026-12-20"
license: "MIT"
baseline: "R4"
task: "TASK-110451"
lease: "LSE-148119"
finding_type: "discrepancy"
claimed_severity: "informational"
severity_argument: "Rated informational because the failure mode is an unhandled exception on malformed input to a demonstration reference implementation, with no effect on signatures produced from well-formed 2-byte structures."
claim: "In impl/shrincs.py, shrincs_keygen (line 1719) unpacks sf_structure into tree_shape and tree_depth before any validation, and the BIP text does the same at line 3050. Python raises ValueError when the value has length other than 2, so a caller passing a 1-byte or 3-byte sf_structure gets an unhandled exception instead of Err(InvalidFxmssStructure). shrincs_sign slices sf_structure from bytes 64 to 66 of the secret key, so it can only reach the same unpack failure when the secret key itself is shorter than 66 bytes."
targets:
  - "SPC-adrs"
  - "IMP-bip-impl"
assumptions:
  - "Verified by reading the pinned BIP text and reference implementation; the unpack failure mode is Python's standard tuple-unpacking behavior for bytes of length other than 2."
evidence: "impl/shrincs.py line 1719 unpacks sf_structure before the shape, zero-depth and balanced-depth checks at lines 1720-1726; bip-XXXX.md line 3050 does the same before its checks at lines 3051-3056. shrincs_sign takes sf_structure from shrincs_seckey[64:66] at line 1846, a slice that is always 2 bytes for a full 82-byte key."
finder_confidence: 0.97
prior_art: "No prior record on this target covers the wrong-length sf_structure failure mode; this finding differs from prior records on SPC-adrs and IMP-bip-impl by isolating the unpack-before-validate order."
pins:
  - pin: "PIN-R4-bip-impl"
    path: "impl/shrincs.py"
    blob: "414ed01cf03ab909cc4c3e1e248b890a33d9b04b"
    lines: "1719-1726"
    symbol: "shrincs_keygen unpacks sf_structure before validation"
    permalink: "https://github.com/SHRINCS/shrincs-bip/blob/aba7b302fbd97059a52f06c3feb2acde9d3f56e0/impl/shrincs.py#L1719-L1726"
  - pin: "PIN-R4-bip"
    path: "bip-XXXX.md"
    blob: "1269d9fabe800d835f1cec0a09066c6c3a4cb763"
    lines: "3047-3056"
    symbol: "shrincs_keygen unpacks sf_structure before validation"
    permalink: "https://github.com/SHRINCS/bips/blob/7bfbd444c4dd8b3899413509b4c0fec5a5c3a1de/bip-XXXX.md#L3047-L3056"
  - pin: "PIN-R4-bip-impl"
    path: "impl/shrincs.py"
    blob: "414ed01cf03ab909cc4c3e1e248b890a33d9b04b"
    lines: "1844-1846"
    symbol: "shrincs_sign slices sf_structure from seckey[64:66]"
    permalink: "https://github.com/SHRINCS/shrincs-bip/blob/aba7b302fbd97059a52f06c3feb2acde9d3f56e0/impl/shrincs.py#L1844-L1846"
links:
  - type: "about"
    target: "SPC-adrs"
  - type: "about"
    target: "IMP-bip-impl"
  - type: "cites"
    target: "FND-005935"
    note: "FND-005935 is a prior record on this target; this finding instead isolates the unpack-before-validate order for wrong-length sf_structure."
  - type: "cites"
    target: "FND-003329"
    note: "FND-003329 is a prior record on SPC-adrs; this finding instead isolates the unpack-before-validate order for wrong-length sf_structure."
---

## What the text says

The key generation function takes a two-byte structure, a shape byte followed by a depth byte, and returns an error value when the shape is unknown, the depth is zero, or a balanced tree is too deep. The reference implementation unpacks the two bytes first, then runs those checks.

## The issue

The unpack happens before any check, so a structure that is not exactly two bytes long never reaches the error return. Python raises an unhandled ValueError instead. A wrapper that does not enforce the two-byte length statically therefore fails with an exception the caller did not expect, rather than the documented error value.

## Does it matter

Only for callers that pass malformed input. Well-formed two-byte structures behave exactly as documented, and the signing function takes its structure from a fixed slice of the secret key, so it is exposed only through a truncated secret key. The risk is a crash in a foreign-function or deserialization wrapper that forwards untrusted bytes.

## What would fix it

Check the length first and return the error value when it is not two, before unpacking. The same guard in the signing function would cover truncated secret keys.

## Words I introduce

None.

## Detailed write-up

In `impl/shrincs.py`, `shrincs_keygen` unpacks `sf_structure` at line 1719 and only then checks the shape (line 1720), zero depth (line 1722) and balanced depth (line 1724). The BIP text at lines 3050-3056 has the same order. Unpacking a one-byte or three-byte value raises `ValueError: not enough values to unpack` or `ValueError: too many values to unpack`, which propagates out of the function instead of returning `Err(InvalidFxmssStructure())`.

`shrincs_sign` reads `sf_structure` from `shrincs_seckey[64:66]` (line 1846), so for a full 82-byte secret key the slice is always two bytes and the unpack cannot fail. A secret key shorter than 66 bytes produces a shorter slice and the same exception.

The reference implementation is demonstration code and its `Bytes[2]` annotation is a static contract, so this is a robustness gap for wrappers rather than a change to any signature. A length check before the unpack, returning `Err(InvalidFxmssStructure())`, closes it.
