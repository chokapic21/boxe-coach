// Construit dist/ :
//  - index.html : l'app complète en UN fichier (JS, CSS, données et icône inclus) → publiable comme artifact ;
//  - manifest.webmanifest, sw.js, icônes → pour un hébergement classique avec installation et mode hors ligne.
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const dist = new URL("../dist/", import.meta.url).pathname;
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const js = await build({ entryPoints: ["src/ui/app.js"], bundle: true, minify: true, format: "iife", target: ["safari15"], write: false, loader: { ".json": "json", ".txt": "text" }, legalComments: "none" });
const css = await build({ entryPoints: ["src/styles.css"], bundle: true, minify: true, write: false, target: ["safari15"] });

execFileSync("python3", ["-I", "scripts/icone.py", dist]);
const icone180 = "data:image/png;base64," + readFileSync(dist + "icone-180.png").toString("base64");

// Polices intégrées (5.8) : rien n'est demandé à Google, l'app est identique hors ligne dès la première ouverture.
const police = (fichier, famille, poids) => `@font-face{font-family:"${famille}";font-style:normal;font-weight:${poids};font-display:swap;src:url(data:font/woff2;base64,${readFileSync("src/fonts/" + fichier).toString("base64")}) format("woff2")}`;
const polices = police("oswald.woff2", "Oswald", "200 700") + police("dmsans.woff2", "DM Sans", "100 1000");

let page = readFileSync("src/index.html", "utf8");
const code = js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
page = page.replaceAll("/*ICONE180*/", icone180).replace("/*CSS*/", () => polices + css.outputFiles[0].text).replace("/*JS*/", () => code);
// Les icônes extérieures ne servent qu'en hébergement classique : on les garde dans un fichier.
writeFileSync(dist + "index.html", page);

// Corps humain du boxeur (MakeHuman, domaine public) : fichier à part, gardé hors ligne par le service worker.
copyFileSync("src/assets/boxeur.glb", dist + "boxeur.glb");
copyFileSync("src/assets/mouvements.json", dist + "mouvements.json");

const version = Date.now().toString(36);
writeFileSync(dist + "manifest.webmanifest", JSON.stringify({
  name: "Boxe Coach", short_name: "Boxe", lang: "fr", start_url: "./", scope: "./", display: "standalone",
  background_color: "#0d0b08", theme_color: "#0d0b08",
  icons: [{ src: "icone-192.png", sizes: "192x192", type: "image/png" }, { src: "icone-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }],
}, null, 2));
writeFileSync(dist + "sw.js", `// Hors ligne : l'app se met en cache à la première visite.
// La page elle-même est demandée au réseau d'abord (nouvelle version visible dès l'ouverture),
// avec la copie en cache si le réseau ne répond pas en 4 secondes ou est coupé.
const CACHE = "boxe-${version}";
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
`);
console.log(`dist/index.html : ${(page.length / 1024).toFixed(0)} Ko (JS ${(code.length / 1024).toFixed(0)} Ko, CSS ${(css.outputFiles[0].text.length / 1024).toFixed(0)} Ko)`);
