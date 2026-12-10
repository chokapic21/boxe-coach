// Lecteur d'animation SVG : dessine le squelette calculé par domain/animation.js, image par image.
import { sequence, poseA, miroir, squelette } from "../domain/animation.js";

const NS = "http://www.w3.org/2000/svg";
const NOMS = { "1": "jab", "2": "direct", "3": "crochet avant", "4": "crochet arrière", "5": "uppercut avant", "6": "uppercut arrière",
  "1c": "jab au corps", "2c": "direct au corps", blocage: "blocage", parade: "parade", retrait: "retrait", esquive: "esquive",
  rotation: "rotation", avance: "pas avant", recule: "pas arrière", "lateral-d": "pas de côté", "lateral-g": "pas de côté", pivot: "pivot", garde: "garde" };

const el = (nom, attrs = {}) => { const n = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

export class AnimationTechnique {
  /** @param {HTMLElement} hote @param {{ jetons: string[], fausseGarde: boolean }} o */
  constructor(hote, { jetons, fausseGarde }) {
    this.hote = hote;
    this.seq = sequence(jetons);
    this.fausseGarde = fausseGarde;
    this.vitesse = 1;
    this.t = 0;
    this.enMarche = !matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    hote.innerHTML = "";
    const svg = el("svg", { viewBox: "0 0 200 240", class: "anim-svg", role: "img", "aria-label": `Animation : ${jetons.map((j) => NOMS[j] ?? j).join(", ")}` });
    svg.append(el("ellipse", { cx: 100, cy: 230, rx: 62, ry: 7, class: "anim-sol" }));
    this.jambes = [el("polyline", { class: "anim-membre" }), el("polyline", { class: "anim-membre" })];
    this.torse = el("polygon", { class: "anim-torse" });
    this.bras = [el("line", { class: "anim-membre" }), el("line", { class: "anim-membre" })];
    this.tete = el("circle", { class: "anim-tete" });
    this.gants = { gAr: el("circle", { class: "anim-gant" }), gAv: el("circle", { class: "anim-gant avant" }) };
    this.calqueGants = el("g");
    svg.append(...this.jambes, this.torse, ...this.bras, this.tete, this.calqueGants);
    this.etiquette = document.createElement("p");
    this.etiquette.className = "anim-etiquette";
    hote.append(svg, this.etiquette);
    this.dessiner();
    this.dernier = performance.now();
    const boucle = (now) => {
      if (this.detruit) return;
      if (this.enMarche) { this.t += (now - this.dernier) * this.vitesse; this.dessiner(); }
      this.dernier = now;
      this.raf = requestAnimationFrame(boucle);
    };
    this.raf = requestAnimationFrame(boucle);
  }

  dessiner() {
    const { pose, jeton } = poseA(this.seq, this.t);
    const s = squelette(this.fausseGarde ? miroir(pose) : pose);
    const pts = (l) => l.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    s.jambes.forEach((j, i) => this.jambes[i].setAttribute("points", pts(j)));
    this.torse.setAttribute("points", pts([s.epaules[0], s.epaules[1], s.hanches[1], s.hanches[0]]));
    // Gant arrière relié à l'épaule arrière (à gauche de l'écran en orthodoxe, à droite en fausse garde).
    const [eAr, eAv] = this.fausseGarde ? [s.epaules[1], s.epaules[0]] : [s.epaules[0], s.epaules[1]];
    for (const [ligne, e, g] of [[this.bras[0], eAr, s.gAr], [this.bras[1], eAv, s.gAv]]) {
      ligne.setAttribute("x1", e.x.toFixed(1)); ligne.setAttribute("y1", e.y.toFixed(1));
      ligne.setAttribute("x2", g.x.toFixed(1)); ligne.setAttribute("y2", g.y.toFixed(1));
    }
    this.tete.setAttribute("cx", s.tete.x.toFixed(1)); this.tete.setAttribute("cy", s.tete.y.toFixed(1)); this.tete.setAttribute("r", s.tete.r.toFixed(1));
    for (const k of ["gAr", "gAv"]) {
      const c = this.gants[k];
      c.setAttribute("cx", s[k].x.toFixed(1)); c.setAttribute("cy", s[k].y.toFixed(1)); c.setAttribute("r", s[k].r.toFixed(1));
    }
    // Le gant le plus proche (le plus gros) passe devant.
    const ordre = s.gAv.r >= s.gAr.r ? ["gAr", "gAv"] : ["gAv", "gAr"];
    if (this.calqueGants.lastChild !== this.gants[ordre[1]]) this.calqueGants.append(this.gants[ordre[0]], this.gants[ordre[1]]);
    const texte = jeton ? NOMS[jeton] ?? jeton : " ";
    if (this.etiquette.textContent !== texte) this.etiquette.textContent = texte;
  }

  basculer() { this.enMarche = !this.enMarche; return this.enMarche; }
  ralenti(oui) { this.vitesse = oui ? 0.35 : 1; }
  detruire() { this.detruit = true; cancelAnimationFrame(this.raf); }
}
