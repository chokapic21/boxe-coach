// Voix du coach : synthèse vocale du navigateur, en français, sans réseau.
// Sur iPhone, la voix doit être « débloquée » par un toucher : on le fait au bouton Démarrer.
const synth = () => globalThis.speechSynthesis ?? null;
let voixFr = null;

function choisirVoix() {
  const s = synth();
  if (!s) return null;
  const toutes = s.getVoices?.() ?? [];
  const fr = toutes.filter((v) => /^fr(-|_|$)/i.test(v.lang));
  // Préférence : français de France, voix locale (fonctionne hors ligne).
  voixFr = fr.find((v) => /fr[-_]FR/i.test(v.lang) && v.localService) ?? fr.find((v) => /fr[-_]FR/i.test(v.lang)) ?? fr[0] ?? null;
  return voixFr;
}
try { synth()?.addEventListener?.("voiceschanged", choisirVoix); } catch { /* rien */ }

export const voixDisponible = () => !!synth() && typeof globalThis.SpeechSynthesisUtterance === "function";

export function debloquerVoix() {
  const s = synth();
  if (!s || !voixDisponible()) return false;
  try {
    choisirVoix();
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    s.speak(u);
    return true;
  } catch { return false; }
}

/** Dit le texte tout de suite (coupe l'annonce précédente si elle traîne). */
export function dire(texte, { vitesse = 1.15 } = {}) {
  const s = synth();
  if (!s || !voixDisponible()) return false;
  try {
    if (s.speaking || s.pending) s.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "fr-FR";
    if (voixFr ?? choisirVoix()) u.voice = voixFr;
    u.rate = vitesse;
    u.volume = 1;
    s.speak(u);
    return true;
  } catch { return false; }
}

export function taire() { try { synth()?.cancel(); } catch { /* rien */ } }
