// Lecteur d'animation SVG (5.18) : un boxeur doré, articulé, vu de trois quarts, avec traînée des gants
// et éclat à l'impact. Les calculs (poses, coudes, genoux, projection) sont dans domain/animation.js.
import { sequence, poseA, articulations, projeter, VUES, ORDRE_VUES, CADRE } from "../domain/animation.js";
import { Animation3D, webglDisponible } from "./animation-3d.js";

const NS = "http://www.w3.org/2000/svg";
export const NOMS = { "1": "jab", "2": "direct", "3": "crochet avant", "4": "crochet arrière", "5": "uppercut avant", "6": "uppercut arrière",
  "1c": "jab au corps", "2c": "direct au corps", blocage: "blocage", parade: "parade", retrait: "retrait", esquive: "esquive",
  rotation: "rotation", avance: "pas avant", recule: "pas arrière", "lateral-d": "pas de côté", "lateral-g": "pas de côté", pivot: "pivot", garde: "garde" };
const CHIFFRES = { "1c": "1", "2c": "2" };
const COURT = { blocage: "bloc", parade: "parade", retrait: "retrait", esquive: "esquive", rotation: "rotation", avance: "avance", recule: "recule",
  "lateral-d": "côté", "lateral-g": "côté", pivot: "pivot", garde: "garde" };
// Quel gant frappe pour chaque coup (pour l'éclat à l'impact).
const GANT_DU_COUP = { "1": "gantAv", "3": "gantAv", "5": "gantAv", "1c": "gantAv", "2": "gantAr", "4": "gantAr", "6": "gantAr", "2c": "gantAr" };

// Épaisseurs du corps (m) : rayon au début et à la fin de chaque segment.
const SEGMENTS = [
  ["cuisseAv", "hAv", "genouAv", 0.075, 0.055, "jambe"], ["tibiaAv", "genouAv", "chevilleAv", 0.052, 0.036, "jambe"], ["piedAv", "chevilleAv", "orteilAv", 0.04, 0.032, "pied"],
  ["cuisseAr", "hAr", "genouAr", 0.075, 0.055, "jambe"], ["tibiaAr", "genouAr", "chevilleAr", 0.052, 0.036, "jambe"], ["piedAr", "chevilleAr", "orteilAr", 0.04, 0.032, "pied"],
  ["brasAv", "eAv", "coudeAv", 0.052, 0.044, "bras"], ["avantBrasAv", "coudeAv", "gantAv", 0.044, 0.038, "bras"],
  ["brasAr", "eAr", "coudeAr", 0.052, 0.044, "bras"], ["avantBrasAr", "coudeAr", "gantAr", 0.044, 0.038, "bras"],
  ["cou", "cou", "tete", 0.045, 0.045, "cou"],
];
const R_GANT = 0.078, R_TETE = 0.108;

const el = (nom, attrs = {}) => { const n = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const f = (n) => n.toFixed(1);

/** Contour d'un membre : deux bouts arrondis de rayons r1 et r2 (en pixels). */
export function capsule(a, b, r1, r2) {
  let dx = b.x - a.x, dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1e-3;
  dx /= L; dy /= L;
  const nx = -dy, ny = dx;
  return `M${f(a.x + nx * r1)} ${f(a.y + ny * r1)}L${f(b.x + nx * r2)} ${f(b.y + ny * r2)}A${f(r2)} ${f(r2)} 0 0 0 ${f(b.x - nx * r2)} ${f(b.y - ny * r2)}L${f(a.x - nx * r1)} ${f(a.y - ny * r1)}A${f(r1)} ${f(r1)} 0 0 0 ${f(a.x + nx * r1)} ${f(a.y + ny * r1)}Z`;
}

let compteur = 0;
let vueChoisie = (() => { try { return localStorage.getItem("boxe.anim.vue") || "trois-quarts"; } catch { return "trois-quarts"; } })();
if (!VUES[vueChoisie]) vueChoisie = "trois-quarts";

/** Animation d'une technique : boxeur en 3D quand le téléphone sait le dessiner, sinon le dessin plat. */
export class AnimationTechnique {
  constructor(hote, o) {
    if (!globalThis.__animPlate && webglDisponible()) {
      try { return new Animation3D(hote, o); } catch { /* WebGL refusé : dessin plat */ }
    }
    return new AnimationPlate(hote, o);
  }
}

/** Dessin plat (SVG), utilisé si la 3D n'est pas possible. */
export class AnimationPlate {
  /** @param {HTMLElement} hote @param {{ jetons: string[], fausseGarde: boolean }} o */
  constructor(hote, { jetons, fausseGarde }) {
    this.hote = hote;
    this.seq = sequence(jetons);
    this.fausseGarde = fausseGarde;
    this.vue = vueChoisie;
    this.vitesse = 1;
    this.t = 0;
    this.traces = { gantAv: [], gantAr: [] };
    this.enMarche = !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = `an${++compteur}`;
    this.id = id;
    hote.innerHTML = "";
    hote.classList.add("anim");
    const noms = this.seq.jetons.map((j) => NOMS[j] ?? j);
    const svg = el("svg", { viewBox: `0 0 ${CADRE.l} ${CADRE.h}`, class: "anim-svg", role: "img", "aria-label": `Animation : ${noms.join(", ")}. Toucher pour mettre en pause.` });
    svg.innerHTML = `<defs>
      <radialGradient id="${id}-sol" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d6ad4c" stop-opacity=".22"/><stop offset=".6" stop-color="#d6ad4c" stop-opacity=".06"/><stop offset="1" stop-color="#d6ad4c" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-proche" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2a6"/><stop offset="1" stop-color="#c8963f"/></linearGradient>
      <linearGradient id="${id}-loin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b48a42"/><stop offset="1" stop-color="#6f5021"/></linearGradient>
      <linearGradient id="${id}-torse" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d996"/><stop offset=".55" stop-color="#d3a656"/><stop offset="1" stop-color="#9a7232"/></linearGradient>
      <radialGradient id="${id}-gant" cx="35%" cy="32%" r="70%"><stop offset="0" stop-color="#f06a5c"/><stop offset=".55" stop-color="#c22d32"/><stop offset="1" stop-color="#6e1417"/></radialGradient>
      <radialGradient id="${id}-tete" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="#f8e4ad"/><stop offset=".7" stop-color="#cf9f4c"/><stop offset="1" stop-color="#8e6729"/></radialGradient>
    </defs>`;
    svg.append(el("ellipse", { cx: CADRE.l / 2, cy: CADRE.sol + 2, rx: 108, ry: 16, fill: `url(#${id}-sol)` }));
    svg.append(el("line", { x1: 18, x2: CADRE.l - 18, y1: CADRE.sol + 2, y2: CADRE.sol + 2, class: "anim-ligne-sol" }));
    this.ombre = el("ellipse", { class: "anim-ombre", rx: 46, ry: 6 });
    svg.append(this.ombre);
    this.calque = el("g");
    svg.append(this.calque);
    this.calqueTraces = el("g", { class: "anim-traces" });
    this.calqueEclat = el("g", { class: "anim-eclat" });
    svg.append(this.calqueTraces, this.calqueEclat);
    // Pièces du corps, triées par profondeur à chaque image.
    this.pieces = {};
    for (const [nom] of SEGMENTS) this.pieces[nom] = el("path", { class: `anim-piece ${nom}` });
    this.pieces.torse = el("path", { class: "anim-torse", fill: `url(#${id}-torse)` });
    this.pieces.shortBord = el("path", { class: "anim-short-bord" });
    this.pieces.short = el("path", { class: "anim-short" });
    this.pieces.ceinture = el("path", { class: "anim-ceinture" });
    this.pieces.tete = el("circle", { class: "anim-tete", fill: `url(#${id}-tete)` });
    this.pieces.visage = el("path", { class: "anim-visage" });
    this.pieces.gantAv = el("g", { class: "anim-gant avant" });
    this.pieces.gantAr = el("g", { class: "anim-gant" });
    for (const g of [this.pieces.gantAv, this.pieces.gantAr]) {
      g.append(el("path", { class: "poignet" }), el("circle", { class: "boule", fill: `url(#${id}-gant)` }), el("circle", { class: "reflet" }));
    }
    this.traceEls = { gantAv: el("path", { class: "trace" }), gantAr: el("path", { class: "trace" }) };
    this.calqueTraces.append(this.traceEls.gantAv, this.traceEls.gantAr);
    this.eclat = el("circle", { class: "eclat-anneau" });
    this.etincelles = el("path", { class: "eclat-traits" });
    this.calqueEclat.append(this.eclat, this.etincelles);
    this.ordre = "";

    this.legende = document.createElement("div");
    this.legende.className = "anim-legende";
    const combo = this.seq.jetons.length > 1 && new Set(this.seq.jetons).size > 1;
    this.legende.innerHTML = combo
      ? `<div class="anim-jetons">${this.seq.jetons.map((j, i) => `<span data-i="${i}">${CHIFFRES[j] ?? (/^\d$/.test(j) ? j : COURT[j] ?? j)}</span>`).join("")}</div><p class="anim-etiquette"> </p>`
      : `<p class="anim-etiquette"> </p>`;
    this.etiquette = this.legende.querySelector(".anim-etiquette");
    this.puces = [...this.legende.querySelectorAll(".anim-jetons span")];
    svg.addEventListener("click", () => this.basculer());
    this.svg = svg;
    hote.__anim = this; // pour les tests de bout en bout
    hote.append(svg, this.legende);
    this.dessiner(performance.now());
    this.dernier = performance.now();
    const boucle = (now) => {
      if (this.detruit) return;
      if (this.enMarche) { this.t += Math.min(64, now - this.dernier) * this.vitesse; this.dessiner(now); }
      this.dernier = now;
      this.raf = requestAnimationFrame(boucle);
    };
    this.raf = requestAnimationFrame(boucle);
  }

  dessiner(now = performance.now()) {
    const { pose, jeton, rang, impact } = poseA(this.seq, this.t);
    const j = articulations(pose);
    const s = projeter(j, { vue: this.vue, fausseGarde: this.fausseGarde });
    const px = (pt, r) => r * pt.k * CADRE.echelle;
    const profTorse = (s.eAv.p + s.eAr.p + s.hAv.p + s.hAr.p) / 4;
    const pH = (s.hAv.p + s.hAr.p) / 2;
    const profondeurs = { torse: profTorse, shortBord: pH + 0.0005, short: pH + 0.001, ceinture: pH + 0.002 };
    // Membres
    for (const [nom, a, b, r1, r2] of SEGMENTS) {
      const pa = s[a], pb = s[b];
      this.pieces[nom].setAttribute("d", capsule(pa, pb, px(pa, r1), px(pb, r2)));
      const p = (pa.p + pb.p) / 2;
      profondeurs[nom] = nom === "cou" ? profTorse - 0.01 : p;
      this.pieces[nom].setAttribute("fill", `url(#${this.id}-${p < profTorse - 0.02 ? "loin" : "proche"})`);
    }
    // Torse : épaules → hanches, un peu plus large aux épaules.
    const mi = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    // Le short couvre le haut des cuisses : toujours devant elles.
    const pS = Math.max(profondeurs.cuisseAv, profondeurs.cuisseAr, pH);
    Object.assign(profondeurs, { shortBord: pS + 0.0005, short: pS + 0.001, ceinture: pS + 0.002 });
    // Torse en V : larges épaules, taille plus fine au-dessus des hanches.
    const centreH = mi(s.hAv, s.hAr, 0.5);
    const taille = (e, h) => mi(mi(e, h, 0.7), centreH, 0.22);
    const tor = [s.eAv, s.eAr, taille(s.eAr, s.hAr), s.hAr, s.hAv, taille(s.eAv, s.hAv)];
    this.pieces.torse.setAttribute("d", `M${tor.map((q) => `${f(q.x)} ${f(q.y)}`).join("L")}Z`);
    this.pieces.torse.setAttribute("stroke-width", f(px(s.eAv, 0.09)));
    // Short : des hanches jusqu'au milieu des cuisses.
    const sh = [s.hAv, mi(s.hAv, s.genouAv, 0.45), mi(s.hAr, s.genouAr, 0.45), s.hAr];
    this.pieces.short.setAttribute("d", `M${sh.map((q) => `${f(q.x)} ${f(q.y)}`).join("L")}Z`);
    this.pieces.short.setAttribute("stroke-width", f(px(s.hAv, 0.15)));
    this.pieces.shortBord.setAttribute("d", this.pieces.short.getAttribute("d"));
    this.pieces.shortBord.setAttribute("stroke-width", f(px(s.hAv, 0.15) + 2.4));
    const up = (q) => ({ x: q.x, y: q.y - px(q, 0.06) });
    const ca = up(s.hAv), cb = up(s.hAr);
    this.pieces.ceinture.setAttribute("d", `M${f(ca.x)} ${f(ca.y)}L${f(cb.x)} ${f(cb.y)}`);
    this.pieces.ceinture.setAttribute("stroke-width", f(px(s.hAv, 0.04)));
    // Tête, avec une ombre du côté opposé au regard.
    const rt = px(s.tete, R_TETE);
    const t = this.pieces.tete;
    t.setAttribute("cx", f(s.tete.x)); t.setAttribute("cy", f(s.tete.y)); t.setAttribute("r", f(rt));
    profondeurs.tete = s.tete.p + 0.04;
    const regard = j.tete.x + 0.3; // point devant le visage
    const devant = projeter({ q: { x: regard, y: j.tete.y, z: j.tete.z } }, { vue: this.vue, fausseGarde: this.fausseGarde }).q;
    const dx = devant.x - s.tete.x, sens = Math.sign(dx) || 1;
    const ouvert = Math.min(1, Math.abs(dx) / (px(s.tete, 0.3)));
    // Bandeau doré au niveau des yeux, tourné vers l'adversaire.
    const yv = s.tete.y - rt * 0.12, lx = s.tete.x + sens * rt * (0.15 + 0.2 * (1 - ouvert)), lx2 = s.tete.x + sens * rt * 0.98;
    this.pieces.visage.setAttribute("d", `M${f(lx)} ${f(yv)}L${f(lx2)} ${f(yv + rt * 0.05)}`);
    this.pieces.visage.setAttribute("stroke-width", f(rt * 0.24));
    profondeurs.visage = profondeurs.tete + 0.001;
    // Gants
    for (const g of ["gantAv", "gantAr"]) {
      const q = s[g], r = px(q, R_GANT), coude = s[g === "gantAv" ? "coudeAv" : "coudeAr"];
      const [poignet, boule, reflet] = this.pieces[g].children;
      const L = Math.hypot(q.x - coude.x, q.y - coude.y) || 1;
      const ux = (q.x - coude.x) / L, uy = (q.y - coude.y) / L;
      const c = { x: q.x - ux * r * 0.75, y: q.y - uy * r * 0.75 };
      poignet.setAttribute("d", `M${f(c.x - uy * r * 0.62)} ${f(c.y + ux * r * 0.62)}L${f(c.x + uy * r * 0.62)} ${f(c.y - ux * r * 0.62)}`);
      poignet.setAttribute("stroke-width", f(r * 0.5));
      boule.setAttribute("cx", f(q.x)); boule.setAttribute("cy", f(q.y)); boule.setAttribute("r", f(r));
      reflet.setAttribute("cx", f(q.x - r * 0.32)); reflet.setAttribute("cy", f(q.y - r * 0.36)); reflet.setAttribute("r", f(r * 0.26));
      profondeurs[g] = q.p + 0.03;
      // Traînée : les positions des 110 dernières millisecondes.
      const tr = this.traces[g];
      tr.push({ x: q.x, y: q.y, t: now });
      while (tr.length && now - tr[0].t > 110) tr.shift();
      const longueur = tr.reduce((acc, p, i) => (i ? acc + Math.hypot(p.x - tr[i - 1].x, p.y - tr[i - 1].y) : 0), 0);
      const el2 = this.traceEls[g];
      if (this.enMarche && longueur > r * 1.4 && tr.length > 2) {
        el2.setAttribute("d", `M${tr.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}`);
        el2.setAttribute("stroke-width", f(r * 1.5));
        el2.style.opacity = String(Math.min(0.55, longueur / (r * 12)));
      } else el2.setAttribute("d", "");
    }
    // Ombre au sol sous le bassin.
    const sol = projeter({ q: { ...j.bassin, y: 0 } }, { vue: this.vue, fausseGarde: this.fausseGarde }).q;
    this.ombre.setAttribute("cx", f(sol.x)); this.ombre.setAttribute("cy", f(sol.y));
    this.ombre.setAttribute("rx", f(px(sol, 0.42)));
    // Ordre d'affichage : du plus loin au plus près.
    const ordre = Object.keys(profondeurs).sort((a, b) => profondeurs[a] - profondeurs[b]);
    const cle = ordre.join(",");
    if (cle !== this.ordre) { this.calque.replaceChildren(...ordre.map((k) => this.pieces[k])); this.ordre = cle; }
    // Éclat quand le coup arrive au bout.
    const gant = GANT_DU_COUP[jeton];
    if (impact && gant) {
      const q = s[gant], r = px(q, R_GANT), u = impact.ms / 260;
      this.eclat.setAttribute("cx", f(q.x)); this.eclat.setAttribute("cy", f(q.y));
      this.eclat.setAttribute("r", f(r * (1.2 + u * 1.6)));
      this.eclat.style.opacity = String(1 - u);
      const traits = [0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3, r1 = r * (1.6 + u * 1.4), r2 = r * (2.1 + u * 1.9);
        return `M${f(q.x + Math.cos(a) * r1)} ${f(q.y + Math.sin(a) * r1)}L${f(q.x + Math.cos(a) * r2)} ${f(q.y + Math.sin(a) * r2)}`;
      });
      this.etincelles.setAttribute("d", traits.join(""));
      this.etincelles.style.opacity = String(1 - u);
      this.calqueEclat.style.display = "";
    } else this.calqueEclat.style.display = "none";
    // Légende : nom du mouvement et coup en cours dans l'enchaînement.
    const texte = jeton ? NOMS[jeton] ?? jeton : " ";
    if (this.etiquette.textContent !== texte) this.etiquette.textContent = texte;
    this.puces.forEach((p, i) => p.classList.toggle("actif", i === rang));
  }

  basculer() { this.enMarche = !this.enMarche; this.hote.classList.toggle("en-pause", !this.enMarche); this.surChangement?.(); return this.enMarche; }
  ralenti(oui) { this.vitesse = oui ? 0.35 : 1; }
  /** Passe à l'angle de vue suivant (trois quarts → profil → face) et le retient pour les autres animations. */
  angleSuivant() {
    this.vue = ORDRE_VUES[(ORDRE_VUES.indexOf(this.vue) + 1) % ORDRE_VUES.length];
    vueChoisie = this.vue;
    try { localStorage.setItem("boxe.anim.vue", this.vue); } catch { /* stockage indisponible */ }
    for (const k of Object.keys(this.traces)) this.traces[k] = [];
    this.ordre = "";
    this.dessiner();
    return VUES[this.vue].nom;
  }
  get nomVue() { return VUES[this.vue].nom; }
  detruire() { this.detruit = true; cancelAnimationFrame(this.raf); }
}
