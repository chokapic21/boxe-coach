// Statistiques avancées : volume par semaine, régularité, tendance de la difficulté, répartition du travail, club.
import { ajouterJours, dateISO, lireDate, lundiDe } from "./jours.js";
import { ecartSeance, seancesTerminees } from "./coach.js";

const moyenne = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const arrondi = (x, n = 1) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);
const actifs = (objs) => Object.values(objs ?? {}).filter((o) => o && !o.supprime && o.date);

/**
 * @returns {{
 *   semaines: {lundi:string, seances:number, club:number, pros:number, minutes:number}[],
 *   serie: number, tendance: {recent:number, avant:number|null, sens:string}|null,
 *   repartition: {type:string, minutes:number, part:number}[], fatigue: number|null,
 *   club: {cours:number, intensite:number|null, travaux:{id:string, n:number}[]},
 *   tests: {id:string, premier:any, dernier:any, mesures:number}[]
 * }}
 */
export function statsAvancees({ logs = {}, carnet = {}, pratiques = {}, aujourdhui = new Date(), nbSemaines = 8 } = {}) {
  const faites = seancesTerminees(logs);
  const cours = actifs(carnet).filter((e) => !e.absent);
  const pros = actifs(pratiques);

  // Volume des N dernières semaines (la semaine en cours comprise), de la plus ancienne à la plus récente.
  const lundiAuj = lundiDe(aujourdhui);
  const semaines = [];
  for (let k = nbSemaines - 1; k >= 0; k--) semaines.push({ lundi: dateISO(ajouterJours(lundiAuj, -7 * k)), seances: 0, club: 0, pros: 0, minutes: 0 });
  const index = Object.fromEntries(semaines.map((s, i) => [s.lundi, i]));
  const ranger = (date, f) => { const i = index[dateISO(lundiDe(lireDate(date)))]; if (i != null) f(semaines[i]); };
  for (const l of faites) ranger(l.date, (s) => { s.seances++; s.minutes += l.duree_min ?? 0; });
  for (const e of cours) ranger(e.date, (s) => { s.club++; });
  for (const p of pros) ranger(p.date, (s) => { s.pros++; });
  for (const s of semaines) s.minutes = Math.round(s.minutes);

  // Série : semaines actives d'affilée. La semaine en cours ne casse pas la série si elle est encore vide.
  const activeSemaine = new Set([...faites, ...cours, ...pros].map((o) => dateISO(lundiDe(lireDate(o.date)))));
  let serie = 0;
  let d = activeSemaine.has(dateISO(lundiAuj)) ? lundiAuj : ajouterJours(lundiAuj, -7);
  while (activeSemaine.has(dateISO(d))) { serie++; d = ajouterJours(d, -7); }

  // Tendance : écart à la cible des 3 dernières séances, comparé aux 3 d'avant.
  const ecarts = faites.map(ecartSeance).filter((e) => e != null);
  let tendance = null;
  if (ecarts.length) {
    const recent = moyenne(ecarts.slice(-3)), avant = ecarts.length > 3 ? moyenne(ecarts.slice(-6, -3)) : null;
    const delta = avant == null ? null : recent - avant;
    tendance = { recent: arrondi(recent), avant: arrondi(avant),
      sens: delta == null ? "debut" : delta <= -0.5 ? "plus-facile" : delta >= 0.5 ? "plus-dur" : "stable" };
  }

  // Répartition du temps par type de bloc (blocs faits ou notés).
  const parType = {};
  for (const l of faites) for (const b of l.blocs ?? []) {
    if (!(b.fait || b.note != null)) continue;
    const t = b.type ?? b.def?.type ?? "autre";
    parType[t] = (parType[t] ?? 0) + (b.def?.duree_min ?? 0);
  }
  const total = Object.values(parType).reduce((a, b) => a + b, 0);
  const repartition = Object.entries(parType).filter(([, m]) => m > 0)
    .map(([type, m]) => ({ type, minutes: Math.round(m), part: total ? Math.round((m / total) * 100) : 0 }))
    .sort((a, b) => b.minutes - a.minutes);

  const fatigue = arrondi(moyenne(faites.slice(-5).map((l) => l.fatigue_avant).filter((x) => x != null)));

  const travaux = {};
  for (const e of cours) for (const t of e.travaux ?? []) travaux[t] = (travaux[t] ?? 0) + 1;
  const club = {
    cours: cours.length,
    intensite: arrondi(moyenne(cours.map((e) => e.intensite).filter((x) => x != null))),
    travaux: Object.entries(travaux).map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n).slice(0, 3),
  };

  // Tests physiques : première et dernière mesure.
  const mesures = {};
  for (const l of faites) for (const b of l.blocs ?? []) for (const [id, v] of Object.entries(b.resultats ?? {})) {
    if (v === null || v === undefined || v === "" || v === false) continue;
    (mesures[id] ??= []).push({ semaine: l.semaine, v });
  }
  const tests = Object.entries(mesures).map(([id, ms]) => ({ id, premier: ms[0], dernier: ms.at(-1), mesures: ms.length }));

  return { semaines, serie, tendance, repartition, fatigue, club, tests };
}
