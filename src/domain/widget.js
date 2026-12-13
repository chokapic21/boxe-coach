// Widget iPhone (5.12, demande du 13 déc.) : une app web ne peut pas avoir de widget sur iOS.
// On passe par l'app gratuite Scriptable : Boxe Coach copie un script qui contient seulement
// la semaine type (jours de séance et de club) et le combat. Le script calcule lui-même, chaque jour,
// la prochaine séance prévue et le compte à rebours. Il ne voit ni les notes ni l'historique.
import { JOURS } from "./jours.js";
import { lireCombat } from "./combat.js";

const CODES = new Set(["A", "B", "C", "club"]);
export const MARQUE_DONNEES = "/*DONNEES*/null";

/** Les seules données confiées au widget : la semaine type et le combat. */
export function donneesWidget({ codes = {}, combat = null } = {}) {
  const plan = {};
  for (const j of JOURS) if (CODES.has(codes[j])) plan[j] = codes[j];
  return { v: 1, plan, combat: lireCombat(combat) };
}

/** Le script Scriptable prêt à coller : le modèle avec les données à la place de la marque. */
export function scriptWidget(modele, donnees) {
  if (!modele.includes(MARQUE_DONNEES)) throw new Error("Modèle de widget sans emplacement pour les données.");
  // JSON est du JavaScript valide ; on échappe « < » et les séparateurs de ligne par prudence.
  const json = JSON.stringify(donnees).replace(/[<\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  return modele.replace(MARQUE_DONNEES, () => json);
}
