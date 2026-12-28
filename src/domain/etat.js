// Modèle des données de l'utilisateur et fusion entre appareils.
// État = { profil, logs: { [id]: séance enregistrée } }. Chaque objet porte « maj » (ms) :
// à la fusion, la version la plus récente gagne. Une séance supprimée garde une trace (supprime: true).
import { CHRONO_DEFAUT } from "./chrono.js";
import { JOURS } from "./jours.js";
import { MENSURATIONS_DEFAUT, reparerMensurations } from "./mesures.js";
import { lireObjectif } from "./objectif.js";
import { lireCombat } from "./combat.js";
import { lireDefis } from "./defis.js";
import { AUDIO_DEFAUT, lireAudio } from "./audio.js";

// Version 2 (V5, étape 6) : ajout des mensurations (profil), des mesures (pesées, test du mois) et de la maîtrise technique.
// Migration purement additive : rien n'est transformé ni retiré, une copie « avant-v2 » est gardée.
export const VERSION_ETAT = 2;
/** Listes d'objets datés : séances perso (logs), carnet du club, pratiques des pros, mesures (pesées, tests), maîtrise technique. */
export const COLLECTIONS = ["logs", "carnet", "pratiques", "mesures", "maitrise"];

export const PROFIL_DEFAUT = Object.freeze({
  prenom: "",
  garde: "fausse-garde",
  jours_club: [],
  jours_disponibles: [...JOURS],
  materiel: ["bandes", "gants", "corde", "telephone"],
  semaine: 1,
  chrono: { ...CHRONO_DEFAUT },
  son: true,
  audio: { ...AUDIO_DEFAUT },
  vocal: { actif: true, rythme: "moyen", mode: "noms", cotes: false },
  mensurations: { ...MENSURATIONS_DEFAUT },
  ajustements: {},
  revisions: [],
  lecons_vues: [],
  medailles_vues: null,
  propositions_ignorees: {},
  derniere_sauvegarde: null,
  semaine_allegee: null,
  cycle: 1,
  objectif: null,
  defis: {},
  combat: null,
  onboarding_fait: false,
  debut: null,
  maj: 0,
});

export function etatVide() {
  return { version: VERSION_ETAT, profil: structuredClone(PROFIL_DEFAUT), ...Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) };
}

/** Complète un état lu (ancien ou partiel) avec les valeurs par défaut. Ne jette jamais. */
export function reparer(brut) {
  const e = etatVide();
  if (!brut || typeof brut !== "object") return e;
  const p = brut.profil && typeof brut.profil === "object" ? brut.profil : {};
  e.profil = { ...e.profil, ...p, chrono: { ...CHRONO_DEFAUT, ...(p.chrono ?? {}) }, vocal: { ...PROFIL_DEFAUT.vocal, ...(p.vocal ?? {}) } };
  if (!["lent", "moyen", "rapide"].includes(e.profil.vocal.rythme)) e.profil.vocal.rythme = "moyen";
  e.profil.audio = lireAudio(e.profil.audio);
  if (!["orthodoxe", "fausse-garde"].includes(e.profil.garde)) e.profil.garde = "fausse-garde";
  for (const k of ["jours_club", "jours_disponibles"]) e.profil[k] = (Array.isArray(e.profil[k]) ? e.profil[k] : []).filter((j) => JOURS.includes(j));
  if (!e.profil.jours_disponibles.length) e.profil.jours_disponibles = [...JOURS];
  if (!Array.isArray(e.profil.materiel)) e.profil.materiel = [...PROFIL_DEFAUT.materiel];
  e.profil.mensurations = reparerMensurations(e.profil.mensurations);
  e.profil.objectif = lireObjectif(e.profil.objectif);
  if (e.profil.medailles_vues != null && !Array.isArray(e.profil.medailles_vues)) e.profil.medailles_vues = null;
  e.profil.combat = lireCombat(e.profil.combat);
  e.profil.defis = lireDefis(e.profil.defis);
  for (const k of ["ajustements", "propositions_ignorees"]) if (!e.profil[k] || typeof e.profil[k] !== "object" || Array.isArray(e.profil[k])) e.profil[k] = {};
  if (!Array.isArray(e.profil.revisions)) e.profil.revisions = [];
  e.profil.lecons_vues = (Array.isArray(e.profil.lecons_vues) ? e.profil.lecons_vues : []).filter((x) => typeof x === "string");
  e.profil.revisions = e.profil.revisions.filter((x) => typeof x === "string").slice(-3);
  for (const [c, a] of Object.entries(e.profil.ajustements)) if (!a || !Number.isInteger(a.delta) || Math.abs(a.delta) > 2 || !a.delta) delete e.profil.ajustements[c];
  e.profil.semaine = Math.min(8, Math.max(1, Number(e.profil.semaine) || 1));
  for (const col of COLLECTIONS) {
    if (brut[col] && typeof brut[col] === "object") {
      for (const [id, l] of Object.entries(brut[col])) if (l && typeof l === "object" && l.id === id) e[col][id] = l;
    }
  }
  return e;
}

/** Fusion de deux états (local et distant) : le plus récent gagne, objet par objet. */
export function fusionner(a, b) {
  const A = reparer(a), B = reparer(b);
  const profil = (B.profil.maj ?? 0) > (A.profil.maj ?? 0) ? B.profil : A.profil;
  const out = { version: VERSION_ETAT, profil };
  for (const col of COLLECTIONS) {
    const c = { ...A[col] };
    for (const [id, l] of Object.entries(B[col])) if (!c[id] || (l.maj ?? 0) > (c[id].maj ?? 0)) c[id] = l;
    out[col] = c;
  }
  return out;
}

let compteur = 0;
export function nouvelId(maintenant = Date.now()) {
  compteur = (compteur + 1) % 1000;
  return `s${maintenant.toString(36)}${compteur.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Crée l'enregistrement d'une séance à partir d'une séance du programme adaptée. */
export function nouvelleSeance({ seance, semaine, cycle = 1, date, maintenant = Date.now() }) {
  return {
    id: nouvelId(maintenant),
    seance_id: seance.id, code: seance.code, titre: seance.titre, semaine, date,
    fatigue_avant: null, douleur: false, critere_valide: false, commentaire: "",
    duree_min: seance.duree_estimee_min,
    // Copie de la définition de chaque bloc : l'historique reste lisible même si le programme ou le matériel change.
    blocs: seance.blocs.map((b, index) => ({ index, type: b.type, exercice_id: b.exercice_id ?? null, cible: b.difficulte_cible, note: null, fait: false, resultats: {}, def: structuredClone(b) })),
    allegee: seance.allegee ?? null,
    combat: seance.combat ?? null,
    cycle: cycle ?? 1,
    termine: false, cree: maintenant, maj: maintenant,
  };
}

/**
 * Date à retenir quand on termine une séance. Une séance commencée le soir et finie après minuit
 * compte pour le jour où elle a commencé (moins de 6 h entre le début et la fin) ; une séance reprise
 * un autre jour compte pour le jour où elle est finie.
 */
export const DUREE_MAX_SEANCE_MS = 6 * 3600 * 1000;
export function dateDeFin(log, maintenant = new Date()) {
  const debut = log?.cree;
  if (log?.date && Number.isFinite(debut) && maintenant.getTime() - debut >= 0 && maintenant.getTime() - debut < DUREE_MAX_SEANCE_MS) return log.date;
  const p = (n) => String(n).padStart(2, "0");
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}

/**
 * Séance faite sans ouvrir l'app (téléphone oublié…) : enregistrée en une fois, avec une seule note
 * répartie sur les exercices (hors retour au calme) pour que le coach et la semaine en tiennent compte.
 */
export function seanceSansApp({ seance, semaine, cycle = 1, date, note, maintenant = Date.now() }) {
  const l = nouvelleSeance({ seance, semaine, cycle, date, maintenant });
  // La note globale dit « plus dur ou plus facile que d'habitude » : on garde cet écart sur chaque exercice
  // (un échauffement visé à 2/10 ne doit pas se retrouver noté 6/10, le coach croirait la séance trop dure).
  const notes = l.blocs.filter((b) => b.type !== "retour_calme");
  const moyenne = notes.length ? notes.reduce((s, b) => s + (b.cible ?? note), 0) / notes.length : note;
  const ecart = note - moyenne;
  return { ...l, termine: true, fini: maintenant, sans_app: true,
    blocs: l.blocs.map((b) => (b.type === "retour_calme" ? b : { ...b, note: Math.min(10, Math.max(1, Math.round((b.cible ?? note) + ecart))), fait: true })) };
}

/** Nouvelle entrée du carnet du club. */
export function nouvelleEntreeClub({ date, maintenant = Date.now() }) {
  return { id: nouvelId(maintenant).replace(/^s/, "c"), date, intensite: null, duree_min: 90, travaux: [], combos: [], notes: "", cree: maintenant, maj: maintenant };
}

/** Une pratique d'un exercice des pros, notée sur 10. */
export function nouvellePratique({ exercice_id, niveau, note, date, notes = "", maintenant = Date.now() }) {
  return { id: nouvelId(maintenant).replace(/^s/, "p"), exercice_id, niveau, note, date, notes, cree: maintenant, maj: maintenant };
}
