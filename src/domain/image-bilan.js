// Contenu de l'image « bilan du mois » (idée 17) : quelques chiffres lisibles d'un coup d'œil,
// à montrer à son entraîneur ou à garder. Pur : le dessin (canvas) est dans l'UI.

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « décembre 2026 » à partir d'une date ISO (AAAA-MM-JJ). */
export function nomMois(iso) {
  const [a, m] = iso.split("-").map(Number);
  return `${MOIS[m - 1]} ${a}`;
}

const evol = (x, y) => (x == null || y == null ? null : Math.round((x - y) * 10) / 10);
const texteEvol = (d, unite = "") => (d == null ? "" : d === 0 ? "comme le mois d'avant" : `${d > 0 ? "+" : ""}${String(d).replace(".", ",")}${unite} vs mois d'avant`);
const virgule = (x) => String(x).replace(".", ",");

/**
 * a, b : bilans (domain/analyse.js bilan) du mois et du mois d'avant.
 * travaille : noms des techniques des semaines faites ce mois-ci.
 * Retourne { titre, sousTitre, chiffres: [{ valeur, libelle, detail }], ressenti, points, travaille, programme: { semaine, total }, vide }.
 */
export function contenuImageMois({ a, b, debut, semaine, cycle = 1, maitrisees = 0, points = [], objectif = null, travaille = [], totalSemaines = 8 }) {
  const chiffres = [
    { valeur: String(a.mesures.seances), libelle: a.mesures.seances > 1 ? "séances" : "séance", detail: texteEvol(evol(a.mesures.seances, b?.mesures.seances)) },
    { valeur: String(a.mesures.club), libelle: "cours de club", detail: texteEvol(evol(a.mesures.club, b?.mesures.club)) },
  ];
  if (a.mesures.rounds != null) chiffres.push({ valeur: String(a.mesures.rounds), libelle: "rounds", detail: texteEvol(evol(a.mesures.rounds, b?.mesures.rounds)) });
  else if (a.mesures.minutes_reelles != null) chiffres.push({ valeur: String(a.mesures.minutes_reelles), libelle: "minutes", detail: texteEvol(evol(a.mesures.minutes_reelles, b?.mesures.minutes_reelles)) });
  if (maitrisees) chiffres.push({ valeur: String(maitrisees), libelle: maitrisees > 1 ? "techniques maîtrisées" : "technique maîtrisée", detail: "d'après ton avis" });
  const r = a.ressenti, ressenti = [];
  if (r.difficulte != null) ressenti.push(`Difficulté moyenne : ${virgule(r.difficulte)}/10`);
  if (r.club != null) ressenti.push(`Intensité du club : ${virgule(r.club)}/10`);
  if (r.fatigue != null) ressenti.push(`Fatigue avant séance : ${virgule(r.fatigue)}/10`);
  if (r.douleurs) ressenti.push(`Douleur signalée ${r.douleurs} fois`);
  return {
    titre: `Bilan de ${nomMois(debut)}`,
    sousTitre: [`Semaine ${semaine} du programme`, cycle > 1 ? `cycle ${cycle}` : null, objectif ? `objectif : ${objectif}` : null].filter(Boolean).join(" · "),
    chiffres: chiffres.slice(0, 4),
    ressenti,
    points: points.slice(0, 3),
    travaille: [...new Set(travaille)].slice(0, 6),
    programme: { semaine, total: totalSemaines },
    vide: !a.mesures.seances && !a.mesures.club,
  };
}

/** Nom du fichier image : bilan-boxe-2026-12.png */
export const nomFichierImage = (debut) => `bilan-boxe-${debut.slice(0, 7)}.png`;
