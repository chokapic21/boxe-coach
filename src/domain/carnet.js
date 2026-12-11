// Carnet du club : ce qui s'est passé au cours, et comment ça influence la suite.
import { ajouterJours, dateISO, lireDate } from "./jours.js";

export const TRAVAUX = [
  { id: "technique", nom: "Technique" }, { id: "pattes", nom: "Pattes d'ours" }, { id: "sac", nom: "Sac" },
  { id: "sparring", nom: "Sparring" }, { id: "cardio", nom: "Cardio" }, { id: "renfo", nom: "Renforcement" },
  { id: "corde", nom: "Corde" }, { id: "defense", nom: "Défense" },
];

export const SEUIL_DUR = 8;

const sansAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const MOTS = {
  jab: "1", direct: "2", cross: "2", crochet: "3", hook: "3", uppercut: "5", upper: "5",
  esquive: "esquive", slip: "esquive", rouler: "rotation", roule: "rotation", rotation: "rotation", roll: "rotation",
  pivot: "pivot", parade: "parade", pare: "parade", retrait: "retrait", recule: "recule", reculer: "recule",
  avance: "avance", avancer: "avance", bloque: "blocage", blocage: "blocage", bloquer: "blocage",
};
const IGNORES = new Set(["et", "puis", "au", "a", "la", "le", "les", "du", "de", "tete", "avant", "un", "une", "en", "droit", "droite", "gauche"]);

/**
 * Découpe un combo noté librement : « 1-2-3 », « jab jab direct », « 1 corps, 1 », « 1-2 esquive 2 »,
 * « crochet arrière » → 4. Les mots inconnus restent en texte libre (« ~... »), prononcés tels quels.
 */
export function lireCombo(texte) {
  const origines = String(texte ?? "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(/\s+/).filter(Boolean);
  const mots = origines.map(sansAccents);
  const out = [];
  let libre = [];
  const finirLibre = () => {
    while (libre.length && IGNORES.has(sansAccents(libre.at(-1)))) libre.pop();
    if (libre.length) out.push("~" + libre.join(" ").toLowerCase());
    libre = [];
  };
  for (let i = 0; i < mots.length; i++) {
    let m = mots[i];
    const chiffreCorps = m.match(/^([1-6])c(orps)?$/);
    if (chiffreCorps) { finirLibre(); out.push(chiffreCorps[1] + "c"); continue; }
    if (/^[1-6]+$/.test(m)) { finirLibre(); out.push(...m.split("")); continue; }
    if (m === "corps") {
      const der = out.at(-1);
      if (der && /^[1-6]$/.test(der)) { out[out.length - 1] = der + "c"; continue; }
    }
    if (m === "arriere") {
      const der = out.at(-1);
      if (der === "3" || der === "5") { out[out.length - 1] = String(Number(der) + 1); continue; }
      if (der === "3c" || der === "5c") { out[out.length - 1] = `${Number(der[0]) + 1}c`; continue; }
    }
    if (IGNORES.has(m) && !libre.length) continue;
    if (MOTS[m]) { finirLibre(); out.push(MOTS[m]); continue; }
    libre.push(origines[i]);
  }
  finirLibre();
  return out;
}

/** Combos du club utilisables par le coach vocal (les plus récents d'abord, sans doublon). */
export function combosDuClub(carnet) {
  const vus = new Set(), out = [];
  const entrees = Object.values(carnet ?? {}).filter((e) => !e.supprime).sort((a, b) => b.date.localeCompare(a.date));
  for (const e of entrees) for (const c of e.combos ?? []) {
    const j = c.jetons?.length ? c.jetons : lireCombo(c.texte);
    const k = j.join("-");
    if (j.length && !vus.has(k)) { vus.add(k); out.push(j); }
  }
  return out;
}

export function entreesDuJour(carnet, iso) {
  return Object.values(carnet ?? {}).filter((e) => !e.supprime && e.date === iso);
}

/** Le cours d'hier (ou d'aujourd'hui) était dur → la séance perso du jour s'allège. */
export function raisonAllegement(carnet, aujourdhui = new Date()) {
  const hier = dateISO(ajouterJours(aujourdhui, -1)), auj = dateISO(aujourdhui);
  const durs = Object.values(carnet ?? {}).filter((e) => !e.supprime && (e.date === hier || e.date === auj) && e.intensite >= SEUIL_DUR);
  if (!durs.length) return null;
  const e = durs.sort((a, b) => b.intensite - a.intensite)[0];
  const quand = e.date === auj ? "aujourd'hui" : "hier";
  return { date: e.date, intensite: e.intensite, texte: `Cours de club ${quand} noté ${e.intensite}/10 : ta séance est allégée.` };
}

/**
 * Allègement de la séance du jour : cours de club dur hier ou aujourd'hui, ou semaine refaite
 * parce que les séances étaient trop dures (un round et un tour de circuit en moins, comme prévu par le programme).
 */
/** Nombre de jours sans séance à partir duquel la séance de reprise est allégée. */
export const REPRISE_JOURS = 10;

export function allegementDuJour({ carnet, profil = {}, logs = {}, aujourdhui = new Date() }) {
  const club = raisonAllegement(carnet, aujourdhui);
  if (club) return club;
  // Reprise après une coupure (vacances, maladie) : la première séance est allégée.
  const dates = Object.values(logs ?? {}).filter((l) => l.termine && !l.supprime && l.date).map((l) => l.date).sort();
  const derniere = dates.at(-1);
  if (derniere && derniere < dateISO(aujourdhui)) {
    const jours = Math.round((lireDate(dateISO(aujourdhui)) - lireDate(derniere)) / 86400000);
    if (jours >= REPRISE_JOURS) return { reprise: jours, texte: `Reprise après ${jours} jours sans séance : un round et un tour de circuit en moins pour repartir en douceur.` };
  }
  if (profil.semaine_allegee && profil.semaine_allegee === profil.semaine) {
    return { semaine: profil.semaine, texte: "Semaine refaite après des séances trop dures : un round et un tour de circuit en moins." };
  }
  return null;
}

const reduireFormatX = (f) => f.replace(/^(\d+)(\s*(?:×|x|rounds? de))/i, (t, n, reste) => `${Math.max(1, Number(n) - 1)}${reste}`);
const reduireFormatRounds = (f, n) => f.replace(/^\d+ rounds? de/, `${n} round${n > 1 ? "s" : ""} de`);

/**
 * Version allégée d'une séance : un round / une série / un tour de circuit en moins (jamais sous 1),
 * difficulté visée −1. Les tests et les blocs sans répétitions ne changent pas.
 */
export function alleger(seance, raison) {
  const blocs = seance.blocs.map((b0) => {
    const b = structuredClone(b0);
    if (b.type === "test" || b.type === "retour_calme") return b;
    let change = false;
    if (b.rounds && b.rounds > 1) {
      const r = b.rounds - 1;
      b.duree_min = Math.round(((r * b.duree_round_s + (r - 1) * b.repos_s) / 60) * 10) / 10;
      b.rounds = r; b.format = reduireFormatRounds(b.format, r); change = true;
    } else if (b.type === "circuit" && b.tours > 1) {
      b.duree_min = Math.round(b.duree_min * ((b.tours - 1) / b.tours) * 10) / 10;
      b.tours -= 1; b.format = b.format.replace(/^\d+ tours?/, `${b.tours} tour${b.tours > 1 ? "s" : ""}`); change = true;
    } else if (/^\d+\s*×/.test(b.format)) {
      const n = Number(b.format.match(/^\d+/)[0]);
      if (n > 1) { b.duree_min = Math.round(b.duree_min * ((n - 1) / n) * 10) / 10; b.format = reduireFormatX(b.format); change = true; }
    }
    if (b.difficulte_cible > 2) { b.difficulte_cible -= 1; change = true; }
    if (change) b.allege = true;
    return b;
  });
  const duree = Math.round(blocs.reduce((s, b) => s + b.duree_min, 0));
  return { ...seance, blocs, duree_estimee_min: duree, allegee: raison?.texte ?? true };
}

/** Rappel : un jour de club passé ou aujourd'hui sans note dans le carnet (« pas de club finalement » compte comme traité). */
export function clubANoter(carnet, joursClub, aujourdhui = new Date(), nomJour, depuis = null) {
  for (const d of [aujourdhui, ajouterJours(aujourdhui, -1)]) {
    const iso = dateISO(d);
    // Pas de rappel pour un cours d'avant l'installation de l'app.
    if (depuis && iso < depuis) continue;
    const traite = Object.values(carnet ?? {}).some((e) => e.date === iso && (!e.supprime || e.absent));
    if (joursClub.includes(nomJour(d)) && !traite) return iso;
  }
  return null;
}

export const dateLisible = (iso) => lireDate(iso);
