// Objectif personnel (idée 18). Il ne change PAS le programme (aucune source ne dit comment) :
// il change le conseil mis en avant et s'affiche dans les bilans.

export const OBJECTIFS = {
  technique: {
    nom: "Mieux boxer (technique)", court: "technique",
    texte: "Le coach te rappelle le critère technique de la semaine tant qu'il n'est pas validé.",
  },
  endurance: {
    nom: "Tenir les rounds (endurance)", court: "endurance",
    texte: "La séance course (C) n'est plus seulement un bonus : le coach te la rappelle si elle manque dans la semaine.",
  },
  combat: {
    nom: "Préparer un premier combat amateur", court: "premier combat",
    texte: "C'est ton entraîneur qui décide quand tu es prêt, et le sparring se fait au club. Pour combattre en amateur il faut une licence FFBoxe et un certificat médical spécial boxe (examen complet, avis ophtalmologique). L'app prépare le physique et la technique.",
    source: { titre: "FFBoxe, certificat médical boxe amateur 2026-2027", url: "https://www.ffboxe.com/wp-content/uploads/2026/06/FFBoxe_Boxe-Amateur_Certificat-Medecine-Generale_Saison-2026-2027.pdf" },
  },
};

export const lireObjectif = (v) => (Object.hasOwn(OBJECTIFS, v) ? v : null);

/**
 * Conseil lié à l'objectif, le moins prioritaire de l'accueil (null si rien à dire).
 * @param {{objectif: string|null, logs: object, semaine: number, cAFaire: boolean, critereAttendu: boolean}} o
 *  cAFaire : la séance C de la semaine n'est pas encore faite ; critereAttendu : la semaine a un critère technique.
 */
export function conseilObjectif({ objectif, logs = {}, semaine, cAFaire = false, critereAttendu = true }) {
  if (objectif === "endurance" && cAFaire)
    return { id: "objectif", niveau: "info", texte: "Objectif endurance : la course (séance C) compte pour toi. Essaie de la faire cette semaine." };
  if (objectif === "technique" && critereAttendu) {
    const valide = Object.values(logs).some((l) => l.termine && !l.supprime && !l.semaine_archivee && l.semaine === semaine && l.critere_valide);
    if (!valide) return { id: "objectif", niveau: "info", texte: `Objectif technique : le critère de la semaine ${semaine} n'est pas encore validé. C'est ta priorité avant d'en faire plus.` };
  }
  return null;
}
