// An IMP-* node's stratum comes from the repository it pins, not from how its ID is spelled. Node IDs are lower-case
// (`IMP-famc-quip`) while pin keys are mixed-case (`famC-quip`), and one ID does not spell its key at all
// (`IMP-bdk-hashcover` pins `PIN-EXT-ext-bdk-hashcover`); read by ID, those nodes fell through to `core-protocol`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildLocusIndex,
  classifyPinKey,
  classifyRecordMission,
  classifyTargetIdStratum,
  missionMultiplier,
  parseFrontMatter,
  strataPolicy,
  type CommonFrontMatter,
  type PinRef,
  type PointsPolicy,
  type RecordFile,
} from "../src/index.ts";
import { ROOT, emptyRepo, policy } from "./fixtures.ts";

const sp = strataPolicy(policy);
const pp = policy.points as unknown as PointsPolicy;
const pinKey = (pin: string) => pin.replace(/^PIN-(?:R\d+|EXT)-/, "");

/** The IMP-* nodes on `main`, read straight from graph/implementations/. */
const impDir = join(ROOT, "graph", "implementations");
const impNodes: RecordFile<CommonFrontMatter>[] = readdirSync(impDir)
  .filter((f) => /^IMP-.+\.md$/.test(f))
  .sort()
  .map((f) => {
    const path = `graph/implementations/${f}`;
    const parsed = parseFrontMatter(readFileSync(join(impDir, f), "utf8"), path);
    return { path, data: parsed.data as unknown as CommonFrontMatter, body: parsed.body };
  });
const index = buildLocusIndex(emptyRepo({ nodes: impNodes }), sp);

describe("IMP-* node stratum follows the node's own pin", () => {
  it("every IMP-* node on main is in the stratum of the repository it pins", () => {
    expect(impNodes.length).toBeGreaterThan(20);
    const differing = impNodes
      .map((n) => {
        const first = ((n.data.pins ?? []) as PinRef[])[0];
        return first ? { id: n.data.id, byNode: index.nodeMeta.get(n.data.id)?.stratum, byPin: classifyPinKey(pinKey(first.pin), "", sp) } : null;
      })
      .filter((x) => x !== null && x.byNode !== x.byPin);
    expect(differing).toEqual([]);
  });

  it("classifies the family B, family C and bdk-hashcover implementation nodes as auxiliary-apps", () => {
    for (const id of [
      "IMP-famb-c", "IMP-famb-cpp", "IMP-famb-ledger", "IMP-famb-lock", "IMP-famb-rs", "IMP-famb-simplicity",
      "IMP-famc-hashsig", "IMP-famc-quip", "IMP-bdk-hashcover",
    ]) {
      expect(index.nodeMeta.get(id)?.stratum, id).toBe("auxiliary-apps");
    }
    // Unchanged: spec, proof and multi-role node repositories.
    expect(index.nodeMeta.get("IMP-bip-impl")?.stratum).toBe("core-protocol");
    expect(index.nodeMeta.get("IMP-libshrincs")?.stratum).toBe("core-protocol");
    expect(index.nodeMeta.get("IMP-net-node")?.stratum).toBe("core-consensus");
    expect(index.nodeMeta.get("IMP-net-wallet")?.stratum).toBe("auxiliary-apps");
  });

  it("a record with no pins that targets such a node is classified as auxiliary work, not core-protocol", () => {
    for (const target of ["IMP-famc-quip", "IMP-famb-rs", "IMP-bdk-hashcover"]) {
      const cls = classifyRecordMission({ targets: [target], pins: [] }, index, sp, pp);
      expect(cls.stratum, target).toBe("auxiliary-apps");
      expect(cls.missionTier, target).not.toBe("core-protocol");
      expect(missionMultiplier(pp, cls.missionTier), target).toBeLessThan(pp.mission_multipliers?.["core-protocol"] ?? 0);
    }
    // Repositories outside the inventory-only list take the auxiliary multiplier.
    for (const target of ["IMP-famb-rs", "IMP-bdk-hashcover"]) {
      expect(classifyRecordMission({ targets: [target], pins: [] }, index, sp, pp).missionTier, target).toBe("auxiliary-apps");
    }
  });

  it("uses the node's real pin key for the inventory-only sub-tier, with or without the repository's pin", () => {
    // policy/points.yaml lists famC-quip as inventory-only; the node ID spells it famc-quip.
    expect(pp.inventory_only_pins).toContain("famC-quip");
    expect(classifyRecordMission({ targets: ["IMP-famc-quip"], pins: [] }, index, sp, pp).missionTier).toBe("inventory-only");
    const pinned = classifyRecordMission({ targets: ["IMP-famc-quip"], pins: [{ pin: "PIN-R4-famC-quip", path: "src/lib.rs" } as PinRef] }, index, sp, pp);
    expect(pinned.missionTier).toBe("inventory-only");
  });

  it("matches pin keys without regard to case when no graph index is loaded", () => {
    expect(classifyPinKey("famc-quip", "", sp)).toBe("auxiliary-apps");
    expect(classifyPinKey("famC-quip", "", sp)).toBe("auxiliary-apps");
    expect(classifyPinKey("famb-lock", "", sp)).toBe("auxiliary-apps");
    expect(classifyTargetIdStratum("IMP-famc-hashsig", sp)).toBe("auxiliary-apps");
    expect(classifyTargetIdStratum("IMP-famb-simplicity", sp)).toBe("auxiliary-apps");
    // Unchanged keys.
    expect(classifyPinKey("bip", "", sp)).toBe("core-protocol");
    expect(classifyPinKey("libshrincs-full", "", sp)).toBe("core-protocol");
    expect(classifyPinKey("csm", "", sp)).toBe("core-consensus");
    expect(classifyPinKey("net-node", "", sp)).toBe("core-consensus");
    expect(classifyPinKey("net-wallet", "", sp)).toBe("auxiliary-apps");
  });
});
