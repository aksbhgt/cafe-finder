const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "..", "app.js"), "utf8");
const tick = () => new Promise((resolve) => setImmediate(resolve));

class FakeElement {
  constructor(tag = "div", id = "") {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.textContent = "";
    this.className = "";
    this.value = "";
    this.checked = false;
    this.hidden = false;
    this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this[name] = String(value); }
  removeAttribute(name) { delete this[name]; }
  addEventListener() {}
  scrollIntoView() {}
  showModal() {}
  close() {}
}

function createApp({ geolocation = "success" } = {}) {
  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) {
      const element = new FakeElement("div", id);
      if (id === "banner") element.hidden = true;
      elements.set(id, element);
    }
    return elements.get(id);
  };
  const navButtons = ["discover", "map", "saved"].map((view) => {
    const button = new FakeElement("button");
    button.dataset.view = view;
    return button;
  });

  const state = { mapsLoaded: false, center: { lat: 22.6, lng: 79 }, zoom: 5 };
  const geo = { calls: 0, watchers: 0 };

  const document = {
    body: new FakeElement("body"),
    head: new FakeElement("head"),
    getElementById: getElement,
    createElement: (tag) => new FakeElement(tag),
    querySelectorAll: (selector) => (selector === "nav button" ? navButtons : []),
    querySelector: () => null,
  };
  document.head.append = (node) => {
    if (node.tagName === "SCRIPT") Promise.resolve().then(() => window.__mapsReady?.());
  };

  const window = { CONFIG: { API_KEY: "TEST_MAPS_KEY" } };
  const navigator = { onLine: true };
  if (geolocation) {
    navigator.geolocation = {
      getCurrentPosition(success, error) {
        geo.calls++;
        if (geolocation === "success") return success({ coords: { latitude: 12.34, longitude: 56.78 } });
        if (geolocation === "denied") {
          const err = new Error("denied");
          err.code = 1;
          return error(err);
        }
        const err = new Error("unavailable");
        err.code = 2;
        return error(err);
      },
      clearWatch() {},
      watchPosition() { geo.watchers++; return 1; },
    };
  }

  class GoogleMap {
    constructor() { state.mapsLoaded = true; }
    addListener() {}
    setCenter(center) { state.center = center; }
    setZoom(zoom) { state.zoom = zoom; }
    panTo() {}
    fitBounds() {}
  }
  class Place {
    static async searchNearby() { return { places: [] }; }
    static async searchByText() { return { places: [] }; }
  }
  class AdvancedMarkerElement {
    constructor(options) { Object.assign(this, options); }
    addListener() {}
  }

  const context = {
    window,
    document,
    navigator,
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false }),
    google: {
      maps: {
        importLibrary: async (name) => ({
          maps: { Map: GoogleMap },
          places: { Place },
          marker: { AdvancedMarkerElement },
        })[name],
      },
    },
    console,
    setTimeout,
    clearTimeout,
  };
  window.open = () => null;
  window.addEventListener = () => {};
  vm.createContext(context);
  vm.runInContext(source, context, { filename: "app.js" });

  const ready = (async () => {
    for (let i = 0; i < 50 && !state.mapsLoaded; i++) await tick();
    assert.ok(state.mapsLoaded, "Google Maps did not finish loading in the test harness");
    await tick();
  })();

  return { elements, state, geo, ready };
}

test("initialization does not request geolocation", async () => {
  const app = createApp();
  await app.ready;
  assert.equal(app.geo.calls, 0);
  assert.match(app.elements.get("status").textContent, /Set a location/);
  const banner = app.elements.get("banner");
  assert.ok(!banner || banner.hidden === true);
});

test("Near me explicitly requests location and centers the map", async () => {
  const app = createApp();
  await app.ready;
  await app.elements.get("locate").onclick();
  await tick();
  assert.equal(app.geo.calls, 1);
  assert.equal(app.state.center.lat, 12.34);
  assert.equal(app.state.center.lng, 56.78);
  assert.equal(app.elements.get("banner").textContent, "");
});

test("denied geolocation permission is handled gracefully", async () => {
  const app = createApp({ geolocation: "denied" });
  await app.ready;
  await app.elements.get("locate").onclick();
  assert.equal(app.geo.calls, 1);
  assert.equal(app.elements.get("banner").hidden, false);
  assert.match(app.elements.get("banner").textContent, /Location permission is off/);
  assert.match(app.elements.get("status").textContent, /allow location in your browser settings/);
});

test("unavailable geolocation is handled gracefully", async () => {
  const app = createApp({ geolocation: "unavailable" });
  await app.ready;
  await app.elements.get("locate").onclick();
  assert.equal(app.geo.calls, 1);
  assert.equal(app.elements.get("banner").hidden, false);
  assert.match(app.elements.get("banner").textContent, /Couldn't find your location/);
});

test("unsupported geolocation is handled gracefully", async () => {
  const app = createApp({ geolocation: false });
  await app.ready;
  await app.elements.get("locate").onclick();
  assert.equal(app.elements.get("banner").hidden, false);
  assert.match(app.elements.get("banner").textContent, /isn't available in this browser/);
});
