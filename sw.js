// Hors ligne : l'app se met en cache à la première visite.
// La page elle-même est demandée au réseau d'abord (nouvelle version visible dès l'ouverture),
// avec la copie en cache si le réseau ne répond pas en 4 secondes ou est coupé.
const CACHE = "boxe-mxqeydc4";
const DELAI_RESEAU = 4000;
const FICHIERS = ["./", "index.html", "manifest.webmanifest", "icone-192.png", "icone-512.png", "boxeur.glb", "mouvements.json"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (e.request.mode === "navigate") {
    // Une seule page (index.html) : la dernière version reçue sert hors ligne, quelle que soit l'adresse ouverte.
    const depuisCache = () => caches.match("index.html").then((r) => r || caches.match(e.request));
    const reseau = fetch(e.request, { cache: "no-cache" }).then((rep) => {
      if (rep.ok && new URL(e.request.url).origin === location.origin) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put("index.html", copie)); }
      return rep;
    });
    const attente = new Promise((ok) => setTimeout(ok, DELAI_RESEAU)).then(depuisCache);
    e.respondWith(Promise.race([reseau.catch(depuisCache), attente]).then((r) => r || reseau));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((rep) => {
    if (rep.ok && (new URL(e.request.url).origin === location.origin || e.request.url.includes("fonts.g"))) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
    return rep;
  }).catch(() => caches.match("index.html"))));
});
