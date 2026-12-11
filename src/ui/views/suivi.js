import { html } from "../dom.js";
import { enTete, dateCourte, TYPES_BLOC, nomBloc } from "../commun.js";
import { stats, seancesTerminees, noteMoyenne, ecartSeance } from "../../domain/coach.js";
import { niveauConseille, pratiquesDe } from "../../domain/pros.js";
import { statsAvancees } from "../../domain/stats.js";
import { TRAVAUX } from "../../domain/carnet.js";

const ecartTexte = (e) => (e == null ? "" : e >= 2 ? "bien plus dur que prévu" : e >= 1 ? "un peu plus dur que prévu" : e <= -2 ? "bien plus facile que prévu" : e <= -1 ? "un peu plus facile que prévu" : "conforme à la cible");

const vue = { onglet: "progres" };
const LIB_TRAVAUX = Object.fromEntries(TRAVAUX.map((t) => [t.id, t.nom.toLowerCase()]));
const TENDANCE = {
  "plus-facile": "Tes dernières séances te paraissent plus faciles qu'avant : tu progresses.",
  "plus-dur": "Tes dernières séances te paraissent plus dures qu'avant : pense à la récupération.",
  stable: "Ton ressenti est stable d'une séance à l'autre.",
  debut: "Encore quelques séances et je pourrai comparer.",
};

function progres(ctx) {
  const { store } = ctx, prog = ctx.prog();
  const st = stats(store.logs);
  const sa = statsAvancees({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques });
  const max = Math.max(1, ...sa.semaines.map((w) => w.seances + w.club));
  const derniers = seancesTerminees(store.logs).slice(-12);
  return html`
    <section class="tuiles trois">
      <div class="tuile"><b>${st.total}</b><span>${st.total > 1 ? "séances" : "séance"}</span></div>
      <div class="tuile"><b>${Math.floor(st.minutes / 60)}h${String(st.minutes % 60).padStart(2, "0")}</b><span>d'entraînement</span></div>
      <div class="tuile"><b>${sa.serie}</b><span>${sa.serie > 1 ? "semaines" : "semaine"} d'affilée</span></div>
    </section>
    <section class="bloc">
      <h3>Entraînements par semaine</h3>
      <p class="legende"><span><i class="m carre seance"></i> séances</span><span><i class="m carre club"></i> club</span></p>
      <div class="volume" role="img" aria-label="Séances et cours de club des 8 dernières semaines">${sa.semaines.map((w, i) => html`
        <div class="col" title="Semaine du ${dateCourte(w.lundi)} : ${w.seances} séance${w.seances > 1 ? "s" : ""}, ${w.club} club">
          <span class="val">${w.seances + w.club || ""}</span>
          <div class="pile">${w.club ? html`<i class="club" style="height:${(w.club / max) * 100}%"></i>` : ""}${w.seances ? html`<i class="seance" style="height:${(w.seances / max) * 100}%"></i>` : ""}</div>
          <span class="lab">${i === sa.semaines.length - 1 ? "cette" : `${Number(w.lundi.slice(8))}/${Number(w.lundi.slice(5, 7))}`}</span>
        </div>`)}</div>
    </section>
    ${sa.tendance ? html`<section class="bloc"><h3>Ressenti</h3>
      <p>${TENDANCE[sa.tendance.sens]}</p>
      ${derniers.length ? html`<div class="barres">${derniers.map((l) => {
        const m = noteMoyenne(l), e = ecartSeance(l);
        return html`<div class="barre" title="${dateCourte(l.date)}"><span class="val">${m == null ? "–" : m.toFixed(1)}</span><i class="${e != null && e >= 2 ? "dur" : e != null && e <= -2 ? "facile" : ""}" style="height:${m == null ? 2 : m * 10}%"></i><span class="lab">${l.code}</span></div>`;
      })}</div><p class="discret petit">Difficulté moyenne /10 de chaque séance. Rouge : nettement plus dur que la cible, vert : nettement plus facile.</p>` : ""}
      ${sa.fatigue != null ? html`<p class="discret">Fatigue moyenne avant tes 5 dernières séances : <b>${sa.fatigue}/10</b></p>` : ""}
    </section>` : ""}
    ${sa.repartition.length ? html`<section class="bloc"><h3>Où va ton temps</h3>
      <ul class="repartition">${sa.repartition.map((r) => html`<li><span>${TYPES_BLOC[r.type] ?? r.type}</span><span class="jauge"><i style="width:${r.part}%"></i></span><span class="discret">${r.minutes} min</span></li>`)}</ul>
    </section>` : ""}
    ${sa.tests.length ? html`<section class="bloc"><h3>Tests physiques</h3>
      <ul class="histo-blocs">${sa.tests.map((t) => {
        const d = prog.testsParId[t.id], u = d?.unite ?? "";
        const f = (x) => (x.v === true ? "fait" : `${x.v} ${u}`);
        return html`<li><span>${d?.nom ?? t.id}</span><span>${t.mesures > 1 ? html`S${t.premier.semaine} ${f(t.premier)} → <b>S${t.dernier.semaine} ${f(t.dernier)}</b>` : html`S${t.dernier.semaine} ${f(t.dernier)}`}</span></li>`;
      })}</ul></section>` : ""}
    <section class="bloc">
      <button class="titre-bloc lien-bloc" data-action="aller" data-route="club"><h3>Club</h3><span class="discret">carnet ›</span></button>
      <p>${sa.club.cours} cours noté${sa.club.cours > 1 ? "s" : ""}${sa.club.intensite != null ? html`, intensité moyenne <b>${sa.club.intensite}/10</b>` : ""}.</p>
      ${sa.club.travaux.length ? html`<p class="discret">Le plus travaillé : ${sa.club.travaux.map((t) => `${LIB_TRAVAUX[t.id] ?? t.id} (${t.n})`).join(", ")}.</p>` : ""}
    </section>
    ${prosPratiques(ctx)}`;
}

function historique(ctx) {
  const faites = seancesTerminees(ctx.store.logs).reverse();
  return html`<section class="bloc">
    ${faites.length ? faites.map((l) => {
      const m = noteMoyenne(l), e = ecartSeance(l);
      return html`<details class="histo">
        <summary><span class="date">${dateCourte(l.date)}</span><span class="txt"><b>S${l.semaine} · Séance ${l.code}</b><small>${l.titre}${m != null ? ` · ${m.toFixed(1)}/10, ${ecartTexte(e)}` : ""}</small></span></summary>
        ${l.fatigue_avant ? html`<p class="discret">Fatigue avant : ${l.fatigue_avant}/10${l.douleur ? " · douleur signalée" : ""}</p>` : ""}
        <ul class="histo-blocs">${l.blocs.map((b) => html`<li><span>${b.def ? nomBloc(b.def, ctx) : TYPES_BLOC[b.type]}</span><span class="${b.note != null && b.note - b.cible >= 2 ? "dur" : ""}">${b.note != null ? `${b.note}/10` : "–"} <small class="discret">cible ${b.cible}</small></span></li>`)}</ul>
        ${l.commentaire ? html`<p class="citation">${l.commentaire}</p>` : ""}
        ${l.critere_valide ? html`<p class="ok">Critère de la semaine validé</p>` : ""}
        <button class="btn lien danger" data-action="supprimer" data-id="${l.id}">Supprimer cette séance</button>
      </details>`;
    }) : html`<p class="vide-ligne">Aucune séance terminée pour l'instant. Ta première séance apparaîtra ici.</p>`}
  </section>`;
}

export const suivi = {
  rendre(ctx) {
    return html`
      ${enTete("Progrès", "Ta progression")}
      <div class="segments biblio">
        <button class="${vue.onglet === "progres" ? "active" : ""}" aria-pressed="${vue.onglet === "progres"}" data-action="onglet-suivi" data-o="progres">Progrès</button>
        <button class="${vue.onglet === "historique" ? "active" : ""}" aria-pressed="${vue.onglet === "historique"}" data-action="onglet-suivi" data-o="historique">Historique</button>
      </div>
      ${vue.onglet === "progres" ? progres(ctx) : historique(ctx)}`;
  },
  actions: {
    "onglet-suivi"(el, e, ctx) { vue.onglet = el.dataset.o; ctx.rafraichir(); },
    async supprimer(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Supprimer cette séance ?", texte: "Elle disparaîtra de l'historique et des statistiques.", ok: "Supprimer", danger: true });
      if (!ok) return;
      ctx.store.supprimerLog(el.dataset.id);
      ctx.rafraichir();
    },
  },
};

function prosPratiques(ctx) {
  const faits = ctx.pros.exercices.map((e) => ({ e, ps: pratiquesDe(ctx.store.pratiques, e.id) })).filter((x) => x.ps.length);
  if (!faits.length) return "";
  return html`<section class="bloc"><h3>Exercices des pros</h3>
    <ul class="histo-blocs">${faits.map(({ e, ps }) => {
      const c = niveauConseille(ctx.store.pratiques, e);
      return html`<li><button class="lien-ligne" data-action="aller" data-route="pro-${e.id}">${e.nom}</button><span>${ps.length} fois · niveau ${c.niveau}/${e.niveaux.length}${c.sens === "monter" ? " ↑" : c.sens === "descendre" ? " ↓" : ""}</span></li>`;
    })}</ul></section>`;
}
