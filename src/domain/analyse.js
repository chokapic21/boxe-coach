// Tableau de bord : séries pour les courbes et historique unifié.
// Règle : on ne montre que ce qui a été enregistré. « Ressenti » (notes, fatigue, intensité)
// et « mesures » (dates, tests physiques) restent séparés.
import { seancesTerminees, ecartSeance } from "./coach.js";
import { ajouterJours, dateISO, lireDate, lundiDe } from "./jours.js";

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

/**
 * Mesures des tests physiques, par test, dans l'ordre des dates : tests des séances et tests du mois.
 * Les cases « fait / pas fait » ne sont pas des mesures chiffrées.
 */
export function seriesTests(logs, mesures = {}) {
  const brutes = [];
  for (const l of seancesTerminees(logs ?? {})) for (const b of l.blocs ?? []) for (const [id, v] of Object.entries(b.resultats ?? {})) brutes.push({ id, date: l.date, semaine: l.semaine, valeur: v, k: l.cree ?? 0 });
  for (const m of actifs(mesures).filter((m) => m.type === "test")) for (const [id, v] of Object.entries(m.resultats ?? {})) brutes.push({ id, date: m.date, semaine: null, valeur: v, k: m.cree ?? 0 });
  const out = {};
  for (const x of brutes.sort((a, b) => a.date.localeCompare(b.date) || a.k - b.k)) {
    if (typeof x.valeur !== "number" || !Number.isFinite(x.valeur)) continue;
    (out[x.id] ??= []).push({ date: x.date, semaine: x.semaine, valeur: x.valeur });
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

export const TYPES_HISTORIQUE = { seance: "Séances", club: "Club", pros: "Exercices des pros", mesure: "Mesures" };

/**
 * Historique unifié, du plus récent au plus ancien.
 * @param {{logs?:object, carnet?:object, pratiques?:object, type?:"seance"|"club"|"pros"|null}} p
 */
export function historique({ logs = {}, carnet = {}, pratiques = {}, mesures = {}, type = null } = {}) {
  const out = [];
  if (!type || type === "seance") for (const l of seancesTerminees(logs)) out.push({ type: "seance", date: l.date, cree: l.cree, id: l.id, objet: l });
  if (!type || type === "club") for (const e of actifs(carnet).filter((e) => !e.absent)) out.push({ type: "club", date: e.date, cree: e.cree, id: e.id, objet: e });
  if (!type || type === "pros") for (const p of actifs(pratiques)) out.push({ type: "pros", date: p.date, cree: p.cree, id: p.id, objet: p });
  if (!type || type === "mesure") for (const m of actifs(mesures)) out.push({ type: "mesure", date: m.date, cree: m.cree, id: m.id, objet: m });
  return out.sort(parDate).reverse();
}

// --- Bilans par période ---

/** Période courante et précédente : semaine (lundi → dimanche) ou mois civil. */
export function periodes(type = "semaine", aujourdhui = new Date()) {
  if (type === "mois") {
    const d = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1);
    const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const dp = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const fp = new Date(d.getFullYear(), d.getMonth(), 0);
    return { courante: { debut: dateISO(d), fin: dateISO(fin) }, precedente: { debut: dateISO(dp), fin: dateISO(fp) } };
  }
  const l = lundiDe(aujourdhui);
  return { courante: { debut: dateISO(l), fin: dateISO(ajouterJours(l, 6)) }, precedente: { debut: dateISO(ajouterJours(l, -7)), fin: dateISO(ajouterJours(l, -1)) } };
}

/**
 * Bilan d'une période, à partir des seules données saisies. Mesures et ressenti séparés.
 * minutes_reelles ne compte que les séances dont la durée réelle a été saisie (minutes_saisies = combien).
 */
export function bilan({ logs = {}, carnet = {}, pratiques = {} } = {}, { debut, fin }) {
  const dans = (o) => o.date >= debut && o.date <= fin;
  const faites = seancesTerminees(logs).filter(dans);
  const cours = actifs(carnet).filter((e) => !e.absent && dans(e));
  const pros = actifs(pratiques).filter(dans);
  const avecDuree = faites.filter((l) => typeof l.duree_reelle_min === "number");
  const avecRounds = faites.filter((l) => typeof l.rounds_faits === "number");
  const notes = faites.flatMap((l) => (l.blocs ?? []).filter((b) => b.note != null && !TYPES_IGNORES.has(b.type)));
  const ecarts = faites.map(ecartSeance).filter((e) => e != null);
  return {
    mesures: {
      seances: faites.length, club: cours.length, pros: pros.length,
      minutes_reelles: avecDuree.length ? avecDuree.reduce((s, l) => s + l.duree_reelle_min, 0) : null, minutes_saisies: avecDuree.length,
      rounds: avecRounds.length ? avecRounds.reduce((s, l) => s + l.rounds_faits, 0) : null,
      minutes_club: cours.some((e) => typeof e.duree_min === "number") ? cours.reduce((s, e) => s + (e.duree_min ?? 0), 0) : null,
      criteres: faites.filter((l) => l.critere_valide).length,
    },
    ressenti: {
      difficulte: arrondi(moyenne(notes.map((b) => b.note))),
      ecart: arrondi(moyenne(ecarts)),
      fatigue: arrondi(moyenne(faites.map((l) => l.fatigue_avant).filter((x) => x != null))),
      club: arrondi(moyenne(cours.map((e) => e.intensite).filter((x) => x != null))),
      douleurs: faites.filter((l) => l.douleur).length,
    },
  };
}

/** Écart entre deux nombres (null si l'un manque). */
export const evolution = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 10) / 10);

/**
 * Exercices du programme selon le ressenti noté (2 dernières notes de l'exercice) :
 * « dur » si les deux sont ≥ cible + 2, « facile » si les deux sont ≤ cible − 2.
 * « jamais » : exercices du programme jamais notés.
 */
export function statutExercices(logs, idsProgramme = []) {
  const parEx = {};
  for (const l of seancesTerminees(logs ?? {})) for (const b of l.blocs ?? []) {
    if (!b.exercice_id || b.note == null || TYPES_IGNORES.has(b.type)) continue;
    (parEx[b.exercice_id] ??= []).push({ date: l.date, ecart: b.note - b.cible, note: b.note });
  }
  const dur = [], facile = [];
  for (const [id, xs] of Object.entries(parEx)) {
    const d2 = xs.slice(-2);
    if (d2.length === 2 && d2.every((x) => x.ecart >= 2)) dur.push({ id, notes: d2.map((x) => x.note) });
    else if (d2.length === 2 && d2.every((x) => x.ecart <= -2)) facile.push({ id, notes: d2.map((x) => x.note) });
  }
  const jamais = idsProgramme.filter((id) => !parEx[id]);
  return { dur, facile, jamais };
}

/** Tests dont la dernière mesure recule par rapport à la précédente (pour la corde, on compte des fautes : plus = moins bien). */
export function testsEnRecul(series, plusPetitMieux = ["test-corde"]) {
  const out = [];
  for (const [id, ms] of Object.entries(series)) {
    if (ms.length < 2) continue;
    const [a, b] = ms.slice(-2).map((m) => m.valeur);
    if (plusPetitMieux.includes(id) ? b > a : b < a) out.push({ id, avant: a, apres: b });
  }
  return out;
}
