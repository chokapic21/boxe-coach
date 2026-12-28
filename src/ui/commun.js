// Éléments d'interface partagés entre les écrans.
import { html, brut } from "./dom.js";
import { lireDate } from "../domain/jours.js";
import { difficulteSeance } from "../domain/difficulte.js";

export const ICONES = {
  accueil: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  programme: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  chrono: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4.2l2.6 1.6M9.5 3h5M12 3v3"/>',
  techniques: '<path d="M5 4.5h9a3 3 0 0 1 3 3V21H8a3 3 0 0 1-3-3z"/><path d="M17 7.5h2V19M8.5 9h5M8.5 12.5h5"/>',
  suivi: '<path d="M4 20h16M7 16v-4M12 16V8M17 16v-6"/>',
  club: '<path d="M7 4h8a4 4 0 0 1 4 4v3a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4V6a2 2 0 0 1 2-2z"/><path d="M9 16v4h7v-4M5 9h4"/>',
  gant: '<path d="M7 10.5V8a4 4 0 0 1 4-4h2.5A4.5 4.5 0 0 1 18 8.5V13a4 4 0 0 1-4 4H9.5A3.5 3.5 0 0 1 6 13.5v-1a2 2 0 0 1 2-2h3"/><path d="M8.5 17v3h8v-3"/>',
  flamme: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.2 2.4-5 3.4-7.9.9 1.4 1.6 2.4 2.6 2.9C12.5 7.6 13 5.3 14.6 3c.6 3.3 3.4 5.6 3.4 9.8 0 4.6-2.6 8.2-6 8.2z"/><path d="M12 21c-1.5 0-2.5-1-2.5-2.5 0-1.8 1.6-2.6 2.5-4.5.9 1.9 2.5 2.7 2.5 4.5 0 1.5-1 2.5-2.5 2.5z"/>',
  etoile: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  profil: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>',
};
export const icone = (nom, cls = "ico") => html`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${brut(ICONES[nom])}</svg>`;

// Petit gant plein (poing, pouce, manchette) : lisible même à 14 px, contrairement à l'icône en trait fin.
const GANT_PLEIN = '<path d="M6.5 9.5A5.5 5.5 0 0 1 12 4h1.5A5 5 0 0 1 18.5 9v4.5a3.5 3.5 0 0 1-3.5 3.5H9.5a3 3 0 0 1-3-3z"/><path class="pouce" d="M6.6 12.2c.4-1.4 1.5-2 3.1-1.9l2 .2"/><rect x="8.5" y="17.8" width="7.5" height="3" rx=".8"/>';

/** Difficulté d'une séance en petits gants (5 au plus, les premiers allumés en or). Vide si on ne peut rien dire. */
export function gantsSeance(seance) {
  const d = difficulteSeance(seance);
  if (!d) return "";
  return html`<span class="gants-difficulte" role="img" aria-label="Difficulté ${d.gants} sur 5 : ${d.mot}" title="Difficulté ${d.mot}">${Array.from({ length: 5 }, (_, i) => html`<svg class="${i < d.gants ? "g-on" : "g-off"}" viewBox="0 0 24 24" aria-hidden="true">${brut(GANT_PLEIN)}</svg>`)}</span>`;
}

const fmtCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const fmtLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
export const dateCourte = (iso) => fmtCourt.format(lireDate(iso));
export const dateLongue = (d) => fmtLong.format(d);

export const TYPES_BLOC = {
  echauffement: "Échauffement", technique: "Technique", combinaisons: "Combinaisons", physique: "Renforcement",
  retour_calme: "Retour au calme", test: "Test", circuit: "Circuit", cardio: "Cardio", shadow: "Shadow",
};

/** Nom lisible d'un bloc du programme. */
export function nomBloc(b, ctx) {
  const prog = ctx.prog();
  if (b.type === "circuit") return "Circuit de renforcement";
  if (b.nom) return b.nom;
  if (b.type === "test") return "Tests : " + b.test_ids.map((i) => prog.testsParId[i]?.nom ?? i).join(", ");
  return prog.exercicesParId[b.exercice_id]?.nom ?? b.exercice_id;
}

/** Les trois séances de la semaine, en mots (un débutant ne devine pas ce que veut dire « B »). */
export const COURT_SEANCE = { A: "Tech", B: "Phys", C: "Course" };
export const LEGENDE_SEANCES = "Tech = technique · Phys = physique et cardio · Course = course et mobilité (facultatif)";

/** Échelle lue sous les notes de difficulté : ce que veut dire chaque zone. */
export const ZONES_NOTE = [["1-3", "facile"], ["4-6", "ça travaille"], ["7-8", "dur"], ["9-10", "à la limite"]];

/** Rangée de 10 pastilles pour noter une difficulté (avec l'échelle en mots si echelle). */
export function noteur({ action, valeur, attrs = "", libelle = "Difficulté ressentie", echelle = false }) {
  return html`<div class="noteur" role="radiogroup" aria-label="${libelle}">
    ${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => html`<button type="button" role="radio" aria-checked="${String(valeur === n)}" class="pastille-note n${n} ${valeur === n ? "choisie" : ""}" data-action="${action}" data-n="${n}" ${brut(attrs)}>${n}</button>`)}
  </div>${echelle ? html`<div class="echelle-note" aria-hidden="true"><div class="zones">${ZONES_NOTE.map(([n, t]) => html`<span><b>${n}</b> ${t}</span>`)}</div><i></i></div>` : ""}`;
}

export function enTete(titre, sousTitre, droite = "") {
  return html`<header class="entete"><div><p class="surtitre">${sousTitre}</p><h1>${titre}</h1></div>${droite}</header>`;
}

/** En-tête d'un écran rangé dans « Aujourd'hui » (sans onglet propre) : lien retour en tête. */
export function enTeteRetour(titre, sousTitre, droite = "") {
  return html`<header class="entete"><div><button class="lien retour" data-action="aller" data-route="accueil">‹ Aujourd'hui</button><h1>${titre}</h1><p class="surtitre">${sousTitre}</p></div>${droite}</header>`;
}

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
