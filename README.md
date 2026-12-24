# Cafe Finder

Cafe discovery by vibe, with in-app directions. Plain HTML, CSS and JavaScript, installable as a PWA.

## Run locally
1. Get a key (no card): https://developers.google.com/maps/demo-key (personal Google account).
2. `cp .env.example .env` and replace the placeholder with your key. Never commit `.env` or a local `config.js`.
3. `npm start`, then open http://localhost:8000. No packages to install; `npm start` runs the production build into `dist/` and serves that folder.

`npm run build` only builds `dist/` (including `config.js` and `_headers`). A local, untracked `config.js` also works as a build-time key fallback.

On Windows without `python` on PATH: `npm run build`, then `py -m http.server 8000 -d dist`.

## Test and build
- `npm run build` — creates `dist/` and writes `dist/config.js` from `MAPS_API_KEY`.
- `npm test` — runs the build, geolocation, and credential hygiene tests using Node's built-in test runner.
- `node tests/verify-build.js` — checks the generated `dist/` files, headers, and absence of credential patterns in `dist/` and Git-tracked files.

GitHub Actions runs these checks on pushes and pull requests using a harmless placeholder key, plus `npm audit`.

## Deploy with GitHub and Cloudflare Pages
1. Create an empty repository on GitHub, then in this folder:
   ```
   git init
   git add .
   git commit -m "Cafe Finder"
   git branch -M main
   git remote add origin https://github.com/YOUR_NAME/cafe-finder.git
   git push -u origin main
   ```
2. Cloudflare dashboard: Workers & Pages > Create > Pages > Connect to Git, pick the repository.
3. Framework preset: None. Build command: `npm run build`. Output directory: `dist`.
4. Add the environment variable `MAPS_API_KEY`, then deploy. Every push redeploys.

## Security headers and CSP
`_headers` is copied into `dist/` by `build.js`. It sets `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` (geolocation allowed for this site only), and a CSP in **Report-Only** mode.

Before enforcing the CSP, deploy to a preview (or serve locally) and exercise all features: search, map tiles, markers, photos, directions/routes, and Google Fonts. Open the browser DevTools console and review CSP violation reports. If any required Google domain is blocked, update the directives in `_headers`; once violations are clean, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy`. Do not add HSTS until you have verified how it would affect every subdomain.

## Privacy
- Location is requested only when you choose "Near me", directions, or live following.
- Saved cafes and notes stay in this browser's local storage; there are no accounts or cross-device sync.
- Google Maps, Places, and Routes services receive the requests needed to show cafes and directions.

## Install as an app
Android/desktop: tap "Install app". iPhone: open in Safari, Share, Add to Home Screen.

## Good to know
- The browser must receive the Maps key, so visitors can see it. It stays out of Git.
  Restrict it to your site's address in Google Cloud Console if your key allows it.
- The Demo Key allows 100 requests per day per API, shared by all visitors, and is for
  prototyping only. A public launch needs a key with billing.
- The Demo Key returns no user photos or reviews, so cards show illustrations. Tap a card to
  see photos on Google Maps. A billed key that returns photos shows them automatically.
- Directions show the route, steps and your live position. There is no voice guidance or
  automatic rerouting. Don't use it while driving.
- Offline, the app opens and your saved list and notes remain. Maps and search need a connection.
