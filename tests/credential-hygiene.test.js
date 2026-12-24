const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { isSafePlaceholder, scanText, scanTrackedFiles } = require("./credential-scan");

const root = path.resolve(__dirname, "..");
// Build the fixture at runtime so this test file itself stays clean.
const FAKE_KEY = ["AI", "za", "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7"].join("");
const SAFE_PLACEHOLDER = ["AI", "za", "SyPASTE_YOUR_GOOGLE_MAPS_API_KEY_HERE"].join("");

test("credential scanner accepts safe placeholders", () => {
  assert.equal(isSafePlaceholder(SAFE_PLACEHOLDER), true);
  assert.deepEqual(scanText(`MAPS_API_KEY=${SAFE_PLACEHOLDER}\n`), []);
  assert.deepEqual(scanText("MAPS_API_KEY=PASTE_YOUR_GOOGLE_MAPS_API_KEY_HERE\n"), []);
});

test("credential scanner flags a deliberate fake key pattern", () => {
  const findings = scanText(`const key = "${FAKE_KEY}";\n`);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 1);
  assert.equal(findings[0].token, FAKE_KEY);
});

test("credential scanner scans only Git-tracked text files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cafe-cred-scan-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    fs.writeFileSync(path.join(dir, "safe.txt"), `MAPS_API_KEY=${SAFE_PLACEHOLDER}\n`);
    fs.writeFileSync(path.join(dir, "untracked.txt"), `${FAKE_KEY}\n`);
    fs.writeFileSync(path.join(dir, "binary.bin"), Buffer.concat([Buffer.from([0]), Buffer.from(`\n${FAKE_KEY}\n`)]));
    execFileSync("git", ["add", "safe.txt", "binary.bin"], { cwd: dir });
    assert.deepEqual(scanTrackedFiles(dir), []);

    fs.writeFileSync(path.join(dir, "leak.txt"), `${FAKE_KEY}\n`);
    execFileSync("git", ["add", "leak.txt"], { cwd: dir });
    const findings = scanTrackedFiles(dir);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].file, "leak.txt");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("repository has no real-looking Google API keys in Git-tracked text files", () => {
  const findings = scanTrackedFiles(root);
  const locations = findings.map((f) => `${f.file}:${f.line}:${f.column}`).join(", ");
  assert.equal(findings.length, 0, `Possible real API key found in Git-tracked files: ${locations}`);
});
