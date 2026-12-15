// Composant chrono plein écran : anneau de progression, phase, round, temps.
// Utilisé par l'onglet Chrono et pendant les séances.
import { etatA, evenements, Horloge, mmss, dureeTotale, debutPhaseSuivante } from "../domain/chrono.js";
import { html } from "./dom.js";
import { jouer, debloquerSon, garderEcranAllume } from "./son.js";
import { Annonceur, enMots, enChiffres, fichesDeAppel, ajouterAuxDerniers, cle } from "../domain/annonces.js";
import { JETONS_TECHNIQUE } from "../domain/animation.js";
import { AnimationTechnique } from "./animation.js";
import { dire, debloquerVoix, taire, voixDisponible } from "./voix.js";

const LIBELLES = { prep: "Prépare-toi", round: "Round", repos: "Repos", fini: "Terminé" };
const R = 46, CIRC = 2 * Math.PI * R;

export class ChronoUI {
  /**
   * @param {HTMLElement} el
   * @param {{config:object, son:boolean, titre?:string, surFin?:Function, surFermer?:Function,
   *   vocal?:{reserve:Array, reglages:{actif:boolean, rythme:string, mode:string, cotes:boolean}, variables:object, surBascule?:Function}}} o
   */
  constructor(el, o) {
    this.el = el; this.o = o; this.c = o.config;
    this.annonceur = o.vocal ? new Annonceur({ reserve: o.vocal.reserve, rythme: o.vocal.reglages.rythme }) : null;
    this.h = new Horloge();
    this.precedent = null;
    this.minuterie = null;
    this.derniers = []; // derniers appels annoncés, à revoir en pause
    this.anim = null;
    this.rendre();
    this.maj();
    this.surVisibilite = () => this.maj();
    document.addEventListener("visibilitychange", this.surVisibilite);
  }
  rendre() {
    const c = this.c;
    this.el.innerHTML = html`
      <div class="chrono" data-phase="prep">
        ${this.o.titre ? html`<p class="chrono-titre">${this.o.titre}</p>` : ""}
        <div class="anneau">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="anneau-fond" cx="50" cy="50" r="${R}"/>
            <circle class="anneau-prog" cx="50" cy="50" r="${R}" stroke-dasharray="${CIRC}" stroke-dashoffset="0" transform="rotate(-90 50 50)"/>
          </svg>
          <div class="anneau-centre">
            <span class="phase" data-r="phase">Prêt</span>
            <span class="temps" data-r="temps" role="timer" aria-live="off">${mmss(c.prep_s || c.round_s)}</span>
            <span class="round" data-r="round">${c.rounds} × ${mmss(c.round_s)} · repos ${mmss(c.repos_s)}</span>
          </div>
        </div>
        ${this.annonceur ? html`<p class="annonce" data-r="annonce" aria-live="off"></p>
        <section class="revoir-coups" data-r="revoir" hidden></section>` : ""}
        <div class="pastilles" data-r="pastilles">${Array.from({ length: c.rounds }, (_, i) => html`<i data-i="${i + 1}"></i>`)}</div>
        <p class="total" data-r="total">Durée totale ${mmss(dureeTotale(c))}</p>
        ${this.o.ensuite ? html`<p class="ensuite"><span>Ensuite</span> ${this.o.ensuite}</p>` : ""}
        <div class="chrono-boutons">
          <button class="btn-rond secondaire" data-c="reset" aria-label="Recommencer">↺</button>
          <button class="btn-rond principal" data-c="go" aria-label="Démarrer">▶</button>
          <button class="btn-rond secondaire" data-c="passer" aria-label="Passer la phase">⏭</button>
        </div>
        ${this.annonceur ? html`<button class="puce vocal-bascule" data-c="vocal" data-r="vocal" aria-pressed="${this.o.vocal.reglages.actif}"></button>` : ""}
        ${this.o.surFermer ? html`<button class="btn lien" data-c="fermer">Fermer le chrono</button>` : ""}
        ${this.annonceur ? html`<div class="fiche-rapide" data-r="fiche" hidden></div>` : ""}
      </div>`.s;
    this.refs = Object.fromEntries([...this.el.querySelectorAll("[data-r]")].map((n) => [n.dataset.r, n]));
    this.racine = this.el.querySelector(".chrono");
    this.prog = this.el.querySelector(".anneau-prog");
    this.boutonGo = this.el.querySelector('[data-c="go"]');
    this.el.onclick = (e) => {
      const b = e.target.closest("[data-c]");
      if (!b) return;
      ({ go: () => this.basculer(), reset: () => this.reset(), passer: () => this.passer(), vocal: () => this.basculerVocal(),
        fiche: () => this.ouvrirFiche(b.dataset.id), "fiche-fermer": () => this.fermerFiche(),
        fermer: () => { this.detruire(); this.o.surFermer?.(); } })[b.dataset.c]?.();
    };
  }
  basculer() {
    this.fermerFiche();
    if (this.h.enMarche) { this.h.pause(); this.arreterBoucle(); garderEcranAllume(false); taire(); }
    else {
      debloquerSon();
      if (this.annonceur && this.o.vocal.reglages.actif) debloquerVoix();
      if (etatA(this.c, this.h.ecouleS()).phase === "fini") { this.h.reset(); this.precedent = null; }
      this.h.demarrer(); this.boucle(); garderEcranAllume(true);
    }
    this.maj();
  }
  basculerVocal() {
    const r = this.o.vocal.reglages;
    r.actif = !r.actif;
    if (r.actif) debloquerVoix(); else taire();
    this.o.vocal.surBascule?.(r.actif);
    this.maj();
  }
  reset() { this.fermerFiche(); this.derniers = []; if (this.annonceur) { this.annonceur.prochaine = null; this.annonceur.round = null; } this.h.pause(); this.h.reset(); this.precedent = null; this.arreterBoucle(); garderEcranAllume(false); this.maj(); }
  passer() {
    const t = this.h.ecouleS();
    this.h.decaler(debutPhaseSuivante(this.c, t) - t + 0.001);
    this.maj();
  }
  boucle() { this.arreterBoucle(); this.minuterie = setInterval(() => this.maj(), 100); }
  arreterBoucle() { clearInterval(this.minuterie); this.minuterie = null; }
  maj() {
    const e = etatA(this.c, this.h.ecouleS());
    // Pas de bips en rafale au retour d'arrière-plan : seulement le dernier événement.
    const ev = evenements(this.precedent, e, this.c);
    if (ev.length) jouer(ev.at(-1), this.o.son);
    this.precedent = e;
    const enMarche = this.h.enMarche;
    if (this.annonceur) this.majVocal(e, enMarche);
    const demarre = enMarche || this.h.ecouleS() > 0;
    this.racine.dataset.phase = demarre ? e.phase : "pret";
    this.refs.phase.textContent = !demarre ? "Prêt" : e.phase === "round" ? `Round ${e.round}/${this.c.rounds}` : LIBELLES[e.phase];
    this.refs.temps.textContent = mmss(e.restant);
    this.refs.round.textContent = e.phase === "repos" ? `Prochain : round ${e.round + 1}` : e.phase === "fini" ? "Bien joué" : `${this.c.rounds} × ${mmss(this.c.round_s)} · repos ${mmss(this.c.repos_s)}`;
    this.refs.total.textContent = `Reste ${mmss(e.totalRestant)} au total`;
    const frac = e.duree ? e.restant / e.duree : 0;
    this.prog.setAttribute("stroke-dashoffset", String(CIRC * (1 - frac)));
    this.refs.pastilles.querySelectorAll("i").forEach((p) => {
      const i = Number(p.dataset.i);
      p.className = i < e.round || e.phase === "fini" || (i === e.round && e.phase === "repos") ? "fait" : i === e.round && e.phase === "round" ? "actif" : "";
    });
    this.boutonGo.textContent = enMarche ? "❚❚" : "▶";
    this.boutonGo.setAttribute("aria-label", enMarche ? "Pause" : "Démarrer");
    if (e.phase === "fini" && enMarche) {
      this.h.pause(); this.arreterBoucle(); garderEcranAllume(false);
      this.boutonGo.textContent = "▶";
      this.o.surFin?.();
    }
  }
  majVocal(e, enMarche) {
    const v = this.o.vocal;
    const a = enMarche ? this.annonceur.tick(e, this.h.ecouleS()) : null;
    if (a) {
      this.derniers = ajouterAuxDerniers(this.derniers, a);
      this.refs.annonce.textContent = enChiffres(a.jetons);
      this.refs.annonce.classList.remove("flash"); void this.refs.annonce.offsetWidth; this.refs.annonce.classList.add("flash");
      if (v.reglages.actif) dire(enMots(a.jetons, { mode: v.reglages.mode, cotes: v.reglages.cotes, variables: v.variables }));
    }
    if (e.phase !== "round" && this.refs.annonce.textContent) { this.refs.annonce.textContent = ""; taire(); }
    this.majRevoir(e, enMarche);
    const b = this.refs.vocal;
    b.setAttribute("aria-pressed", String(v.reglages.actif));
    b.textContent = !v.reserve.length ? "Coach vocal : rien à annoncer" : !voixDisponible() ? "Annonces à l'écran (pas de voix ici)" : v.reglages.actif ? "Coach vocal activé" : "Coach vocal coupé (annonces à l'écran)";
  }
  /** En pause : les derniers coups annoncés, chacun avec sa fiche (idée 9, comme dans Shadow Boxing). */
  majRevoir(e, enMarche) {
    const zone = this.refs.revoir;
    const voir = !enMarche && this.h.ecouleS() > 0 && e.phase !== "fini" && this.derniers.length > 0;
    const cleZone = voir ? this.derniers.map((a) => cle(a.jetons)).join("|") : "";
    if (zone.dataset.cle === cleZone) return;
    zone.dataset.cle = cleZone;
    zone.hidden = !voir;
    if (!voir) { zone.innerHTML = ""; return; }
    const nom = (id) => this.o.vocal.fiche?.(id)?.nom;
    zone.innerHTML = html`<p class="surtitre">Derniers coups annoncés</p>
      <ul>${this.derniers.map((a) => {
        const fiches = fichesDeAppel(a).filter(nom);
        return html`<li><b>${enChiffres(a.jetons)}</b>${fiches.length ? html`<span class="puces">${fiches.map((id) => html`<button class="puce lienne" data-c="fiche" data-id="${id}">${nom(id)}</button>`)}</span>` : html`<small class="discret">noté au club</small>`}</li>`;
      })}</ul>`.s;
  }
  /** Fiche courte par-dessus le chrono en pause : on la lit, on revient, le chrono n'a pas bougé. */
  ouvrirFiche(id) {
    const t = this.o.vocal.fiche?.(id);
    const zone = this.refs.fiche;
    if (!t || !zone) return;
    zone.innerHTML = html`<div class="fiche-rapide-boite" role="dialog" aria-modal="true" aria-label="${t.nom}">
      <h2>${t.nom}</h2>
      <p class="discret">${t.resume}</p>
      ${JETONS_TECHNIQUE[id] ? html`<div class="anim" data-r2="anim"></div>` : ""}
      <ul class="coches">${t.points_cles.slice(0, 3).map((x) => html`<li>${x}</li>`)}</ul>
      <button class="btn principal large" data-c="fiche-fermer">Retour au chrono</button>
    </div>`.s;
    zone.hidden = false;
    const hote = zone.querySelector('[data-r2="anim"]');
    this.anim?.detruire();
    this.anim = hote ? new AnimationTechnique(hote, { jetons: JETONS_TECHNIQUE[id], fausseGarde: !!this.o.vocal.fausseGarde }) : null;
  }
  fermerFiche() {
    this.anim?.detruire(); this.anim = null;
    if (this.refs?.fiche && !this.refs.fiche.hidden) { this.refs.fiche.hidden = true; this.refs.fiche.innerHTML = ""; }
  }
  detruire() {
    this.fermerFiche();
    taire();
    this.arreterBoucle(); garderEcranAllume(false);
    document.removeEventListener("visibilitychange", this.surVisibilite);
    this.el.onclick = null;
  }
}
