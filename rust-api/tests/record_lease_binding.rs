//! A new finding, coverage or graveyard record on a lease branch names that lease in its front-matter `lease`
//! (`record.lease-mismatch`). Mirrors checker/test/record-lease-binding.test.ts.
use serde_json::{Value, json};
use shrincs_api::checker::pr::{BranchInfo, check_record_task_binding, parse_branch};

const FND: &str = "findings/FND-000401/finding.md";
const GRV: &str = "graveyard/GRV-000401.md";
const COV: &str = "findings/coverage/COV-000401.md";

fn rules(branch: &BranchInfo, path: &str, data: Value) -> Vec<String> {
    check_record_task_binding(branch, path, &data).into_iter().map(|i| i.rule.to_string()).collect()
}

#[test]
fn parses_the_lease_of_the_branch() {
    assert_eq!(parse_branch("t/TASK-000005/12").unwrap().lease.as_deref(), Some("LSE-000012"));
    assert_eq!(parse_branch("t/TASK-000782/LSE-000729").unwrap().lease.as_deref(), Some("LSE-000729"));
    assert_eq!(parse_branch("t/unsolicited-finding/7/FND-000401").unwrap().lease.as_deref(), Some("LSE-000007"));
    assert_eq!(parse_branch("r/REV-000401").unwrap().lease, None);
}

#[test]
fn refuses_a_record_that_names_another_lease() {
    let branch = parse_branch("t/TASK-000005/12").unwrap();
    for (path, id) in [(FND, "FND-000401"), (GRV, "GRV-000401"), (COV, "COV-000401")] {
        assert_eq!(rules(&branch, path, json!({ "id": id, "task": "TASK-000005", "lease": "LSE-000999" })), ["record.lease-mismatch"], "{path}");
    }
    let issues = check_record_task_binding(&branch, GRV, &json!({ "id": "GRV-000401", "task": "TASK-000005", "lease": "LSE-000999" }));
    assert_eq!(issues[0].message, "this record names lease LSE-000999, but the branch is for LSE-000012");
    let finding = parse_branch("t/unsolicited-finding/7/FND-000401").unwrap();
    assert_eq!(rules(&finding, FND, json!({ "id": "FND-000401", "task": "unsolicited-finding", "lease": "LSE-000008" })), ["record.lease-mismatch"]);
}

#[test]
fn passes_the_own_lease_in_any_spelling_and_a_record_without_one() {
    let branch = parse_branch("t/TASK-000005/12").unwrap();
    for lease in [json!("LSE-000012"), json!("LSE-12"), json!("12"), json!(12), json!(" LSE-000012 ")] {
        assert!(rules(&branch, GRV, json!({ "id": "GRV-000401", "task": "TASK-000005", "lease": lease })).is_empty(), "{lease}");
    }
    assert!(rules(&branch, GRV, json!({ "id": "GRV-000401", "task": "TASK-000005" })).is_empty());
    // A value that is not a lease ID is left to schema validation, as in TypeScript.
    assert!(rules(&branch, GRV, json!({ "id": "GRV-000401", "task": "TASK-000005", "lease": "none" })).is_empty());
}

#[test]
fn leaves_other_paths_and_drafts_without_a_branch_lease_alone() {
    let branch = parse_branch("t/TASK-000005/12").unwrap();
    assert!(rules(&branch, "reviews/REV-000401.md", json!({ "id": "REV-000401", "lease": "LSE-000999" })).is_empty());
    let task_only = BranchInfo { kind: "deliverable", task: Some("TASK-000005".into()), lease: None };
    assert!(rules(&task_only, GRV, json!({ "id": "GRV-000401", "task": "TASK-000005", "lease": "LSE-000999" })).is_empty());
}
