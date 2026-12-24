// Production build: copies the app to dist/ and writes config.js from MAPS_API_KEY.
const fs = require("fs");
const crypto = require("crypto");

function findKey() {
  if (process.env.MAPS_API_KEY) return process.env.MAPS_API_KEY;
  for (const [file, pattern] of [[".env", /^MAPS_API_KEY=(.+)$/m], ["config.js", /API_KEY:\s*"([^"]+)"/]]) {
    const value = fs.existsSync(file) && fs.readFileSync(file, "utf8").match(pattern)?.[1].trim();
    if (value && !value.startsWith("PASTE")) return value;
  }
}

const key = findKey();
if (!key) {
  console.error("Build failed: set MAPS_API_KEY (environment variable or .env).");
  process.exit(1);
}

const files = ["index.html", "style.css", "app.js", "directions.js", "pwa.js", "sw.js", "manifest.json", "_headers", "og-image.jpg", "og-image-v2.jpg", "robots.txt"];
fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist");
files.forEach((f) => fs.copyFileSync(f, `dist/${f}`));
fs.cpSync("icons", "dist/icons", { recursive: true });
fs.writeFileSync("dist/config.js", `window.CONFIG = { API_KEY: ${JSON.stringify(key)} };\n`);

// New cache name whenever any file changes
const hash = crypto.createHash("sha1");
[...files, "config.js"].forEach((f) => hash.update(fs.readFileSync(`dist/${f}`)));
const sw = fs.readFileSync("dist/sw.js", "utf8").replace("cafe-finder-v1", `cafe-finder-${hash.digest("hex").slice(0, 8)}`);
fs.writeFileSync("dist/sw.js", sw);
console.log("Built dist/");
