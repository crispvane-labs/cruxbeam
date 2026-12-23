import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));

test("manifest.json satisfies MV3, CWS, and Edge Add-ons baseline rules", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.startsWith("Cruxbeam"));
  assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
  assert.equal("author" in manifest, false, "Deprecated author key must be omitted");
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal("host_permissions" in manifest, false, "Redundant host_permissions should be omitted");
  assert.deepEqual(manifest.content_scripts[0].matches, ["https://docs.google.com/spreadsheets/*"]);
  assert.equal(
    manifest.content_security_policy?.extension_pages,
    "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'self'"
  );
  for (const [cmdName, cmdDef] of Object.entries(manifest.commands || {})) {
    assert.equal("suggested_key" in cmdDef, false, `Command ${cmdName} must be unassigned by default`);
  }
});

test("store legal files required by the packager exist at the extension root", () => {
  for (const name of ["LICENSE", "PRIVACY.md", "TRADEMARK_NOTICE.md"]) {
    assert.ok(fs.existsSync(path.join(ROOT, name)), `Missing store file: ${name}`);
  }
});

test("manifest icon and script paths exist on disk", () => {
  for (const iconPath of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(ROOT, iconPath)), `Missing icon: ${iconPath}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(ROOT, manifest.action.default_popup)));
  for (const cs of manifest.content_scripts) {
    for (const jsFile of cs.js) {
      assert.ok(fs.existsSync(path.join(ROOT, jsFile)), `Missing content script: ${jsFile}`);
    }
  }
});
