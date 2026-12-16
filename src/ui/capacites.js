// Fiche de boxeur sur le profil : octogone des 8 capacités (or = aujourd'hui, pointillé = il y a 30 jours),
// note globale au centre, point faible avec un conseil, et le détail des calculs replié.
import { html, brut } from "./dom.js";
import { ficheBoxeur, pointRadar } from "../domain/capacites.js";

const CX = 170, CY = 168, R = 120;
const pts = (valeurs, rayon = (v) => (R * v) / 100) => valeurs.map((v, i) => pointRadar(i, valeurs.length, rayon(v), CX, CY).map((x) => x.toFixed(1)).join(",")).join(" ");

export function blocCapacites(ctx) {
  const s = ctx.store;
  const f = ficheBoxeur({ logs: s.logs, carnet: s.carnet, mesures: s.mesures, maitrise: s.maitrise, techniques: ctx.tech.techniques, profil: s.profil });
  const n = f.axes.length;
  let grille = "";
  for (const k of [0.25, 0.5, 0.75, 1]) grille += `<polygon points="${pts(f.axes.map(() => 100), () => R * k)}" class="${k === 1 ? "cadre" : "anneau"}"/>`;
  for (let i = 0; i < n; i++) { const [x, y] = pointRadar(i, n, R, CX, CY); grille += `<line x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rayon"/>`; }
  const avant = f.axes.some((a) => a.avant !== a.valeur) ? `<polygon points="${pts(f.axes.map((a) => a.avant))}" class="avant"/>` : "";
  const forme = f.vide ? "" : `<polygon points="${pts(f.axes.map((a) => a.valeur))}" class="forme"/>`
    + f.axes.map((a, i) => { const [x, y] = pointRadar(i, n, (R * a.valeur) / 100, CX, CY); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" class="sommet"/>`; }).join("");
  const etiquettes = f.axes.map((a, i) => {
    const [x, y] = pointRadar(i, n, R + 24, CX, CY);
    const ancre = Math.abs(x - CX) < 5 ? "middle" : x > CX ? "start" : "end";
    return `<text x="${x.toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="${ancre}" class="axe">${a.nom.toUpperCase()}</text>`
      + `<text x="${x.toFixed(1)}" y="${(y + 13).toFixed(1)}" text-anchor="${ancre}" class="val${f.pointFaible?.id === a.id ? " faible" : ""}">${a.valeur}</text>`;
  }).join("");
  const progres = f.globale - f.avant;
  return html`<section class="bloc capacites" id="capacites">
    <div class="titre-bloc"><h3>Tes capacités</h3><span class="discret">note globale <b class="globale">${f.globale}</b>${progres > 0 ? html` <span class="hausse">+${progres}</span>` : ""}</span></div>
    <svg class="radar" viewBox="-62 -2 464 342" role="img" aria-label="${f.axes.map((a) => `${a.nom} ${a.valeur} sur 100`).join(", ")}">
      <defs><radialGradient id="radar-or"><stop offset="0" stop-color="#e3b445" stop-opacity=".12"/><stop offset="1" stop-color="#e3b445" stop-opacity=".45"/></radialGradient></defs>
      ${brut(grille + avant + forme + etiquettes)}
    </svg>
    ${avant ? html`<p class="legende-radar"><span><i></i>aujourd'hui</span><span><i class="d"></i>il y a 30 jours</span></p>` : ""}
    <p class="consigne fort">${f.vide ? "Ta fiche se remplit au fil de tes séances, de tes cours de club et des fiches techniques où tu dis où tu en es."
      : html`<b>Point faible : ${f.pointFaible.nom}.</b> ${f.pointFaible.conseil}`}</p>
    <details class="replie"><summary>D'où viennent les notes</summary>
      <dl class="sources-capacites">${f.axes.map((a) => html`<dt>${a.nom} <span class="discret">${a.valeur}/100</span></dt><dd>${a.explication}</dd>`)}</dl>
    </details>
  </section>`;
}
