// Calendrier du mois : ce qui a été fait (séances, club, exercices des pros) et ce qui est prévu.
import { ajouterJours, dateISO, lundiDe, nomJour } from "./jours.js";
import { noteMoyenne } from "./coach.js";

export const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/**
 * Grille du mois (semaines du lundi au dimanche, jours des mois voisins compris).
 * Le prévu ne concerne qu'aujourd'hui et les jours à venir : séances A/B/C du planning
 * (sauf si la séance de cette semaine est déjà faite) et jours de club.
 * propositionDuJour : la séance que l'accueil propose aujourd'hui ({ code, rattrapage } ou null),
 * pour que le calendrier dise la même chose (A et B avant le footing). Absente : le planning brut.
 */
export function calendrierMois(annee, mois, { logs = {}, carnet = {}, pratiques = {}, codes = {}, joursClub = [], aujourdhui = new Date(), propositionDuJour } = {}) {
  const isoAuj = dateISO(aujourdhui);
  const parDate = (objs, garder) => {
    const m = {};
    for (const o of Object.values(objs)) if (o && !o.supprime && o.date && garder(o)) (m[o.date] ??= []).push(o);
    return m;
  };
  const seances = parDate(logs, (l) => l.termine);
  const club = parDate(carnet, () => true);
  const pros = parDate(pratiques, () => true);
  // Séances déjà faites par semaine (lundi ISO → codes), pour ne pas re-proposer A si A est faite.
  const faitesSemaine = {};
  for (const l of Object.values(logs)) if (l && l.termine && !l.supprime && l.date) {
    const [a, m, j] = l.date.split("-").map(Number);
    (faitesSemaine[dateISO(lundiDe(new Date(a, m - 1, j)))] ??= new Set()).add(l.code);
  }

  const premier = new Date(annee, mois, 1);
  const dernier = new Date(annee, mois + 1, 0);
  const semaines = [];
  for (let d = lundiDe(premier); d <= dernier || semaines.at(-1)?.length < 7; d = ajouterJours(d, 1)) {
    if (!semaines.length || semaines.at(-1).length === 7) semaines.push([]);
    const iso = dateISO(d);
    const futur = iso >= isoAuj;
    const code = codes[nomJour(d)];
    const faites = (seances[iso] ?? []).map((l) => ({ code: l.code, titre: l.titre, note: noteMoyenne(l) }));
    const cours = (club[iso] ?? []).filter((e) => !e.absent);
    const dejaFaiteSemaine = faitesSemaine[dateISO(lundiDe(d))]?.has(code);
    semaines.at(-1).push({
      iso, jour: d.getDate(), dansMois: d.getMonth() === mois, aujourdhui: iso === isoAuj, passe: iso < isoAuj,
      faites,
      club: cours.map((e) => ({ intensite: e.intensite ?? null, travaux: e.travaux ?? [] })),
      clubPrevu: futur && joursClub.includes(nomJour(d)) && !cours.length,
      prevue: iso === isoAuj && propositionDuJour !== undefined
        ? (faites.length ? null : propositionDuJour?.code ?? null)
        : futur && ["A", "B", "C"].includes(code) && !faites.length && !dejaFaiteSemaine ? code : null,
      rattrapage: iso === isoAuj && !faites.length && Boolean(propositionDuJour?.rattrapage),
      pros: (pros[iso] ?? []).length,
    });
  }
  return { annee, mois, titre: `${NOMS_MOIS[mois]} ${annee}`, semaines };
}

/** Résumé du mois : jours actifs, séances, cours de club. */
export function resumeMois(cal) {
  let jours = 0, seances = 0, club = 0;
  for (const s of cal.semaines) for (const j of s) if (j.dansMois) {
    seances += j.faites.length; club += j.club.length;
    if (j.faites.length || j.club.length || j.pros) jours++;
  }
  return { jours, seances, club };
}
