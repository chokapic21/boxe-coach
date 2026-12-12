// Le coach : lit l'historique et applique les règles d'adaptation du programme
// (regles_adaptation dans programme.json) et la règle de progression issue de
// l'analyse des pros : monter après deux séances à ≤ 6/10, redescendre à 9-10.
import { JOURS, indexJour, nomJour, lireDate, lundiDe, dateISO } from "./jours.js";
import { estAjustable } from "./progression.js";

const TYPES_IGNORES = new Set(["retour_calme"]);

/** Écart moyen (note − cible) d'une séance, sur les blocs notés. null si rien n'est noté. */
export function ecartSeance(log) {
  const notes = (log.blocs ?? []).filter((b) => b.note != null && !TYPES_IGNORES.has(b.type));
  if (!notes.length) return null;
  return notes.reduce((s, b) => s + (b.note - b.cible), 0) / notes.length;
}

export function noteMoyenne(log) {
  const notes = (log.blocs ?? []).filter((b) => b.note != null);
  if (!notes.length) return null;
  return notes.reduce((s, b) => s + b.note, 0) / notes.length;
}

/** Séances terminées, de la plus ancienne à la plus récente. */
export function seancesTerminees(logs) {
  return Object.values(logs)
    .filter((l) => !l.supprime && l.termine)
    .sort((a, b) => (a.date + a.cree).localeCompare(b.date + b.cree));
}

/** Réponse à la fatigue notée avant la séance (règle « fatigue »). */
export function conseilFatigue(fatigue, douleur = false) {
  if (douleur) return { niveau: "stop", texte: "Douleur articulaire : n'entraîne pas la zone douloureuse. Si la douleur dure plus de quelques jours, consulte un professionnel de santé." };
  if (fatigue != null && fatigue >= 7) return { niveau: "alerte", texte: "Fatigue élevée : remplace par la séance C (mobilité) ou décale la séance d'un jour." };
  return null;
}

/**
 * Conseils du coach pour l'accueil.
 * @param {object} p { logs, profil, programme, aujourdhui: Date }
 * @returns {Array<{id:string, niveau:"info"|"alerte"|"bravo", texte:string, action?:string}>}
 */
export function conseils({ logs, profil, aujourdhui }) {
  const out = [];
  // Les deux DERNIÈRES séances, dans l'ordre. Si l'une a été archivée (semaine refaite, nouveau cycle),
  // l'utilisateur a déjà réagi : pas de conseil tant que deux nouvelles séances n'ont pas été faites.
  // (Ne pas sauter les archivées : on retomberait sur des notes vieilles d'un mois.)
  const faites = seancesTerminees(logs).filter((l) => l.code !== "C");
  const deux = faites.slice(-2);
  const ecarts = deux.map(ecartSeance);
  const archivee = deux.some((l) => l.semaine_archivee);
  if (archivee) { /* rien */ } else if (deux.length === 2 && ecarts.every((e) => e != null && e >= 2)) {
    out.push({ id: "trop-dur", niveau: "alerte", action: "refaire",
      texte: "Tes deux dernières séances étaient nettement plus dures que prévu. La semaine prochaine, enlève un round et un tour de circuit, ou refais la même semaine." });
  } else if (deux.length === 2 && ecarts.every((e) => e != null && e <= -2)) {
    const critere = deux.some((l) => l.critere_valide);
    out.push(critere
      ? { id: "trop-facile", niveau: "bravo", texte: "Deux séances nettement plus faciles que prévu et critère technique validé : ajoute un round ou 2 répétitions par exercice. Ne saute pas de semaine." }
      : { id: "trop-facile-sans-critere", niveau: "info", texte: "Les séances te paraissent faciles. Avant d'en ajouter, valide le critère technique de la semaine." });
  }
  const derniere = faites.at(-1);
  if (derniere?.douleur) {
    out.push({ id: "douleur", niveau: "alerte", texte: "Tu as signalé une douleur à la dernière séance. Si elle persiste après l'échauffement, arrête l'exercice concerné et consulte si elle dure." });
  }
  // Veille de club : pas de séance physique.
  const club = new Set(profil.jours_club ?? []);
  const demain = JOURS[(indexJour(aujourdhui) + 1) % 7];
  if (club.has(demain)) {
    out.push({ id: "veille-club", niveau: "info", texte: "Club demain : aujourd'hui, préfère la séance technique légère ou la séance C, jamais la séance physique." });
  }
  if (club.has(nomJour(aujourdhui))) {
    out.push({ id: "jour-club", niveau: "info", texte: "Jour de club : pas de renforcement lourd aujourd'hui, garde ton énergie pour le club." });
  }
  return out;
}

/**
 * Règle de progression par exercice (analyse des pros) :
 * deux dernières notes ≤ 6 → monter d'un niveau ; dernière note ≥ 9 → redescendre.
 */
export function progressionExercice(logs, exerciceId) {
  // Une note par séance (la plus haute si l'exercice revient plusieurs fois) : « deux fois » = deux séances,
  // pas deux blocs de la même séance (le shadow revient 2 fois dans la séance A dès la semaine 1).
  const notes = [];
  for (const l of seancesTerminees(logs)) {
    const ns = (l.blocs ?? []).filter((b) => b.exercice_id === exerciceId && b.note != null).map((b) => b.note);
    if (ns.length) notes.push(Math.max(...ns));
  }
  if (!notes.length) return null;
  const der = notes.at(-1);
  if (der >= 9) return { sens: "descendre", texte: `Dernière note ${der}/10 : redescends d'un cran (un round ou quelques répétitions en moins).` };
  if (notes.length >= 2 && notes.slice(-2).every((n) => n <= 6)) return { sens: "monter", texte: `Deux fois ≤ 6/10 : tu peux monter d'un cran (un round ou 2 répétitions de plus).` };
  return { sens: "garder", texte: `Dernière note ${der}/10 : garde ce niveau.` };
}

/** Séances A et B de la semaine du programme faites ? */
/**
 * Séance à proposer aujourd'hui, selon le planning de la semaine type.
 * - Le jour prévu d'une séance A ou B : cette séance (« prevue »).
 * - Une séance A ou B dont le jour prévu est passé (ou la semaine du programme écoulée) : à rattraper,
 *   avant le footing (« rattrapage »).
 * - Le jour du footing (C) : le footing, si rien n'est en retard (« prevue »).
 * - Un jour de repos : la prochaine séance A ou B manquante, en option (« option »).
 * Une séance A ou B prévue plus tard dans la semaine n'est jamais présentée comme en retard.
 * @param {{codes: Record<string,string>, es: {A:boolean,B:boolean,C:boolean}, aujourdhui?: Date, ecoulee?: boolean}} o
 * @returns {{code: "A"|"B"|"C", statut: "prevue"|"rattrapage"|"option"} | null}
 */
export function seanceDuJour({ codes = {}, es, aujourdhui = new Date(), ecoulee = false }) {
  const idx = indexJour(aujourdhui);
  const codeJour = codes[JOURS[idx]];
  if (codeJour === "club") return null;
  const jourDe = (code) => JOURS.findIndex((j) => codes[j] === code);
  if ((codeJour === "A" || codeJour === "B") && !es[codeJour]) return { code: codeJour, statut: "prevue" };
  const enRetard = ["A", "B"].find((c) => !es[c] && (ecoulee || jourDe(c) < 0 || jourDe(c) < idx));
  if (enRetard) return { code: enRetard, statut: "rattrapage" };
  if (codeJour === "C" && !es.C) return { code: "C", statut: "prevue" };
  const manquante = ["A", "B"].find((c) => !es[c]);
  return manquante && !codeJour ? { code: manquante, statut: "option" } : null;
}

/**
 * La semaine du programme est-elle « écoulée » ? Oui quand on a commencé cette semaine du programme
 * (au moins une séance faite) et qu'une nouvelle semaine du calendrier a démarré depuis la première.
 * Sert à proposer le passage à la semaine suivante, ou le rattrapage, en tête de l'accueil.
 */
export function semaineEcoulee(logs, numero, aujourdhui = new Date()) {
  const dates = seancesTerminees(logs).filter((l) => l.semaine === numero && !l.semaine_archivee && l.date).map((l) => l.date).sort();
  if (!dates.length) return false;
  // Comptée depuis la PREMIÈRE séance de cette semaine du programme : une séance rattrapée
  // le lundi suivant ne doit pas repousser d'une semaine le passage à la suite.
  return dateISO(lundiDe(aujourdhui)) > dateISO(lundiDe(lireDate(dates[0])));
}

/**
 * Ce que l'accueil propose aujourd'hui côté programme (hors séance en cours et cours de club à noter) :
 * passer à la semaine suivante, une séance, ou rien (repos, club, séance déjà faite aujourd'hui).
 * @returns {{type: "passer"} | {type: "seance", code: string, statut: string} | {type: "rien"}}
 */
export function planDuJour({ codes = {}, logs = {}, semaine = 1, aujourdhui = new Date() }) {
  const es = etatSemaine(logs, semaine);
  const iso = dateISO(aujourdhui);
  const dejaFaite = seancesTerminees(logs).some((l) => l.date === iso);
  const ecoulee = semaineEcoulee(logs, semaine, aujourdhui);
  if (dejaFaite) return { type: "rien", dejaFaite, es, ecoulee };
  if (es.complete && ecoulee) return { type: "passer", es, ecoulee };
  const p = seanceDuJour({ codes, es, aujourdhui, ecoulee });
  return p ? { type: "seance", ...p, es, ecoulee } : { type: "rien", dejaFaite, es, ecoulee };
}

/**
 * Séances à mettre de côté quand on se place (ou se replace) dans la semaine n du programme :
 * celles déjà faites dans cette semaine. Sans ça, revenir en semaine 1 après une pause la montrerait
 * aussitôt « terminée ». Elles restent dans l'historique (semaine_archivee).
 */
export function seancesAArchiver(logs, numero) {
  return seancesTerminees(logs).filter((l) => l.semaine === numero && !l.semaine_archivee);
}

export function etatSemaine(logs, numero) {
  const faites = seancesTerminees(logs).filter((l) => l.semaine === numero && !l.semaine_archivee);
  const codes = new Set(faites.map((l) => l.code));
  return { A: codes.has("A"), B: codes.has("B"), C: codes.has("C"), complete: codes.has("A") && codes.has("B"), critere: faites.some((l) => l.critere_valide) };
}

/** Statistiques simples pour l'historique. */
export function stats(logs, aujourdhui = new Date()) {
  const faites = seancesTerminees(logs);
  const minutes = faites.reduce((s, l) => s + (l.duree_min ?? 0), 0);
  const debut7 = new Date(aujourdhui); debut7.setDate(debut7.getDate() - 6); debut7.setHours(0, 0, 0, 0);
  const semaine = faites.filter((l) => lireDate(l.date) >= debut7).length;
  const moyennes = faites.map(noteMoyenne).filter((n) => n != null);
  return { total: faites.length, minutes: Math.round(minutes), cesSeptJours: semaine,
    difficulteMoyenne: moyennes.length ? Math.round((moyennes.reduce((a, b) => a + b, 0) / moyennes.length) * 10) / 10 : null };
}

/**
 * Prochaine séance à venir après aujourd'hui (pour les jours de repos, de club ou une fois la séance faite).
 * Cette semaine du calendrier : le prochain jour prévu dont la séance n'est pas faite.
 * Sinon, le lundi : la séance manquante à rattraper, ou la 1re séance de la semaine suivante.
 * @returns {{date: Date, code: "A"|"B"|"C", rattrapage?: boolean, nouvelleSemaine?: boolean} | null}
 */
export function prochaineSeance({ codes = {}, logs = {}, semaine = 1, aujourdhui = new Date() }) {
  const es = etatSemaine(logs, semaine);
  const idx = indexJour(aujourdhui);
  const jour = (i) => new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate() + (i - idx));
  // Footing seulement si A et B sont faites ou encore prévues plus tard : on suit l'ordre du planning.
  for (let i = idx + 1; i < 7; i++) {
    const c = codes[JOURS[i]];
    if (["A", "B", "C"].includes(c) && !es[c]) return { date: jour(i), code: c };
  }
  const manquante = ["A", "B"].find((c) => !es[c]);
  if (manquante) return { date: jour(7), code: manquante, rattrapage: true };
  for (let i = 0; i < 7; i++) {
    const c = codes[JOURS[i]];
    if (["A", "B", "C"].includes(c)) return { date: jour(7 + i), code: c, nouvelleSemaine: true };
  }
  return null;
}

/**
 * Le mot du coach à la fin d'une séance : ce que disent les notes, en une ou deux phrases.
 * @param {object} log la séance terminée ; @param {object} logs toutes les séances (elle comprise)
 * @returns {{ton: "bravo"|"info"|"alerte", lignes: Array<{type: string, exercice_id?: string, ecart?: number, sens?: string}>}}
 */
export function motDuCoach(log, logs = {}) {
  const lignes = [];
  const notes = (log.blocs ?? []).filter((b) => b.note != null && !TYPES_IGNORES.has(b.type));
  const e = ecartSeance(log);
  let ton = "bravo";
  if (!notes.length) { lignes.push({ type: "sans-note" }); ton = "info"; }
  else if (e >= 2) { lignes.push({ type: "trop-dur", ecart: e }); ton = "alerte"; }
  else if (e <= -2) lignes.push({ type: "trop-facile", ecart: e });
  else lignes.push({ type: "juste", ecart: e });
  // Un exercice qui bouge : le premier qui peut monter ou doit redescendre (hors échauffement, retour au calme, tests).
  const vus = new Set();
  for (const b of notes) {
    // Seulement les exercices qu'on peut monter d'un cran (rounds, tours, séries) : pas « un round de plus » sur un footing de 20 min.
    if (!b.exercice_id || !estAjustable(b.def ?? b) || vus.has(b.exercice_id)) continue;
    vus.add(b.exercice_id);
    const pe = progressionExercice(logs, b.exercice_id);
    if (pe && (pe.sens === "monter" || pe.sens === "descendre")) { lignes.push({ type: pe.sens, exercice_id: b.exercice_id }); break; }
  }
  if (log.critere_valide) lignes.push({ type: "critere" });
  if (log.douleur) { lignes.push({ type: "douleur" }); ton = "alerte"; }
  return { ton, lignes };
}
