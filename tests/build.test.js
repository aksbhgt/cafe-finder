const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const PLACEHOLDER = "PASTE_CI_PLACEHOLDER_KEY";

test("production build includes required files, headers, and only the placeholder key", () => {
  execFileSync(process.execPath, ["build.js"], {
    cwd: root,
    env: { ...process.env, MAPS_API_KEY: PLACEHOLDER },
    stdio: "pipe",
  });

  for (const file of [
    "index.html", "style.css", "app.js", "directions.js", "pwa.js", "sw.js",
    "manifest.json", "config.js", "_headers", "og-image.jpg", "og-image-v2.jpg", "robots.txt",
    "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
    "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
  ]) {
    assert.ok(fs.existsSync(path.join(dist, file)), `missing dist/${file}`);
  }

  const robots = fs.readFileSync(path.join(dist, "robots.txt"), "utf8");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.equal(robots, fs.readFileSync(path.join(root, "robots.txt"), "utf8"));

  function jpegDimensions(file) {
    const buf = fs.readFileSync(file);
    assert.equal(buf[0], 0xff, `dist/${file} is not a JPEG`);
    assert.equal(buf[1], 0xd8, `dist/${file} is not a JPEG`);
    assert.equal(buf.at(-2), 0xff, `dist/${file} is not a complete JPEG`);
    assert.equal(buf.at(-1), 0xd9, `dist/${file} is not a complete JPEG`);
    for (let i = 2; i < buf.length - 9; i++) {
      if (buf[i] !== 0xff) continue;
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
    }
    assert.fail(`dist/${file} has no JPEG dimensions`);
  }
  const ogImage = path.join(dist, "og-image.jpg");
  const ogImageV2 = path.join(dist, "og-image-v2.jpg");
  assert.deepEqual(jpegDimensions(ogImage), { width: 1200, height: 630 });
  assert.deepEqual(fs.readFileSync(ogImage), fs.readFileSync(path.join(root, "og-image.jpg")));
  assert.deepEqual(jpegDimensions(ogImageV2), { width: 1200, height: 630 });
  assert.deepEqual(fs.readFileSync(ogImageV2), fs.readFileSync(path.join(root, "og-image-v2.jpg")));
  assert.deepEqual(fs.readFileSync(ogImageV2), fs.readFileSync(ogImage));

  const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  assert.match(html, /<meta property="og:image" content="https:\/\/cafe-finder\.pages\.dev\/og-image-v2\.jpg">/);
  assert.match(html, /<meta property="og:image:type" content="image\/jpeg">/);
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/cafe-finder\.pages\.dev\/og-image-v2\.jpg">/);

  const config = fs.readFileSync(path.join(dist, "config.js"), "utf8");
  assert.match(config, /PASTE_CI_PLACEHOLDER_KEY/);
  assert.doesNotMatch(config, /AIza[0-9A-Za-z_-]{20,}/);

  const headers = fs.readFileSync(path.join(dist, "_headers"), "utf8");
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
  assert.match(headers, /X-Frame-Options: DENY/);
  assert.match(headers, /Permissions-Policy: .*geolocation=\(self\)/);
  assert.match(headers, /Content-Security-Policy-Report-Only: /);
  assert.doesNotMatch(headers, /Strict-Transport-Security/i);

  const csp = headers.match(/Content-Security-Policy-Report-Only: ([^\r\n]+)/)?.[1] || "";
  assert.doesNotMatch(csp, /\*\./, "CSP should not contain wildcard origins");
  assert.doesNotMatch(csp, /'unsafe-eval'/, "CSP should not allow unsafe-eval");
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, "script-src should not allow unsafe-inline");
  assert.match(csp, /connect-src[^;]*https:\/\/places\.googleapis\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/routes\.googleapis\.com/);
  assert.match(csp, /img-src[^;]*https:\/\/lh3\.googleusercontent\.com/);

  const sourceHeaders = fs.readFileSync(path.join(root, "_headers"), "utf8");
  assert.equal(headers, sourceHeaders);

  const serviceWorker = fs.readFileSync(path.join(dist, "sw.js"), "utf8");
  assert.match(serviceWorker, /cafe-finder-[a-f0-9]{8}/);

  const keyPattern = /AIza[0-9A-Za-z_-]{20,}/;
  for (const file of fs.readdirSync(dist, { recursive: true })) {
    const full = path.join(dist, file);
    if (!fs.statSync(full).isFile()) continue;
    if (!/\.(html|js|css|json|txt|xml|svg)$/i.test(file) && path.basename(file) !== "_headers") continue;
    assert.doesNotMatch(fs.readFileSync(full, "utf8"), keyPattern, `credential pattern in dist/${file}`);
  }
});
