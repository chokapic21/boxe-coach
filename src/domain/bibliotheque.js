// Bibliothèque pédagogique : 8 catégories, niveaux, recherche et filtres.
// Ne modifie pas les données des techniques : les anciennes catégories sont rangées dans les nouvelles.

export const CATEGORIES = [
  { id: "coups", lettre: "1", nom: "Coups de poing", court: "Coups", texte: "Jab, direct, crochets, uppercuts, coups au corps." },
  { id: "combinaisons", lettre: "1-2", nom: "Combinaisons", court: "Combos", texte: "Enchaîner les coups, avec défense et déplacement." },
  { id: "defense", lettre: "D", nom: "Défense et esquives", court: "Défense", texte: "Bloquer, parer, reculer, esquiver." },
  { id: "deplacements", lettre: "↔", nom: "Déplacements", court: "Pieds", texte: "La garde, les pas et les pivots." },
  { id: "shadow", lettre: "S", nom: "Shadow boxing", court: "Shadow", texte: "Boxer dans le vide avec un vrai thème." },
  { id: "sac", lettre: "Sac", nom: "Travail au sac", court: "Sac", texte: "Au club, ou chez toi si tu as un sac.", club: true },
  { id: "physique", lettre: "+", nom: "Préparation physique", court: "Physique", texte: "Corde, gainage, cardio, mobilité." },
  { id: "tactique", lettre: "T", nom: "Tactique et stratégie", court: "Tactique", texte: "Distance, angles, contre-attaques." },
];
const IDS = new Set(CATEGORIES.map((c) => c.id));

/** Les anciennes catégories gardent leur nom, sauf « garde » qui rejoint les déplacements. */
const ANCIENNES = { garde: "deplacements" };

export const NIVEAUX = { 1: "Débutant", 2: "Intermédiaire", 3: "Avancé" };

export function categorieDe(t) {
  const c = t.categorie_biblio ?? ANCIENNES[t.categorie] ?? t.categorie;
  return IDS.has(c) ? c : "coups";
}

export const normaliser = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Mots que l'on peut taper pour trouver une technique (anglais courant, mots familiers).
const SYNONYMES = {
  jab: "jab 1 main avant", direct: "direct cross 2 droite main arriere", "crochet-avant": "hook crochet 3",
  "crochet-arriere": "hook crochet 4", "uppercut-avant": "uppercut upper 5", "uppercut-arriere": "uppercut upper 6",
  "coups-au-corps": "corps body foie plexus", "blocage-couvert": "block garde couverture bloquer",
  parade: "parry parer", retrait: "reculer pull back", "esquive-laterale": "slip esquiver",
  "esquive-rotative": "roll rouler bob weave", pivot: "pivoter angle", "pas-avant-arriere": "footwork pas jeu de jambes",
  "pas-lateraux": "footwork pas cote jeu de jambes", "garde-de-base": "garde posture stance fausse garde gaucher",
};

/** Texte où l'on cherche, du plus important au moins important. */
function champs(t) {
  return {
    nom: normaliser(`${t.nom} ${t.numero ?? ""} ${(t.sequence ?? []).join(" ")}`),
    autres: normaliser([SYNONYMES[t.id] ?? "", t.resume, ...(t.points_cles ?? []), ...(t.execution ?? []),
      ...(t.erreurs_frequentes ?? []).flatMap((e) => [e.erreur, e.correction])].join(" ")),
  };
}

/**
 * Filtre et trie les fiches.
 * @param {object[]} fiches techniques (textes déjà adaptés à la garde)
 * @param {{q?:string, categorie?:string|null, niveau?:number|null, ids?:string[]|null, avec?:Set<string>|null}} f
 *   ids : ne garder que ces fiches (par exemple celles de la semaine du programme) ;
 *   avec : idem, pour un second critère (par exemple les fiches qui ont une vidéo).
 */
export function filtrer(fiches, { q = "", categorie = null, niveau = null, ids = null, avec = null } = {}) {
  // « 1-2 », « 1 2 » ou « 12 » : on garde les chiffres collés pour trouver les combinaisons.
  const mots = normaliser(q).replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1-").split(/[^a-z0-9-]+/).filter(Boolean);
  const garder = ids ? new Set(ids) : null;
  const out = [];
  for (const [i, t] of fiches.entries()) {
    if (categorie && categorieDe(t) !== categorie) continue;
    if (niveau && t.niveau !== niveau) continue;
    if (garder && !garder.has(t.id)) continue;
    if (avec && !avec.has(t.id)) continue;
    let score = 0;
    if (mots.length) {
      const c = champs(t);
      const nomSeq = c.nom.replace(/\s+/g, "-");
      let tous = true;
      for (const m of mots) {
        if (c.nom.includes(m) || nomSeq.includes(m)) score += 10;
        else if (c.autres.includes(m)) score += 1;
        else { tous = false; break; }
      }
      if (!tous) continue;
    }
    out.push({ t, score, i });
  }
  return out.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.t);
}

/** Nombre de fiches par catégorie (les 8, même vides). */
export function compterParCategorie(fiches) {
  const n = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
  for (const t of fiches) n[categorieDe(t)]++;
  return n;
}

/** Fiches au programme d'une semaine (techniques et combinaisons). */
export function idsDeLaSemaine(semaines, numero) {
  const s = semaines.find((x) => x.numero === numero);
  return s ? [...new Set([...(s.techniques_ids ?? []), ...(s.combinaisons_ids ?? [])])] : [];
}
