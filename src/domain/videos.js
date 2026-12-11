// Vidéos de démonstration : aucune n'est copiée dans l'app. On intègre le lecteur YouTube
// officiel (domaine « nocookie ») seulement quand on touche la vignette, ou on ouvre la source.

const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
export const LANGUES = { fr: "en français", en: "en anglais" };

/** Vidéos liées à une fiche, des plus simples aux plus poussées. */
export function videosDe(catalogue, techniqueId) {
  return (catalogue?.videos ?? [])
    .filter((v) => v.techniques?.includes(techniqueId) && ID_YOUTUBE.test(v.youtube))
    .sort((a, b) => (a.niveau ?? 1) - (b.niveau ?? 1));
}

/** Ids des fiches qui ont au moins une vidéo. */
export function fichesAvecVideo(catalogue) {
  return new Set((catalogue?.videos ?? []).filter((v) => ID_YOUTUBE.test(v.youtube)).flatMap((v) => v.techniques ?? []));
}

export const urlYoutube = (v) => `https://www.youtube.com/watch?v=${v.youtube}`;
export const urlVignette = (v) => `https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg`;
/** Lecteur intégré : lecture dans la page sur iPhone (playsinline), pas de suggestions d'autres chaînes. */
export const urlIntegration = (v) => `https://www.youtube-nocookie.com/embed/${v.youtube}?autoplay=1&playsinline=1&rel=0`;

/** Message pour la garde : quasi toutes les vidéos sont tournées en garde orthodoxe. */
export function noteGarde(v, garde) {
  if (garde !== "fausse-garde" || v.garde_montree !== "orthodoxe") return null;
  return "Filmé en garde orthodoxe : en fausse garde, inverse les côtés (main droite devant).";
}

/**
 * Contrôle du catalogue : renvoie la liste des problèmes (vide si tout va bien).
 * @param {object} catalogue  @param {Set<string>} idsTechniques
 */
export function problemesCatalogue(catalogue, idsTechniques) {
  const pb = [];
  const vus = new Set(), yt = new Set();
  for (const v of catalogue.videos ?? []) {
    const nom = v.id ?? "(sans id)";
    if (!v.id || vus.has(v.id)) pb.push(`${nom} : id manquant ou en double`);
    vus.add(v.id);
    if (!ID_YOUTUBE.test(v.youtube ?? "")) pb.push(`${nom} : identifiant YouTube invalide`);
    if (yt.has(v.youtube)) pb.push(`${nom} : même vidéo YouTube qu'une autre entrée`);
    yt.add(v.youtube);
    if (!catalogue.coachs?.[v.coach]) pb.push(`${nom} : coach inconnu (${v.coach})`);
    if (!v.techniques?.length) pb.push(`${nom} : liée à aucune fiche`);
    for (const t of v.techniques ?? []) if (!idsTechniques.has(t)) pb.push(`${nom} : fiche inconnue (${t})`);
    if (!LANGUES[v.langue]) pb.push(`${nom} : langue inconnue`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.verification?.date ?? "") || !catalogue.methodes?.[v.verification?.methode]) pb.push(`${nom} : vérification non datée ou méthode inconnue`);
    if (!v.titre || !v.chaine || !v.resume) pb.push(`${nom} : titre, chaîne ou résumé manquant`);
  }
  for (const [id, c] of Object.entries(catalogue.coachs ?? {})) {
    if (!/^https:\/\//.test(c.preuve ?? "")) pb.push(`coach ${id} : pas de source qui prouve son parcours`);
  }
  return pb;
}
