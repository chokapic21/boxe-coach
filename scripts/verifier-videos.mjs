// Vérifie, avant une publication, que chaque vidéo du catalogue existe toujours et peut être intégrée.
// Utilise oEmbed de YouTube (sans clé) : 200 = OK, 401/403 = intégration interdite, 404 = supprimée.
// Usage : node scripts/verifier-videos.mjs   (il faut un accès à youtube.com)
import { readFileSync } from "node:fs";
const cat = JSON.parse(readFileSync(new URL("../src/data/videos.json", import.meta.url)));
let erreurs = 0;
for (const v of cat.videos) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + v.youtube)}`;
  try {
    const r = await fetch(url);
    if (!r.ok) { erreurs++; console.log(`ÉCHEC ${v.id} (${v.youtube}) : HTTP ${r.status}${r.status === 404 ? " (supprimée ?)" : r.status === 401 || r.status === 403 ? " (intégration interdite)" : ""}`); continue; }
    const j = await r.json();
    const titreOk = j.title === v.titre;
    console.log(`${titreOk ? "ok   " : "TITRE"} ${v.id} : « ${j.title} » (${j.author_name})`);
    if (!titreOk) erreurs++;
  } catch (e) { erreurs++; console.log(`ÉCHEC ${v.id} : ${e.message}`); }
}
console.log(erreurs ? `${erreurs} vidéo(s) à revoir.` : `Les ${cat.videos.length} vidéos répondent.`);
process.exit(erreurs ? 1 : 0);
