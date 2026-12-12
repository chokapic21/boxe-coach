// Exercices tirés des entraînements des pros : liste, fiche avec 3 niveaux, chrono et note /10.
import { html } from "../dom.js";
import { enTete, noteur, dateCourte } from "../commun.js";
import { niveauConseille, niveauPour, annoncesPour, pratiquesDe, LIBELLES_FIABILITE } from "../../domain/pros.js";
import { nouvellePratique } from "../../domain/etat.js";
import { normaliser, mmss } from "../../domain/chrono.js";
import { dateISO } from "../../domain/jours.js";
import { ChronoUI } from "../chrono-ui.js";

const CATEGORIES = { cardio: "Cardio", technique: "Technique", deplacements: "Déplacements", circuit: "Circuit", renforcement: "Renforcement", coordination: "Coordination" };

/** Onglets de la bibliothèque : techniques ou exercices des pros. */
export function ongletsBiblio(actif) {
  return html`<div class="segments biblio">
    <button class="${actif === "techniques" ? "active" : ""}" aria-pressed="${actif === "techniques"}" data-action="aller" data-route="techniques">Techniques</button>
    <button class="${actif === "pros" ? "active" : ""}" aria-pressed="${actif === "pros"}" data-action="aller" data-route="pros">Exercices des pros</button>
  </div>`;
}

const fiab = (f) => html`<span class="fiab ${f}" title="${LIBELLES_FIABILITE[f]}">${LIBELLES_FIABILITE[f]}</span>`;
const nomsBoxeurs = (ctx, e) => e.boxeurs.map((b) => ctx.pros.boxeurs[b].nom.replace(/ \(.*\)$/, "")).join(", ");

export const prosListe = {
  rendre(ctx) {
    const { pros, store } = ctx;
    return html`
      ${enTete("Apprendre", `${pros.exercices.length} exercices tirés de ${Object.keys(pros.boxeurs).length} boxeurs et coachs`)}
      ${ongletsBiblio("pros")}
      <section class="bloc">
        <p>${pros.regle_progression}</p>
        <p class="discret petit">Seuls les exercices à source solide sont gardés : citation directe du boxeur ou de son coach, dans un média identifié et daté. Tout est adapté à ta garde et à ton matériel.</p>
      </section>
      <ul class="liste-tech">${pros.exercices.map((e, i) => {
        const nb = pratiquesDe(store.pratiques, e.id).length;
        const c = niveauConseille(store.pratiques, e);
        const gaucher = e.boxeurs.some((b) => pros.boxeurs[b].gaucher);
        return html`<li><button data-action="aller" data-route="pro-${e.id}">
          <span class="tech-num pro">${i + 1}</span>
          <span class="txt"><b>${e.nom}</b><small>${nomsBoxeurs(ctx, e)}${gaucher ? " · gaucher comme toi" : ""} · ${CATEGORIES[e.categorie]}</small></span>
          <span class="niv-pro ${e.fiabilite}">${nb ? `Niv. ${c.niveau}/${e.niveaux.length}` : e.niveaux.length > 1 ? `${e.niveaux.length} niveaux` : "1 niveau"}</span>
        </button></li>`;
      })}</ul>
      <details class="replie"><summary>Comment ces exercices ont été choisis</summary>
      <section class="bloc">
        <h3>Règles des pros déjà appliquées</h3>
        ${pros.regles.map((r) => html`<div class="regle-pro"><p><b>${r.nom}</b> ${fiab(r.fiabilite)}</p><p>${r.texte}</p><p class="discret petit">Dans l'app : ${r.dans_app}</p></div>`)}
      </section>
      ${pros.retires?.length ? html`<section class="bloc"><h3>Retirés : source pas assez fiable</h3>
        <p class="discret petit">Ces exercices venaient de propos rapportés ou de sources anciennes sans date. Ils restent dans le document d'analyse, mais pas dans l'app.</p>
        <ul class="hypotheses">${pros.retires.map((r) => html`<li>${r.nom}</li>`)}</ul></section>` : ""}
      </details>
      <p class="discret petit marge">Source : <a href="${pros.source.url}" target="_blank" rel="noopener">${pros.source.titre}</a>. Solide = citation directe du boxeur ou de son coach ; moyenne = propos rapportés ou source ancienne.</p>`;
  },
  actions: {},
};

const formulaire = {}; // par exercice : { niveau, note, notes }
let chrono = null;

export const proFiche = {
  rendre(ctx, id) {
    const { pros, store } = ctx;
    const e = pros.exercices.find((x) => x.id === id);
    if (!e) return html`<section class="vide"><h2>Exercice introuvable</h2><button class="btn principal" data-action="aller" data-route="pros">Retour</button></section>`;
    const p = store.profil;
    const variables = ctx.tech.gardes[p.garde].variables;
    const conseil = niveauConseille(store.pratiques, e);
    const f = (formulaire[id] ??= { niveau: conseil.niveau, note: null, notes: "" });
    const hist = pratiquesDe(store.pratiques, id).reverse();
    const nomsMat = Object.fromEntries([...ctx.prog().materiel_possible, ...pros.materiel_extra].map((m) => [m.id, m.nom.toLowerCase()]));
    const carte = (k) => {
        const r = niveauPour(e, k + 1, { materiel: p.materiel, variables });
        return html`<article class="exo ${k + 1 === conseil.niveau ? "conseille" : ""}">
          <div class="exo-tete"><span class="exo-num">${k + 1}</span><div><p class="type">${k + 1 === conseil.niveau ? "Ton niveau" : `Niveau ${k + 1}`}</p>
            ${r.chrono ? html`<p class="format">${r.chrono.rounds > 1 ? `${r.chrono.rounds} × ` : ""}${mmss(r.chrono.round_s)}${r.chrono.repos_s && r.chrono.rounds > 1 ? `, repos ${mmss(r.chrono.repos_s)}` : ""}</p>` : ""}</div>
            ${r.cible ? html`<span class="cible">cible ${r.cible.join("-")}/10</span>` : ""}</div>
          <p class="consigne">${r.consigne}</p>
          ${r.adaptations.map((a) => html`<p class="consigne fort">${a} <span class="badge">adapté</span></p>`)}
          ${r.manque.length ? html`<p class="alerte-ligne">Il te faut : ${r.manque.map((m) => nomsMat[m] ?? m).join(", ")}. Coche-le dans le profil si tu l'as.</p>` : ""}
          ${r.chrono ? html`<button class="btn secondaire" data-action="pro-chrono" data-n="${k + 1}">⏱ Lancer le chrono${e.vocal ? " avec annonces" : ""}</button>
            ${r.chrono.repos_suppose && r.chrono.rounds > 1 ? html`<p class="discret petit">Repos entre les rounds non précisé par la source : 1 min par défaut.</p>` : ""}` : ""}
        </article>`;
    };
    return html`
      <header class="entete"><div><button class="lien retour" data-action="aller" data-route="pros">‹ Exercices des pros</button>
        <p class="surtitre">Exercice ${pros.exercices.indexOf(e) + 1} sur ${pros.exercices.length} · ${CATEGORIES[e.categorie]}</p><h1>${e.nom}</h1></div></header>
      <section class="bloc">
        <div class="puces">${e.boxeurs.map((b) => html`<span class="puce">${pros.boxeurs[b].nom}${pros.boxeurs[b].gaucher ? " · gaucher" : ""}</span>`)} ${fiab(e.fiabilite)}</div>
        <p>${e.origine}</p>
        ${e.reserve ? html`<p class="discret petit">${e.reserve}</p>` : ""}
        ${e.pour_garde && e.pour_garde !== p.garde ? html`<p class="conseil alerte">Exercice pensé pour la fausse garde face à un droitier. Les côtés sont inversés pour ta garde.</p>` : ""}
      </section>
      ${hist.length ? html`<section class="carte-niveau ${conseil.sens}">
        <p class="etiquette">Prochaine fois</p>
        <p class="niveau-gros">Niveau ${conseil.niveau}<small>/${e.niveaux.length}</small></p>
        <p>${conseil.texte}</p>
      </section>` : ""}
      ${carte(conseil.niveau - 1)}
      ${e.niveaux.length > 1 ? html`<details class="replie"><summary>Voir les autres niveaux</summary>${e.niveaux.map((_, k) => (k + 1 === conseil.niveau ? "" : carte(k)))}</details>` : ""}
      ${e.complement ? html`<section class="bloc"><p class="consigne fort">${e.complement}</p></section>` : ""}
      <section class="bloc">
        <h3>Noter ma séance</h3>
        ${e.niveaux.length > 1 ? html`<p class="etiquette-reglage">Niveau pratiqué</p>
          <div class="segments">${e.niveaux.map((_, k) => html`<button class="${f.niveau === k + 1 ? "active" : ""}" aria-pressed="${f.niveau === k + 1}" data-action="pro-niveau" data-n="${k + 1}">Niveau ${k + 1}</button>`)}</div>` : ""}
        <p class="etiquette-reglage">Difficulté ressentie${f.note ? html` : <b>${f.note}/10</b>` : ""}</p>
        ${noteur({ action: "pro-note", valeur: f.note, echelle: true })}
        <label class="champ"><span>Notes (facultatif)</span><textarea rows="2" data-action="pro-notes">${f.notes}</textarea></label>
        <button class="btn principal large" data-action="pro-enregistrer">Enregistrer</button>
      </section>
      ${hist.length ? html`<details class="replie"><summary>Historique (${hist.length})</summary>
        <ul class="histo-blocs">${hist.map((h) => html`<li><span>${dateCourte(h.date)} · niveau ${h.niveau}${h.notes ? ` · ${h.notes}` : ""}</span><span class="${h.note >= 9 ? "dur" : ""}">${h.note}/10 <button class="lien danger mini" data-action="pro-supprimer" data-id="${h.id}" aria-label="Supprimer">✕</button></span></li>`)}</ul>
      </details>` : ""}
      <details class="replie"><summary>Sources</summary>
        <ul class="sources">${e.boxeurs.flatMap((b) => pros.boxeurs[b].sources).map((s) => html`<li><a href="${s.url}" target="_blank" rel="noopener">${s.titre}</a></li>`)}</ul>
        <p class="discret petit">${LIBELLES_FIABILITE[e.fiabilite]} : ${pros.fiabilites[e.fiabilite]}</p>
      </details>
      <div id="calque-chrono" class="calque" hidden></div>`;
  },
  demonter() { chrono?.detruire(); chrono = null; document.body.classList.remove("sans-defilement"); },
  actions: {
    "pro-niveau"(el, e, ctx) { formulaire[idCourant()].niveau = Number(el.dataset.n); ctx.rafraichir(); },
    "pro-note"(el, e, ctx) { const f = formulaire[idCourant()], n = Number(el.dataset.n); f.note = f.note === n ? null : n; ctx.rafraichir(); },
    "pro-notes"(el) { formulaire[idCourant()].notes = el.value; },
    "pro-enregistrer"(el, e, ctx) {
      const id = idCourant(), f = formulaire[id];
      if (!f.note) return ctx.toast("Note d'abord la difficulté ressentie.");
      const ex = ctx.pros.exercices.find((x) => x.id === id);
      ctx.store.enregistrerPratique(nouvellePratique({ exercice_id: id, niveau: Math.min(f.niveau, ex.niveaux.length), note: f.note, notes: f.notes.trim(), date: dateISO() }));
      const c = niveauConseille(ctx.store.pratiques, ex);
      delete formulaire[id];
      ctx.toast(c.sens === "monter" ? `Bravo : niveau ${c.niveau} la prochaine fois.` : c.sens === "descendre" ? `C'était dur : niveau ${c.niveau} la prochaine fois.` : "Séance enregistrée.");
      ctx.rafraichir();
    },
    async "pro-supprimer"(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Supprimer cette séance ?", texte: "Le niveau conseillé sera recalculé.", ok: "Supprimer", danger: true });
      if (!ok) return;
      ctx.store.supprimerPratique(el.dataset.id);
      ctx.rafraichir();
    },
    "pro-chrono"(el, e, ctx) {
      const id = idCourant(), ex = ctx.pros.exercices.find((x) => x.id === id), k = Number(el.dataset.n);
      const r = niveauPour(ex, k, { materiel: ctx.store.profil.materiel, variables: ctx.tech.gardes[ctx.store.profil.garde].variables });
      const calque = document.getElementById("calque-chrono");
      calque.hidden = false;
      document.body.classList.add("sans-defilement");
      const fermer = () => { chrono?.detruire(); chrono = null; calque.hidden = true; calque.innerHTML = ""; document.body.classList.remove("sans-defilement"); };
      let vocal = null;
      const a = annoncesPour(ex, k);
      if (a) {
        const base = ctx.vocal();
        vocal = { ...base, reserve: a.reserve, reglages: { ...base.reglages, rythme: a.rythme, mode: "numeros" } };
      }
      formulaire[id] ??= { niveau: k, note: null, notes: "" };
      formulaire[id].niveau = k;
      chrono = new ChronoUI(calque, {
        config: normaliser({ prep_s: 10, round_s: r.chrono.round_s, repos_s: r.chrono.repos_s, rounds: r.chrono.rounds, alerte_s: r.chrono.round_s >= 60 ? 10 : 0 }),
        son: ctx.store.profil.son, titre: `${ex.nom} · niveau ${k}`, surFermer: () => { fermer(); ctx.rafraichir(); }, vocal,
      });
    },
  },
};

const idCourant = () => decodeURIComponent(location.hash.slice(1)).replace(/^pro-/, "");
