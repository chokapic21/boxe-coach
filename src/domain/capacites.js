// Fiche de boxeur : 8 capacités notées sur 100, calculées à partir de ce que l'utilisateur remplit déjà
// (avis de maîtrise dans les fiches, séances faites, tests chiffrés, carnet du club).
// Chaque note peut être calculée « à une date » (pour comparer avec il y a 30 jours).
import { ajouterJours, dateISO, lireDate } from "./jours.js";

export const CAPACITES = [
  { id: "attaque", nom: "Attaque", conseil: "Travaille tes coups (fiches Coups) et marque où tu en es dans chaque fiche.",
    explication: "Tes coups : ce que tu as marqué « En cours » ou « Maîtrisé » dans les fiches, et le temps passé en technique." },
  { id: "defense", nom: "Défense", conseil: "Revois blocage, parade et esquives, et note le travail défense au club.",
    explication: "Tes défenses (blocage, parade, retrait, esquives) et le travail défense noté au club." },
  { id: "enchainements", nom: "Enchaînements", conseil: "Passe du temps sur les combinaisons et note les combos appris au club.",
    explication: "Tes combinaisons, les combos appris au club et le temps passé à les répéter." },
  { id: "jambes", nom: "Jeu de jambes", conseil: "Fais du shadow et de la corde, et revois les fiches de déplacement.",
    explication: "Garde, pas, pivot (fiches), shadow et corde." },
  { id: "cardio", nom: "Cardio", conseil: "Fais le test du mois (corde ou burpees) et garde tes séances de cardio.",
    explication: "Test corde ou burpees, minutes de cardio et de circuit, cardio au club." },
  { id: "force", nom: "Force", conseil: "Fais les tests pompes et gainage, et ne saute pas le renforcement.",
    explication: "Tests pompes et gainage, minutes de renforcement." },
  { id: "ring", nom: "Ring", conseil: "Note dans le carnet du club tes pattes d'ours, ton sac et ton sparring.",
    explication: "Pattes d'ours, sac et sparring notés au club." },
  { id: "regularite", nom: "Régularité", conseil: "Vise tes séances prévues et tes cours de club chaque semaine.",
    explication: "Tes entraînements des 4 dernières semaines par rapport à ton planning (club + 3 séances perso)." },
];

const POIDS_MAITRISE = { 0: 0, 1: 10, 2: 50, 3: 100 };
const borne = (x) => Math.max(0, Math.min(100, x));
/** Volume → note qui monte vite au début puis plafonne (k = volume pour atteindre ~63). */
const sature = (x, k) => (x > 0 ? 100 * (1 - Math.exp(-x / k)) : 0);
const actifs = (objs, fin) => Object.values(objs ?? {}).filter((o) => o && !o.supprime && o.date && o.date <= fin);

/** Niveau de maîtrise d'une technique à une date (d'après son historique). */
function niveauA(m, fin) {
  if (!m || m.supprime) return 0;
  const h = (m.historique ?? []).filter((x) => x.date <= fin);
  if (h.length) return h.at(-1).niveau ?? 0;
  return m.date && m.date <= fin ? m.niveau ?? 0 : 0;
}

/** Dernière valeur chiffrée d'un test à une date. */
function dernierTest(logs, mesures, id, fin) {
  let v = null, d = "";
  const prendre = (date, x) => { if (typeof x === "number" && Number.isFinite(x) && date >= d) { v = x; d = date; } };
  for (const l of actifs(logs, fin)) if (l.termine) for (const b of l.blocs ?? []) prendre(l.date, b.resultats?.[id]);
  for (const m of actifs(mesures, fin)) if (m.type === "test") prendre(m.date, m.resultats?.[id]);
  return v;
}

/** Moyenne de deux parts : si la première est inconnue (null), seule la seconde compte. */
const melange = (a, pa, b) => (a == null ? b : a * pa + b * (1 - pa));

/**
 * Notes des 8 capacités à une date.
 * @param {{techniques?: {id:string, categorie:string}[], profil?: object}} donnees
 * @returns {{id:string, nom:string, valeur:number}[]}
 */
export function capacitesA({ logs = {}, carnet = {}, mesures = {}, maitrise = {}, techniques = [], profil = {} } = {}, date = new Date()) {
  const fin = typeof date === "string" ? date : dateISO(date);
  const faites = actifs(logs, fin).filter((l) => l.termine);
  const cours = actifs(carnet, fin).filter((e) => !e.absent);

  const parCat = {};
  for (const t of techniques) (parCat[t.categorie] ??= []).push(t.id);
  const tech = (...cats) => {
    const ids = cats.flatMap((c) => parCat[c] ?? []);
    if (!ids.length) return 0;
    return ids.reduce((s, id) => s + (POIDS_MAITRISE[niveauA(maitrise[`m-${id}`], fin)] ?? 0), 0) / ids.length;
  };

  const minutes = {};
  for (const l of faites) for (const b of l.blocs ?? []) {
    if (!(b.fait || b.note != null)) continue;
    const t = b.type ?? b.def?.type ?? "autre";
    minutes[t] = (minutes[t] ?? 0) + (Number(b.def?.duree_min) || 0);
  }
  const m = (...types) => types.reduce((s, t) => s + (minutes[t] ?? 0), 0);
  const club = (travail) => cours.filter((e) => (e.travaux ?? []).includes(travail)).length;
  const combosClub = new Set(cours.flatMap((e) => (e.combos ?? []).map((c) => (c.jetons ?? []).join("-") || c.texte || ""))).size;

  // Tests : repères simples pour un boxeur amateur (100 = très bon niveau amateur).
  const t = (id) => dernierTest(logs, mesures, id, fin);
  const corde = t("test-corde"), burpees = t("test-burpees"), pompes = t("test-pompes"), gainage = t("test-gainage");
  const testsCardio = [corde == null ? null : borne(100 - corde * 5), burpees == null ? null : borne((burpees / 50) * 100)].filter((x) => x != null);
  const testsForce = [pompes == null ? null : borne((pompes / 40) * 100), gainage == null ? null : borne((gainage / 180) * 100)].filter((x) => x != null);
  const moy = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  // Régularité : 4 dernières semaines, attendu = (jours de club + 3 séances perso) par semaine.
  const debut = dateISO(ajouterJours(lireDate(fin), -27));
  const recents = faites.filter((l) => l.date >= debut).length + cours.filter((e) => e.date >= debut).length;
  const attendu = 4 * ((profil.jours_club?.length ?? 0) + 3);

  const v = {
    attaque: 0.8 * tech("coups") + 0.2 * sature(m("technique"), 300),
    defense: 0.8 * tech("defense") + 0.2 * sature(club("defense"), 8),
    enchainements: 0.7 * tech("combinaisons") + 0.15 * sature(combosClub, 6) + 0.15 * sature(m("combinaisons"), 300),
    jambes: 0.7 * tech("deplacements", "garde") + 0.3 * sature(m("shadow") + club("corde") * 10, 300),
    cardio: melange(moy(testsCardio), 0.5, sature(m("cardio", "circuit") + club("cardio") * 20, 400)),
    force: melange(moy(testsForce), 0.5, sature(m("physique") + club("renfo") * 15, 400)),
    ring: sature(club("pattes") + club("sac") + 2 * club("sparring"), 15),
    regularite: borne((recents / attendu) * 100),
  };
  return CAPACITES.map((c) => ({ id: c.id, nom: c.nom, valeur: Math.round(borne(v[c.id])) }));
}

/**
 * Fiche complète : notes d'aujourd'hui, d'il y a 30 jours, note globale et point faible.
 * @returns {{axes:{id,nom,valeur,avant,explication}[], globale:number, avant:number, pointFaible:{id,nom,conseil}|null, vide:boolean}}
 */
export function ficheBoxeur(donnees = {}, aujourdhui = new Date()) {
  const auj = capacitesA(donnees, aujourdhui);
  const avant = capacitesA(donnees, ajouterJours(aujourdhui, -30));
  const axes = auj.map((a, i) => ({ ...a, avant: avant[i].valeur, explication: CAPACITES[i].explication }));
  const moyenne = (xs) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
  const vide = axes.every((a) => a.valeur === 0);
  const faible = vide ? null : axes.reduce((min, a) => (a.valeur < min.valeur ? a : min), axes[0]);
  return {
    axes, globale: moyenne(axes.map((a) => a.valeur)), avant: moyenne(axes.map((a) => a.avant)), vide,
    pointFaible: faible ? { id: faible.id, nom: faible.nom, conseil: CAPACITES.find((c) => c.id === faible.id).conseil } : null,
  };
}

/** Coordonnées d'un octogone (ou de tout polygone régulier) : axe 0 en haut, sens horaire. */
export function pointRadar(i, n, rayon, cx = 0, cy = 0) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [cx + rayon * Math.cos(a), cy + rayon * Math.sin(a)];
}
