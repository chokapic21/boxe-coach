import { html } from "../dom.js";
import { enTeteRetour } from "../commun.js";
import { normaliser, mmss } from "../../domain/chrono.js";
import { ChronoUI } from "../chrono-ui.js";
import { RYTHMES, enMots, enChiffres } from "../../domain/annonces.js";
import { dire, debloquerVoix, voixDisponible } from "../voix.js";
import { lireAudio, VOLUME_MIN } from "../../domain/audio.js";

const PRESETS = [
  { nom: "Débutant", c: { round_s: 120, repos_s: 60, rounds: 3 } },
  { nom: "Amateur", c: { round_s: 180, repos_s: 60, rounds: 3 } },
  { nom: "Pro", c: { round_s: 180, repos_s: 60, rounds: 12 } },
  { nom: "Corde", c: { round_s: 180, repos_s: 30, rounds: 3 } },
  { nom: "Intervalles 30/30", c: { round_s: 30, repos_s: 30, rounds: 10 } },
];
const REGLAGES = [
  { k: "round_s", nom: "Round", pas: 15, fmt: mmss },
  { k: "repos_s", nom: "Repos", pas: 15, fmt: mmss },
  { k: "rounds", nom: "Rounds", pas: 1, fmt: String },
  { k: "prep_s", nom: "Préparation", pas: 5, fmt: mmss },
  { k: "alerte_s", nom: "Alerte avant la fin", pas: 5, fmt: (s) => (s ? `${s} s` : "aucune") },
];

let chrono = null;
const monterChrono = (ctx) => {
  chrono?.detruire();
  const el = document.getElementById("zone-chrono");
  if (el) chrono = new ChronoUI(el, { config: normaliser(ctx.store.profil.chrono), son: ctx.store.profil.son, vocal: ctx.vocal() });
};

export const chronoVue = {
  rendre(ctx) {
    const c = normaliser(ctx.store.profil.chrono);
    return html`
      ${enTeteRetour("Chrono", "Rounds et récupération")}
      <div id="zone-chrono"></div>
      <section class="bloc">
        <div class="puces defile">${PRESETS.map((p, i) => {
          const actif = p.c.round_s === c.round_s && p.c.repos_s === c.repos_s && p.c.rounds === c.rounds;
          return html`<button class="puce ${actif ? "active" : ""}" data-action="preset" data-i="${i}">${p.nom}<small>${p.c.rounds} × ${mmss(p.c.round_s)}</small></button>`;
        })}</div>
        <details class="replie"><summary>Régler moi-même</summary>
        <div class="reglages">${REGLAGES.map((r) => html`<div class="reglage">
          <span>${r.nom}</span>
          <div class="stepper">
            <button data-action="pas" data-k="${r.k}" data-d="${-r.pas}" aria-label="${r.nom} moins">−</button>
            <output>${r.fmt(c[r.k])}</output>
            <button data-action="pas" data-k="${r.k}" data-d="${r.pas}" aria-label="${r.nom} plus">+</button>
          </div></div>`)}</div>
        </details>
        <label class="interrupteur"><input type="checkbox" data-action="son" ${ctx.store.profil.son ? "checked" : ""}><span>Son (cloche et bips)</span></label>
        ${audioReglages(ctx)}
      </section>
      ${vocalReglages(ctx)}
      <p class="discret petit">Sur iPhone, laisse l'écran allumé et le mode silencieux coupé pour entendre la cloche et la voix.</p>`;
  },
  monter(ctx) { monterChrono(ctx); },
  demonter() { chrono?.detruire(); chrono = null; },
  actions: {
    preset(el, e, ctx) {
      if (chrono?.h.enMarche) return ctx.toast("Mets le chrono en pause pour changer de réglage.");
      ctx.store.majProfil({ chrono: { ...ctx.store.profil.chrono, ...PRESETS[Number(el.dataset.i)].c } });
      ctx.rafraichir();
    },
    pas(el, e, ctx) {
      if (chrono?.h.enMarche) return ctx.toast("Mets le chrono en pause pour changer de réglage.");
      const c = normaliser(ctx.store.profil.chrono);
      c[el.dataset.k] += Number(el.dataset.d);
      ctx.store.majProfil({ chrono: normaliser(c) });
      ctx.rafraichir();
    },
    "vocal-actif"(el, e, ctx) { majVocal(ctx, { actif: el.checked }); },
    "vocal-cotes"(el, e, ctx) { majVocal(ctx, { cotes: el.checked }); },
    "vocal-rythme"(el, e, ctx) { majVocal(ctx, { rythme: el.dataset.r }); },
    "vocal-mode"(el, e, ctx) { majVocal(ctx, { mode: el.dataset.m }); },
    "vocal-test"(el, e, ctx) {
      const v = ctx.vocal();
      const a = v.reserve.slice().sort((x, y) => y.jetons.length - x.jetons.length)[0];
      if (!a) return;
      debloquerVoix();
      if (!dire(enMots(a.jetons, { ...v.reglages, variables: v.variables }))) ctx.toast("La voix n'est pas disponible dans ce navigateur : les annonces s'affichent à l'écran.");
    },
    musique(el, e, ctx) { ctx.store.majProfil({ audio: { ...lireAudio(ctx.store.profil.audio), musique: el.checked } }); ctx.rafraichir(); },
    volume(el, e, ctx) {
      // Pas de rafraîchissement de l'écran pendant que le doigt glisse : on met juste le chiffre à jour.
      const volume = Number(el.value);
      ctx.store.majProfil({ audio: { ...lireAudio(ctx.store.profil.audio), volume } });
      const sortie = document.getElementById("volume-coach-val");
      if (sortie) sortie.textContent = `${volume} %`;
    },
    son(el, e, ctx) { ctx.store.majProfil({ son: el.checked }); if (chrono) chrono.o.son = el.checked; },
  },
};

function audioReglages(ctx) {
  const a = lireAudio(ctx.store.profil.audio);
  return html`<label class="interrupteur"><input type="checkbox" data-action="musique" ${a.musique ? "checked" : ""}><span>Garder ma musique (Spotify, Apple Music…) sous la voix et la cloche</span></label>
    <div class="reglage-volume">
      <label for="volume-coach">Volume du coach</label>
      <output id="volume-coach-val" for="volume-coach">${a.volume} %</output>
      <input type="range" id="volume-coach" min="${VOLUME_MIN}" max="100" step="10" value="${a.volume}" data-action="volume">
    </div>
    ${a.musique ? html`<p class="discret petit">Lance ta musique avant le chrono. Si elle couvre la voix, baisse-la dans Spotify ou monte le volume du coach.</p>` : ""}`;
}

function majVocal(ctx, patch) {
  if (chrono?.h.enMarche) return ctx.toast("Mets le chrono en pause pour changer de réglage.");
  ctx.store.majProfil({ vocal: { ...ctx.store.profil.vocal, ...patch } });
  ctx.rafraichir();
}

function vocalReglages(ctx) {
  const v = ctx.store.profil.vocal;
  const r = ctx.vocal();
  const club = r.reserve.filter((a) => a.source === "club").length;
  return html`<section class="bloc">
    <h3>Coach vocal</h3>
    <label class="interrupteur"><input type="checkbox" data-action="vocal-actif" ${v.actif ? "checked" : ""}><span>Annoncer des combinaisons pendant les rounds</span></label>
    <details class="replie"><summary>Réglages de la voix</summary>
    <p class="etiquette-reglage">Rythme</p>
    <div class="segments">${Object.entries(RYTHMES).map(([id, x]) => html`<button class="${v.rythme === id ? "active" : ""}" aria-pressed="${v.rythme === id}" data-action="vocal-rythme" data-r="${id}">${x.nom}</button>`)}</div>
    <p class="etiquette-reglage">Annoncer</p>
    <div class="segments">
      <button class="${v.mode === "noms" ? "active" : ""}" aria-pressed="${v.mode === "noms"}" data-action="vocal-mode" data-m="noms">Les noms (jab, direct)</button>
      <button class="${v.mode === "numeros" ? "active" : ""}" aria-pressed="${v.mode === "numeros"}" data-action="vocal-mode" data-m="numeros">Les numéros (un, deux)</button>
    </div>
    <label class="interrupteur"><input type="checkbox" data-action="vocal-cotes" ${v.cotes ? "checked" : ""}><span>Préciser le bras selon ta garde (« crochet du droit »)</span></label>
    <p class="discret petit">${r.reserve.length} appels possibles en semaine ${ctx.store.profil.semaine}${club ? `, dont ${club} appris au club` : ""} : ${r.reserve.slice(0, 8).map((a) => enChiffres(a.jetons)).join(" / ")}${r.reserve.length > 8 ? "…" : ""}</p>
    <button class="btn secondaire" data-action="vocal-test">Écouter un exemple</button>
    ${voixDisponible() ? "" : html`<p class="discret petit">Ce navigateur ne propose pas de voix : les annonces s'affichent en grand sur le chrono.</p>`}
    <p class="discret petit">La voix s'arrête si l'écran se verrouille : garde-le allumé pendant tes rounds.</p>
    </details>
  </section>`;
}
