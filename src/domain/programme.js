// Portage JS de boxe-contenu/source/programme.py : planning de la semaine et
// adaptation au matériel. Les tests vérifient la parité avec la version Python.
import { JOURS } from "./jours.js";

export const LIBELLES_SEANCES = {
  A: "Séance A : technique",
  B: "Séance B : physique et cardio",
  C: "Séance C : footing et mobilité (optionnelle)",
};

/** round() de Python : arrondi au pair le plus proche sur les .5 exacts. */
export function pyRound(x) {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

function* permutations(items, n, prefixe = []) {
  if (prefixe.length === n) { yield prefixe; return; }
  for (const x of items) if (!prefixe.includes(x)) yield* permutations(items, n, [...prefixe, x]);
}

const compTuples = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

/**
 * Place A, B et C autour des jours de club. Retourne { planning: {jour: libellé}, alertes, codes: {jour: "A"|"B"|"C"|"club"|null} }.
 * Règles : jamais un jour de club ; B jamais la veille du club si possible ; A et B pas deux jours de suite si possible.
 */
export function planifier(joursClub, joursDisponibles = JOURS) {
  const club = new Set(joursClub.map((j) => JOURS.indexOf(j)));
  const dispo = new Set((joursDisponibles && joursDisponibles.length ? joursDisponibles : JOURS).map((j) => JOURS.indexOf(j)));
  const libres = [...dispo].filter((i) => !club.has(i)).sort((a, b) => a - b);
  const alertes = [];
  const voisin = (a, b) => [1, 6].includes((((a - b) % 7) + 7) % 7);
  const cout = (a, b, c) => {
    let p = 0;
    if (club.has((b + 1) % 7)) p += 10;
    if (voisin(a, b)) p += 3;
    if (club.has((a + 1) % 7)) p += 1;
    if (c !== undefined && voisin(c, b)) p += 1;
    return p;
  };
  let choix = {};
  if (libres.length < 2) {
    alertes.push("Moins de 2 jours libres hors club : seule la séance A est planifiée.");
    if (libres.length) choix = { [libres[0]]: "A" };
  } else {
    const n = libres.length >= 3 ? 3 : 2;
    if (n === 2) alertes.push("Seulement 2 jours libres : la séance C n'est pas planifiée.");
    let meilleur = null, meilleurCout = Infinity;
    for (const t of permutations(libres, n)) {
      const c = cout(...t);
      if (c < meilleurCout || (c === meilleurCout && compTuples(t, meilleur) < 0)) { meilleur = t; meilleurCout = c; }
    }
    meilleur.forEach((jour, i) => { choix[jour] = "ABC"[i]; });
    if (club.has((meilleur[1] + 1) % 7)) alertes.push("La séance B tombe la veille du club : la faire légère.");
  }
  const planning = {}, codes = {};
  JOURS.forEach((j, i) => {
    if (club.has(i)) { planning[j] = "Club"; codes[j] = "club"; }
    else if (i in choix) { planning[j] = LIBELLES_SEANCES[choix[i]]; codes[j] = choix[i]; }
    else { planning[j] = "Repos"; codes[j] = null; }
  });
  return { planning, alertes, codes };
}

/** Remplace les exercices et tests dont le matériel n'est pas coché (sac → shadow, corde → corde simulée...). */
export function adapterAuMateriel(seance, materiel, exercicesParId, testsParId) {
  const dispo = new Set(materiel);
  const aTout = (req) => (req ?? []).every((m) => dispo.has(m));
  const blocs = [];
  for (const b0 of seance.blocs) {
    const b = { ...b0 };
    const ex = exercicesParId[b.exercice_id];
    if (ex && !aTout(ex.materiel_requis)) {
      b.remplace = b.exercice_id;
      b.exercice_id = ex.alternative_id;
      const note = `Remplace « ${ex.nom} » (matériel non coché).`;
      b.consigne = b.consigne ? `${note} ${b.consigne}` : note;
    }
    if (b.type === "test") {
      const ids = [];
      for (const i of b.test_ids) {
        const t = testsParId[i];
        if (aTout(t.materiel_requis)) ids.push(i);
        else if (t.alternative_id) ids.push(t.alternative_id);
      }
      if (!ids.length) continue;
      b.test_ids = ids;
    }
    blocs.push(b);
  }
  const duree = seance.code !== "C" ? pyRound(blocs.reduce((s, b) => s + b.duree_min, 0)) : seance.duree_estimee_min;
  return { ...seance, blocs, duree_estimee_min: duree };
}

/** Programme complet adapté au profil (matériel), à partir du programme brut. */
export function programmePourProfil(brut, profil) {
  const exercicesParId = Object.fromEntries(brut.exercices.map((e) => [e.id, e]));
  const testsParId = Object.fromEntries(brut.tests.map((t) => [t.id, t]));
  return {
    ...brut,
    profil,
    exercicesParId,
    testsParId,
    semaine_type: planifier(profil.jours_club, profil.jours_disponibles),
    semaines: brut.semaines.map((s) => ({
      ...s,
      seances: s.seances.map((se) => adapterAuMateriel(se, profil.materiel, exercicesParId, testsParId)),
    })),
  };
}
