// Mensurations, catégorie de poids, pesées, auto-évaluation technique et test du mois.
// Tout reste sur l'appareil. Rien n'est estimé : sans poids saisi, pas de catégorie.
import { ajouterJours, dateISO, lireDate } from "./jours.js";

/** Source des catégories : Code sportif boxe amateur FFBoxe 2025-2026, règle 7 (juniors et seniors). */
export const SOURCE_CATEGORIES = {
  titre: "FFBoxe, Code sportif boxe amateur 2025-2026, règle 7",
  url: "https://www.ffboxe.com/wp-content/uploads/2025/07/CODE-SPORTIF-BA-2025-2026_Validation_CD_2025-07-04-.pdf",
  portee: "Catégories amateurs juniors et seniors.",
};

// [nom, limite haute incluse en kg] ; la dernière n'a pas de limite.
export const CATEGORIES_POIDS = {
  homme: { min: 46, liste: [["Poids minimum", 50], ["Mouche", 52], ["Coq", 55], ["Plume", 57], ["Léger", 60], ["Super-léger", 63], ["Mi-moyen léger", 65], ["Mi-moyen", 67], ["Moyen-léger", 70], ["Moyen", 75], ["Mi-lourd", 80], ["Lourd-léger", 85], ["Lourd", 90], ["Super-lourd", null]] },
  femme: { min: 45, liste: [["Poids minimum", 48], ["Mi-mouche", 51], ["Mouche", 54], ["Coq", 57], ["Plume", 60], ["Léger", 63], ["Mi-moyen léger", 65], ["Mi-moyen", 67], ["Moyen-léger", 70], ["Moyen", 75], ["Mi-lourd", 80], ["Lourd", null]] },
};

export const MENSURATIONS_DEFAUT = Object.freeze({ taille_cm: null, allonge_cm: null, sexe: null });

const nombreEntre = (v, min, max) => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : null;
};
/** Bornes de saisie : on refuse les fautes de frappe évidentes. */
export const BORNES = { taille_cm: [120, 230], allonge_cm: [120, 250], poids_kg: [30, 200] };
export const lireTaille = (v) => nombreEntre(v, ...BORNES.taille_cm);
export const lireAllonge = (v) => nombreEntre(v, ...BORNES.allonge_cm);
export const lirePoids = (v) => nombreEntre(v, ...BORNES.poids_kg);

export function reparerMensurations(m) {
  const o = m && typeof m === "object" ? m : {};
  return { taille_cm: lireTaille(o.taille_cm), allonge_cm: lireAllonge(o.allonge_cm), sexe: ["homme", "femme"].includes(o.sexe) ? o.sexe : null };
}

/**
 * Catégorie amateur pour un poids. null si poids ou sexe manquant (les tableaux diffèrent).
 * @returns {{nom:string, de:number|null, a:number|null, rang:number, sous_minimum?:boolean}|null}
 */
export function categoriePoids(poids, sexe) {
  const t = CATEGORIES_POIDS[sexe];
  if (!t || poids == null) return null;
  if (poids < t.min) return { nom: "Sous le poids minimum", de: null, a: t.min, rang: 0, sous_minimum: true };
  let de = t.min;
  for (const [i, [nom, a]] of t.liste.entries()) {
    if (a == null || poids <= a) return { nom, de: i === 0 ? t.min : de, a, rang: i + 1 };
    de = a;
  }
  return null;
}

/** « 63 à 65 kg », « plus de 90 kg ». */
export function texteLimites(c) {
  if (!c) return "";
  if (c.sous_minimum) return `moins de ${c.a} kg`;
  if (c.a == null) return `plus de ${c.de} kg`;
  return `${c.de} à ${c.a} kg`;
}

/** Allonge comparée à la taille, en cm (fait mesuré, sans conseil inventé). */
export function ecartAllonge(m) {
  return m?.taille_cm && m?.allonge_cm ? Math.round(m.allonge_cm - m.taille_cm) : null;
}

/** Une pesée par jour : l'id dépend de la date, une nouvelle saisie le même jour remplace l'ancienne. */
export function nouvellePesee({ date = dateISO(), poids_kg, maintenant = Date.now() }) {
  return { id: `w${date.replaceAll("-", "")}`, type: "poids", date, poids_kg, cree: maintenant, maj: maintenant };
}

const actifs = (objs) => Object.values(objs ?? {}).filter((o) => o && !o.supprime && o.date);

/** Pesées dans l'ordre. */
export function seriePoids(mesures) {
  return actifs(mesures).filter((m) => m.type === "poids" && typeof m.poids_kg === "number").sort((a, b) => a.date.localeCompare(b.date)).map((m) => ({ date: m.date, valeur: m.poids_kg }));
}
export const dernierPoids = (mesures) => seriePoids(mesures).at(-1) ?? null;

// --- Auto-évaluation technique (3 crans) ---
export const NIVEAUX_MAITRISE = { 1: "À découvrir", 2: "En cours", 3: "Maîtrisé" };

/** Met à jour (ou crée) l'évaluation d'une technique, en gardant l'historique. Toucher le même cran l'efface. */
export function evaluer(existant, { technique_id, niveau, date = dateISO(), maintenant = Date.now() }) {
  const base = existant && !existant.supprime ? existant : { id: `m-${technique_id}`, technique_id, historique: [], cree: maintenant };
  const efface = base.niveau === niveau;
  const n = efface ? null : niveau;
  const historique = [...(base.historique ?? []).filter((h) => h.date !== date), { date, niveau: n }].slice(-30);
  return { ...base, niveau: n, date, historique, supprime: false, maj: maintenant };
}

/** { [technique_id]: niveau } pour les techniques évaluées. */
export function niveauxMaitrise(maitrise) {
  const out = {};
  for (const m of actifs(maitrise)) if (m.niveau) out[m.technique_id] = m.niveau;
  return out;
}

// --- Test du mois (optionnel) ---
export const INTERVALLE_TEST_J = 28;

/** Tests chiffrés proposés, adaptés au matériel (corde absente → burpees). */
export function testsDuMois(testsProgramme, materiel = []) {
  const parId = Object.fromEntries(testsProgramme.map((t) => [t.id, t]));
  const out = [];
  for (const t of testsProgramme) {
    if (t.unite === "vidéo" || t.remplace_seulement) continue;
    const manque = (t.materiel_requis ?? []).some((m) => !materiel.includes(m));
    const choisi = manque ? parId[t.alternative_id] : t;
    if (choisi && !out.includes(choisi)) out.push(choisi);
  }
  return out;
}

export function nouveauTest({ date = dateISO(), resultats = {}, maintenant = Date.now() }) {
  return { id: `t${maintenant.toString(36)}`, type: "test", date, resultats, cree: maintenant, maj: maintenant };
}

/** Dates (uniques, triées) où au moins un test chiffré a été fait : dans une séance ou en test du mois. */
export function datesDeTests({ logs = {}, mesures = {} } = {}) {
  const d = new Set();
  for (const l of Object.values(logs)) if (l && !l.supprime && l.termine && (l.blocs ?? []).some((b) => Object.values(b.resultats ?? {}).some((v) => typeof v === "number"))) d.add(l.date);
  for (const m of actifs(mesures)) if (m.type === "test" && Object.values(m.resultats ?? {}).some((v) => typeof v === "number")) d.add(m.date);
  return [...d].sort();
}

/** Où en est le test du mois : jamais fait, à faire (≥ 28 jours), ou prochain dans N jours. */
export function etatTestDuMois({ logs, mesures, aujourdhui = new Date() }) {
  const dernier = datesDeTests({ logs, mesures }).at(-1) ?? null;
  if (!dernier) return { du: true, dernier: null, jours: null };
  const jours = Math.round((lireDate(dateISO(aujourdhui)) - lireDate(dernier)) / 86400000);
  return { du: jours >= INTERVALLE_TEST_J, dernier, jours, prochain: dateISO(ajouterJours(lireDate(dernier), INTERVALLE_TEST_J)) };
}
