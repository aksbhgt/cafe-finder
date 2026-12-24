# ☕ Cafe Finder

**Find your next corner table.**

Cafe Finder helps you discover cafes based on your mood, explore nearby places, and get directions — all in one lightweight, installable web app.

[Live Website](https://cafe-finder.pages.dev/) · [GitHub Repository](https://github.com/aksbhgt/cafe-finder)

---

## ✨ Features

- **Discover by vibe** — Find cafes based on your mood and preferences.
- **Smart search** — Search by cafe name, keyword, area, or city.
- **Nearby discovery** — Find cafes around your current location.
- **Interactive map** — Explore cafe locations using Google Maps.
- **Filters** — Filter by category, price range, distance, and availability.
- **Cafe details** — Explore available photos and place information.
- **Saved cafes** — Save your favourite places and keep personal notes.
- **Surprise me** — Discover a random cafe.
- **Meet in the middle** — Find a convenient meeting point.
- **In-app directions** — View routes, steps, and live location.
- **Progressive Web App** — Install Cafe Finder on supported devices.

## 🛠️ Built With

- HTML5
- CSS3
- Vanilla JavaScript
- Google Maps JavaScript API
- Google Places API
- Google Routes API
- Service Workers
- Web App Manifest

No frontend framework or application backend is required.

## 🚀 Run Locally

### Requirements

- Node.js
- A Google Maps API key

### Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/aksbhgt/cafe-finder.git
   cd cafe-finder
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env
   ```

3. Add your Google Maps API key to `.env`:

   ```env
   MAPS_API_KEY=your_google_maps_api_key
   ```

4. Start the application:

   ```bash
   npm start
   ```

5. Open:

   [http://localhost:8000](http://localhost:8000)

`npm start` builds the production files into `dist/` and serves that directory locally.

No separate package installation is required for the current project.

**Windows alternative:** If Python is not available as `python`, run:

```bash
npm run build
py -m http.server 8000 -d dist
```

## 🧪 Testing & Build

| Command | Purpose |
|---|---|
| `npm start` | Build and serve locally |
| `npm run build` | Generate production files in `dist/` |
| `npm test` | Run automated tests |
| `node tests/verify-build.js` | Verify production output and security checks |

The automated tests cover build output, geolocation behavior, and credential hygiene.

GitHub Actions runs the project checks on pushes and pull requests, including `npm audit`.

## 🌐 Deployment

Cafe Finder is hosted using **Cloudflare Pages** and connected to GitHub.

- **Hosting:** Cloudflare Pages
- **Repository:** GitHub
- **Branch:** `main`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variable:** `MAPS_API_KEY`

Every push to the connected production branch triggers a new deployment.

Live application: https://cafe-finder.pages.dev/

## 🔐 Security

Security is treated as part of the application, not an afterthought.

- API credentials are kept out of Git.
- `.env` and local `config.js` files are excluded from version control.
- Google Maps API keys should be restricted through Google Cloud Console.
- Production responses include security headers.
- Content Security Policy is currently configured in Report-Only mode for compatibility testing.
- Automated credential scanning helps prevent accidental secret exposure.
- GitHub Actions performs automated validation and dependency auditing.

The Google Maps browser key is necessarily visible to visitors. It must be restricted to the intended website origin and only the required APIs should be enabled.

## 🔒 Privacy

Cafe Finder is designed to minimize data collection.

- Location is requested only when you explicitly use location-dependent features.
- Saved cafes and personal notes are stored locally in your browser.
- There are no user accounts or cross-device synchronization.
- Cafe Finder does not operate its own backend to store user locations or saved cafes.
- Google Maps services receive the requests necessary to provide maps, places, and directions.

## 📱 Install Cafe Finder

Cafe Finder supports installation as a Progressive Web App.

- **Android:** Use the browser's Install App option.
- **Desktop:** Select Install App in a supported browser.
- **iPhone/iPad:** Open the website in Safari, select Share, and choose Add to Home Screen.

## ⚠️ Important Notes

- Google Maps functionality requires a valid API key.
- Google's demo key is intended for prototyping and has usage limitations.
- Some place photos and reviews require an appropriately configured, billed Google Maps API key.
- Offline access preserves the app shell and locally saved information, but maps and search require an internet connection.
- Directions provide route information and steps, but do not provide voice navigation or automatic rerouting. Do not interact with the app while driving.

---

## 👨‍💻 Author

**Akash Bhagat**

- GitHub: [@aksbhgt](https://github.com/aksbhgt)

---

*Built to make finding your next favourite cafe a little easier.*
