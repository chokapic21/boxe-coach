// Éléments d'interface partagés entre les écrans.
import { html, brut } from "./dom.js";
import { lireDate } from "../domain/jours.js";

export const ICONES = {
  accueil: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  programme: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  chrono: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4.2l2.6 1.6M9.5 3h5M12 3v3"/>',
  techniques: '<path d="M5 4.5h9a3 3 0 0 1 3 3V21H8a3 3 0 0 1-3-3z"/><path d="M17 7.5h2V19M8.5 9h5M8.5 12.5h5"/>',
  suivi: '<path d="M4 20h16M7 16v-4M12 16V8M17 16v-6"/>',
  club: '<path d="M7 4h8a4 4 0 0 1 4 4v3a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4V6a2 2 0 0 1 2-2z"/><path d="M9 16v4h7v-4M5 9h4"/>',
  profil: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>',
};
export const icone = (nom, cls = "ico") => html`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${brut(ICONES[nom])}</svg>`;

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
  if (b.type === "test") return "Tests : " + b.test_ids.map((i) => prog.testsParId[i]?.nom ?? i).join(", ");
  return prog.exercicesParId[b.exercice_id]?.nom ?? b.exercice_id;
}

/** Rangée de 10 pastilles pour noter une difficulté. */
export function noteur({ action, valeur, attrs = "", libelle = "Difficulté ressentie" }) {
  return html`<div class="noteur" role="radiogroup" aria-label="${libelle}">
    ${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => html`<button type="button" role="radio" aria-checked="${valeur === n}" class="pastille-note n${n} ${valeur === n ? "choisie" : ""}" data-action="${action}" data-n="${n}" ${brut(attrs)}>${n}</button>`)}
  </div>`;
}

export function enTete(titre, sousTitre, droite = "") {
  return html`<header class="entete"><div><p class="surtitre">${sousTitre}</p><h1>${titre}</h1></div>${droite}</header>`;
}

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
