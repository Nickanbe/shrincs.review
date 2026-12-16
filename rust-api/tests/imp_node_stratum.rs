//! An IMP-* node's stratum comes from the repository it pins, not from how its ID is spelled.
//! Mirrors checker/test/imp-node-stratum.test.ts.
mod common;
use serde_json::{Value, json};
use shrincs_api::checker::{frontmatter::parse_front_matter, loader, locus::{classify_curated_node, classify_target_id_stratum, strip_pin}, model::RecordFile};
use std::fs;

fn node(id: &str, pins: Value) -> RecordFile {
    RecordFile { path: format!("graph/implementations/{id}.md"), data: json!({ "id": id, "type": "implementation", "pins": pins }), body: String::new() }
}

#[test]
fn every_imp_node_on_main_is_in_the_stratum_of_the_repository_it_pins() {
    let checkout = common::checkout();
    let policy = loader::load_policy(checkout).unwrap();
    let dir = checkout.join("graph/implementations");
    let mut names: Vec<String> = fs::read_dir(&dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).filter(|f| f.starts_with("IMP-") && f.ends_with(".md")).collect();
    names.sort();
    assert!(names.len() > 20, "{} IMP nodes", names.len());
    let mut differing = vec![];
    for name in names {
        let path = format!("graph/implementations/{name}");
        let (data, body) = parse_front_matter(&fs::read_to_string(dir.join(&name)).unwrap(), &path).unwrap();
        let n = RecordFile { path, data, body };
        let Some(pin) = n.get("pins").and_then(Value::as_array).and_then(|p| p.first()).and_then(|p| p.get("pin")).and_then(Value::as_str) else { continue };
        let (by_node, by_pin) = (classify_curated_node(&n, &policy).unwrap(), classify_target_id_stratum(&format!("PIN-EXT-{}", strip_pin(pin)), &policy).unwrap());
        if by_node != by_pin {
            differing.push(format!("{}: node {by_node}, pin {by_pin}", n.str("id").unwrap_or("?")));
        }
    }
    assert!(differing.is_empty(), "{differing:?}");
}

#[test]
fn the_own_pin_decides_and_the_id_is_the_fallback() {
    let policy = loader::load_policy(common::checkout()).unwrap();
    let stratum = |n: &RecordFile| classify_curated_node(n, &policy).unwrap();
    // The ID does not spell the pin key: read by ID this node fell through to core-protocol.
    assert_eq!(stratum(&node("IMP-bdk-hashcover", json!([{ "pin": "PIN-EXT-ext-bdk-hashcover", "path": "src/lib.rs" }]))), "auxiliary-apps");
    assert_eq!(stratum(&node("IMP-famc-quip", json!([{ "pin": "PIN-R1-famC-quip", "path": "README.md" }]))), "auxiliary-apps");
    // Unchanged: spec, proof and multi-role node repositories; path and symbol of the pin are not used.
    assert_eq!(stratum(&node("IMP-bip-impl", json!([{ "pin": "PIN-R4-bip-impl", "path": "impl/shrincs.py" }]))), "core-protocol");
    assert_eq!(stratum(&node("IMP-libshrincs", json!([{ "pin": "PIN-R4-libshrincs", "path": "src/wots.c" }]))), "core-protocol");
    assert_eq!(stratum(&node("IMP-net-node", json!([{ "pin": "PIN-R4-net-node", "path": "src/qt/walletmodel.cpp" }]))), "core-consensus");
    // No pin: the ID is the key, as before.
    assert_eq!(stratum(&node("IMP-net-node", json!([]))), "core-consensus");
    assert_eq!(stratum(&node("IMP-net-explorer", json!([]))), stratum(&node("IMP-net-explorer", json!([{ "pin": "PIN-R4-net-explorer", "path": "x" }]))));
    // A pin entry without a pin ID is a broken record, as for the other node kinds.
    assert!(classify_curated_node(&node("IMP-net-node", json!([{ "path": "x" }])), &policy).is_err());
}
