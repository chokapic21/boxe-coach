// Leçon avant un coup nouveau (5.17, idée de Shadow Boxing) : la première fois qu'un exercice de la séance
// travaille une technique qui arrive cette semaine dans le programme, l'animation et la vidéo passent avant les rounds.
// Une leçon vue (ou passée) ne revient plus. Une technique déjà évaluée dans sa fiche (« Où tu en es ») est connue.

/** Première semaine du programme où la technique apparaît (null si jamais). */
export function premiereSemaine(semaines, id) {
  const s = semaines.filter((x) => x.techniques_ids.includes(id) || x.combinaisons_ids.includes(id)).map((x) => x.numero);
  return s.length ? Math.min(...s) : null;
}

/**
 * Techniques d'un exercice qui méritent une leçon maintenant, dans l'ordre de l'exercice.
 * @param {{semaines:Array, semaine:number, ids:string[], vues?:string[], maitrise?:object}} o
 */
export function leconsAFaire({ semaines, semaine, ids = [], vues = [], maitrise = {} }) {
  const connue = (id) => { const m = maitrise[`m-${id}`]; return !!(m && !m.supprime && m.niveau); };
  return [...new Set(ids)].filter((id) => premiereSemaine(semaines, id) === semaine && !vues.includes(id) && !connue(id));
}

/** Liste des leçons vues après en avoir vu une (sans doublon, bornée). */
export function marquerVue(vues = [], id) {
  return vues.includes(id) ? vues : [...vues, id].slice(-200);
}
