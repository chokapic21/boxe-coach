// Défi de la semaine : un conseil de champion (source identifiée) transformé en petit exercice à cocher.
// Enregistré dans le profil : defis = { [lundi AAAA-MM-JJ]: { id, jours: [AAAA-MM-JJ] } }, seulement
// pour les semaines où quelque chose a été coché. Une semaine sans rien garde donc le même défi.
import { dateISO, lundiDe } from "./jours.js";

const estDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Nettoie l'historique lu (ancienne sauvegarde, données abîmées). */
export function lireDefis(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v)
    .filter(([lundi, d]) => estDate(lundi) && d && typeof d.id === "string" && Array.isArray(d.jours))
    .map(([lundi, d]) => [lundi, { id: d.id, jours: [...new Set(d.jours.filter(estDate))].sort() }])
    .filter(([, d]) => d.jours.length));
}

/**
 * Défi de la semaine en cours : celui déjà commencé, sinon le moins fait, dans l'ordre de la liste.
 * @returns {{defi:object, fait:number, reussi:boolean, aujourdhui:boolean}}
 */
export function defiDeLaSemaine(liste, historique, auj = new Date()) {
  const h = historique ?? {};
  const enCours = h[dateISO(lundiDe(auj))];
  let defi = enCours && liste.find((d) => d.id === enCours.id);
  const jours = defi ? enCours.jours : [];
  if (!defi) {
    const fois = (id) => Object.values(h).filter((x) => x.id === id).length;
    defi = liste.reduce((a, b) => (fois(b.id) < fois(a.id) ? b : a));
  }
  return { defi, fait: Math.min(jours.length, defi.fois), reussi: jours.length >= defi.fois, aujourdhui: jours.includes(dateISO(auj)) };
}

/** Coche ou décoche le défi pour aujourd'hui. Renvoie le nouvel historique, sans modifier l'ancien. */
export function basculerDefi(liste, historique, auj = new Date()) {
  const { defi, aujourdhui } = defiDeLaSemaine(liste, historique, auj);
  const lundi = dateISO(lundiDe(auj)), iso = dateISO(auj);
  const { [lundi]: semaine, ...reste } = historique ?? {};
  const avant = semaine?.id === defi.id ? semaine.jours : [];
  const jours = aujourdhui ? avant.filter((j) => j !== iso) : [...avant, iso];
  return jours.length ? { ...reste, [lundi]: { id: defi.id, jours } } : reste;
}
