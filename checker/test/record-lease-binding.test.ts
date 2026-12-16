// A new finding, coverage or graveyard record on a lease branch names that lease in its front-matter `lease`
// (`record.lease-mismatch`). The prior-work citation check leaves out earlier records of the record's own lease, so a
// record that copied another record's lease value was excused from citing it.
import { describe, expect, it } from "vitest";
import { checkRecordTaskBinding, parseBranch, type PrFile } from "../src/pr.ts";
import { checkPriorWorkCitations } from "../src/validate.ts";
import { common, emptyRepo, rec } from "./fixtures.ts";

const branch = parseBranch("t/TASK-000005/12");
const FND = "findings/FND-000401/finding.md";
const GRV = "graveyard/GRV-000401.md";
const COV = "findings/coverage/COV-000401.md";
const added = (path: string): PrFile[] => [{ path, status: "added", bytes: 100 }];
const md = (fm: string) => `---\n${fm}---\nbody\n`;
const rules = (b: ReturnType<typeof parseBranch>, files: PrFile[], contents: Record<string, string>) => checkRecordTaskBinding(b, files, contents).map((i) => i.rule);

describe("a new record names the lease of its branch (record.lease-mismatch)", () => {
  it("parses the lease of the branch", () => {
    expect(branch?.lease).toBe("LSE-000012");
  });
  it("refuses a finding, a graveyard record and a coverage note that name another lease", () => {
    expect(rules(branch, added(FND), { [FND]: md("id: FND-000401\ntask: TASK-000005\nlease: LSE-000999\n") })).toEqual(["record.lease-mismatch"]);
    expect(rules(branch, added(GRV), { [GRV]: md("id: GRV-000401\ntask: TASK-000005\nlease: LSE-000999\n") })).toEqual(["record.lease-mismatch"]);
    expect(rules(branch, added(COV), { [COV]: md("id: COV-000401\ntask: TASK-000005\nlease: LSE-000999\n") })).toEqual(["record.lease-mismatch"]);
  });
  it("passes the branch's own lease in any spelling, and a record with no lease field", () => {
    for (const lease of ["LSE-000012", "LSE-12", "12", "\"LSE-000012\""]) {
      expect(rules(branch, added(GRV), { [GRV]: md(`id: GRV-000401\ntask: TASK-000005\nlease: ${lease}\n`) }), lease).toEqual([]);
    }
    expect(rules(branch, added(GRV), { [GRV]: md("id: GRV-000401\ntask: TASK-000005\n") })).toEqual([]);
  });
  it("binds the lease on a closing branch spelled t/<TASK>/LSE-<n> and on a finding branch", () => {
    const closing = parseBranch("t/TASK-000782/LSE-000729");
    expect(rules(closing, added(GRV), { [GRV]: md("id: GRV-000401\ntask: TASK-000782\nlease: LSE-000729\n") })).toEqual([]);
    expect(rules(closing, added(GRV), { [GRV]: md("id: GRV-000401\ntask: TASK-000782\nlease: LSE-000730\n") })).toEqual(["record.lease-mismatch"]);
    const finding = parseBranch("t/unsolicited-finding/7/FND-000401");
    expect(rules(finding, added(FND), { [FND]: md("id: FND-000401\ntask: unsolicited-finding\nlease: LSE-000008\n") })).toEqual(["record.lease-mismatch"]);
  });
  it("leaves records that are modified, not added, and other paths alone", () => {
    expect(rules(branch, [{ path: GRV, status: "modified", bytes: 100 }], { [GRV]: md("id: GRV-000401\nlease: LSE-000999\n") })).toEqual([]);
    const REV = "reviews/REV-000401.md";
    expect(rules(branch, added(REV), { [REV]: md("id: REV-000401\nlease: LSE-000999\n") })).toEqual([]);
  });

  it("why it matters: copying the earlier record's lease value switches the citation requirement off", () => {
    const agent = { tool: "codex", model: "gpt-6-sol", autonomy: "supervised" as const, operator_reviewed: true, protocol_version: "0.3.9", guardrail_encountered: false };
    const grv = (id: string, created: string, lease: string) => rec(`graveyard/${id}.md`, {
      ...common(id, "graveyard"), created, updated: created, agent, kind: "null-result" as const, subject: "SPC-root", reason_code: "claim-survived" as const,
      what_was_tried: "Checked boundary.", where_it_broke: "Held.", lease, links: [{ type: "about" as const, target: "SPC-root" }],
    });
    const earlier = grv("GRV-000001", "2026-12-14", "LSE-000001");
    const citing = (lease: string) => checkPriorWorkCitations(emptyRepo({ graveyard: [earlier, grv("GRV-000900", "2026-12-16", lease)] as never }))
      .filter((i) => i.path === "graveyard/GRV-000900.md").map((i) => i.rule);
    // Its own lease: the uncited earlier record on the same target is an error.
    expect(citing("LSE-000777")).toEqual(["prior-work.citation-required"]);
    // The earlier record's lease: the validator treats the two as one lease's work and asks for nothing. The gate
    // rule above is what stops a record from carrying that value.
    expect(citing("LSE-000001")).toEqual([]);
    const branch777 = parseBranch("t/TASK-000005/777");
    expect(rules(branch777, added("graveyard/GRV-000900.md"), { "graveyard/GRV-000900.md": md("id: GRV-000900\ntask: TASK-000005\nlease: LSE-000001\n") })).toEqual(["record.lease-mismatch"]);
  });
});
