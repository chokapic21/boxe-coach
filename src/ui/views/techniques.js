import { AnimationTechnique } from "../animation.js";
import { JETONS_TECHNIQUE } from "../../domain/animation.js";
import { html } from "../dom.js";
import { enTete } from "../commun.js";
import { ongletsBiblio } from "./pros.js";

const filtre = { cat: "tout", q: "" };
const sansAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const techniques = {
  rendre(ctx) {
    const { tech } = ctx;
    const garde = tech.gardes[ctx.store.profil.garde];
    const q = sansAccents(filtre.q.trim());
    const liste = tech.techniques.map((t) => ctx.technique(t.id)).filter((t) =>
      (filtre.cat === "tout" || t.categorie === filtre.cat) && (!q || sansAccents(`${t.nom} ${t.resume} ${t.numero ?? ""}`).includes(q)));
    return html`
      ${enTete("Bibliothèque", `${tech.techniques.length} fiches techniques · ${garde.nom}`)}
      ${ongletsBiblio("techniques")}
      <section class="bloc collant">
        <input class="recherche" type="search" placeholder="Chercher : jab, esquive, 1-2…" value="${filtre.q}" data-action="chercher" aria-label="Chercher une technique">
        <div class="puces defile">
          <button class="puce ${filtre.cat === "tout" ? "active" : ""}" data-action="cat" data-c="tout">Tout</button>
          ${tech.categories.map((c) => html`<button class="puce ${filtre.cat === c.id ? "active" : ""}" data-action="cat" data-c="${c.id}">${c.nom}</button>`)}
        </div>
      </section>
      <div id="liste-tech">${listeTech(liste, ctx)}</div>
      <p class="discret petit marge">Numérotation des coups : ${Object.entries(tech.numerotation_coups).map(([n, c]) => `${n} ${c}`).join(", ")}.</p>`;
  },
  actions: {
    cat(el, e, ctx) { filtre.cat = el.dataset.c; ctx.rafraichir(); },
    chercher(el, e, ctx) {
      filtre.q = el.value;
      // Mise à jour de la liste seule, pour garder le clavier ouvert.
      const q = sansAccents(filtre.q.trim());
      const liste = ctx.tech.techniques.map((t) => ctx.technique(t.id)).filter((t) =>
        (filtre.cat === "tout" || t.categorie === filtre.cat) && (!q || sansAccents(`${t.nom} ${t.resume} ${t.numero ?? ""}`).includes(q)));
      document.getElementById("liste-tech").innerHTML = listeTech(liste, ctx).s;
    },
  },
};

function listeTech(liste, ctx) {
  if (!liste.length) return html`<p class="vide-ligne">Aucune technique ne correspond.</p>`;
  return html`<ul class="liste-tech">${liste.map((t) => html`<li><button data-action="aller" data-route="tech-${t.id}">
    <span class="tech-num ${t.categorie} ${t.sequence ? "seq" : ""}">${t.numero ?? (t.sequence ? t.sequence.map((n) => n.replace(" corps", "c").replace("esquive", "E").replace("pivot", "P")).join("-") : ctx.tech.categories.find((c) => c.id === t.categorie).nom.slice(0, 1))}</span>
    <span class="txt"><b>${t.nom}</b><small>${t.resume}</small></span>
    <span class="niv" title="Niveau">${"●".repeat(t.niveau)}${"○".repeat(3 - t.niveau)}</span>
  </button></li>`)}</ul>`;
}

let anim = null;

export const ficheTechnique = {
  rendre(ctx, id) {
    const t = ctx.technique(id);
    if (!t) return html`<section class="vide"><h2>Technique introuvable</h2><button class="btn principal" data-action="aller" data-route="techniques">Retour</button></section>`;
    const cat = ctx.tech.categories.find((c) => c.id === t.categorie);
    const semaines = ctx.brut.semaines.filter((s) => s.techniques_ids.includes(id) || s.combinaisons_ids.includes(id)).map((s) => s.numero);
    const garde = ctx.tech.gardes[ctx.store.profil.garde];
    return html`
      <header class="entete"><div><button class="lien retour" data-action="retour">‹ Techniques</button><p class="surtitre">${cat.nom} · ${ctx.tech.niveaux[t.niveau]}</p><h1>${t.nom}</h1></div></header>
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
