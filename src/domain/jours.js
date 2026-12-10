// Jours de la semaine (lundi = 0, comme dans le contenu Python) et dates locales.
export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** Index 0..6 (lundi = 0) d'une date JS. */
export const indexJour = (d) => (d.getDay() + 6) % 7;
export const nomJour = (d) => JOURS[indexJour(d)];

/** Date locale au format AAAA-MM-JJ (jamais toISOString, qui passe en UTC). */
export function dateISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Lit AAAA-MM-JJ comme une date LOCALE (new Date("2026-01-05") serait en UTC). */
export function lireDate(s) {
  const [a, m, j] = s.split("-").map(Number);
  return new Date(a, m - 1, j);
}

/** Lundi (local) de la semaine contenant d. */
export function lundiDe(d) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - indexJour(r));
  return r;
}

export function ajouterJours(d, n) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() + n);
  return r;
}
