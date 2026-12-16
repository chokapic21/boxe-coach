// Médaillons de progression : 7 familles, 5 raretés chacune (commun, rare, épique, légendaire, mythique).
// Tout est calculé à partir des données déjà enregistrées (séances, carnet du club, exercices des pros,
// avis de maîtrise) : rien de nouveau à saisir, et un médaillon gagné ne se perd pas (les séries
// comptent la meilleure série, pas la série en cours).
import { ajouterJours, dateISO, lireDate, lundiDe } from "./jours.js";
import { seancesTerminees } from "./coach.js";

export const PALIERS = ["commun", "rare", "epique", "legendaire", "mythique"];
export const NOMS_PALIERS = { commun: "Commun", rare: "Rare", epique: "Épique", legendaire: "Légendaire", mythique: "Mythique" };

const actifs = (objs) => Object.values(objs ?? {}).filter((o) => o && !o.supprime && o.date);
const parDate = (xs) => [...xs].sort((a, b) => String(a.date).localeCompare(String(b.date)));
const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
const duree = (min) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
};

/**
 * Familles de médaillons. Chaque famille donne une suite d'« étapes » datées ({date, valeur}),
 * valeur croissante ; un palier est gagné à la première étape qui atteint son seuil.
 */
export const FAMILLES = [
  { id: "seances", icone: "gant", nom: "Séances", seuils: [1, 5, 15, 40, 100], titres: ["Premier round", "Lancé", "Habitué", "Acharné", "Machine de guerre"],
    unite: (n) => pluriel(n, "séance"), explication: "Séances perso terminées dans l'app." },
  { id: "temps", icone: "chrono", nom: "Heures d'entraînement", seuils: [60, 300, 900, 1800, 3600], titres: ["Première heure", "Cinq heures de sueur", "Quinze heures", "Trente heures", "Soixante heures"],
    unite: duree, explication: "Temps passé dans tes séances perso." },
  { id: "regularite", icone: "flamme", nom: "Régularité", seuils: [2, 4, 8, 12, 26], titres: ["Deux semaines d'affilée", "Un mois sans lâcher", "Deux mois sans lâcher", "Trois mois sans lâcher", "Six mois sans lâcher"],
    unite: (n) => pluriel(n, "semaine"), explication: "Semaines d'affilée avec au moins un entraînement (séance, club ou exercice de pro)." },
  { id: "club", icone: "club", nom: "Club", seuils: [1, 5, 15, 40, 80], titres: ["Premier cours noté", "Visage connu", "Fidèle du club", "Pilier du club", "Âme du club"],
    unite: (n) => pluriel(n, "cours", "cours"), explication: "Cours de club notés dans le carnet." },
  { id: "technique", icone: "techniques", nom: "Technique", seuils: [1, 3, 6, 12, 20], titres: ["Premier coup maîtrisé", "Les bases", "Boîte à outils", "Technicien", "Styliste"],
    unite: (n) => pluriel(n, "technique"), explication: "Techniques que tu as marquées « Maîtrisé » dans leur fiche." },
  { id: "pros", icone: "etoile", nom: "Exercices des pros", seuils: [1, 5, 15, 30, 60], titres: ["Dans les pas des pros", "Apprenti", "Élève des champions", "École des champions", "Héritier"],
    unite: (n) => pluriel(n, "exercice"), explication: "Exercices des boxeurs pros faits et notés." },
  { id: "programme", icone: "programme", nom: "Programme", seuils: [2, 4, 8, 12, 16], titres: ["En route", "Mi-parcours", "Programme bouclé", "Cycle 2 lancé", "Deuxième cycle bouclé"],
    unite: (n) => `semaine ${((n - 1) % 8) + 1}${n > 8 ? ` du cycle ${Math.ceil(n / 8)}` : ""}`, explication: "Avancée dans le programme de 8 semaines, d'après tes séances terminées." },
];

/** Étapes datées par famille, à partir des données de l'utilisateur. */
export function etapes({ logs = {}, carnet = {}, pratiques = {}, maitrise = {} } = {}) {
  const faites = seancesTerminees(logs).filter((l) => l.date);
  const cours = parDate(actifs(carnet).filter((e) => !e.absent));
  const pros = parDate(actifs(pratiques));
  const compter = (xs) => xs.map((x, i) => ({ date: x.date, valeur: i + 1 }));

  let minutes = 0;
  const temps = faites.map((l) => ({ date: l.date, valeur: (minutes += Math.max(0, Number(l.duree_min) || 0)) }));

  // Meilleure série de semaines actives d'affilée, semaine par semaine.
  const semaines = [...new Set([...faites, ...cours, ...pros].map((o) => dateISO(lundiDe(lireDate(o.date)))))].sort();
  const regularite = [];
  let serie = 0, record = 0, precedente = null;
  for (const s of semaines) {
    serie = precedente && dateISO(ajouterJours(lireDate(precedente), 7)) === s ? serie + 1 : 1;
    precedente = s;
    if (serie > record) { record = serie; regularite.push({ date: s, valeur: record }); }
  }

  const maitrisees = parDate(actifs(maitrise).filter((m) => m.niveau === 3));

  // Rang dans le programme : semaine 1 du cycle 1 = 1, semaine 8 du cycle 2 = 16.
  let rang = 0;
  const programme = [];
  for (const l of faites) {
    const r = ((Number(l.cycle) || 1) - 1) * 8 + (Number(l.semaine) || 0);
    if (r > rang) { rang = r; programme.push({ date: l.date, valeur: r }); }
  }

  return { seances: compter(faites), temps, regularite, club: compter(cours), technique: compter(maitrisees), pros: compter(pros), programme };
}

/**
 * État de chaque famille : valeur atteinte, paliers (gagné, date), palier atteint (0 à 3) et prochain objectif.
 * @returns {{id, nom, icone, explication, valeur, niveau, palier: string|null,
 *   paliers: {id:string, palier:string, nom:string, seuil:number, obtenu:boolean, date:string|null}[],
 *   prochain: {palier:string, nom:string, seuil:number, texte:string}|null}[]}
 */
export function medailles(donnees = {}) {
  const parFamille = etapes(donnees);
  return FAMILLES.map((f) => {
    const ets = parFamille[f.id] ?? [];
    const valeur = ets.length ? ets.at(-1).valeur : 0;
    const paliers = f.seuils.map((seuil, i) => {
      const atteinte = ets.find((e) => e.valeur >= seuil);
      return { id: `${f.id}-${PALIERS[i]}`, palier: PALIERS[i], nom: f.titres[i], seuil, obtenu: Boolean(atteinte), date: atteinte?.date ?? null };
    });
    const niveau = paliers.filter((p) => p.obtenu).length;
    const suivant = paliers[niveau];
    const prochain = suivant ? { palier: suivant.palier, nom: suivant.nom, seuil: suivant.seuil, texte: texteProchain(f, valeur, suivant.seuil) } : null;
    return { id: f.id, nom: f.nom, icone: f.icone, explication: f.explication, valeur, niveau, palier: niveau ? PALIERS[niveau - 1] : null, paliers, prochain };
  });
}

function texteProchain(f, valeur, seuil) {
  if (f.id === "programme") return `Termine une séance de la ${f.unite(seuil)}`;
  if (f.id === "regularite") return valeur ? `Tiens ${f.unite(seuil)} d'affilée (record : ${valeur})` : `Entraîne-toi ${f.unite(seuil)} d'affilée`;
  return `Encore ${f.unite(seuil - valeur)}`;
}

/** Identifiants des médaillons gagnés (ex. « seances-bronze »). */
export function idsObtenus(familles) {
  return familles.flatMap((f) => f.paliers.filter((p) => p.obtenu).map((p) => p.id));
}

/** Total gagné / total possible. */
export function compte(familles) {
  return { obtenus: idsObtenus(familles).length, total: familles.reduce((n, f) => n + f.paliers.length, 0) };
}

/**
 * Médaillons gagnés depuis la dernière fois (pour les annoncer une seule fois).
 * vues = null (première fois après la mise à jour) : rien n'est annoncé, tout est marqué vu.
 */
export function nouveaux(familles, vues) {
  if (!Array.isArray(vues)) return [];
  const deja = new Set(vues);
  return familles.flatMap((f) => f.paliers.filter((p) => p.obtenu && !deja.has(p.id)).map((p) => ({ ...p, famille: f.nom })));
}
