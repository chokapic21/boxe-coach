// Bips du chrono (Web Audio, sans fichier) + vibration quand l'appareil le permet.
// Sur iPhone, le son doit être « débloqué » par un toucher : on le fait au bouton Démarrer.
let ctx = null;

export function debloquerSon() {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    ctx ??= new AC();
    if (ctx.state === "suspended") ctx.resume();
    // Un son muet pour finir le déblocage sur iOS.
    const o = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.01);
    return true;
  } catch { return false; }
}

function bip(debut, duree, freq, volume = 0.35, forme = "sine") {
  const o = ctx.createOscillator(), g = ctx.createGain();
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

const MOTIFS = {
  "debut-round": () => { cloche(0); },
  "fin-round": () => { cloche(0); cloche(0.35); cloche(0.7); },
  "fini": () => { cloche(0); cloche(0.35); cloche(0.7); cloche(1.05); },
  "alerte": () => { bip(0, 0.08, 1500, 0.3, "square"); bip(0.15, 0.08, 1500, 0.3, "square"); },
  "decompte": () => { bip(0, 0.12, 1000, 0.3, "square"); },
};
const VIBRATIONS = { "debut-round": [300], "fin-round": [200, 100, 200, 100, 200], fini: [500, 150, 500], alerte: [80, 80, 80], decompte: [60] };

export function jouer(evenement, avecSon = true) {
  try { if (avecSon && ctx && ctx.state === "running") MOTIFS[evenement]?.(); } catch { /* son indisponible */ }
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
