// In-app directions: route, step list and live position. Uses globals from app.js.
let routeLines = [];
let routeSteps = [];
let routeCafe = null;
let routeMode = "WALKING";
let watchId = null;
let meMarker = null;
let routeRun = 0;

function clearRoute() {
  routeLines.forEach((line) => line.setMap(null));
  routeLines = [];
  routeSteps = [];
  $("steps").replaceChildren();
}

function stopFollowing() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  if (meMarker) meMarker.map = null;
  meMarker = null;
  $("follow").textContent = "Follow my location";
}

async function startDirections(cafe) {
  if (!map) return setStatus("The map isn't loaded, so directions aren't available.");
  routeCafe = cafe;
  setView("map");
  mapHint("");
  $("route").hidden = false;
  $("routeTitle").textContent = `To ${cafe.name}`;
  await buildRoute(true);
}

async function buildRoute(autoFollow) {
  const run = ++routeRun;
  stopFollowing();
  clearRoute();
  document.querySelectorAll("#modes button").forEach((b) => b.classList.toggle("on", b.dataset.mode === routeMode));
  $("routeSummary").textContent = "Finding the route…";

  let origin = null, live = false;
  try { origin = await currentPosition(); live = true; } catch { origin = center; }
  if (run !== routeRun) return;
  if (!origin) return ($("routeSummary").textContent = "Allow location, or set an area first.");

  try {
    const { Route } = await google.maps.importLibrary("routes");
    const { routes } = await Route.computeRoutes({
      origin, destination: routeCafe.location, travelMode: routeMode,
      fields: ["path", "legs", "distanceMeters", "durationMillis", "viewport"],
    });
    if (run !== routeRun) return;
    const route = routes?.[0];
    if (!route) return ($("routeSummary").textContent = "No route found. Try another travel mode.");

    routeLines = route.createPolylines();
    routeLines.forEach((line) => line.setMap(map));
    if (route.viewport) map.fitBounds(route.viewport, 60);
    const minutes = Math.max(1, Math.round(route.durationMillis / 60000));
    $("routeSummary").textContent = `${minutes} min, ${(route.distanceMeters / 1000).toFixed(1)} km` +
      (live ? "" : ". Starting from your chosen spot because location is off.");
    routeSteps = route.legs?.flatMap((leg) => leg.steps) || [];
    routeSteps.forEach((s) => $("steps").append(el("li", s.instructions || "Continue")));
    if (live && autoFollow) follow();
  } catch (err) {
    if (run === routeRun) $("routeSummary").textContent = `Directions failed: ${err.message}`;
  }
}

function follow() {
  if (!navigator.geolocation) return;
  $("follow").textContent = "Stop following";
  let step = 0;
  const point = (p) => (typeof p?.toJSON === "function" ? p.toJSON() : p);
  watchId = navigator.geolocation.watchPosition((pos) => {
    const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (meMarker) meMarker.position = here;
    else meMarker = pin("🔵", here, "You");
    map.panTo(here);
    map.setZoom(17);
    // Move to the next step once within 25 m of the end of this one
    const end = point(routeSteps[step]?.endLocation);
    if (end && distanceKm(here, end) < 0.025 && step < routeSteps.length - 1) step++;
    [...$("steps").children].forEach((li, i) => li.classList.toggle("now", i === step));
    $("steps").children[step]?.scrollIntoView({ block: "nearest" });
    if (distanceKm(here, routeCafe.location) < 0.03) {
      stopFollowing();
      $("routeSummary").textContent = "You've arrived.";
    }
  }, (err) => {
    // A weak signal is temporary, so keep watching. Only stop if permission is denied.
    if (err.code !== 1) return;
    stopFollowing();
    $("routeSummary").textContent = "Location permission is off, so live following stopped.";
  }, { enableHighAccuracy: true });
}

function closeDirections() {
  routeRun++;
  stopFollowing();
  clearRoute();
  $("route").hidden = true;
  setView("discover");
}

$("routeClose").onclick = closeDirections;
$("follow").onclick = () => (watchId === null ? follow() : stopFollowing());
$("reroute").onclick = () => buildRoute(true);
document.querySelectorAll("#modes button").forEach((b) =>
  (b.onclick = () => { routeMode = b.dataset.mode; buildRoute(true); }));
