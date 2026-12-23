import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";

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

function editText(dir, name, from, to) {
  const file = path.join(dir, name);
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes(from));
  fs.writeFileSync(file, text.replace(from, to));
}

function editManifest(change) {
  return (dir) => {
    const file = path.join(dir, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    change(manifest);
    fs.writeFileSync(file, JSON.stringify(manifest));
  };
}

function makePngChunk(type, payload) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(payload.length, 0);
  header.write(type, 4, 4, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(zlib.crc32(Buffer.concat([header.subarray(4), payload])) >>> 0, 0);
  return Buffer.concat([header, payload, crcBuf]);
}

test("packager builds a root-manifest ZIP for Chrome, Edge, and Firefox", (t) => {
  for (const target of ["cws", "edge", "firefox"]) {
    const result = build(t, undefined, target);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.zip.subarray(30, 43).toString(), "manifest.json");
  }
});

test("firefox target adapts manifest for Gecko MV3 with zero-data declaration", (t) => {
  const result = build(t, undefined, "firefox");
  assert.equal(result.status, 0, result.stderr);
  const tmpZip = path.join(os.tmpdir(), `cruxbeam-ff-test-${process.pid}.zip`);
  t.after(() => fs.rmSync(tmpZip, { force: true }));
  fs.writeFileSync(tmpZip, result.zip);
  const out = spawnSync(
    "python3",
    ["-c", "import sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); print(z.read('manifest.json').decode())", tmpZip],
    { encoding: "utf8" }
  );
  assert.equal(out.status, 0, out.stderr);
  const manifest = JSON.parse(out.stdout);
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.length <= 45, `Firefox name exceeds 45 chars: ${manifest.name}`);
  assert.deepEqual(manifest.background, { scripts: ["src/background.js"], type: "module" });
  assert.equal(manifest.background.service_worker, undefined);
  assert.deepEqual(manifest.browser_specific_settings, {
    gecko: {
      id: "{d8c4a19e-7b2f-4e65-9a38-5c1f6e2d8b40}",
      strict_min_version: "142.0",
      data_collection_permissions: { required: ["none"] }
    }
  });
});

test("packager output does not depend on file timestamps", (t) => {
  const first = build(t);
  const second = build(t, (dir) => fs.utimesSync(path.join(dir, "src/background.js"), 1e9, 1e9));
  assert.ok(first.zip.equals(second.zip));
});

test("a failed build removes the ZIP left by an earlier successful build", (t) => {
  const result = build(t, (dir) => {
    const first = spawnSync("python3", [path.join(dir, "scripts/build_store_zip.py"), "--target", "cws"]);
    assert.equal(first.status, 0);
    fs.appendFileSync(path.join(dir, "src/background.js"), "\neval('1');");
  });
  assert.equal(result.status, 1);
  assert.equal(result.zip, null);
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
  "an inline script": (dir) => editText(dir, "src/popup/popup.html", "</main>", "<script>alert(1)</script></main>"),
  "an inline event handler": (dir) => editText(dir, "src/popup/popup.html", "<main", '<main onclick="x()"'),
  "an inline style": (dir) => editText(dir, "src/popup/popup.html", "<main", '<main style="color:red"'),
  "a remote stylesheet import": (dir) => fs.appendFileSync(path.join(dir, "src/popup/popup.css"), "\n@import url(https://example.com/a.css);"),
  "a remote module in a template literal": (dir) => fs.appendFileSync(path.join(dir, "src/background.js"), "\nimport(`https://example.com/a.js`);"),
  "a network request": (dir) => fs.appendFileSync(path.join(dir, "src/background.js"), "\nfetch('/x');"),
  "a stylesheet the popup needs going missing": (dir) => fs.rmSync(path.join(dir, "src/popup/popup.css")),
  "an imported module going missing": (dir) => fs.rmSync(path.join(dir, "src/shared/storage.js")),
  "PNG metadata": (dir) => {
    const file = path.join(dir, "assets/icons/icon-16.png");
    const png = fs.readFileSync(file);
    const textChunk = makePngChunk("tEXt", Buffer.from("x", "ascii"));
    fs.writeFileSync(file, Buffer.concat([png.subarray(0, 33), textChunk, png.subarray(33)]));
  },
  "a corrupted PNG checksum": (dir) => {
    const file = path.join(dir, "assets/icons/icon-16.png");
    const png = Buffer.from(fs.readFileSync(file));
    png[29] ^= 0xff; // Flip a byte in IHDR CRC
    fs.writeFileSync(file, png);
  },
  "the author key": editManifest((m) => { m.author = "x"; }),
  "a 133-character description": editManifest((m) => { m.description = "d".repeat(133); }),
  "an extra permission": editManifest((m) => { m.permissions.push("tabs"); }),
  "empty permissions": editManifest((m) => { m.permissions = []; }),
  "host_permissions re-added": editManifest((m) => { m.host_permissions = ["https://docs.google.com/spreadsheets/*"]; }),
  "a broader content script match": editManifest((m) => { m.content_scripts[0].matches = ["<all_urls>"]; }),
  "an unreviewed manifest key": editManifest((m) => { m.sandbox = { pages: ["src/popup/popup.html"] }; }),
  "a content script in the page's own world": editManifest((m) => { m.content_scripts[0].world = "MAIN"; }),
  "all_frames enabled": editManifest((m) => { m.content_scripts[0].all_frames = true; }),
  "a weakened CSP": editManifest((m) => { m.content_security_policy.extension_pages += " 'unsafe-eval'"; })
};

const reasons = {
  "a dotenv file in src": /unexpected file: src\/\.env/,
  "a source map": /unexpected file: src\/popup\/popup\.js\.map/,
  "a missing PRIVACY.md": /required path is missing: PRIVACY\.md/,
  "a missing icon": /referenced file is missing: assets\/icons\/icon-16\.png/,
  "a symbolic link": /symbolic link is not allowed/,
  "eval": /dynamic code execution/,
  "a local path": /local filesystem path/,
  "an email address": /email address/,
  "an inline script": /inline script/,
  "an inline event handler": /inline script/,
  "an inline style": /inline style/,
  "a remote stylesheet import": /remote stylesheet/,
  "a remote module in a template literal": /remote script/,
  "a network request": /network request/,
  "a stylesheet the popup needs going missing": /refers to a missing file: popup\.css/,
  "an imported module going missing": /refers to a missing file: \S*shared\/storage\.js/,
  "PNG metadata": /metadata chunk b'tEXt'/,
  "a corrupted PNG checksum": /invalid PNG checksum/,
  "the author key": /"author" key/,
  "a 133-character description": /description must be/,
  "an extra permission": /unapproved permission/,
  "empty permissions": /unapproved permission/,
  "host_permissions re-added": /host_permissions must be omitted/,
  "a broader content script match": /unapproved host access/,
  "an unreviewed manifest key": /unapproved key: sandbox/,
  "a content script in the page's own world": /unapproved content script key: world/,
  "all_frames enabled": /unapproved content script key: all_frames/,
  "a weakened CSP": /content_security_policy/
};

for (const [label, mutate] of Object.entries(rejected)) {
  test(`packager rejects ${label}`, (t) => {
    const result = build(t, mutate);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^Packaging failed: /);
    assert.match(result.stderr, reasons[label]);
    assert.equal(result.zip, null);
  });
}
