// Shared credential scanner for Git-tracked text files and generated output.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const GOOGLE_API_KEY_SOURCE = "AIza[0-9A-Za-z_-]{20,}";

// Explicit placeholder tokens that look like a key prefix but are safe to commit.
const SAFE_PLACEHOLDER_PATTERN = new RegExp([
  "PASTE",
  "PLACEHOLDER",
  "YOUR[_-]?(?:GOOGLE[_-]?)?(?:MAPS[_-]?)?(?:API[_-]?)?KEY",
  "REPLACE[_-]?ME",
  "CHANGE[_-]?ME",
  "EXAMPLE[_-]?(?:KEY|VALUE)",
  "REDACTED",
  "DO[_-]?NOT[_-]?USE",
].join("|"), "i");

function isSafePlaceholder(token) {
  return SAFE_PLACEHOLDER_PATTERN.test(token);
}

function scanText(text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const pattern = new RegExp(GOOGLE_API_KEY_SOURCE, "g");
    for (const match of line.matchAll(pattern)) {
      if (isSafePlaceholder(match[0])) continue;
      findings.push({ line: index + 1, column: match.index + 1, token: match[0] });
    }
  });
  return findings;
}

function isTextBuffer(buffer) {
  const sample = buffer.subarray(0, 8192);
  return !sample.includes(0);
}

function listGitTrackedFiles(root) {
  const output = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return output.split("\0").filter(Boolean);
}

function scanTrackedFiles(root) {
  const findings = [];
  for (const relativePath of listGitTrackedFiles(root)) {
    const fullPath = path.join(root, relativePath);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) continue;
    const buffer = fs.readFileSync(fullPath);
    if (!isTextBuffer(buffer)) continue;
    for (const finding of scanText(buffer.toString("utf8"))) {
      findings.push({ file: relativePath, ...finding });
    }
  }
  return findings;
}

module.exports = {
  GOOGLE_API_KEY_SOURCE,
  isSafePlaceholder,
  scanText,
  scanTrackedFiles,
};
