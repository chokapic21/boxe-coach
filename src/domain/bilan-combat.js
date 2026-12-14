// Bilan après le combat (demande du 13 déc.) : le lendemain du combat, l'app s'ouvre sur quelques questions
// notées de 0 à 10. Les réponses sont gardées (Progrès, historique) et donnent les conseils de la reprise.
// Rangé dans la collection « mesures » (type "bilan-combat") : aucune migration, fusion et sauvegarde déjà prêtes.
// Règle 10 de la FFBoxe (Code sportif boxe amateur 2026-2027) : repos obligatoire avant de recombattre,
// 10 jours pleins après une défaite avant la limite, 28 jours après un KO ou un arrêt pour coups à la tête.
import { lireCombat, joursAvant, FORMATS_COMBAT } from "./combat.js";
import { dateISO, lireDate, ajouterJours } from "./jours.js";

/** Les questions, dans l'ordre. bas / haut : ce que veulent dire 0 et 10. bon : le sens où c'est mieux. */
export const QUESTIONS_COMBAT = [
  { id: "fatigue", nom: "Fatigue pendant le combat", bas: "frais jusqu'au bout", haut: "vidé dès le 1er round", bon: "bas" },
  { id: "stress_avant", nom: "Stress avant le combat", bas: "calme", haut: "paralysé", bon: "bas" },
  { id: "stress_pendant", nom: "Stress pendant le combat", bas: "lucide", haut: "je ne voyais plus rien", bon: "bas" },
  { id: "technique", nom: "Tu as boxé comme à l'entraînement ?", bas: "pas du tout", haut: "exactement", bon: "haut" },
  { id: "coups", nom: "Coups reçus", bas: "presque rien", haut: "beaucoup", bon: "bas" },
  { id: "douleur", nom: "Douleurs aujourd'hui", bas: "aucune", haut: "forte", bon: "bas" },
  { id: "satisfaction", nom: "Content de ta prestation ?", bas: "pas du tout", haut: "très", bon: "haut" },
];
export const RESULTATS = { victoire: "Victoire", defaite: "Défaite", nul: "Match nul", inconnu: "Je ne sais pas encore" };
export const ARRETS = {
  non: { nom: "Non, le combat est allé au bout", repos: 0 },
  arbitre: { nom: "Oui, l'arbitre a arrêté le combat pour moi", repos: 10 },
  ko: { nom: "Oui, KO ou arrêt pour coups à la tête", repos: 28 },
};
export const JOURS_POUR_REPONDRE = 14;

const idBilan = (date) => `bilan-combat-${date}`;
const actifs = (mesures) => Object.values(mesures ?? {}).filter((m) => m && !m.supprime && m.type === "bilan-combat");

/** Bilans enregistrés, du plus ancien au plus récent. */
export const bilansCombat = (mesures) => actifs(mesures).sort((a, b) => a.date.localeCompare(b.date));
export const bilanDu = (mesures, date) => actifs(mesures).find((m) => m.date === date) ?? null;

const note = (v) => (Number.isInteger(v) && v >= 0 && v <= 10 ? v : null);

/** Nouveau bilan (réponses hors bornes ignorées). */
export function nouveauBilanCombat({ date, format = "3x2", reponses = {}, resultat = null, arret = null, notes = "", maintenant = Date.now() }) {
  return {
    id: idBilan(date), type: "bilan-combat", date, format: Object.hasOwn(FORMATS_COMBAT, format) ? format : "3x2",
    reponses: Object.fromEntries(QUESTIONS_COMBAT.map((q) => [q.id, note(reponses[q.id])])),
    resultat: Object.hasOwn(RESULTATS, resultat) ? resultat : null,
    arret: Object.hasOwn(ARRETS, arret) ? arret : null,
    notes: String(notes ?? "").slice(0, 500),
    cree: maintenant,
  };
}

/**
 * Faut-il ouvrir le bilan tout seul ? Du lendemain du combat jusqu'à 14 jours après, tant qu'il n'est pas fait,
 * sauf si l'utilisateur a dit « plus tard » aujourd'hui ou « ne pas faire » pour ce combat.
 */
export function bilanAOuvrir({ profil = {}, mesures = {}, aujourdhui = new Date() }) {
  const c = lireCombat(profil.combat);
  if (!c) return false;
  const j = joursAvant(c.date, aujourdhui);
  if (j > -1 || j < -JOURS_POUR_REPONDRE) return false;
  if (bilanDu(mesures, c.date)) return false;
  if (profil.bilan_combat_ignore === c.date) return false;
  if (profil.bilan_combat_plus_tard === dateISO(aujourdhui)) return false;
  return true;
}

/** Le bilan peut être fait (bouton) : du jour du combat à 14 jours après, s'il n'est pas déjà fait. */
export function bilanPossible({ profil = {}, mesures = {}, aujourdhui = new Date() }) {
  const c = lireCombat(profil.combat);
  if (!c) return false;
  const j = joursAvant(c.date, aujourdhui);
  return j <= 0 && j >= -JOURS_POUR_REPONDRE && !bilanDu(mesures, c.date);
}

/** Date à partir de laquelle la FFBoxe autorise un nouveau combat (null si pas de repos imposé ou pas d'arrêt). */
export function prochainCombatPossible(bilan) {
  const r = ARRETS[bilan?.arret]?.repos ?? 0;
  if (!r) return null;
  // « Jours pleins » : le lendemain du combat compte comme le 1er jour, le combat est possible le jour d'après le dernier.
  return dateISO(ajouterJours(lireDate(bilan.date), r + 1));
}

/**
 * Conseils de reprise tirés du bilan, du plus important au moins important.
 * Chaque conseil : { id, niveau: "stop"|"alerte"|"info"|"bravo", texte, action? }.
 */
export function conseilsBilan(bilan) {
  if (!bilan) return [];
  const r = bilan.reponses ?? {};
  const out = [];
  const apres = prochainCombatPossible(bilan);
  if (bilan.arret === "ko") out.push({ id: "ko", niveau: "stop", texte: `Après un KO ou un arrêt pour coups à la tête, la FFBoxe interdit de combattre pendant 28 jours (pas avant le ${apres.split("-").reverse().join("/")}) et un médecin doit donner son feu vert. Pas de sparring ni de coups à la tête avant cet avis.` });
  else if (bilan.arret === "arbitre") out.push({ id: "arret", niveau: "alerte", texte: `Combat arrêté avant la limite : la FFBoxe impose 10 jours sans combattre (pas avant le ${apres.split("-").reverse().join("/")}). Reprends l'entraînement en douceur.` });
  if (bilan.arret === "ko" || (r.coups ?? 0) >= 7) out.push({ id: "tete", niveau: "stop", texte: "Mal de tête qui dure, vertiges, nausées, vue trouble ou somnolence dans les jours qui viennent : consulte un médecin sans attendre." });
  if ((r.douleur ?? 0) >= 7) out.push({ id: "douleur", niveau: "alerte", texte: "Douleur forte : ne travaille pas la zone qui fait mal. Si ça ne baisse pas en quelques jours, consulte." });
  if ((r.fatigue ?? 0) >= 7) out.push({ id: "cardio", niveau: "info", texte: "Le cardio a manqué : pour le prochain combat, l'objectif « Tenir les rounds » met la séance course en avant.", action: { nom: "Choisir cet objectif", objectif: "endurance" } });
  if (Math.max(r.stress_avant ?? 0, r.stress_pendant ?? 0) >= 7) out.push({ id: "stress", niveau: "info", texte: "Beaucoup de stress : c'est très courant au début. Parles-en à ton entraîneur : il peut t'y habituer au club (sparring encadré, mises en situation)." });
  if (r.technique != null && r.technique <= 4) out.push({ id: "technique", niveau: "info", texte: "Tu n'as pas boxé comme à l'entraînement : reviens aux bases de la bibliothèque et fais le shadow au format du combat, lentement puis plus vite.", action: { nom: "Ouvrir la bibliothèque", route: "techniques" } });
  if (!out.length) out.push({ id: "bravo", niveau: "bravo", texte: "Rien d'inquiétant dans ton bilan. Une semaine de reprise plus légère, puis le programme reprend normalement." });
  return out;
}

/** Comparaison avec le bilan précédent : { [question]: écart } (positif = mieux), seulement les questions notées deux fois. */
export function comparerBilans(avant, apres) {
  if (!avant || !apres) return {};
  const out = {};
  for (const q of QUESTIONS_COMBAT) {
    const a = avant.reponses?.[q.id], b = apres.reponses?.[q.id];
    if (a == null || b == null || a === b) continue;
    out[q.id] = q.bon === "haut" ? b - a : a - b;
  }
  return out;
}
