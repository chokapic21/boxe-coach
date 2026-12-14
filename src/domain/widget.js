// Widget iPhone (5.12, demande du 13 déc.) : une app web ne peut pas avoir de widget sur iOS.
// On passe par l'app gratuite Scriptable : Boxe Coach copie un script qui contient seulement
// la semaine type (jours de séance et de club) et le combat. Le script calcule lui-même, chaque jour,
// la prochaine séance prévue et le compte à rebours. Il ne voit ni les notes ni l'historique.
import { JOURS, dateISO, ajouterJours } from "./jours.js";
import { lireCombat } from "./combat.js";

const CODES = new Set(["A", "B", "C", "club"]);
export const MARQUE_DONNEES = "/*DONNEES*/null";

export const NOM_SCRIPT = "Boxe";
const JOURS_FAITS = 14;

/**
 * Les seules données confiées au widget : la semaine type, le combat, et ce qui a été fait
 * ces 14 derniers jours (codes des séances et « club » par date, sans notes).
 */
export function donneesWidget({ codes = {}, combat = null, logs = {}, carnet = {}, semaine = null, maintenant = new Date() } = {}) {
  const plan = {};
  for (const j of JOURS) if (CODES.has(codes[j])) plan[j] = codes[j];
  const depuis = dateISO(ajouterJours(maintenant, -JOURS_FAITS));
  const faits = {};
  const noter = (date, code) => { if (date >= depuis) (faits[date] ??= []).includes(code) || faits[date].push(code); };
  for (const l of Object.values(logs)) if (l && !l.supprime && l.termine && l.date && ["A", "B", "C"].includes(l.code)) noter(l.date, l.code);
  // « Pas de club finalement » (absent) compte aussi : le cours n'est plus à venir.
  for (const e of Object.values(carnet)) if (e && e.date && (!e.supprime || e.absent)) noter(e.date, "club");
  const d = { v: 1, maj: maintenant.toISOString(), plan, combat: lireCombat(combat), faits };
  if (Number.isInteger(semaine) && semaine >= 1 && semaine <= 8) d.semaine = semaine;
  return d;
}

/** Lien qui ouvre Scriptable et lui passe les données (le script doit s'appeler « Boxe »). */
export function lienMiseAJour(donnees) {
  return `scriptable:///run/${NOM_SCRIPT}?donnees=${encodeURIComponent(JSON.stringify(donnees))}`;
}

/** Le script Scriptable prêt à coller : le modèle avec les données à la place de la marque. */
export function scriptWidget(modele, donnees) {
  if (!modele.includes(MARQUE_DONNEES)) throw new Error("Modèle de widget sans emplacement pour les données.");
  // JSON est du JavaScript valide ; on échappe « < » et les séparateurs de ligne par prudence.
  const json = JSON.stringify(donnees).replace(/[<\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  return modele.replace(MARQUE_DONNEES, () => json);
}
