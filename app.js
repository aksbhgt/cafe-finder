const $ = (id) => document.getElementById(id);
const FAV_KEY = "cafeFinder.favorites";
const NOTES_KEY = "cafeFinder.notes";

// Field sets, richest first. If the key rejects one, the next is tried.
const BASE_FIELDS = ["id", "displayName", "location", "formattedAddress", "googleMapsURI",
  "regularOpeningHours", "utcOffsetMinutes", "businessStatus", "types"];
const FIELD_TIERS = [
  [...BASE_FIELDS, "rating", "userRatingCount", "priceLevel", "photos", "websiteURI", "nationalPhoneNumber"],
  [...BASE_FIELDS, "rating", "userRatingCount", "priceLevel"],
  [...BASE_FIELDS, "rating", "userRatingCount"],
  BASE_FIELDS,
];

// query: what Google is asked for. keep: extra check on real data.
const VIBES = [
  { label: "☕ Yapping Corner", query: "cafe to hang out and chat with friends" },
  { label: "📚 Main Character Study", query: "quiet cafe for studying and working" },
  { label: "🍵 Matcha Run", query: "matcha speciality drinks cafe" },
  { label: "💻 Plug-In Friendly", query: "laptop friendly cafe with wifi and charging" },
  { label: "🌙 Late Night", query: "late night cafe", keep: isLateNight,
    note: "Showing places that close at 10 pm or later today." },
  { label: "🥐 Bakery & Brunch", query: "bakery and brunch cafe" },
  { label: "🌿 Aesthetic Spots", query: "aesthetic cafe with beautiful interior" },
  { label: "❤️ Date Night", query: "romantic cafe for a date" },
];

let map, Place, AdvancedMarkerElement, userMarker, friendMarker;
let center = null;      // your position, or the area you chose
let friend = null;
let meetMode = false;
let vibe = null;
let cafes = [];
let markers = [];
let picks = [];
let requestNo = 0;
let tier = 0;
const seen = new Map();        // id -> cafe, this visit only
const searchCache = new Map(); // saves the daily quota
const favorites = new Set(read(FAV_KEY, []));
const notes = read(NOTES_KEY, {});

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, onClick, className) {
  const b = el("button", text, className);
  b.type = "button";
  b.onclick = (e) => { e.stopPropagation(); onClick(b); };
  return b;
}
function link(text, href) {
  const a = el("a", text);
  Object.assign(a, { href, target: "_blank", rel: "noopener noreferrer" });
  return a;
}
function setStatus(message) { $("status").textContent = message; }
function showBanner(message) { $("banner").textContent = message || ""; $("banner").hidden = !message; }
function emptyState(title, text, action) {
  const li = el("li", "", "empty");
  li.append(el("h3", title), el("p", text));
  if (action) li.append(action);
  return li;
}

/* ---------- views ---------- */
function setView(view) {
  document.body.dataset.view = view;
  document.querySelectorAll("nav button").forEach((b) =>
    b.dataset.view === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  if (view === "saved") renderSaved();
}

/* ---------- Google Maps ---------- */
function loadGoogleMaps(key) {
  return new Promise((resolve, reject) => {
    window.__mapsReady = resolve;
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__mapsReady`;
    s.onerror = () => reject(new Error("Could not load Google Maps. Check your connection and reload."));
    document.head.append(s);
  });
}

function fail(message) {
  setStatus(message);
  showBanner(message);
  $("list").replaceChildren(emptyState("Cafes can't load right now", "Your saved list and notes are still in the Saved tab."));
}

async function init() {
  const key = window.CONFIG?.API_KEY;
  if (!key || key.startsWith("PASTE")) return fail("Add your Maps Demo Key to config.js, then reload.");
  if (!navigator.onLine) return fail("You're offline. Reconnect and reload to search for cafes.");
  window.gm_authFailure = () => fail("Google rejected the API key. Check the key and its website restrictions.");
  showSkeletons();
  try {
    await loadGoogleMaps(key);
    const { Map: GoogleMap } = await google.maps.importLibrary("maps");
    ({ Place } = await google.maps.importLibrary("places"));
    ({ AdvancedMarkerElement } = await google.maps.importLibrary("marker"));
    map = new GoogleMap($("map"), { center: { lat: 22.6, lng: 79 }, zoom: 5, mapId: "DEMO_MAP_ID",
      streetViewControl: false, mapTypeControl: false });
    map.addListener("click", (e) => {
      const point = e.latLng.toJSON();
      meetMode && center ? setFriend(point) : setCenter(point);
    });
    if (!center) {
      setStatus("Set a location to find cafes: type an area, tap the map, or use Near me.");
      $("list").replaceChildren(emptyState("Where should we look?",
        "Type an area or city above, tap the map, or use Near me."));
    }
  } catch (err) {
    fail(err.message);
  }
}

/* ---------- location ---------- */
function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject, { enableHighAccuracy: true, timeout: 10000 });
  });
}

async function locate() {
  if (!map) return;
  setStatus("Finding your location…");
  try {
    const position = await currentPosition();
    showBanner("");
    setCenter(position);
  } catch (err) {
    const message = err?.code === 1
      ? "Location permission is off. Type an area or city, tap the map, or allow location in your browser settings."
      : err?.message === "unsupported"
        ? "Location isn't available in this browser. Type an area or city, or tap the map."
        : "Couldn't find your location. Type an area or city, or tap the map.";
    showBanner(message);
    setStatus(message);
    if (!center) $("list").replaceChildren(emptyState("Where should we look?", "Type an area or city above."));
  }
}

function pin(emoji, position, title) {
  const dot = el("div", emoji);
  dot.style.fontSize = "28px";
  return new AdvancedMarkerElement({ map, position, content: dot, title });
}

function setCenter(position) {
  center = position;
  showBanner("");
  map.setCenter(center);
  map.setZoom(15);
  if (userMarker) userMarker.map = null;
  userMarker = pin("🧍", center, "Search point");
  search();
}

async function searchArea() {
  const text = $("area").value.trim();
  if (!text || !Place) return;
  setStatus(`Looking up ${text}…`);
  try {
    const { places } = await Place.searchByText({ textQuery: text, fields: ["location"], maxResultCount: 1 });
    if (!places.length) return setStatus(`Couldn't find "${text}". Try adding the city name.`);
    setCenter(places[0].location.toJSON());
  } catch (err) {
    setStatus(`Area search failed: ${err.message}`);
  }
}

/* ---------- meet in the middle ---------- */
function mapHint(text) { $("mapHint").textContent = text; $("mapHint").hidden = !text; }

function toggleMeet() {
  if (!center) return setStatus("Set your own location first.");
  meetMode = !meetMode;
  $("meet").classList.toggle("on", meetMode);
  $("meet").textContent = meetMode ? "✖ Exit meet mode" : "🤝 Meet in the middle";
  if (meetMode) {
    mapHint("Tap the map where your friend is.");
    setStatus("Tap the map where your friend is.");
    if (matchMedia("(max-width: 860px)").matches) setView("map");
    return;
  }
  friend = null;
  mapHint("");
  if (friendMarker) friendMarker.map = null;
  setCenter(center);
}

function setFriend(position) {
  friend = position;
  if (friendMarker) friendMarker.map = null;
  friendMarker = pin("🧑‍🤝‍🧑", friend, "Friend");
  mapHint("");
  setView("discover");
  map.fitBounds({
    north: Math.max(center.lat, friend.lat), south: Math.min(center.lat, friend.lat),
    east: Math.max(center.lng, friend.lng), west: Math.min(center.lng, friend.lng),
  }, 60);
  search();
}

function searchPoint() {
  return friend ? { lat: (center.lat + friend.lat) / 2, lng: (center.lng + friend.lng) / 2 } : center;
}

/* ---------- search ---------- */
function showSkeletons() {
  $("list").replaceChildren(...[0, 1, 2, 3].map(() => el("li", "", "skeleton")));
}

async function findPlaces(run) {
  let firstError;
  for (let i = tier; i < FIELD_TIERS.length; i++) {
    try {
      const result = await run(FIELD_TIERS[i]);
      tier = i;
      return result.places;
    } catch (err) {
      firstError ||= err;
      if (/quota|429|RESOURCE_EXHAUSTED/i.test(err.message)) break; // retrying won't help
    }
  }
  throw firstError;
}

async function search() {
  if (!center) return setStatus("Set a location first: type an area, or use Near me.");
  const mine = ++requestNo;
  const typed = $("query").value.trim();
  const text = [typed, vibe?.query].filter(Boolean).join(" ");
  const radius = Number($("radius").value);
  const origin = searchPoint();
  const cacheKey = JSON.stringify([text, radius, origin, friend, center]);

  const hit = searchCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 5 * 60000) { cafes = hit.list; return render(); }

  setStatus("Searching…");
  showSkeletons();
  const run = (fields) => text
    ? Place.searchByText({ textQuery: vibe ? text : `${text} cafe`, fields, locationBias: { center: origin, radius }, maxResultCount: 20 })
    : Place.searchNearby({ fields, locationRestriction: { center: origin, radius },
        includedTypes: ["cafe", "coffee_shop"], maxResultCount: 20, rankPreference: "DISTANCE" });
  try {
    const places = await findPlaces(run);
    const list = await Promise.all(places.map(toCafe));
    if (mine !== requestNo) return;
    // Text search only prefers the area, so enforce the radius here
    cafes = list.filter((c) => distanceKm(origin, c.location) <= radius / 1000);
    searchCache.set(cacheKey, { list: cafes, at: Date.now() });
    render();
  } catch (err) {
    if (mine !== requestNo) return;
    cafes = [];
    clearMarkers();
    setStatus(`Search failed: ${err.message}`);
    $("list").replaceChildren(emptyState("Search didn't work",
      "Check your connection. The demo key also has a daily limit.", button("Try again", search, "primary")));
  }
}

async function toCafe(place) {
  let open;
  try { open = await place.isOpen(); } catch {}
  const location = place.location.toJSON();
  const photo = place.photos?.[0];
  const priceRank = { FREE: 1, INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 3 };
  const cafe = {
    id: place.id,
    name: place.displayName,
    address: place.formattedAddress,
    url: place.googleMapsURI || `https://www.google.com/maps/search/?api=1&query=Cafe&query_place_id=${place.id}`,
    rating: place.rating,
    reviews: place.userRatingCount,
    price: priceRank[place.priceLevel],
    types: place.types || [],
    hours: place.regularOpeningHours,
    phone: place.nationalPhoneNumber,
    website: place.websiteURI,
    photo: photo && { src: photo.getURI({ maxWidth: 640 }), by: photo.authorAttributions?.[0]?.displayName },
    location,
    distance: center ? distanceKm(center, location) : null,
    friendDistance: friend ? distanceKm(friend, location) : null,
    open,
  };
  seen.set(cafe.id, cafe);
  return cafe;
}

function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function isLateNight(cafe) {
  const periods = cafe.hours?.periods;
  if (!periods) return false;
  const today = new Date().getDay();
  return periods.some((p) => !p.close ||
    (p.open.day === today && (p.close.day !== p.open.day || p.close.hour >= 22)));
}

/* ---------- cards ---------- */
// An original illustration per cafe, used when no photo is available
function art(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, fill] = [["#ECE7DC", "#6B8E4E"], ["#6B8E4E", "#F6F3EC"], ["#D96B43", "#F6F3EC"], ["#1F1A17", "#D96B43"], ["#F6F3EC", "#D96B43"]][h % 5];
  const line = bg === "#1F1A17" ? "#F6F3EC" : "#1F1A17";
  const motif = [
    '<path d="M115 80h70v20a35 32 0 0 1-70 0z"/><path d="M185 87h8a12 12 0 0 1 0 24h-12M135 65c-10-12 9-17 0-30M162 65c-10-12 9-17 0-30" fill="none"/>',
    '<path d="M110 120c0-55 40-85 90-85 0 55-35 90-90 85z"/><path d="M110 120l65-62" fill="none"/>',
    '<path d="M100 110c10-45 40-60 60-60s50 15 60 60c-20-12-30-14-38-10-6-8-38-8-44 0-8-4-18-2-38 10z"/>',
    '<path d="M130 55h60l-8 85h-44z"/><path d="M123 55h74M165 55l12-32" fill="none"/>',
    '<path d="M105 135V80a55 55 0 0 1 110 0v55z"/><path d="M160 27v108M105 90h110" fill="none"/>',
  ][(h >>> 3) % 5];
  return `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="180" fill="${bg}"/><circle cx="${40 + (h % 240)}" cy="${20 + (h % 60)}" r="${30 + (h % 40)}" fill="${line}" opacity=".08"/><g fill="${fill}" stroke="${line}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${motif}</g><path d="M40 150h240" stroke="${line}" stroke-width="3"/></svg>`;
}

function cover(cafe) {
  const box = el("div", "", "cover");
  const drawArt = () => (box.innerHTML = art(cafe.id)); // fixed markup, no Google data
  if (!cafe.photo) { drawArt(); return box; }
  const img = el("img");
  Object.assign(img, { src: cafe.photo.src, alt: `Photo of ${cafe.name}`, loading: "lazy", onerror: drawArt });
  box.append(img, el("small", cafe.photo.by ? `Photo: ${cafe.photo.by}` : "Photo: Google"));
  return box;
}

function facts(cafe) {
  const row = el("p", "", "facts");
  if (cafe.rating) row.append(el("span", `★ ${cafe.rating} (${cafe.reviews ?? 0})`, "rating"));
  else row.append(el("span", "No rating"));
  row.append(el("span", cafe.price ? "₹".repeat(cafe.price) : "Price not listed"));
  row.append(el("span", cafe.open === true ? "Open now" : cafe.open === false ? "Closed" : "Hours unknown",
    cafe.open ? "open" : ""));
  if (cafe.distance != null) row.append(el("span", friend && cafe.friendDistance != null
    ? `You ${cafe.distance.toFixed(1)} km, friend ${cafe.friendDistance.toFixed(1)} km`
    : `${cafe.distance.toFixed(1)} km`));
  return row;
}

function noteLabel(id) {
  const n = notes[id];
  return n ? `📝 ${n.stars ? "★".repeat(n.stars) + " " : ""}${n.text}` : "📝 Add note";
}

function noteEditor(id) {
  const box = el("details");
  const summary = el("summary", noteLabel(id));
  const stars = el("select");
  stars.setAttribute("aria-label", "My rating");
  stars.append(new Option("My rating", ""));
  for (let i = 1; i <= 5; i++) stars.append(new Option("★".repeat(i), i));
  stars.value = notes[id]?.stars || "";
  const text = el("textarea");
  Object.assign(text, { placeholder: "Good WiFi, slow service…", maxLength: 200, value: notes[id]?.text || "" });
  text.setAttribute("aria-label", "My note");
  stars.onchange = text.oninput = () => {
    const value = text.value.trim();
    if (stars.value || value) notes[id] = { stars: Number(stars.value), text: value };
    else delete notes[id];
    write(NOTES_KEY, notes);
    summary.textContent = noteLabel(id);
  };
  box.onclick = (e) => e.stopPropagation();
  box.append(summary, stars, text);
  return box;
}

function updateSavedCount() { $("savedCount").textContent = favorites.size || ""; }

function toggleSaved(id) {
  favorites.has(id) ? favorites.delete(id) : favorites.add(id);
  write(FAV_KEY, [...favorites]);
  updateSavedCount();
}

function saveButton(id, after) {
  const label = () => (favorites.has(id) ? "♥ Saved" : "♡ Save");
  return button(label(), (b) => { toggleSaved(id); b.textContent = label(); after?.(); }, "heart");
}

const openOnGoogle = (cafe) => window.open(cafe.url, "_blank", "noopener");

// Tapping a card opens the cafe's Google Maps page (photos, reviews, details)
function card(cafe, afterSave) {
  const li = el("li", "", "card");
  const body = el("div", "", "body");
  const title = el("h3");
  const titleLink = link(cafe.name, cafe.url);
  titleLink.title = "Photos and details on Google Maps";
  titleLink.onclick = (e) => e.stopPropagation();
  title.append(titleLink);
  const actions = el("div", "", "actions");
  actions.append(button("Details", () => showDetail(cafe)),
    button("Directions", () => startDirections(cafe), "primary"),
    saveButton(cafe.id, afterSave));
  body.append(title, facts(cafe), el("p", cafe.address), noteEditor(cafe.id), actions);
  li.append(cover(cafe), body);
  li.onclick = () => openOnGoogle(cafe);
  return li;
}

function showDetail(cafe) {
  const d = $("detail");
  const links = el("p");
  links.append(link("Photos and reviews on Google Maps", cafe.url));
  if (cafe.website) links.append(el("br"), link("Website", cafe.website));
  const hours = el("ul");
  (cafe.hours?.weekdayDescriptions || ["Opening hours not listed"]).forEach((h) => hours.append(el("li", h)));
  const actions = el("div", "", "actions");
  actions.append(button("Directions", () => { d.close(); startDirections(cafe); }, "primary"),
    saveButton(cafe.id, () => { render(); if (document.body.dataset.view === "saved") renderSaved(); }),
    button("Close", () => d.close()));
  d.replaceChildren(cover(cafe), el("h2", cafe.name), facts(cafe), el("p", cafe.address));
  if (cafe.phone) d.append(el("p", `Phone: ${cafe.phone}`));
  d.append(hours, links, actions);
  d.showModal();
}

function clearMarkers() {
  markers.forEach((m) => (m.map = null));
  markers = [];
  picks = [];
}

function render() {
  if (!map || !center) return;
  const byRating = $("sort").value === "rating";
  const category = $("category").value;
  const price = Number($("price").value);
  const matching = cafes
    .filter((c) => !category || c.types.includes(category))
    .filter((c) => !$("openOnly").checked || c.open === true)
    .filter((c) => !vibe?.keep || vibe.keep(c));
  const unpriced = price ? matching.filter((c) => !c.price).length : 0;
  const shown = matching
    .filter((c) => !price || c.price === price)
    .sort((a, b) => friend
      ? Math.max(a.distance, a.friendDistance) - Math.max(b.distance, b.friendDistance)
      : (byRating ? (b.rating || 0) - (a.rating || 0) : a.distance - b.distance));

  clearMarkers();
  $("list").replaceChildren();
  for (const cafe of shown) {
    const li = card(cafe);
    const marker = new AdvancedMarkerElement({ map, position: cafe.location, title: cafe.name });
    const select = () => {
      document.querySelector(".card.active")?.classList.remove("active");
      li.classList.add("active");
      map.panTo(cafe.location);
      map.setZoom(17);
    };
    marker.addListener("click", () => { select(); showDetail(cafe); });
    markers.push(marker);
    picks.push({ cafe, li, select });
    $("list").append(li);
  }
  if (!shown.length) $("list").append(emptyState("No cafes match", "Try a bigger radius or clear a filter.",
    button("Clear filters", clearFilters, "primary")));
  setStatus(`${shown.length} ${shown.length === 1 ? "cafe" : "cafes"} found` +
    (unpriced ? `, ${unpriced} hidden with no listed price` : ""));
}

function clearFilters() {
  $("category").value = $("price").value = $("query").value = "";
  $("openOnly").checked = false;
  setVibe(null);
}

function surprise() {
  const open = picks.filter((p) => p.cafe.open !== false);
  if (!open.length) return setStatus("No open cafes to pick from.");
  const others = open.filter((p) => !p.li.classList.contains("active"));
  const pool = others.length ? others : open;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  pick.select();
  pick.li.scrollIntoView({ behavior: "smooth", block: "center" });
  setStatus(`Try ${pick.cafe.name}!`);
}

/* ---------- vibes ---------- */
function setVibe(next) {
  vibe = next;
  document.querySelectorAll("#vibes button").forEach((b, i) => {
    b.classList.toggle("on", VIBES[i] === vibe);
    b.setAttribute("aria-pressed", VIBES[i] === vibe);
  });
  $("vibeNote").hidden = !vibe;
  $("vibeNote").textContent = vibe ? vibe.note || "Matched by Google search. Check details before you go." : "";
  if (center) search();
}

/* ---------- saved ---------- */
let savedLimit = 8;  // each uncached cafe costs one request
let savedRun = 0;

async function renderSaved() {
  const mine = ++savedRun;
  const list = $("savedList");
  const ids = [...favorites];
  $("savedMore").hidden = ids.length <= savedLimit;
  $("savedStatus").textContent = ids.length ? `${ids.length} saved on this device` : "";
  if (!ids.length) return list.replaceChildren(emptyState("Nothing saved yet",
    "Tap Save on a cafe to keep it here.", button("Discover cafes", () => setView("discover"), "primary")));
  list.replaceChildren(...ids.slice(0, savedLimit).map(() => el("li", "", "skeleton")));
  const items = await Promise.all(ids.slice(0, savedLimit).map(async (id) => {
    let cafe = seen.get(id);
    if (!cafe && Place && navigator.onLine) {
      try {
        const place = new Place({ id });
        await place.fetchFields({ fields: FIELD_TIERS[tier] });
        cafe = await toCafe(place);
      } catch {}
    }
    if (cafe) {
      cafe = { ...cafe, distance: center ? distanceKm(center, cafe.location) : null, friendDistance: null };
      return card(cafe, renderSaved);
    }
    const li = el("li", "", "card");
    const body = el("div", "", "body");
    body.append(el("h3", "Saved cafe"), el("p", "Reconnect to load its details."),
      noteEditor(id), saveButton(id, renderSaved));
    li.append(body);
    return li;
  }));
  if (mine === savedRun) list.replaceChildren(...items);
}

/* ---------- events ---------- */
VIBES.forEach((v) => $("vibes").append(button(v.label, () => setVibe(vibe === v ? null : v))));
document.querySelectorAll("nav button").forEach((b) => (b.onclick = () => setView(b.dataset.view)));
$("searchForm").onsubmit = (e) => { e.preventDefault(); search(); };
$("areaForm").onsubmit = (e) => { e.preventDefault(); searchArea(); };
$("locate").onclick = locate;
$("radius").onchange = () => center && search();
["category", "price", "sort", "openOnly"].forEach((id) => ($(id).onchange = render));
$("surprise").onclick = surprise;
$("meet").onclick = toggleMeet;
$("savedMore").onclick = () => { savedLimit += 8; renderSaved(); };

updateSavedCount();
setView("discover");
init();
