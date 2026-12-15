// Bips du chrono (Web Audio, sans fichier) + vibration quand l'appareil le permet.
// Sur iPhone, le son doit être « débloqué » par un toucher : on le fait au bouton Démarrer.
// Musique de l'utilisateur : le son de l'app est mis en veille dès qu'il n'y a plus rien à jouer,
// et réveillé juste avant chaque bip. Il ne reste donc pas ouvert en continu par-dessus Spotify.
import { appliquerSession, volumeCoach } from "./session-audio.js";

let ctx = null;
let minuterieVeille = null;
/** Délai de silence avant la mise en veille : assez long pour garder éveillé le décompte 3-2-1. */
export const VEILLE_MS = 1500;

export function debloquerSon() {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    appliquerSession();
    ctx ??= new AC();
    if (ctx.state !== "running") ctx.resume?.();
    // Un son muet pour finir le déblocage sur iOS.
    const o = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.01);
    mettreEnVeilleDans(0.05);
    return true;
  } catch { return false; }
}

/** Met le son de l'app en veille après `secondes` de son + le délai de silence. */
function mettreEnVeilleDans(secondes) {
  clearTimeout(minuterieVeille);
  minuterieVeille = setTimeout(() => {
    minuterieVeille = null;
    try { if (ctx?.state === "running") ctx.suspend?.(); } catch { /* rien */ }
  }, secondes * 1000 + VEILLE_MS);
}

/** Réveille le son de l'app, puis joue. Renvoie false si le son n'a jamais été débloqué. */
function reveillerPuis(jouerMotif) {
  if (!ctx || ctx.state === "closed") return false;
  clearTimeout(minuterieVeille); minuterieVeille = null;
  if (ctx.state === "running") { jouerMotif(); return true; }
  const p = ctx.resume?.();
  if (p?.then) p.then(jouerMotif, () => { /* son indisponible */ }); else jouerMotif();
  return true;
}

export const sonEnVeille = () => !!ctx && ctx.state !== "running";

function bip(debut, duree, freq, volume = 0.35, forme = "sine") {
  const o = ctx.createOscillator(), g = ctx.createGain();
  volume = Math.max(0.0002, volume * volumeCoach());
  o.type = forme; o.frequency.value = freq;
  const t = ctx.currentTime + debut;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + duree + 0.05);
}

// Cloche : fondamentale + partiels inharmoniques, décroissance longue.
function cloche(debut) {
  bip(debut, 1.2, 880, 0.3); bip(debut, 0.9, 2380, 0.12); bip(debut, 0.6, 1760, 0.1, "triangle");
}

// Chaque motif : ce qu'il joue et combien de temps il sonne (pour la mise en veille).
const MOTIFS = {
  "debut-round": { duree: 1.25, jouer: () => { cloche(0); } },
  "fin-round": { duree: 1.95, jouer: () => { cloche(0); cloche(0.35); cloche(0.7); } },
  "fini": { duree: 2.3, jouer: () => { cloche(0); cloche(0.35); cloche(0.7); cloche(1.05); } },
  "alerte": { duree: 0.3, jouer: () => { bip(0, 0.08, 1500, 0.3, "square"); bip(0.15, 0.08, 1500, 0.3, "square"); } },
  "decompte": { duree: 0.2, jouer: () => { bip(0, 0.12, 1000, 0.3, "square"); } },
};
const VIBRATIONS = { "debut-round": [300], "fin-round": [200, 100, 200, 100, 200], fini: [500, 150, 500], alerte: [80, 80, 80], decompte: [60] };

export function jouer(evenement, avecSon = true) {
  const m = MOTIFS[evenement];
  try {
    if (avecSon && m) reveillerPuis(() => { try { m.jouer(); } catch { /* son indisponible */ } mettreEnVeilleDans(m.duree); });
  } catch { /* son indisponible */ }
  try { navigator.vibrate?.(VIBRATIONS[evenement] ?? 0); } catch { /* vibration indisponible (iPhone) */ }
}

// Garder l'écran allumé pendant le chrono, quand le navigateur le permet.
let verrou = null;
export async function garderEcranAllume(oui) {
  try {
    if (oui && !verrou && navigator.wakeLock) {
      verrou = await navigator.wakeLock.request("screen");
      verrou.addEventListener?.("release", () => { verrou = null; });
    } else if (!oui && verrou) { await verrou.release(); verrou = null; }
  } catch { verrou = null; }
}
