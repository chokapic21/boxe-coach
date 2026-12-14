// « Comment ça marche » : 3 écrans montrés une fois après les réglages du premier lancement,
// et à revoir depuis le profil. Un écran = une idée, en mots simples.
import { html } from "../dom.js";
import { icone } from "../commun.js";

export const ETAPES_TUTO = [
  { ico: "gant", titre: "Chaque jour, l'accueil te dit quoi faire",
    texte: "Une seule carte en haut : la séance du jour, le cours de club à noter, ou du repos. Tu touches le gros bouton, c'est tout.",
    points: ["Tech = séance technique (coups, défense, shadow)", "Phys = physique et cardio", "Course = course et mobilité du boxeur, si tu as le temps"] },
  { ico: "suivi", titre: "Note chaque exercice sur 10",
    texte: "Après chaque exercice, dis si c'était dur. C'est ce qui fait évoluer ton programme : trop dur, le coach allège ; trop facile, il ajoute un peu.",
    points: ["1 à 3 : facile", "4 à 6 : ça travaille (le plus souvent visé)", "7 à 8 : dur · 9 à 10 : à la limite"] },
  { ico: "club", titre: "Ton club compte aussi",
    texte: "Les jours de club, l'app ne te donne pas de séance. Le lendemain, elle te demande comment s'est passé le cours : 30 secondes.",
    points: ["Cours très dur : ta séance suivante est allégée", "Combos appris : le coach vocal les reprend en shadow", "Progrès : tout ce que tu as fait, semaine par semaine"] },
];

const vue = { i: 0 };

export const tuto = {
  rendre() {
    const i = Math.min(vue.i, ETAPES_TUTO.length - 1), e = ETAPES_TUTO[i], dernier = i === ETAPES_TUTO.length - 1;
    return html`<section class="tuto">
      <p class="surtitre">Comment ça marche · ${i + 1} sur ${ETAPES_TUTO.length}</p>
      <span class="ico-tuto">${icone(e.ico)}</span>
      <h1>${e.titre}</h1>
      <p class="tuto-texte">${e.texte}</p>
      <ul class="tuto-points">${e.points.map((x) => html`<li>${x}</li>`)}</ul>
      <div class="pas" aria-hidden="true">${ETAPES_TUTO.map((_, k) => html`<i class="${k === i ? "actif" : k < i ? "fait" : ""}"></i>`)}</div>
      <button class="btn principal large" data-action="tuto-suivant">${dernier ? "C'est parti" : "Suivant"}</button>
      ${dernier ? "" : html`<button class="btn lien" data-action="tuto-fin">Passer</button>`}
    </section>`;
  },
  actions: {
    "tuto-suivant"(el, e, ctx) {
      if (vue.i >= ETAPES_TUTO.length - 1) return tuto.actions["tuto-fin"](el, e, ctx);
      vue.i++; ctx.rafraichir(); scrollTo(0, 0);
    },
    "tuto-fin"(el, e, ctx) { vue.i = 0; ctx.store.majProfil({ tuto_vu: true }); ctx.aller("accueil"); },
  },
};
