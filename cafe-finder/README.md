# Cafe Finder

Cafe discovery by vibe, with in-app directions. Plain HTML, CSS and JavaScript, installable as a PWA.

## Run locally
1. Get a key (no card): https://developers.google.com/maps/demo-key (personal Google account).
2. `cp .env.example .env` and put the key in it. An existing `config.js` also works.
3. `npm start`, then open http://localhost:8000. No packages to install.

On Windows without `python` on PATH: `npm run build`, then `py -m http.server 8000 -d dist`.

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
