import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SHIPPED = ["manifest.json", "src", "assets", "scripts", "LICENSE", "PRIVACY.md", "TRADEMARK_NOTICE.md"];

function build(t, mutate = () => {}, target = "cws") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cruxbeam-pack-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const item of SHIPPED) {
    fs.cpSync(path.join(ROOT, item), path.join(dir, item), { recursive: true });
  }
  mutate(dir);
  const run = spawnSync("python3", [path.join(dir, "scripts/build_store_zip.py"), "--target", target], {
    encoding: "utf8"
  });
  const manifestVersion = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version;
  const zip = path.join(dir, `dist/cruxbeam-${manifestVersion}-${target}.zip`);
  return { status: run.status, stderr: run.stderr, zip: fs.existsSync(zip) ? fs.readFileSync(zip) : null };
}

function editManifest(change) {
  return (dir) => {
    const file = path.join(dir, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    change(manifest);
    fs.writeFileSync(file, JSON.stringify(manifest));
  };
}

test("packager builds a root-manifest ZIP for both stores", (t) => {
  for (const target of ["cws", "edge"]) {
    const result = build(t, undefined, target);
    assert.equal(result.status, 0, result.stderr);
    // The first local file header names manifest.json at the archive root
    assert.equal(result.zip.subarray(30, 43).toString(), "manifest.json");
  }
});

test("packager output does not depend on file timestamps", (t) => {
  const first = build(t);
  const second = build(t, (dir) => fs.utimesSync(path.join(dir, "src/background.js"), 1e9, 1e9));
  assert.ok(first.zip.equals(second.zip));
});

const rejected = {
  "a dotenv file in src": (dir) => fs.writeFileSync(path.join(dir, "src/.env"), "A=1"),
  "a source map": (dir) => fs.writeFileSync(path.join(dir, "src/popup/popup.js.map"), "{}"),
  "a missing PRIVACY.md": (dir) => fs.rmSync(path.join(dir, "PRIVACY.md")),
  "a missing icon": (dir) => fs.rmSync(path.join(dir, "assets/icons/icon-16.png")),
  "a symbolic link": (dir) => fs.symlinkSync(path.join(dir, "LICENSE"), path.join(dir, "src/link.js")),
  "eval": (dir) => fs.appendFileSync(path.join(dir, "src/background.js"), "\neval('1');"),
  "a local path": (dir) => fs.appendFileSync(path.join(dir, "PRIVACY.md"), "\n/Users" + "/someone/x"),
  "an email address": (dir) => fs.appendFileSync(path.join(dir, "PRIVACY.md"), "\nsomeone" + "@example.com"),
  "PNG metadata": (dir) => {
    const file = path.join(dir, "assets/icons/icon-16.png");
    const png = fs.readFileSync(file);
    const text = Buffer.from("\0\0\0\u0001tEXtx\0\0\0\0", "latin1");
    fs.writeFileSync(file, Buffer.concat([png.subarray(0, 33), text, png.subarray(33)]));
  },
  "the author key": editManifest((m) => { m.author = "x"; }),
  "a 133-character description": editManifest((m) => { m.description = "d".repeat(133); }),
  "an extra permission": editManifest((m) => { m.permissions.push("tabs"); }),
  "a broader content script match": editManifest((m) => { m.content_scripts[0].matches = ["<all_urls>"]; }),
  "a weakened CSP": editManifest((m) => { m.content_security_policy.extension_pages += " 'unsafe-eval'"; })
};

for (const [label, mutate] of Object.entries(rejected)) {
  test(`packager rejects ${label}`, (t) => {
    const result = build(t, mutate);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^Packaging failed: /);
    assert.equal(result.zip, null);
  });
}
