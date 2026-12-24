// Install prompt, service worker and offline notices
let installEvent = null;
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("install").hidden = Boolean(standalone);

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
window.addEventListener("appinstalled", () => ($("install").hidden = true));
$("install").onclick = async () => {
  if (!installEvent) return $("installHelp").showModal();
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
};

window.addEventListener("offline", () => showBanner("You're offline. Searching and directions need a connection."));
window.addEventListener("online", () => { showBanner(""); if (!map) init(); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
