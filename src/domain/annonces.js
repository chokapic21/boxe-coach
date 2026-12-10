// Coach vocal : choisit les combinaisons à annoncer pendant les rounds de shadow
// et les met en mots. Tout est pur (hasard injecté) pour être testé.
//
// Une annonce = une liste de jetons :
//   "1".."6" coups (numérotation classique), "1c".."6c" au corps,
//   "esquive", "rotation", "pivot", "parade", "retrait", "blocage", "avance", "recule", "lateral",
//   "~texte" texte libre (combo noté au club que l'app ne sait pas découper).

export const RYTHMES = {
  lent: { nom: "Lent", pause: [6, 9] },
  moyen: { nom: "Moyen", pause: [3.5, 5.5] },
  rapide: { nom: "Rapide", pause: [2, 3.2] },
};

/** Jetons annoncés pour chaque technique de la bibliothèque (plusieurs appels possibles). */
const APPELS_TECHNIQUE = {
  jab: [["1"]], direct: [["2"]], "crochet-avant": [["3"]], "crochet-arriere": [["4"]],
  "uppercut-avant": [["5"]], "uppercut-arriere": [["6"]], "coups-au-corps": [["1c"], ["2c"], ["3c"]],
  "pas-avant-arriere": [["avance"], ["recule"]], "pas-lateraux": [["lateral"]], pivot: [["pivot"]],
  "blocage-couvert": [["blocage"]], parade: [["parade"]], retrait: [["retrait"]],
  "esquive-laterale": [["esquive"]], "esquive-rotative": [["rotation"]],
};

const JETON_SEQUENCE = { "1 corps": "1c", esquive: "esquive", pivot: "pivot" };

/** Appels possibles pour une technique (combinaisons : leur séquence). */
export function appelsDeTechnique(t) {
  if (t.sequence) return [t.sequence.map((s) => JETON_SEQUENCE[s] ?? s)];
  return APPELS_TECHNIQUE[t.id] ?? [];
}

export const cle = (jetons) => jetons.join("-");

/**
 * Réserve d'appels : techniques vues jusqu'à la semaine en cours (celles de la semaine
 * et celles mises en avant comptent triple), plus les combos notés au club.
 * @returns {Array<{jetons:string[], poids:number, source:"programme"|"club"}>}
 */
export function reserveAppels({ techniques, semaines, semaine, combosClub = [], focus = [] }) {
  const parId = Object.fromEntries(techniques.map((t) => [t.id, t]));
  const vues = new Set(), deLaSemaine = new Set(focus);
  for (const s of semaines) {
    if (s.numero > semaine) continue;
    for (const id of [...s.techniques_ids, ...s.combinaisons_ids]) {
      vues.add(id);
      if (s.numero === semaine && !focus.length) deLaSemaine.add(id);
    }
  }
  for (const id of focus) vues.add(id);
  const out = new Map();
  const ajouter = (jetons, poids, source) => {
    if (!jetons.length) return;
    const k = cle(jetons);
    const ex = out.get(k);
    if (!ex || ex.poids < poids) out.set(k, { jetons, poids, source: ex?.source === "club" ? "club" : source });
  };
  for (const id of vues) {
    const t = parId[id];
    if (!t) continue;
    for (const j of appelsDeTechnique(t)) ajouter(j, deLaSemaine.has(id) ? 3 : 1, "programme");
  }
  for (const j of combosClub) ajouter(j, 3, "club");
  return [...out.values()];
}

/** Tirage pondéré, sans répéter l'appel précédent quand c'est possible. */
export function tirer(reserve, rng = Math.random, precedent = null) {
  const choix = reserve.length > 1 ? reserve.filter((a) => cle(a.jetons) !== precedent) : reserve;
  if (!choix.length) return null;
  const total = choix.reduce((s, a) => s + a.poids, 0);
  let x = rng() * total;
  for (const a of choix) { x -= a.poids; if (x < 0) return a; }
  return choix.at(-1);
}

/** Pause (s) après une annonce : temps d'exécution + pause du rythme. */
export function delaiApres(jetons, rythme = "moyen", rng = Math.random) {
  const [a, b] = (RYTHMES[rythme] ?? RYTHMES.moyen).pause;
  return jetons.length * 0.5 + a + rng() * (b - a);
}

const NOMBRES = ["", "un", "deux", "trois", "quatre", "cinq", "six"];
const DEFENSES = { esquive: "esquive", rotation: "rouler", pivot: "pivot", parade: "parade", retrait: "retrait", blocage: "bloque", avance: "avance", recule: "recule", lateral: "pas de côté" };

/**
 * Texte prononcé. mode "noms" (jab, direct, crochet…) ou "numeros" (un, deux…).
 * cotes=true : précise le bras selon la garde (en fausse garde, le jab part du bras droit).
 */
export function enMots(jetons, { mode = "noms", cotes = false, variables = { av_m: "gauche", ar_m: "droit" } } = {}) {
  const bras = (avant) => ` du ${avant ? variables.av_m : variables.ar_m}`;
  return jetons.map((j) => {
    if (j.startsWith("~")) return j.slice(1);
    if (DEFENSES[j]) return DEFENSES[j];
    const n = Number(j[0]), corps = j.endsWith("c") ? " au corps" : "";
    if (!(n >= 1 && n <= 6)) return j;
    if (mode === "numeros") return NOMBRES[n] + corps;
    const avant = n % 2 === 1;
    const base = { 1: "jab", 2: "direct", 3: "crochet", 4: "crochet", 5: "uppercut", 6: "uppercut" }[n];
    if (n === 1 || n === 2) return base + (cotes && n === 2 ? bras(false) : "") + corps;
    return base + (cotes ? bras(avant) : avant ? "" : " arrière") + corps;
  }).join(", ");
}

/** Affichage court à l'écran : « 1 · 2 · 3 », « 1 corps · 1 », « 1 · 2 · esquive · 2 ». */
export function enChiffres(jetons) {
  return jetons.map((j) => (j.startsWith("~") ? j.slice(1) : DEFENSES[j] ?? j.replace(/^([1-6])c$/, "$1 corps"))).join(" · ");
}

/**
 * Planificateur d'annonces pendant les rounds (pur : on lui donne l'état du chrono).
 * tick() renvoie l'annonce à faire maintenant, ou null.
 */
export class Annonceur {
  constructor({ reserve, rythme = "moyen", rng = Math.random }) {
    this.reserve = reserve; this.rythme = rythme; this.rng = rng;
    this.prochaine = null; this.precedent = null; this.round = null;
  }
  tick(etat, ecouleS) {
    if (etat.phase !== "round" || !this.reserve.length) { this.prochaine = null; this.round = null; return null; }
    if (this.round !== etat.round || this.prochaine === null) {
      this.round = etat.round;
      this.prochaine = ecouleS + 1.5; // on laisse la cloche sonner
    }
    if (ecouleS < this.prochaine || etat.restant < 1.5) return null;
    const a = tirer(this.reserve, this.rng, this.precedent);
    this.precedent = cle(a.jetons);
    this.prochaine = ecouleS + delaiApres(a.jetons, this.rythme, this.rng);
    return a;
  }
}
