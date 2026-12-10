// Petit utilitaire de rendu : gabarits HTML échappés par défaut (aucune donnée
// n'est jamais interprétée comme du HTML) et délégation d'événements.
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

class Brut { constructor(s) { this.s = s; } toString() { return this.s; } }
export const brut = (s) => new Brut(s);

const valeur = (v) => {
  if (v instanceof Brut) return v.s;
  if (Array.isArray(v)) return v.map(valeur).join("");
  if (v === false || v === null || v === undefined) return "";
  return esc(v);
};

/** Gabarit : html`<p>${texte}</p>` échappe texte ; les sous-gabarits restent du HTML. */
export function html(chaines, ...vals) {
  let s = chaines[0];
  vals.forEach((v, i) => { s += valeur(v) + chaines[i + 1]; });
  return new Brut(s);
}

export const $ = (sel, racine = document) => racine.querySelector(sel);

/** Délégation : data-action="nom" sur un élément → actions.nom(el, event). */
export function deleguer(racine, type, actions) {
  racine.addEventListener(type, (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || !racine.contains(el)) return;
    const fn = actions[el.dataset.action];
    if (fn) fn(el, e);
  });
}
