// Difficulté d'une séance, montrée en petits gants (1 à 5) avant de la commencer.

/**
 * Note moyenne visée (sur 10) d'une séance : moyenne des difficultés cibles de ses exercices,
 * pondérée par leur durée. Le retour au calme est laissé de côté (il ne rend pas la séance plus dure),
 * sauf si la séance n'a que ça (mobilité seule). null si la séance n'a aucun exercice noté.
 */
export function noteSeance(seance) {
  const notes = (seance?.blocs ?? []).filter((b) => Number.isFinite(b.difficulte_cible ?? b.cible));
  const coeur = notes.filter((b) => b.type !== "retour_calme");
  const blocs = coeur.length ? coeur : notes;
  if (!blocs.length) return null;
  const poids = (b) => (b.duree_min > 0 ? b.duree_min : 1);
  const total = blocs.reduce((s, b) => s + poids(b), 0);
  return blocs.reduce((s, b) => s + poids(b) * (b.difficulte_cible ?? b.cible), 0) / total;
}

/** Seuils : moins de 3,5 → 1 gant, moins de 4,5 → 2, moins de 5,5 → 3, moins de 6,5 → 4, au-delà → 5. */
const SEUILS = [3.5, 4.5, 5.5, 6.5];
const MOTS = ["très douce", "douce", "moyenne", "soutenue", "dure"];

/** { gants: 1..5, mot } pour une séance, ou null si on ne peut rien dire. */
export function difficulteSeance(seance) {
  const n = noteSeance(seance);
  if (n == null) return null;
  const gants = 1 + SEUILS.filter((s) => n >= s).length;
  return { gants, mot: MOTS[gants - 1], note: Math.round(n * 10) / 10 };
}
