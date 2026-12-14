// Carnet du club : liste des cours notés et formulaire rapide (30 secondes après le cours).
import { html } from "../dom.js";
import { enTete, dateCourte, noteur } from "../commun.js";
import { TRAVAUX, lireCombo, combosDuClub } from "../../domain/carnet.js";
import { enMots, enChiffres } from "../../domain/annonces.js";
import { nouvelleEntreeClub } from "../../domain/etat.js";
import { dateISO } from "../../domain/jours.js";

const NOMS_TRAVAUX = Object.fromEntries(TRAVAUX.map((t) => [t.id, t.nom]));
let brouillon = null; // entrée en cours d'édition (pas encore enregistrée)

/** Ouvre le formulaire : nouvelle entrée (date) ou entrée existante (id). */
export function ouvrirNote(ctx, { date = dateISO(), id = null } = {}) {
  brouillon = id ? structuredClone(ctx.store.carnet[id]) : nouvelleEntreeClub({ date });
  ctx.aller("club-note");
  scrollTo(0, 0);
}

const oral = (ctx, jetons) => enMots(jetons, { ...ctx.store.profil.vocal, variables: ctx.tech.gardes[ctx.store.profil.garde].variables });

export const carnet = {
  rendre(ctx) {
    const entrees = Object.values(ctx.store.carnet).filter((e) => !e.supprime).sort((a, b) => b.date.localeCompare(a.date) || b.cree - a.cree);
    const combos = combosDuClub(ctx.store.carnet);
    return html`
      ${enTete("Carnet du club", "Ce que tu fais au club", html`<button class="btn principal" data-action="nouvelle-note">Noter un cours</button>`)}
      ${combos.length ? html`<section class="bloc"><h3>Combos appris au club</h3>
        <p class="discret petit">Le coach vocal les annonce pendant tes rounds de shadow.</p>
        <div class="puces">${combos.map((j) => html`<span class="puce">${enChiffres(j)}</span>`)}</div></section>` : ""}
      <section class="bloc">
        ${entrees.length ? entrees.map((e) => html`<button class="ligne-club" data-action="editer-note" data-id="${e.id}">
          <span class="date">${dateCourte(e.date)}</span>
          <span class="txt"><b>${e.travaux.map((t) => NOMS_TRAVAUX[t] ?? t).join(", ") || "Cours"}</b><small>${e.combos.length ? `${e.combos.length} combo${e.combos.length > 1 ? "s" : ""} · ` : ""}${e.notes ? e.notes.slice(0, 80) : ""}</small></span>
          <span class="intensite i${e.intensite ?? 0}">${e.intensite ?? "–"}<small>/10</small></span>
        </button>`) : html`<p class="vide-ligne">Aucun cours noté. Après ton prochain cours, prends 30 secondes pour noter l'intensité et les combos travaillés.</p>`}
      </section>`;
  },
  actions: {
    "nouvelle-note"(el, e, ctx) { ouvrirNote(ctx); },
    "editer-note"(el, e, ctx) { ouvrirNote(ctx, { id: el.dataset.id }); },
  },
};

export const noteClub = {
  rendre(ctx) {
    if (!brouillon) brouillon = nouvelleEntreeClub({ date: dateISO() });
    const b = brouillon;
    const existe = !!ctx.store.carnet[b.id];
    return html`
      <header class="entete"><div><button class="lien retour" data-action="aller" data-route="club">‹ Carnet du club</button><h1>${existe ? "Cours du club" : "Comment s'est passé le club ?"}</h1></div></header>
      <section class="bloc">
        <label class="champ"><span>Date du cours</span><input type="date" value="${b.date}" max="${dateISO()}" data-action="club-date"></label>
        <p>Intensité ressentie${b.intensite ? html` : <b>${b.intensite}/10</b>` : ""}</p>
        ${noteur({ action: "club-intensite", valeur: b.intensite, libelle: "Intensité du cours", echelle: true })}
        <p class="discret petit">À 8/10 ou plus, ta séance perso du lendemain est allégée automatiquement.</p>
        <label class="champ"><span>Durée (minutes)</span><input type="number" inputmode="numeric" min="0" max="300" value="${b.duree_min ?? ""}" data-action="club-duree"></label>
      </section>
      <section class="bloc">
        <h3>Travail du jour</h3>
        <div class="puces">${TRAVAUX.map((t) => html`<button class="puce choix ${b.travaux.includes(t.id) ? "active" : ""}" aria-pressed="${b.travaux.includes(t.id)}" data-action="club-travail" data-t="${t.id}">${t.nom}</button>`)}</div>
      </section>
      <section class="bloc">
        <h3>Combos appris</h3>
        <p class="discret petit">Écris-les comme tu veux : « 1-2-3 », « jab jab direct », « jab au corps, jab », « 1-2 esquive 2 ».</p>
        <div class="ajout-combo"><input type="text" id="combo-texte" placeholder="ex. 1-2 rouler crochet" aria-label="Nouveau combo" enterkeyhint="done"><button class="btn secondaire" data-action="club-ajout-combo">Ajouter</button></div>
        <ul class="combos-club">${b.combos.map((c, i) => html`<li><span><b>${enChiffres(c.jetons)}</b><small>Le coach dira : « ${oral(ctx, c.jetons)} »</small></span><button class="btn-icone" data-action="club-retirer-combo" data-i="${i}" aria-label="Retirer ce combo">✕</button></li>`)}</ul>
      </section>
      <section class="bloc">
        <label class="champ"><span>Notes (corrections du coach, ressenti, ce qui coince)</span><textarea rows="4" data-action="club-notes">${b.notes}</textarea></label>
        <button class="btn principal large" data-action="club-enregistrer">Enregistrer</button>
        ${existe ? html`<button class="btn lien danger" data-action="club-supprimer">Supprimer ce cours</button>` : ""}
      </section>`;
  },
  monter() {
    document.getElementById("combo-texte")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); document.querySelector('[data-action="club-ajout-combo"]')?.click(); }
    });
  },
  actions: {
    "club-date"(el) { if (el.value) brouillon.date = el.value; },
    "club-intensite"(el, e, ctx) { const n = Number(el.dataset.n); brouillon.intensite = brouillon.intensite === n ? null : n; ctx.rafraichir(); },
    "club-duree"(el) { brouillon.duree_min = el.value === "" ? null : Math.max(0, Math.min(300, Number(el.value))); },
    "club-travail"(el, e, ctx) {
      const t = el.dataset.t;
      brouillon.travaux = brouillon.travaux.includes(t) ? brouillon.travaux.filter((x) => x !== t) : [...brouillon.travaux, t];
      ctx.rafraichir();
    },
    "club-notes"(el) { brouillon.notes = el.value; },
    "club-ajout-combo"(el, e, ctx) {
      const champ = document.getElementById("combo-texte");
      const texte = champ.value.trim();
      if (!texte) return;
      const jetons = lireCombo(texte);
      if (!jetons.length) return ctx.toast("Je n'ai pas compris ce combo.");
      brouillon.combos = [...brouillon.combos, { texte, jetons }];
      ctx.rafraichir();
      document.getElementById("combo-texte")?.focus();
    },
    "club-retirer-combo"(el, e, ctx) { brouillon.combos = brouillon.combos.filter((_, i) => i !== Number(el.dataset.i)); ctx.rafraichir(); },
    "club-enregistrer"(el, e, ctx) {
      const champ = document.getElementById("combo-texte");
      if (champ?.value.trim()) { const j = lireCombo(champ.value); if (j.length) brouillon.combos.push({ texte: champ.value.trim(), jetons: j }); }
      if (brouillon.intensite == null) return ctx.toast("Note au moins l'intensité du cours.");
      ctx.store.enregistrerClub(brouillon);
      const dur = brouillon.intensite >= 8;
      brouillon = null;
      ctx.toast(dur ? "Cours enregistré. Cours dur : ta prochaine séance sera allégée." : "Cours enregistré.");
      ctx.aller("club");
    },
    async "club-supprimer"(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Supprimer ce cours ?", texte: "Ses combos ne seront plus annoncés par le coach vocal.", ok: "Supprimer", danger: true });
      if (!ok) return;
      ctx.store.supprimerClub(brouillon.id);
      brouillon = null;
      ctx.aller("club");
    },
  },
};
