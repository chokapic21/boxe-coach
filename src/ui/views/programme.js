import { html } from "../dom.js";
import { difficulteSeance } from "../../domain/difficulte.js";
import { enTeteRetour, nomBloc, TYPES_BLOC, gantsSeance } from "../commun.js";
import { etatSemaine, seanceDuJour, semaineEcoulee } from "../../domain/coach.js";
import { calendrierMois, resumeMois } from "../../domain/calendrier.js";
import { dateCourte } from "../commun.js";
import { placerEnSemaine, texteChangementSemaine } from "./seance.js";
import { dateISO, JOURS, nomJour } from "../../domain/jours.js";

// État d'affichage (non enregistré) : onglet, mois affiché, jour sélectionné.
const vue = { onglet: "calendrier", decalage: 0, jour: null };

function calendrier(ctx) {
  const { store } = ctx, p = store.profil, prog = ctx.prog();
  const auj = new Date();
  const ref = new Date(auj.getFullYear(), auj.getMonth() + vue.decalage, 1);
  // Aujourd'hui : même règle que l'accueil (séance de boxe manquante d'abord, rien un jour de club ou de repos).
  const propAuj = seanceDuJour({ codes: prog.semaine_type.codes, es: etatSemaine(store.logs, p.semaine), aujourdhui: auj, ecoulee: semaineEcoulee(store.logs, p.semaine, auj) });
  const propositionDuJour = propAuj && propAuj.statut !== "option" ? { code: propAuj.code, rattrapage: propAuj.statut === "rattrapage" } : null;
  const cal = calendrierMois(ref.getFullYear(), ref.getMonth(), {
    logs: store.logs, carnet: store.carnet, pratiques: store.pratiques,
    codes: prog.semaine_type.codes, joursClub: p.jours_club, aujourdhui: auj, propositionDuJour,
  });
  const r = resumeMois(cal);
  const choisi = vue.jour ?? dateISO(auj);
  const j = cal.semaines.flat().find((x) => x.iso === choisi);
  const sem = prog.semaines[p.semaine - 1];
  return html`
    <section class="bloc calendrier">
      <div class="mois-tete">
        <button class="btn-icone" data-action="mois" data-d="-1" aria-label="Mois précédent">‹</button>
        <h3>${cal.titre}</h3>
        <button class="btn-icone" data-action="mois" data-d="1" aria-label="Mois suivant">›</button>
      </div>
      <div class="grille-mois">
        ${JOURS.map((n) => html`<span class="jsem">${n.slice(0, 1).toUpperCase()}</span>`)}
        ${cal.semaines.flat().map((d) => {
          const marques = [
            ...d.faites.map((f) => html`<i class="m fait">${f.code}</i>`),
            ...d.club.map(() => html`<i class="m club"></i>`),
            d.prevue ? html`<i class="m prevu">${d.prevue}</i>` : "",
            d.clubPrevu ? html`<i class="m club prevu"></i>` : "",
            d.pros ? html`<i class="m pro"></i>` : "",
          ];
          return html`<button class="jcal ${d.dansMois ? "" : "hors"} ${d.aujourdhui ? "auj" : ""} ${d.iso === choisi ? "choisi" : ""}" data-action="jour-cal" data-iso="${d.iso}">
            <span class="n">${d.jour}</span><span class="marques">${marques}</span></button>`;
        })}
      </div>
      <p class="legende"><span><i class="m fait">A</i> faite</span><span><i class="m prevu">A</i> prévue</span><span><i class="m club"></i> club</span><span><i class="m pro"></i> exercice pro</span></p>
      <p class="legende">A = technique · B = physique et cardio · C = course et mobilité</p>
      <p class="discret petit">Ce mois-ci : ${r.seances} séance${r.seances > 1 ? "s" : ""}, ${r.club} cours de club, ${r.jours} jour${r.jours > 1 ? "s" : ""} actif${r.jours > 1 ? "s" : ""}.</p>
    </section>
    ${j ? detailJour(ctx, j, sem) : ""}`;
}

function detailJour(ctx, j, sem) {
  const lignes = [];
  for (const f of j.faites) lignes.push(html`<li><span>Séance ${f.code} : ${f.titre}</span><span>${f.note != null ? `${f.note.toFixed(1)}/10` : "✓"}</span></li>`);
  for (const c of j.club) lignes.push(html`<li><span>Cours de club${c.travaux.length ? ` · ${c.travaux.join(", ")}` : ""}</span><span>${c.intensite ? `${c.intensite}/10` : "✓"}</span></li>`);
  if (j.pros) lignes.push(html`<li><span>Exercice${j.pros > 1 ? "s" : ""} des pros</span><span>${j.pros}</span></li>`);
  if (j.clubPrevu) lignes.push(html`<li class="discret"><span>Club prévu</span><span></span></li>`);
  const se = j.prevue ? sem?.seances.find((x) => x.code === j.prevue) : null;
  const footing = j.rattrapage && ctx.prog().semaine_type.codes[nomJour(new Date())] === "C" && !etatSemaine(ctx.store.logs, ctx.store.profil.semaine).C ? sem?.seances.find((x) => x.code === "C") : null;
  return html`<section class="bloc">
    <h3>${j.aujourdhui ? "Aujourd'hui" : dateCourte(j.iso)}</h3>
    ${lignes.length ? html`<ul class="histo-blocs">${lignes}</ul>` : ""}
    ${se ? html`<p>${j.rattrapage ? "À rattraper" : "Prévu"} : <b>Séance ${se.code} : ${se.titre}</b> <span class="discret">· ${se.duree_estimee_min} min</span> ${gantsSeance(se)}</p>
      ${j.aujourdhui ? html`<button class="btn principal large" data-action="commencer" data-seance="${se.id}">Commencer</button>` : ""}
      ${footing ? html`<button class="btn lien" data-action="commencer" data-seance="${footing.id}">Faire plutôt la course prévue (séance C)</button>` : ""}` : ""}
    ${!lignes.length && !se ? html`<p class="discret">${j.passe ? "Rien de noté ce jour-là." : "Repos."}</p>` : ""}
  </section>`;
}

export const programme = {
  rendre(ctx) {
    const prog = ctx.prog(), p = ctx.store.profil;
    const onglets = html`<div class="segments biblio">
        <button class="${vue.onglet === "calendrier" ? "active" : ""}" aria-pressed="${vue.onglet === "calendrier"}" data-action="onglet-prog" data-o="calendrier">Calendrier</button>
        <button class="${vue.onglet === "semaines" ? "active" : ""}" aria-pressed="${vue.onglet === "semaines"}" data-action="onglet-prog" data-o="semaines">Les 8 semaines</button></div>`;
    if (vue.onglet === "calendrier") return html`${enTeteRetour("Programme", `Semaine ${p.semaine}/8${(p.cycle ?? 1) > 1 ? ` · cycle ${p.cycle}` : ""}`)}${onglets}${calendrier(ctx)}`;
    return html`
      ${enTeteRetour("Programme", "8 semaines en complément du club")}
      ${onglets}
      <details class="replie"><summary>Ta semaine type</summary>
        <ul class="semaine-type">${Object.entries(prog.semaine_type.planning).map(([j, v]) => html`<li class="${v === "Repos" ? "discret" : ""}"><span class="j">${j}</span><span>${v}</span></li>`)}</ul>
        ${prog.semaine_type.alertes.map((a) => html`<p class="alerte-ligne">${a}</p>`)}
        <p class="discret petit">Les jours de club et le matériel se règlent dans le <button class="lien" data-action="aller" data-route="profil">profil</button>. Le planning se recalcule tout seul.</p>
      </details>
      ${prog.semaines.map((s) => {
        const es = etatSemaine(ctx.store.logs, s.numero);
        const courante = s.numero === p.semaine;
        return html`<details class="semaine-prog ${courante ? "courante" : ""}" ${courante ? "open" : ""}>
          <summary><span class="num">S${s.numero}</span><span class="txt"><b>${s.titre}</b><small>${s.phase}${courante ? " · en cours" : es.complete ? " · faite" : ""}</small></span></summary>
          <p>${s.objectif}</p>
          ${s.seances.map((se) => html`<div class="seance-prog">
            <div class="titre-bloc"><h4>Séance ${se.code} : ${se.titre}${se.combat ? html` <span class="badge ajuste">prépa combat</span>` : ""}</h4><span class="discret">${se.duree_estimee_min} min</span></div>
            <p class="ligne-gants discret petit">${gantsSeance(se)}<span>${difficulteSeance(se)?.mot ?? ""}</span></p>
            <ol>${se.blocs.map((b) => html`<li><span class="type">${TYPES_BLOC[b.type] ?? b.type}</span> ${nomBloc(b, ctx)} <span class="discret">· ${b.format} · cible ${b.difficulte_cible}/10</span>${b.remplace ? html` <span class="badge">adapté</span>` : ""}${b.affute ? html` <span class="badge">affûtage</span>` : ""}${b.renfort ? html` <span class="badge ajuste">cycle ${p.cycle ?? 1} +${b.renfort}</span>` : ""}${b.ajuste ? html` <span class="badge ajuste">ajusté ${b.ajuste > 0 ? "+" : "−"}${Math.abs(b.ajuste)}</span>` : ""}</li>`)}</ol>
            <button class="btn ${courante ? "principal" : "secondaire"}" data-action="commencer" data-seance="${se.id}">${es[se.code] ? "Refaire" : "Commencer"} la séance ${se.code}</button>
          </div>`)}
          <p class="critere"><b>Critère pour passer à la suite :</b> ${s.critere_validation}</p>
          ${!courante ? html`<button class="lien" data-action="choisir-semaine" data-n="${s.numero}">Me placer en semaine ${s.numero}</button>` : ""}
        </details>`;
      })}
      <p class="discret petit marge">${prog.avertissement}</p>`;
  },
  actions: {
    "onglet-prog"(el, e, ctx) { vue.onglet = el.dataset.o; ctx.rafraichir(); },
    mois(el, e, ctx) { vue.decalage += Number(el.dataset.d); vue.jour = null; ctx.rafraichir(); },
    "jour-cal"(el, e, ctx) { vue.jour = el.dataset.iso; ctx.rafraichir(); },
    async "choisir-semaine"(el, e, ctx) {
      const n = Number(el.dataset.n);
      if (!(await ctx.dialogue({ titre: `Te placer en semaine ${n} ?`, texte: texteChangementSemaine(ctx, n), ok: `Semaine ${n}` }))) return;
      placerEnSemaine(ctx, n);
      ctx.toast(`Tu es maintenant en semaine ${el.dataset.n}.`);
      ctx.rafraichir();
    },
  },
};
