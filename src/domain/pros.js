// Exercices des pros : niveaux, progression et adaptation au matériel et à la garde.
import { rendre } from "./garde.js";

export const SEUIL_MONTER = 6;   // deux séances de suite à 6/10 ou moins → niveau suivant
export const SEUIL_DESCENDRE = 9; // 9 ou 10/10 → niveau précédent

/** Pratiques d'un exercice, de la plus ancienne à la plus récente. */
export function pratiquesDe(pratiques, exerciceId) {
  return Object.values(pratiques ?? {})
    .filter((p) => !p.supprime && p.exercice_id === exerciceId && p.note != null)
    .sort((a, b) => (a.date + String(a.cree).padStart(15, "0")).localeCompare(b.date + String(b.cree).padStart(15, "0")));
}

/**
 * Niveau conseillé pour la prochaine fois, à partir de l'historique.
 * @returns {{niveau:number, sens:"debut"|"monter"|"descendre"|"garder", texte:string}}
 */
export function niveauConseille(pratiques, exercice) {
  const max = exercice.niveaux.length;
  const ps = pratiquesDe(pratiques, exercice.id);
  if (!ps.length) return { niveau: 1, sens: "debut", texte: "Commence au niveau 1." };
  const der = ps.at(-1), avant = ps.at(-2);
  const n = Math.min(max, Math.max(1, der.niveau));
  if (der.note >= SEUIL_DESCENDRE) {
    return n > 1
      ? { niveau: n - 1, sens: "descendre", texte: `Dernière séance notée ${der.note}/10 : redescends au niveau ${n - 1}.` }
      : { niveau: 1, sens: "garder", texte: `Dernière séance notée ${der.note}/10 : reste au niveau 1 et réduis le volume.` };
  }
  if (avant && avant.niveau === der.niveau && avant.note <= SEUIL_MONTER && der.note <= SEUIL_MONTER) {
    return n < max
      ? { niveau: n + 1, sens: "monter", texte: `Deux séances de suite à ${SEUIL_MONTER}/10 ou moins : passe au niveau ${n + 1}.` }
      : { niveau: n, sens: "garder", texte: "Niveau le plus haut atteint et maîtrisé. Garde-le en entretien." };
  }
  if (der.note <= SEUIL_MONTER) return { niveau: n, sens: "garder", texte: `${der.note}/10 : encore une séance à ${SEUIL_MONTER}/10 ou moins et tu montes.` };
  return { niveau: n, sens: "garder", texte: `${der.note}/10 : garde le niveau ${n}.` };
}

/**
 * Consigne d'un niveau adaptée à la garde et au matériel coché.
 * @returns {{consigne:string, adaptations:string[], manque:string[], chrono:object|null}}
 */
export function niveauPour(exercice, numero, { materiel = [], variables }) {
  const nv = exercice.niveaux[numero - 1];
  const dispo = new Set(materiel);
  const adaptations = [], manque = [];
  for (const m of nv.materiel ?? []) {
    if (dispo.has(m)) continue;
    if (nv.sans?.[m]) adaptations.push(rendre(nv.sans[m], variables));
    // Gants et bandes ne servent qu'au sac : sans sac, ils ne manquent pas.
    else if (!(["gants", "bandes"].includes(m) && !dispo.has("sac") && nv.sans?.sac)) manque.push(m);
  }
  return { consigne: rendre(nv.consigne, variables), adaptations, manque, chrono: nv.chrono ?? null, cible: nv.cible ?? null };
}

/** Réserve d'appels du coach vocal pour un niveau (exercice « numéro et défense »). */
export function annoncesPour(exercice, numero) {
  const a = exercice.annonces?.[numero - 1];
  if (!a) return null;
  return { rythme: a.rythme, reserve: a.appels.map((jetons) => ({ jetons, poids: 1, source: "programme" })) };
}

/** Pire fiabilité parmi les boxeurs cités (pour l'affichage). */
export const LIBELLES_FIABILITE = { solide: "Source solide", moyen: "Source moyenne" };
