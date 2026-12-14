// Coach de progression (V5, étape 7).
// Il lit les notes réellement saisies et propose des ajustements PROGRESSIFS : un round, un tour ou une série
// à la fois, jamais plus de ±2 par rapport au programme. Rien n'est appliqué sans un geste de l'utilisateur,
// et tout ajustement s'annule. Règles reprises du programme (regles_adaptation) :
//  - trop dur : ressenti ≥ cible + 2 deux fois de suite → un cran de moins ;
//  - trop facile : ressenti ≤ cible − 2 deux fois de suite ET critère de la semaine validé → un cran de plus ;
//  - récupération : fatigue moyenne ≥ 7 sur les 3 dernières séances, ou douleur à la dernière → aucune hausse ;
//  - club : semaine chargée au club (≥ 3 cours, ou intensité moyenne ≥ 8 sur 7 jours) → aucune hausse du physique.
import { seancesTerminees } from "./coach.js";
import { ajouterJours, dateISO, lireDate } from "./jours.js";
import { pyRound } from "./programme.js";

export const CRAN_MAX = 2;
const TYPES_AJUSTABLES = new Set(["technique", "combinaisons", "shadow", "physique", "cardio", "circuit"]);
const TYPES_PHYSIQUES = new Set(["physique", "cardio", "circuit"]);
const IGNORER_J = 14;

/** Clé d'un bloc : son type et son exercice (le circuit n'a pas d'exercice unique). */
export const cleBloc = (b) => (b.type === "circuit" ? "circuit" : `${b.type}:${b.exercice_id}`);

/** Nombre de répétitions modifiable d'un bloc : « 3 rounds de… », « 3 × 30 s… », « 2 tours… ». */
const MOTIF = /^(\d+)(\s*(?:rounds? de|×|tours?))/;
export const estAjustable = (b) => TYPES_AJUSTABLES.has(b.type) && MOTIF.test(b.format ?? "");

/** Applique un cran (+1 / −1…) à un bloc. Jamais moins d'une répétition. */
export function ajusterBloc(b, delta) {
  if (!delta || !estAjustable(b)) return b;
  const m = b.format.match(MOTIF);
  const avant = Number(m[1]), apres = Math.max(1, avant + delta);
  if (apres === avant) return b;
  const unite = m[2].includes("tour") ? (apres > 1 ? " tours" : " tour") : m[2].includes("round") ? (apres > 1 ? " rounds de" : " round de") : m[2];
  const out = { ...b, format: b.format.replace(MOTIF, `${apres}${unite}`), ajuste: apres - avant, format_programme: b.format };
  if (b.rounds) out.rounds = apres;
  if (b.tours) out.tours = apres;
  if (typeof b.duree_min === "number") out.duree_min = Math.round(b.duree_min * (apres / avant) * 10) / 10;
  return out;
}

/** Séance avec les ajustements de l'utilisateur ({ [cle]: { delta } }). Sans ajustement : identique. */
export function appliquerAjustements(seance, ajustements = {}) {
  if (!ajustements || !Object.keys(ajustements).length) return seance;
  let change = false;
  const blocs = seance.blocs.map((b) => {
    const a = ajustements[cleBloc(b)];
    const nb = a?.delta ? ajusterBloc(b, a.delta) : b;
    if (nb !== b) change = true;
    return nb;
  });
  if (!change) return seance;
  const duree = seance.code !== "C" ? pyRound(blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0)) : seance.duree_estimee_min;
  return { ...seance, blocs, duree_estimee_min: duree };
}

/** Notes par clé de bloc, dans l'ordre (séances terminées seulement). */
export function notesParBloc(logs) {
  const out = {};
  for (const l of seancesTerminees(logs ?? {})) for (const b of l.blocs ?? []) {
    // La simulation de combat et l'activation de la veille ne sont pas des exercices du programme.
    if (b.note == null || !TYPES_AJUSTABLES.has(b.type) || b.def?.simulation || b.def?.activation) continue;
    (out[cleBloc(b)] ??= []).push({ date: l.date, note: b.note, cible: b.cible, critere: !!l.critere_valide, ajuste: b.def?.ajuste ?? 0 });
  }
  return out;
}

/** État de récupération et de charge au club, à partir des données saisies. */
export function etatRecuperation({ logs = {}, carnet = {}, aujourdhui = new Date() } = {}) {
  const faites = seancesTerminees(logs);
  const fatigues = faites.slice(-3).map((l) => l.fatigue_avant).filter((x) => x != null);
  const fatigue = fatigues.length ? fatigues.reduce((a, b) => a + b, 0) / fatigues.length : null;
  const douleur = !!faites.at(-1)?.douleur;
  const depuis = dateISO(ajouterJours(aujourdhui, -6));
  const cours = Object.values(carnet).filter((e) => e && !e.supprime && !e.absent && e.date >= depuis && e.date <= dateISO(aujourdhui));
  const intens = cours.map((e) => e.intensite).filter((x) => x != null);
  const intensite = intens.length ? intens.reduce((a, b) => a + b, 0) / intens.length : null;
  return {
    fatigue: fatigue == null ? null : Math.round(fatigue * 10) / 10, douleur,
    fatigue_haute: fatigue != null && fatigue >= 7,
    club_charge: cours.length >= 3 || (intensite != null && intensite >= 8), cours: cours.length,
  };
}

/**
 * Propositions du coach. Chaque proposition dit sur quelles notes elle s'appuie.
 * @returns {{id:string, cle:string, sens:"baisser"|"monter"|"tenir", delta:number, raison:string, bloque?:string}[]}
 */
export function propositions({ logs = {}, carnet = {}, profil = {}, aujourdhui = new Date() } = {}) {
  const ajust = profil.ajustements ?? {};
  const ignorees = profil.propositions_ignorees ?? {};
  const rec = etatRecuperation({ logs, carnet, aujourdhui });
  const out = [];
  for (const [cle, notes] of Object.entries(notesParBloc(logs))) {
    const d2 = notes.slice(-2);
    if (d2.length < 2) continue;
    // Après un ajustement, on attend deux nouvelles notes prises avec ce réglage.
    const a = ajust[cle];
    if (a?.le && d2.some((n) => n.date < a.le)) continue;
    const actuel = a?.delta ?? 0;
    const txt = d2.map((n) => `${n.note}/10 (cible ${n.cible})`).join(" puis ");
    let p = null;
    if (d2.every((n) => n.note - n.cible >= 2)) {
      if (actuel > -CRAN_MAX) p = { sens: "baisser", delta: actuel - 1, raison: `Noté ${txt} : nettement plus dur que prévu deux fois de suite.` };
    } else if (d2.every((n) => n.note - n.cible <= -2)) {
      const raison = `Noté ${txt} : nettement plus facile que prévu deux fois de suite.`;
      if (!d2.some((n) => n.critere)) p = { sens: "tenir", delta: actuel, raison, bloque: "Valide d'abord l'objectif technique de la semaine : on ajoute du volume seulement quand la technique suit." };
      else if (rec.douleur) p = { sens: "tenir", delta: actuel, raison, bloque: "Tu as signalé une douleur à la dernière séance : pas de hausse pour l'instant." };
      else if (rec.fatigue_haute) p = { sens: "tenir", delta: actuel, raison, bloque: `Fatigue moyenne de ${rec.fatigue}/10 sur tes dernières séances : on attend que tu récupères.` };
      else if (rec.club_charge && TYPES_PHYSIQUES.has(cle.split(":")[0])) p = { sens: "tenir", delta: actuel, raison, bloque: "Semaine chargée au club : pas de physique en plus pour l'instant." };
      else if (actuel < CRAN_MAX) p = { sens: "monter", delta: actuel + 1, raison };
    }
    if (!p) continue;
    const id = `${cle}:${p.sens}:${notes.at(-1).date}`;
    const ign = ignorees[id];
    if (ign && dateISO(aujourdhui) < dateISO(ajouterJours(lireDate(ign), IGNORER_J))) continue;
    out.push({ id, cle, ...p });
  }
  const ordre = { baisser: 0, monter: 1, tenir: 2 };
  return out.sort((x, y) => ordre[x.sens] - ordre[y.sens]);
}

// Cycles : après la semaine 8, le programme repart à la semaine 5 avec un cran de plus par exercice
// (un round, un tour ou une série), deux crans au 3e cycle et ensuite. Choix de l'utilisateur (11 déc.).
export const PREMIERE_SEMAINE_CYCLE = 5;
export const RENFORT_MAX = 2;
export const renfortDuCycle = (cycle = 1) => Math.max(0, Math.min(RENFORT_MAX, (cycle ?? 1) - 1));

/** Crans ajoutés au bloc ajustable de rang k (0, 1, 2…) d'une séance, selon le cycle. */
export const renfortBloc = (cycle = 1, k = 0) => Math.min(RENFORT_MAX, Math.floor(((cycle ?? 1) - 1 + (k % 2 === 1 ? 1 : 0)) / 2));

/** Ce qui suit la semaine en cours : la semaine suivante, ou après la 8, la semaine 5 du cycle suivant. */
export function suiteDuProgramme({ semaine, cycle = 1 }) {
  return semaine < 8 ? { semaine: semaine + 1, cycle: cycle ?? 1, nouveauCycle: false } : { semaine: PREMIERE_SEMAINE_CYCLE, cycle: (cycle ?? 1) + 1, nouveauCycle: true };
}

/** Programme renforcé pour le cycle : semaines 5 à 8 seulement. Les blocs gardent la trace du renfort. */
export function programmeDuCycle(prog, cycle = 1) {
  if (!renfortDuCycle(cycle)) return prog;
  const renforcer = (se) => {
    let change = false, rang = 0;
    const blocs = se.blocs.map((b) => {
      // Montée progressive (5.9) : au cycle 2, un exercice sur deux prend un cran de plus (la séance Phys
      // passait d'un coup de 49 à 61 min ; le 1er exercice, souvent le circuit, attend le cycle 3) ; au cycle 3, tous ont un cran ; au-delà, on alterne vers 2 crans.
      if (!estAjustable(b)) return b;
      const n = renfortBloc(cycle, rang++);
      const nb = ajusterBloc(b, n);
      if (nb === b) return b;
      change = true;
      const { ajuste, format_programme, ...reste } = nb;
      return { ...reste, renfort: ajuste };
    });
    if (!change) return se;
    const duree = se.code !== "C" ? pyRound(blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0)) : se.duree_estimee_min;
    return { ...se, blocs, duree_estimee_min: duree };
  };
  return { ...prog, cycle, semaines: prog.semaines.map((s) => (s.numero >= PREMIERE_SEMAINE_CYCLE ? { ...s, seances: s.seances.map(renforcer) } : s)) };
}

/** Programme (déjà adapté au matériel) avec les ajustements appliqués à toutes les semaines. */
export function programmeAjuste(prog, ajustements = {}) {
  if (!ajustements || !Object.keys(ajustements).length) return prog;
  return { ...prog, semaines: prog.semaines.map((s) => ({ ...s, seances: s.seances.map((se) => appliquerAjustements(se, ajustements)) })) };
}

/** Nouveaux ajustements après « Appliquer ». */
export function appliquer(ajustements = {}, p, date = dateISO()) {
  const delta = Math.max(-CRAN_MAX, Math.min(CRAN_MAX, p.delta));
  const out = { ...ajustements };
  if (delta === 0) delete out[p.cle];
  else out[p.cle] = { delta, le: date, raison: p.raison };
  return out;
}

/** Retire l'ajustement d'un bloc (retour au programme). */
export function annuler(ajustements = {}, cle) {
  const out = { ...ajustements };
  delete out[cle];
  return out;
}

// --- Techniques peu travaillées ---
export const REVISIONS_MAX = 3;

/**
 * Techniques des semaines déjà passées que tu as notées « À découvrir » ou « En cours » (ton avis, dans la fiche).
 * Proposées en révision : le coach vocal les annonce pendant le shadow, en plus de celles de la séance.
 */
export function aRevoir({ semaines = [], semaine = 1, niveaux = {}, revisions = [] } = {}) {
  const vues = [];
  for (const s of semaines) if (s.numero < semaine) for (const id of [...s.techniques_ids, ...s.combinaisons_ids]) if (!vues.includes(id)) vues.push(id);
  return vues.filter((id) => (niveaux[id] === 1 || niveaux[id] === 2) && !revisions.includes(id));
}

export function ajouterRevision(revisions = [], id) {
  return revisions.includes(id) ? revisions : [...revisions, id].slice(-REVISIONS_MAX);
}
