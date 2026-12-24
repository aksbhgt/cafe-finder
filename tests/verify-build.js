// Verifies dist/ output and checks for accidental credential leaks.
const fs = require("fs");
const path = require("path");
const { scanTrackedFiles } = require("./credential-scan");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const required = [
  "index.html", "style.css", "app.js", "directions.js", "pwa.js", "sw.js",
  "manifest.json", "config.js", "_headers", "og-image.jpg", "og-image-v2.jpg", "robots.txt",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];

const missing = required.filter((file) => !fs.existsSync(path.join(dist, file)));
if (missing.length) {
  console.error(`Build output is missing: ${missing.join(", ")}`);
  process.exit(1);
}

const headers = fs.readFileSync(path.join(dist, "_headers"), "utf8");
for (const header of [
  "X-Content-Type-Options: nosniff",
  "Referrer-Policy: strict-origin-when-cross-origin",
  "X-Frame-Options: DENY",
  "Permissions-Policy:",
  "Content-Security-Policy-Report-Only:",
]) {
  if (!headers.includes(header)) {
    console.error(`_headers is missing required header: ${header}`);
    process.exit(1);
  }
}

const keyPattern = /AIza[0-9A-Za-z_-]{20,}/;
const textExtensions = /\.(html|js|css|json|txt|xml|svg|webmanifest)$/i;
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
const leaks = walk(dist).filter((file) => {
  const name = path.basename(file);
  if (name !== "_headers" && !textExtensions.test(name)) return false;
  return keyPattern.test(fs.readFileSync(file, "utf8"));
});
if (leaks.length) {
  console.error(`Possible real API key found in generated output: ${leaks.map((f) => path.relative(root, f)).join(", ")}`);
  process.exit(1);
}

const trackedFindings = scanTrackedFiles(root);
if (trackedFindings.length) {
  console.error(`Possible real API key found in Git-tracked files: ${trackedFindings
    .map((f) => `${f.file}:${f.line}:${f.column}`).join(", ")}`);
  process.exit(1);
}

console.log(`Verified dist/: ${required.length} required files, security headers present, no real API key patterns in generated output or Git-tracked files.`);
