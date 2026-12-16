// The mission-scope gate (rule B) lets a finding that targets a core ecosystem library cite the node for comparison.
// The exemption follows `policy/strata.yaml` `core_library_pin_keys` (bdk-dev `net-wallet` and rust-miniscript-dev
// `net-miniscript`), the same list the points classifier uses; before, only `net-wallet` targets were exempt.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import {
  buildLocusIndex, checkFindingMissionScope, classifyRecordMission, parseBranch, parseFrontMatter, strataPolicy,
  type CommonFrontMatter, type PinRef, type PointsPolicy, type RecordFile,
} from "../src/index.ts";
import { ROOT, emptyRepo, policy } from "./fixtures.ts";

const FND_PATH = "findings/FND-090001/finding.md";
const PROSE = {
  title: "Sorted multisig key order differs for uncompressed keys",
  summary: "Key comparison uses the compressed form.",
  claim: "The sorted order differs from the serialized-byte order.",
};

function scopeRules(data: Record<string, unknown>, p = policy): string[] {
  const md = `---\n${stringify({
    id: "FND-090001", type: "finding", baseline: "R4", task: "TASK-000001", lease: "LSE-000007", finding_type: "impl-bug", claimed_severity: "low",
    ...PROSE, ...data,
  })}---\nDetails.\n`;
  return checkFindingMissionScope({ [FND_PATH]: md }, [{ path: FND_PATH, status: "added", bytes: md.length }], p, { branch: parseBranch("t/TASK-000001/7/FND-090001") })
    .map((i) => i.rule);
}

const miniscriptCitingNode = {
  targets: ["IMP-net-miniscript"],
  pins: [
    { pin: "PIN-R4-net-miniscript", path: "src/miniscript/astelem.rs", symbol: "Terminal::Multi::encode" },
    { pin: "PIN-R4-net-node", path: "src/script/descriptor.cpp", symbol: "MultisigDescriptor::MakeScripts" },
  ],
  links: [{ type: "cites", target: "IMP-net-node" }],
};

describe("finding mission-scope gate: core ecosystem libraries may cite the node", () => {
  it("the strata and points policies name the same core libraries", () => {
    const fromStrata = [...(policy.strata?.core_library_pin_keys ?? [])].sort();
    const fromPoints = [...((policy.points as unknown as PointsPolicy).core_library_pins ?? [])].sort();
    expect(fromStrata).toEqual(["net-miniscript", "net-wallet"]);
    expect(fromPoints).toEqual(fromStrata);
  });

  it("passes a net-miniscript finding that pins and cites the node, as it already passed a net-wallet one", () => {
    expect(scopeRules(miniscriptCitingNode)).toEqual([]);
    expect(scopeRules({
      targets: ["COD-net-miniscript-psbt-signatures", "IMP-net-miniscript"],
      pins: [{ pin: "PIN-R4-net-miniscript", path: "src/psbt/finalizer.rs" }, { pin: "PIN-R4-net-node", path: "src/policy/policy.cpp" }],
      links: [],
    })).toEqual([]);
    expect(scopeRules({
      targets: ["IMP-net-wallet"],
      pins: [{ pin: "PIN-R4-net-wallet", path: "crates/wallet/src/psbt/mod.rs" }],
      links: [{ type: "cites", target: "IMP-net-node" }],
    })).toEqual([]);
  });

  it("agrees with the points classifier, which puts the same finding in the core-libraries tier", () => {
    // Settlement classifies with the graph index; load the two implementation nodes the finding names.
    const node = (id: string): RecordFile<CommonFrontMatter> => {
      const path = `graph/implementations/${id}.md`;
      const parsed = parseFrontMatter(readFileSync(join(ROOT, path), "utf8"), path);
      return { path, data: parsed.data as unknown as CommonFrontMatter, body: parsed.body };
    };
    const sp = strataPolicy(policy);
    const index = buildLocusIndex(emptyRepo({ nodes: [node("IMP-net-miniscript"), node("IMP-net-node")] }), sp);
    const cls = classifyRecordMission(
      { id: "FND-090001", targets: miniscriptCitingNode.targets, pins: miniscriptCitingNode.pins as PinRef[], links: miniscriptCitingNode.links, findingType: "impl-bug", ...PROSE },
      index,
      sp,
      policy.points as unknown as PointsPolicy,
    );
    expect(cls.missionTier).toBe("core-libraries");
  });

  it("still rejects a generic node finding, and one that only links a library without targeting it", () => {
    expect(scopeRules({
      targets: ["IMP-net-node"],
      pins: [{ pin: "PIN-R4-net-node", path: "src/policy/policy.cpp", symbol: "IsStandardTx" }],
      links: [],
    })).toEqual(["finding.out-of-scope-generic-node"]);
    expect(scopeRules({
      targets: ["IMP-net-node"],
      pins: [{ pin: "PIN-R4-net-node", path: "src/policy/policy.cpp", symbol: "IsStandardTx" }],
      links: [{ type: "cites", target: "IMP-net-miniscript" }],
    })).toEqual(["finding.out-of-scope-generic-node"]);
  });

  it("reads the library list from policy: a library the policy does not name is not exempt", () => {
    const walletOnly = { ...policy, strata: { ...policy.strata, core_library_pin_keys: ["net-wallet"] } } as typeof policy;
    expect(scopeRules(miniscriptCitingNode, walletOnly)).toEqual(["finding.out-of-scope-generic-node"]);
  });
});
