import { AnimationTechnique } from "../animation.js";
import { JETONS_TECHNIQUE } from "../../domain/animation.js";
import { html } from "../dom.js";
import { enTete } from "../commun.js";
import { ongletsBiblio } from "./pros.js";

import { CATEGORIES, NIVEAUX, categorieDe, filtrer, compterParCategorie, idsDeLaSemaine } from "../../domain/bibliotheque.js";

// État de l'écran (gardé quand on ouvre une fiche puis revient).
const vue = { cat: null, q: "", niveau: null, semaine: false };
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const toutes = (ctx) => ctx.tech.techniques.map((t) => ctx.technique(t.id));

export const techniques = {
  rendre(ctx) {
    const { tech } = ctx;
    const garde = tech.gardes[ctx.store.profil.garde];
    return html`
      ${enTete("Apprendre", `${tech.techniques.length} fiches techniques · ${garde.nom}`)}
      ${ongletsBiblio("techniques")}
      <section class="bloc collant">
        <input class="recherche" type="search" placeholder="Chercher : jab, esquive, 1-2, hook…" value="${vue.q}" data-action="chercher" aria-label="Chercher une technique">
      </section>
      <div id="zone-biblio">${zone(ctx)}</div>
      <p class="discret petit marge">Numérotation des coups : ${Object.entries(tech.numerotation_coups).map(([n, c]) => `${n} ${c}`).join(", ")}.</p>`;
  },
  actions: {
    "biblio-cat"(el, e, ctx) { Object.assign(vue, { cat: el.dataset.c, niveau: null, semaine: false }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-semaine"(el, e, ctx) { Object.assign(vue, { cat: null, niveau: null, semaine: true }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-accueil"(el, e, ctx) { Object.assign(vue, { cat: null, q: "", niveau: null, semaine: false }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-niveau"(el, e, ctx) { vue.niveau = el.dataset.n ? Number(el.dataset.n) : null; document.getElementById("zone-biblio").innerHTML = zone(ctx).s; },
    chercher(el, e, ctx) {
      vue.q = el.value;
      // Mise à jour de la zone seule, pour garder le clavier ouvert.
      document.getElementById("zone-biblio").innerHTML = zone(ctx).s;
    },
  },
};

/** Sous la recherche : les catégories, ou la liste filtrée. */
function zone(ctx) {
  const q = vue.q.trim();
  if (!q && !vue.cat && !vue.semaine) return accueilBiblio(ctx);
  const semaine = ctx.store.profil.semaine;
  const base = { q, categorie: q ? null : vue.cat, ids: !q && vue.semaine ? idsDeLaSemaine(ctx.brut.semaines, semaine) : null };
  const sansNiveau = filtrer(toutes(ctx), base);
  const liste = vue.niveau ? filtrer(sansNiveau, { niveau: vue.niveau }) : sansNiveau;
  const niveaux = [...new Set(sansNiveau.map((t) => t.niveau))].sort();
  const titre = q ? `${liste.length} résultat${liste.length > 1 ? "s" : ""}` : vue.semaine ? `Semaine ${semaine} du programme` : CAT[vue.cat].nom;
  return html`
    <div class="biblio-titre">
      <button class="lien retour" data-action="biblio-accueil">‹ Catégories</button>
      <h2>${titre}</h2>
      ${!q && vue.cat ? html`<p class="discret petit">${CAT[vue.cat].texte}</p>` : ""}
    </div>
    ${niveaux.length > 1 ? html`<div class="puces filtres-niveau" role="group" aria-label="Niveau">
      <button class="puce ${!vue.niveau ? "active" : ""}" aria-pressed="${!vue.niveau}" data-action="biblio-niveau" data-n="">Tous</button>
      ${niveaux.map((n) => html`<button class="puce ${vue.niveau === n ? "active" : ""}" aria-pressed="${vue.niveau === n}" data-action="biblio-niveau" data-n="${n}">${NIVEAUX[n]}</button>`)}
    </div>` : ""}
    ${listeTech(liste, ctx)}`;
}

function accueilBiblio(ctx) {
  const n = compterParCategorie(toutes(ctx));
  const semaine = ctx.store.profil.semaine;
  const ids = idsDeLaSemaine(ctx.brut.semaines, semaine);
  return html`
    ${ids.length ? html`<button class="carte-semaine" data-action="biblio-semaine">
      <span class="surtitre">Au programme</span><b>Semaine ${semaine} : ${ids.length} fiche${ids.length > 1 ? "s" : ""}</b><span class="discret petit">${ctx.brut.semaines.find((s) => s.numero === semaine)?.titre ?? ""}</span>
    </button>` : ""}
    <ul class="grille-cat">${CATEGORIES.map((c) => html`<li>
      <button class="cat-tuile ${n[c.id] ? "" : "bientot"}" data-action="biblio-cat" data-c="${c.id}" ${n[c.id] ? "" : "disabled"}>
        <span class="tech-num ${c.id} ${c.lettre.length > 1 ? "seq" : ""}">${c.lettre}</span>
        <b>${c.nom}</b>
        <small>${n[c.id] ? `${n[c.id]} fiche${n[c.id] > 1 ? "s" : ""}` : "Bientôt"}${c.club ? " · au club" : ""}</small>
      </button></li>`)}</ul>`;
}

function listeTech(liste, ctx) {
  if (!liste.length) return html`<p class="vide-ligne">Aucune technique ne correspond.</p>`;
  return html`<ul class="liste-tech">${liste.map((t) => html`<li><button data-action="aller" data-route="tech-${t.id}">
    <span class="tech-num ${categorieDe(t)} ${t.sequence ? "seq" : ""}">${t.numero ?? (t.sequence ? t.sequence.map((n) => n.replace(" corps", "c").replace("esquive", "E").replace("pivot", "P")).join("-") : CAT[categorieDe(t)].lettre)}</span>
    <span class="txt"><b>${t.nom}</b><small>${t.resume}</small></span>
    <span class="niv" title="${NIVEAUX[t.niveau] ?? ""}">${"●".repeat(t.niveau)}${"○".repeat(3 - t.niveau)}</span>
  </button></li>`)}</ul>`;
}

let anim = null;

export const ficheTechnique = {
  rendre(ctx, id) {
    const t = ctx.technique(id);
    if (!t) return html`<section class="vide"><h2>Technique introuvable</h2><button class="btn principal" data-action="aller" data-route="techniques">Retour</button></section>`;
    const cat = CAT[categorieDe(t)];
    const semaines = ctx.brut.semaines.filter((s) => s.techniques_ids.includes(id) || s.combinaisons_ids.includes(id)).map((s) => s.numero);
    const garde = ctx.tech.gardes[ctx.store.profil.garde];
    return html`
      <header class="entete"><div><button class="lien retour" data-action="retour">‹ Bibliothèque</button><p class="surtitre">${cat.nom} · ${NIVEAUX[t.niveau] ?? ""}</p><h1>${t.nom}</h1></div></header>
      <section class="bloc"><p class="resume">${t.resume}</p>
        <p class="discret petit">Expliqué pour ta garde : ${garde.nom.toLowerCase()} (${garde.description.toLowerCase()})</p>
        ${t.sequence ? html`<p class="sequence">${t.sequence.map((n) => html`<span>${n}</span>`)}</p>` : ""}
        ${semaines.length ? html`<p class="discret petit">Au programme en semaine ${semaines.join(", ")}.</p>` : ""}
      </section>
      <section class="bloc anim-bloc">
        <div id="anim-tech" class="anim"></div>
        <div class="rangee anim-commandes">
          <button class="btn secondaire" data-action="anim-pause">Pause</button>
          <button class="btn secondaire" data-action="anim-ralenti" aria-pressed="false">Ralenti</button>
        </div>
        <p class="discret petit">Vu de face, comme par ton adversaire${ctx.store.profil.garde === "fausse-garde" ? ", en fausse garde : ta main droite est devant (gant cerclé de blanc)" : " : ta main gauche est devant (gant cerclé de blanc)"}.</p>
      </section>
      ${t.prerequis?.length ? html`<section class="bloc"><h3>À maîtriser avant</h3><div class="puces">${t.prerequis.map((p) => html`<button class="puce lienne" data-action="aller" data-route="tech-${p}">${ctx.technique(p)?.nom ?? p}</button>`)}</div></section>` : ""}
      <section class="bloc"><h3>Exécution</h3><ol class="etapes">${t.execution.map((x) => html`<li>${x}</li>`)}</ol></section>
      <section class="bloc"><h3>Points clés</h3><ul class="coches">${t.points_cles.map((x) => html`<li>${x}</li>`)}</ul></section>
      <details class="replie"><summary>Erreurs fréquentes (${t.erreurs_frequentes.length})</summary>${t.erreurs_frequentes.map((x) => html`<div class="erreur"><p class="err">${x.erreur}</p><p class="corr">${x.correction}</p></div>`)}</details>
      ${t.exercices?.length ? html`<details class="replie"><summary>Exercices (${t.exercices.length})</summary>${t.exercices.map((x) => html`<div class="exercice-tech"><b>${x.nom}</b><p>${x.consigne}</p></div>`)}</details>` : ""}
      ${t.securite ? html`<section class="bloc"><p class="conseil alerte">${t.securite}</p></section>` : ""}
`;
  },
  monter(ctx, id) {
    const hote = document.getElementById("anim-tech");
    const jetons = JETONS_TECHNIQUE[id];
    anim?.detruire();
    anim = hote && jetons ? new AnimationTechnique(hote, { jetons, fausseGarde: ctx.store.profil.garde === "fausse-garde" }) : null;
    const b = document.querySelector('[data-action="anim-pause"]');
    if (b && anim) b.textContent = anim.enMarche ? "Pause" : "Lecture";
  },
  demonter() { anim?.detruire(); anim = null; },
  actions: {
    retour(el, e, ctx) { history.length > 1 ? history.back() : ctx.aller("techniques"); },
    "anim-pause"(el) { if (anim) el.textContent = anim.basculer() ? "Pause" : "Lecture"; },
    "anim-ralenti"(el) {
      if (!anim) return;
      const oui = el.getAttribute("aria-pressed") !== "true";
      anim.ralenti(oui); el.setAttribute("aria-pressed", String(oui)); el.classList.toggle("actif", oui);
    },
  },
};
