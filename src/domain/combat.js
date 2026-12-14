// Préparation à un combat (demande du 13 déc.) : l'utilisateur saisit la date de son combat,
// le programme de la semaine en cours s'adapte selon le nombre de jours restants.
//
// Sources :
//  - Format des rounds : FFBoxe, Code sportif boxe amateur 2026-2027, Règle 9. Seniors et juniors :
//    3 × 2 min pour les combats 1 à 5, 3 × 2 ou 3 × 3 de 6 à 10, 3 × 3 ensuite ; toujours 1 min de repos.
//  - Affûtage : méta-analyse de Bosquet et al. 2007 (Med Sci Sports Exerc) : environ 2 semaines,
//    volume réduit de 41 à 60 %, intensité et fréquence gardées. Boxing Science (« Programming for boxing:
//    the taper », « Tapering strategies for boxing ») : même chose pour la boxe, 40 à 60 % de volume en moins,
//    intensité maintenue, la charge du cardio baisse progressivement à partir de 3 semaines.
//  - Repos après le combat : FFBoxe, Règle 10 (repos imposé après un arrêt de l'arbitre ou un KO).
// Choix de l'app (pas une règle des sources) : camp de 8 semaines comme le programme, veille = activation
// courte et légère seulement (prudence pour un débutant), simulation de combat en shadow (le sparring se fait au club).
import { pyRound } from "./programme.js";
import { ajusterBloc, estAjustable } from "./progression.js";
import { chronoPourBloc } from "./chrono.js";
import { lireDate, dateISO, ajouterJours } from "./jours.js";

export const FORMATS_COMBAT = {
  "3x2": { rounds: 3, round_s: 120, repos_s: 60, nom: "3 rounds de 2 min", detail: "premiers combats (1 à 5), seniors et juniors" },
  "3x3": { rounds: 3, round_s: 180, repos_s: 60, nom: "3 rounds de 3 min", detail: "à partir du 6e combat, si l'organisateur le prévoit" },
};

export const SOURCES_COMBAT = [
  { titre: "FFBoxe, Code sportif boxe amateur 2026-2027 (règles 9 et 10)", url: "https://www.ffboxe.com/wp-content/uploads/2026/07/FFBoxe_Saison-2026-2027_Code-Sportif-Boxe-Amateur_VF_Validation_CODIR_2026-07-09.pdf" },
  { titre: "Boxing Science, Programming for boxing: the taper", url: "https://boxingscience.co.uk/programming-for-boxing-the-taper/" },
  { titre: "Boxing Science, Tapering strategies for boxing", url: "https://boxingscience.co.uk/tapering-strategies-for-boxing/" },
  { titre: "Bosquet et al. 2007, Effects of tapering on performance: a meta-analysis", url: "https://pubmed.ncbi.nlm.nih.gov/17762369/" },
];

export const JOURS_CAMP = 56;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lecture prudente de profil.combat : { date: "AAAA-MM-JJ", format: "3x2" | "3x3" } ou null. */
export function lireCombat(v) {
  if (!v || typeof v !== "object" || typeof v.date !== "string" || !DATE.test(v.date)) return null;
  const d = lireDate(v.date);
  if (Number.isNaN(d.getTime()) || dateISO(d) !== v.date) return null;
  return { date: v.date, format: Object.hasOwn(FORMATS_COMBAT, v.format) ? v.format : "3x2" };
}

/** Jours entiers entre aujourd'hui et le combat (0 = jour J, négatif = passé). */
export function joursAvant(dateCombat, aujourdhui = new Date()) {
  const a = lireDate(dateISO(aujourdhui)), c = lireDate(dateCombat);
  return Math.round((c - a) / 86400000);
}

const PHASES = {
  avant: { nom: "Avant le camp" },
  construction: { nom: "Construction", reduction: 0 },
  specifique: { nom: "Spécifique", reduction: 0 },
  affutage: { nom: "Affûtage", reduction: 0.4 },
  affutage2: { nom: "Affûtage, dernière semaine", reduction: 0.6 },
  veille: { nom: "Veille du combat" },
  jour: { nom: "Jour du combat" },
  apres: { nom: "Reprise après le combat", reduction: 0.4 },
};

/**
 * Phase de la préparation selon les jours restants, ou null sans combat (ou combat passé depuis plus de 7 jours).
 * J-56 à J-29 : construction ; J-28 à J-15 : spécifique ; J-14 à J-8 : affûtage (−40 %) ; J-7 à J-2 : affûtage (−60 %) ;
 * J-1 : veille ; J : combat ; J+1 à J+7 : après.
 */
export function phaseCombat(combat, aujourdhui = new Date()) {
  const c = lireCombat(combat);
  if (!c) return null;
  const j = joursAvant(c.date, aujourdhui);
  if (j < -7) return null;
  const id = j > JOURS_CAMP ? "avant" : j > 28 ? "construction" : j > 14 ? "specifique" : j > 7 ? "affutage" : j > 1 ? "affutage2" : j === 1 ? "veille" : j === 0 ? "jour" : "apres";
  return { id, ...PHASES[id], jours: j, date: c.date, format: FORMATS_COMBAT[c.format], formatId: c.format, debutCamp: dateISO(ajouterJours(lireDate(c.date), -JOURS_CAMP)) };
}

const BOXE = new Set(["technique", "combinaisons", "shadow"]);
const enMots = (s) => (s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`);
const formatRounds = (n, round_s, repos_s) => (n > 1 ? `${n} rounds de ${enMots(round_s)}, repos ${enMots(repos_s)}` : `1 round de ${enMots(round_s)}`);
const dureeRounds = (n, round_s, repos_s) => Math.round(((n * round_s + (n - 1) * repos_s) / 60) * 10) / 10;

/** Rounds de shadow ou de sac au format du combat (même nombre de rounds, durée et repos du combat). */
export function auFormatCombat(b, format) {
  if (!BOXE.has(b.type) || !["shadow", "sac"].includes(b.exercice_id)) return b;
  const ch = chronoPourBloc(b);
  if (!ch || ch.rounds < 2) return b;
  if (ch.round_s === format.round_s && ch.repos_s === format.repos_s) return { ...b, rounds: ch.rounds, duree_round_s: ch.round_s, repos_s: ch.repos_s };
  return { ...b, rounds: ch.rounds, duree_round_s: format.round_s, repos_s: format.repos_s, format: formatRounds(ch.rounds, format.round_s, format.repos_s), duree_min: dureeRounds(ch.rounds, format.round_s, format.repos_s), format_combat: true };
}

/** Volume réduit (affûtage) : rounds, tours, séries ou minutes × (1 − réduction), jamais sous 1 ; l'intensité ne change pas. */
export function reduireVolume(b, reduction) {
  if (!reduction || ["echauffement", "retour_calme", "test"].includes(b.type)) return b;
  const ch = chronoPourBloc(b);
  if (estAjustable(b) || (b.rounds && BOXE.has(b.type))) {
    const m = (b.format ?? "").match(/^(\d+)/);
    const n = m ? Number(m[1]) : b.rounds;
    const cible = Math.max(1, Math.round(n * (1 - reduction)));
    if (cible === n) return b;
    let r;
    if (b.rounds && b.duree_round_s) r = { ...b, rounds: cible, format: formatRounds(cible, b.duree_round_s, b.repos_s ?? 60), duree_min: dureeRounds(cible, b.duree_round_s, b.repos_s ?? 60) };
    else {
      const { ajuste, format_programme, ...a } = ajusterBloc(b, cible - n);
      r = a;
      if (b.ajuste) Object.assign(r, { ajuste: b.ajuste, format_programme: b.format_programme });
    }
    return { ...r, affute: n - cible };
  }
  // Footing ou course en minutes (« 20 min ») : même réduction, 5 min au moins.
  if (ch && ch.rounds === 1 && /^\d+ min$/.test(b.format ?? "")) {
    const min = Number(b.format.match(/^\d+/)[0]), apres = Math.max(5, Math.round(min * (1 - reduction)));
    if (apres >= min) return b;
    return { ...b, format: `${apres} min`, duree_min: apres, affute: 1 };
  }
  return b;
}

/** Simulation de combat (séance B, à partir de la phase spécifique) : shadow au format du combat, à 8/10. */
export function blocSimulation(format, technique_ids = []) {
  return {
    type: "shadow", exercice_id: "shadow", nom: "Simulation de combat", simulation: true,
    rounds: format.rounds, duree_round_s: format.round_s, repos_s: format.repos_s,
    format: formatRounds(format.rounds, format.round_s, format.repos_s), duree_min: dureeRounds(format.rounds, format.round_s, format.repos_s),
    difficulte_cible: 8, technique_ids,
    consigne: "Comme le jour J : les rounds du combat, à 8/10. Garde haute, bouge entre les combinaisons, respire pendant la minute de repos. Ce n'est pas du sparring : le sparring se fait au club, avec ton entraîneur.",
  };
}

/** Veille du combat : activation courte et légère à la place de la séance prévue. */
export function seanceVeille(se) {
  const blocs = [
    { type: "echauffement", exercice_id: "mobilite-echauffement", format: "5 min", duree_min: 5, difficulte_cible: 2, technique_ids: ["mobilite-du-boxeur"] },
    { type: "shadow", exercice_id: "shadow", nom: "Shadow d'activation", activation: true, rounds: 2, duree_round_s: 60, repos_s: 60, format: "2 rounds de 1 min, repos 1 min", duree_min: 3, difficulte_cible: 3,
      consigne: "Relâché et rapide, juste pour sentir la distance et réveiller le corps. Tu dois finir plus frais qu'au début. Pas de renforcement, pas de course aujourd'hui." },
    { type: "retour_calme", exercice_id: "etirements", format: "5 min", duree_min: 5, difficulte_cible: 1 },
  ];
  return { ...se, titre: "Activation de la veille", obligatoire: false, blocs, duree_estimee_min: 13, combat: "veille" };
}

/** Une séance adaptée à la phase (null = inchangée). */
export function seancePourCombat(se, phase, { technique_ids = [] } = {}) {
  if (!phase || ["avant", "jour"].includes(phase.id)) return se;
  if (phase.id === "veille") return seanceVeille(se);
  // Reprise (J+1 à J+7) : la même réduction de volume que l'affûtage, sans format du combat ni simulation (choix de l'app).
  if (phase.id === "apres") {
    const blocs = se.blocs.filter((b) => b.type !== "test").map((b) => reduireVolume(b, phase.reduction));
    return { ...se, blocs, duree_estimee_min: pyRound(blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0)), combat: "apres" };
  }
  const format = phase.format;
  let blocs = se.blocs.filter((b) => !(phase.reduction && b.type === "test")).map((b) => auFormatCombat(b, format));
  // Spécifique : un cran plus intense sur la boxe (jamais au-dessus de 8/10).
  if (phase.id === "specifique") blocs = blocs.map((b) => (BOXE.has(b.type) && b.rounds && b.difficulte_cible < 8 ? { ...b, difficulte_cible: b.difficulte_cible + 1, intensifie: true } : b));
  if (se.code === "B" && phase.id !== "construction") {
    const i = blocs.findIndex((b) => b.type === "retour_calme");
    blocs.splice(i < 0 ? blocs.length : i, 0, blocSimulation(format, technique_ids));
  }
  if (phase.reduction) blocs = blocs.map((b) => reduireVolume(b, phase.reduction));
  const duree = pyRound(blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0));
  return { ...se, blocs, duree_estimee_min: duree, combat: phase.id };
}

/** Programme avec la semaine en cours adaptée au combat. Sans combat (ou hors camp) : identique. */
export function programmeCombat(prog, combat, semaine, aujourdhui = new Date()) {
  const phase = phaseCombat(combat, aujourdhui);
  if (!phase || ["avant", "jour"].includes(phase.id)) return prog;
  return {
    ...prog,
    semaines: prog.semaines.map((s) => (s.numero !== semaine ? s : { ...s, seances: s.seances.map((se) => seancePourCombat(se, phase, { technique_ids: s.combinaisons_ids ?? [] })) })),
  };
}

const NOMS_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const dateCombatLisible = (iso) => { const d = lireDate(iso); return `${NOMS_JOURS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; };

/** Ce que l'accueil dit de la préparation (titre court + une phrase). */
export function messageCombat(phase, { clubAujourdhui = false } = {}) {
  if (!phase) return null;
  const j = phase.jours, f = phase.format.nom;
  const quand = `Combat ${dateCombatLisible(phase.date)}`;
  switch (phase.id) {
    case "avant": return { titre: `${quand} · dans ${j} jours`, texte: `La préparation commence ${dateCombatLisible(phase.debutCamp)}, 8 semaines avant. D'ici là, suis le programme normal.` };
    case "construction": return { titre: `${quand} · J-${j} · construction`, texte: `Tes rounds de shadow passent au format du combat (${f}, 1 min de repos).` };
    case "specifique": return { titre: `${quand} · J-${j} · spécifique`, texte: "Rounds un cran plus intenses et simulation de combat dans la séance physique." };
    case "affutage": return { titre: `${quand} · J-${j} · affûtage`, texte: "Environ 40 % de volume en moins, même intensité : tu gardes le rythme et tu récupères." };
    case "affutage2": return { titre: `${quand} · J-${j} · affûtage`, texte: "Environ 60 % de volume en moins, même intensité. Dors bien, rien de nouveau cette semaine." };
    case "veille": return { titre: "Demain, c'est le combat", texte: clubAujourdhui ? "Pas de sparring ni de cours dur aujourd'hui : dis-le à ton entraîneur. Seulement une activation légère." : "Seulement une activation légère de 15 min. Pas d'effort dur, pas de nouveauté." };
    case "jour": return { titre: "Jour du combat", texte: "Pas de séance aujourd'hui. Échauffe-toi avec ton entraîneur, comme à l'entraînement. Bonne chance." };
    case "apres": return { titre: `Reprise · J+${-j}`, texte: "Semaine de reprise : environ 40 % de volume en moins. Après un arrêt de l'arbitre ou un KO, la FFBoxe impose un repos (règle 10) : respecte-le, et l'avis du médecin." };
    default: return null;
  }
}
