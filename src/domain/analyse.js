// Tableau de bord : séries pour les courbes et historique unifié.
// Règle : on ne montre que ce qui a été enregistré. « Ressenti » (notes, fatigue, intensité)
// et « mesures » (dates, tests physiques) restent séparés.
import { seancesTerminees } from "./coach.js";

const TYPES_IGNORES = new Set(["retour_calme"]);
const actifs = (objs) => Object.values(objs ?? {}).filter((o) => o && !o.supprime && o.date);
const moyenne = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const arrondi = (x) => (x == null ? null : Math.round(x * 10) / 10);
const parDate = (a, b) => (a.date + String(a.cree ?? 0).padStart(15, "0")).localeCompare(b.date + String(b.cree ?? 0).padStart(15, "0"));

/**
 * Ressenti de chaque séance terminée : difficulté moyenne notée, difficulté visée sur les mêmes blocs, fatigue avant.
 * Une séance sans note n'a pas de point de difficulté (rien n'est inventé).
 */
export function serieRessenti(logs) {
  return seancesTerminees(logs ?? {}).map((l) => {
    const notes = (l.blocs ?? []).filter((b) => b.note != null && !TYPES_IGNORES.has(b.type));
    return {
      date: l.date, code: l.code, semaine: l.semaine,
      note: arrondi(moyenne(notes.map((b) => b.note))),
      cible: arrondi(moyenne(notes.map((b) => b.cible).filter((c) => c != null))),
      fatigue: l.fatigue_avant ?? null,
    };
  });
}

/** Intensité notée de chaque cours de club (cours marqués « pas de club » exclus). */
export function serieClub(carnet) {
  return actifs(carnet).filter((e) => !e.absent).sort(parDate).map((e) => ({ date: e.date, intensite: e.intensite ?? null, duree: e.duree_min ?? null }));
}

/** Mesures des tests physiques, par test, dans l'ordre. Les cases « fait / pas fait » ne sont pas des mesures chiffrées. */
export function seriesTests(logs) {
  const out = {};
  for (const l of seancesTerminees(logs ?? {})) {
    for (const b of l.blocs ?? []) {
      for (const [id, v] of Object.entries(b.resultats ?? {})) {
        if (typeof v !== "number" || !Number.isFinite(v)) continue;
        (out[id] ??= []).push({ date: l.date, semaine: l.semaine, valeur: v });
      }
    }
  }
  return out;
}

/**
 * Points d'une courbe dans un cadre (largeur × hauteur), valeurs nulles sautées.
 * @returns {{points:{x:number,y:number,v:number,i:number}[], chemin:string}}
 */
export function geometrieCourbe(valeurs, { largeur = 300, hauteur = 100, min = 0, max = 10, marge = 6 } = {}) {
  const n = valeurs.length;
  const etendue = max - min || 1;
  const points = [];
  valeurs.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) return;
    const x = n === 1 ? largeur / 2 : marge + (i * (largeur - 2 * marge)) / (n - 1);
    const borne = Math.min(max, Math.max(min, v));
    const y = hauteur - marge - ((borne - min) * (hauteur - 2 * marge)) / etendue;
    points.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, v, i });
  });
  const chemin = points.map((p, k) => `${k ? "L" : "M"}${p.x} ${p.y}`).join(" ");
  return { points, chemin };
}

export const TYPES_HISTORIQUE = { seance: "Séances", club: "Club", pros: "Exercices des pros" };

/**
 * Historique unifié, du plus récent au plus ancien.
 * @param {{logs?:object, carnet?:object, pratiques?:object, type?:"seance"|"club"|"pros"|null}} p
 */
export function historique({ logs = {}, carnet = {}, pratiques = {}, type = null } = {}) {
  const out = [];
  if (!type || type === "seance") for (const l of seancesTerminees(logs)) out.push({ type: "seance", date: l.date, cree: l.cree, id: l.id, objet: l });
  if (!type || type === "club") for (const e of actifs(carnet).filter((e) => !e.absent)) out.push({ type: "club", date: e.date, cree: e.cree, id: e.id, objet: e });
  if (!type || type === "pros") for (const p of actifs(pratiques)) out.push({ type: "pros", date: p.date, cree: p.cree, id: p.id, objet: p });
  return out.sort(parDate).reverse();
}
