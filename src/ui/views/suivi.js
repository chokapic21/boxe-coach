import { html } from "../dom.js";
import { enTete, dateCourte, TYPES_BLOC, nomBloc } from "../commun.js";
import { stats, seancesTerminees, noteMoyenne, ecartSeance } from "../../domain/coach.js";
import { niveauConseille, pratiquesDe } from "../../domain/pros.js";
import { statsAvancees } from "../../domain/stats.js";
import { TRAVAUX } from "../../domain/carnet.js";
import { serieRessenti, serieClub, seriesTests, geometrieCourbe, historique as histoUnifie, TYPES_HISTORIQUE } from "../../domain/analyse.js";
import { brut } from "../dom.js";

const ecartTexte = (e) => (e == null ? "" : e >= 2 ? "bien plus dur que prévu" : e >= 1 ? "un peu plus dur que prévu" : e <= -2 ? "bien plus facile que prévu" : e <= -1 ? "un peu plus facile que prévu" : "conforme à la cible");

const vue = { onglet: "progres", filtre: null };
const LIB_TRAVAUX = Object.fromEntries(TRAVAUX.map((t) => [t.id, t.nom.toLowerCase()]));
const TENDANCE = {
  "plus-facile": "Tes dernières séances te paraissent plus faciles qu'avant : tu progresses.",
  "plus-dur": "Tes dernières séances te paraissent plus dures qu'avant : pense à la récupération.",
  stable: "Ton ressenti est stable d'une séance à l'autre.",
  debut: "Encore quelques séances et je pourrai comparer.",
};

/**
 * Petite courbe SVG (dessinée par l'app, marche hors connexion).
 * @param {{valeurs:(number|null)[], classe:string}[]} series  @param {string[]} etiquettes une par point
 */
function courbe(series, etiquettes, { min = 0, max = 10, titre = "", graduations = [0, 5, 10] } = {}) {
  const L = 300, H = 110;
  const geo = series.map((s) => ({ ...s, ...geometrieCourbe(s.valeurs, { largeur: L, hauteur: H, min, max }) }));
  const yDe = (v) => H - 6 - ((v - min) * (H - 12)) / (max - min || 1);
  const svg = `<svg viewBox="0 0 ${L} ${H}" class="courbe" role="img" aria-label="${titre.replace(/"/g, "")}">`
    + graduations.map((g) => `<line class="grille" x1="0" x2="${L}" y1="${yDe(g)}" y2="${yDe(g)}"/><text class="grad" x="2" y="${yDe(g) - 2}">${g}</text>`).join("")
    + geo.map((g) => `<path class="${g.classe}" d="${g.chemin}"/>` + g.points.map((p) => `<circle class="${g.classe}" cx="${p.x}" cy="${p.y}" r="3"/>`).join("")).join("")
    + `</svg>`;
  return html`<figure class="graphe">${brut(svg)}<figcaption class="axe"><span>${etiquettes[0] ?? ""}</span><span>${etiquettes.at(-1) ?? ""}</span></figcaption></figure>`;
}

const pasAssez = (n, quoi) => html`<p class="discret petit">Encore ${n} ${quoi} et la courbe apparaîtra.</p>`;

function progres(ctx) {
  const { store } = ctx, prog = ctx.prog();
  const st = stats(store.logs);
  const sa = statsAvancees({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques });
  const max = Math.max(1, ...sa.semaines.map((w) => w.seances + w.club));
  const ressenti = serieRessenti(store.logs).slice(-12);
  const avecNote = ressenti.filter((r) => r.note != null);
  const fatigues = ressenti.filter((r) => r.fatigue != null);
  const club = serieClub(store.carnet).slice(-12);
  const clubNotes = club.filter((c) => c.intensite != null);
  const tests = seriesTests(store.logs);
  const etiq = (xs) => xs.map((x) => dateCourte(x.date));
  return html`
    <section class="famille mesures">
      <p class="famille-titre"><b>Tes mesures</b><span>ce que l'app a compté</span></p>
      <section class="tuiles trois">
        <div class="tuile"><b>${st.total}</b><span>${st.total > 1 ? "séances" : "séance"}</span></div>
        <div class="tuile"><b>${sa.club.cours}</b><span>${sa.club.cours > 1 ? "cours de club" : "cours de club"}</span></div>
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
      <section class="bloc"><h3>Tests physiques</h3>
        ${Object.keys(tests).length ? Object.entries(tests).map(([id, ms]) => {
          const d = prog.testsParId[id], u = d?.unite ?? "";
          const vals = ms.map((m) => m.valeur);
          return html`<div class="test-physique"><p><b>${d?.nom ?? id}</b> <span class="discret">${ms.length > 1 ? html`S${ms[0].semaine} ${ms[0].valeur} → <b>S${ms.at(-1).semaine} ${ms.at(-1).valeur}</b> ${u}` : html`S${ms[0].semaine} : ${ms[0].valeur} ${u}`}</span></p>
            ${ms.length > 1 ? courbe([{ valeurs: vals, classe: "mesure" }], etiq(ms), { min: 0, max: Math.max(...vals) * 1.2 || 1, titre: d?.nom ?? id, graduations: [0] }) : ""}
          </div>`;
        }) : html`<p class="discret">Aucun test chiffré pour l'instant. Les tests sont prévus en semaine 1 et en semaine 8 du programme.</p>`}
      </section>
    </section>

    <section class="famille ressenti">
      <p class="famille-titre"><b>Ton ressenti</b><span>ce que tu as noté, sur 10</span></p>
      <section class="bloc"><h3>Difficulté des séances</h3>
        ${avecNote.length >= 2 ? html`
          <p class="legende"><span><i class="m trait note"></i> ressentie</span><span><i class="m trait cible"></i> visée par le programme</span></p>
          ${courbe([{ valeurs: ressenti.map((r) => r.cible), classe: "cible" }, { valeurs: ressenti.map((r) => r.note), classe: "note" }], etiq(ressenti), { titre: "Difficulté ressentie et visée" })}
          ${sa.tendance ? html`<p>${TENDANCE[sa.tendance.sens]}</p>` : ""}` : pasAssez(2 - avecNote.length, avecNote.length === 1 ? "séance notée" : "séances notées")}
      </section>
      <section class="bloc"><h3>Fatigue avant la séance</h3>
        ${fatigues.length >= 2 ? html`${courbe([{ valeurs: ressenti.map((r) => r.fatigue), classe: "fatigue" }], etiq(ressenti), { titre: "Fatigue avant la séance" })}
          ${sa.fatigue != null ? html`<p class="discret">Moyenne sur tes 5 dernières séances : <b>${sa.fatigue}/10</b></p>` : ""}` : pasAssez(2 - fatigues.length, fatigues.length === 1 ? "fatigue notée" : "fatigues notées")}
      </section>
      <section class="bloc">
        <button class="titre-bloc lien-bloc" data-action="aller" data-route="club"><h3>Intensité du club</h3><span class="discret">carnet ›</span></button>
        ${clubNotes.length >= 2 ? courbe([{ valeurs: club.map((c) => c.intensite), classe: "club" }], etiq(club), { titre: "Intensité des cours de club" }) : pasAssez(2 - clubNotes.length, clubNotes.length === 1 ? "cours noté" : "cours notés")}
        ${sa.club.travaux.length ? html`<p class="discret">Le plus travaillé au club : ${sa.club.travaux.map((t) => `${LIB_TRAVAUX[t.id] ?? t.id} (${t.n})`).join(", ")}.</p>` : ""}
      </section>
      ${prosPratiques(ctx)}
    </section>

    ${sa.repartition.length ? html`<details class="replie"><summary>Où va ton temps</summary>
      <ul class="repartition">${sa.repartition.map((r) => html`<li><span>${TYPES_BLOC[r.type] ?? r.type}</span><span class="jauge"><i style="width:${r.part}%"></i></span><span class="discret">${r.minutes} min</span></li>`)}</ul>
      <p class="discret petit">Durées prévues par le programme pour les exercices faits : elles ne sont pas chronométrées.</p>
    </details>` : ""}`;
}

function ligneSeance(l, ctx) {
  const m = noteMoyenne(l), e = ecartSeance(l);
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(l.date)}</span><span class="txt"><b>S${l.semaine} · Séance ${l.code}</b><small>${l.titre}${m != null ? ` · ${m.toFixed(1)}/10, ${ecartTexte(e)}` : ""}</small></span></summary>
    ${l.fatigue_avant ? html`<p class="discret">Fatigue avant : ${l.fatigue_avant}/10${l.douleur ? " · douleur signalée" : ""}</p>` : ""}
    <ul class="histo-blocs">${l.blocs.map((b) => html`<li><span>${b.def ? nomBloc(b.def, ctx) : TYPES_BLOC[b.type]}</span><span class="${b.note != null && b.note - b.cible >= 2 ? "dur" : ""}">${b.note != null ? `${b.note}/10` : "–"} <small class="discret">cible ${b.cible}</small></span></li>`)}</ul>
    ${l.commentaire ? html`<p class="citation">${l.commentaire}</p>` : ""}
    ${l.critere_valide ? html`<p class="ok">Critère de la semaine validé</p>` : ""}
    <button class="btn lien danger" data-action="supprimer" data-id="${l.id}">Supprimer cette séance</button>
  </details>`;
}

function ligneClub(e) {
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(e.date)}</span><span class="txt"><b>Club</b><small>${(e.travaux ?? []).map((t) => LIB_TRAVAUX[t] ?? t).join(", ") || "cours"}${e.intensite != null ? ` · intensité ${e.intensite}/10` : ""}</small></span></summary>
    ${e.duree_min ? html`<p class="discret">Durée : ${e.duree_min} min</p>` : ""}
    ${e.combos?.length ? html`<p class="discret">Combos : ${e.combos.map((c) => c.texte ?? c).join(" · ")}</p>` : ""}
    ${e.notes ? html`<p class="citation">${e.notes}</p>` : ""}
    <button class="btn lien" data-action="aller" data-route="club">Voir le carnet du club</button>
  </details>`;
}

function lignePro(p, ctx) {
  const ex = ctx.pros.exercices.find((x) => x.id === p.exercice_id);
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(p.date)}</span><span class="txt"><b>${ex?.nom ?? p.exercice_id}</b><small>Exercice des pros · niveau ${p.niveau}${p.note != null ? ` · ${p.note}/10` : ""}</small></span></summary>
    ${p.notes ? html`<p class="citation">${p.notes}</p>` : ""}
    <button class="btn lien" data-action="aller" data-route="pro-${p.exercice_id}">Voir l'exercice</button>
  </details>`;
}

function historique(ctx) {
  const { store } = ctx;
  const lignes = histoUnifie({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques, type: vue.filtre });
  return html`<div class="puces filtres-histo" role="group" aria-label="Filtrer l'historique">
      <button class="puce ${!vue.filtre ? "active" : ""}" aria-pressed="${!vue.filtre}" data-action="filtre-histo" data-t="">Tout</button>
      ${Object.entries(TYPES_HISTORIQUE).map(([t, nom]) => html`<button class="puce ${vue.filtre === t ? "active" : ""}" aria-pressed="${vue.filtre === t}" data-action="filtre-histo" data-t="${t}">${nom}</button>`)}
    </div>
    <section class="bloc">
    ${lignes.length ? lignes.map((x) => (x.type === "seance" ? ligneSeance(x.objet, ctx) : x.type === "club" ? ligneClub(x.objet) : lignePro(x.objet, ctx)))
      : html`<p class="vide-ligne">${vue.filtre ? "Rien de ce type pour l'instant." : "Rien d'enregistré pour l'instant. Ta première séance apparaîtra ici."}</p>`}
  </section>`;
}

export const suivi = {
  rendre(ctx) {
    return html`
      ${enTete("Progrès", "Ta progression")}
      <div class="segments biblio">
        <button class="${vue.onglet === "progres" ? "active" : ""}" aria-pressed="${vue.onglet === "progres"}" data-action="onglet-suivi" data-o="progres">Tableau de bord</button>
        <button class="${vue.onglet === "historique" ? "active" : ""}" aria-pressed="${vue.onglet === "historique"}" data-action="onglet-suivi" data-o="historique">Historique</button>
      </div>
      ${vue.onglet === "progres" ? progres(ctx) : historique(ctx)}`;
  },
  actions: {
    "onglet-suivi"(el, e, ctx) { vue.onglet = el.dataset.o; ctx.rafraichir(); },
    "filtre-histo"(el, e, ctx) { vue.filtre = el.dataset.t || null; ctx.rafraichir(); },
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
