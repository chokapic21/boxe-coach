// Médaillons de progression sur le profil : une rangée de 7 écussons ailés (la meilleure rareté de chaque famille),
// le détail de celui qu'on touche, et une annonce discrète quand on en gagne un nouveau.
import { html, brut } from "./dom.js";
import { ICONES } from "./commun.js";
import { medailles, compte, idsObtenus, nouveaux, NOMS_PALIERS, PALIERS } from "../domain/medailles.js";

// Raretés : [clair, moyen, sombre, lueur].
const TEINTES = {
  commun: ["#f1f3f5", "#a3aab2", "#4b5158", "#c9ced4"],
  rare: ["#bfe2ff", "#3b8ee8", "#123a73", "#4aa3ff"],
  epique: ["#efd2ff", "#a35ae6", "#3e1569", "#b56cff"],
  legendaire: ["#fff3c2", "#e3b445", "#7d5210", "#ffcf55"],
  mythique: ["#ffd0c2", "#ea3f2c", "#6e0d0d", "#ff4a32"],
};
const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateLisible = (iso) => { const [a, m, j] = iso.split("-").map(Number); return fmtDate.format(new Date(a, m - 1, j)); };

let choisie = null;

const donnees = (store) => ({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques, maitrise: store.maitrise });

/** Dégradés partagés par tous les médaillons de l'écran (définis une seule fois). */
const DEGRADES = brut(`<svg width="0" height="0" class="defs-medailles" aria-hidden="true"><defs>${Object.entries(TEINTES).map(([p, [l, m, d, g]]) =>
  `<linearGradient id="med-${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".35" stop-color="${m}"/><stop offset=".6" stop-color="${d}"/><stop offset=".8" stop-color="${m}"/><stop offset="1" stop-color="${l}"/></linearGradient>`
  + `<linearGradient id="medv-${p}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".5" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>`
  + `<radialGradient id="medl-${p}"><stop offset="0" stop-color="${g}" stop-opacity=".55"/><stop offset=".6" stop-color="${g}" stop-opacity=".15"/><stop offset="1" stop-color="${g}" stop-opacity="0"/></radialGradient>`
  + `<radialGradient id="medg-${p}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="${l}"/><stop offset=".6" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></radialGradient>`).join("")}
  <radialGradient id="med-fond"><stop offset="0" stop-color="#231d15"/><stop offset="1" stop-color="#0a0806"/></radialGradient>
  <linearGradient id="med-verrou" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2e2820"/><stop offset="1" stop-color="#1a1611"/></linearGradient></defs></svg>`);

const ECU = "M50 16 L76 24 V46 C76 64 64 76 50 82 C36 76 24 64 24 46 V24 Z";
const ECU_INT = "M50 22 L70 28.5 V46 C70 60 61 70 50 75 C39 70 30 60 30 46 V28.5 Z";
const r1 = (x) => Math.round(x * 10) / 10;
const etincelle = (x, y, r, c) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${c}"/>`;

/** Ornements selon la rareté (k = 0 commun … 4 mythique) : lueur, rayons, ailes, couronne, gemme, étincelles. */
function ornements(k, p) {
  const [l, m, d, g] = TEINTES[p];
  let fond = "", devant = "";
  if (k >= 2) fond += `<circle cx="50" cy="50" r="49" fill="url(#medl-${p})"/>`;
  if (k >= 3) {
    const n = k === 4 ? 20 : 14;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n, r = 34, r2 = r + (i % 2 ? 8 : 13);
      fond += `<path d="M${r1(50 + r * Math.cos(a - 0.05))} ${r1(50 + r * Math.sin(a - 0.05))}L${r1(50 + r2 * Math.cos(a))} ${r1(50 + r2 * Math.sin(a))}L${r1(50 + r * Math.cos(a + 0.05))} ${r1(50 + r * Math.sin(a + 0.05))}Z" fill="${g}" opacity=".55"/>`;
    }
  }
  // Ailes : 3 plumes en épique, 4 en légendaire, 5 en mythique.
  const plumes = [0, 0, 3, 4, 5][k];
  for (const sd of [-1, 1]) for (let i = 0; i < plumes; i++) {
    const y = 30 + i * 7, len = 24 - i * 3.2, x0 = 50 + sd * 24, x1 = x0 + sd * len;
    fond += `<path d="M${x0} ${y} Q${r1(x0 + sd * len * 0.6)} ${y - 7} ${r1(x1)} ${r1(y - 4 + i * 0.5)} Q${r1(x0 + sd * len * 0.55)} ${y + 3} ${x0} ${y + 6}Z" fill="url(#medv-${p})" stroke="${d}" stroke-width=".6"/>`;
  }
  if (k >= 3) fond += `<path d="M38 16 L41 7 L45.5 12.5 L50 4 L54.5 12.5 L59 7 L62 16 Z" fill="url(#medv-${p})" stroke="${d}" stroke-width=".7"/>`;
  if (k >= 1) devant += `<path d="M50 61.5L54.5 66L50 70.5L45.5 66Z" fill="url(#medg-${p})" stroke="${m}" stroke-width=".8"/>`;
  if (k === 3) devant += etincelle(83, 18, 5, "#fff8dc");
  if (k === 4) devant += etincelle(84, 16, 6, "#fff") + etincelle(15, 78, 4.5, l) + etincelle(88, 72, 3.5, "#fff");
  return { fond, devant };
}

/** Un écusson ailé : couleur et ornements selon la rareté, pictogramme de la famille au centre. */
export function medaillon(icone, palier, taille = 56) {
  const tracer = (corps) => html`<svg class="medaillon ${palier ? `p-${palier}` : "verrou"}" width="${taille}" height="${taille}" viewBox="0 0 100 100" aria-hidden="true">${brut(corps)}</svg>`;
  const pictogramme = (c, w) => `<svg x="39" y="35" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICONES[icone] ?? ""}</svg>`;
  if (!palier) return tracer(`<path d="${ECU}" fill="url(#med-verrou)"/><path d="${ECU_INT}" fill="#0f0c09" stroke="#3a3328" stroke-dasharray="2 3"/>${pictogramme("#4a4236", 1.8)}`);
  const k = PALIERS.indexOf(palier), [l, m, d] = TEINTES[palier], o = ornements(k, palier);
  return tracer(`${o.fond}<path d="${ECU}" fill="url(#med-${palier})" stroke="${d}" stroke-width=".8"/>`
    + `<path d="${ECU_INT}" fill="url(#med-fond)" stroke="${l}" stroke-width=".8" stroke-opacity=".7"/>`
    + `<path d="M30 56 H70" stroke="${m}" stroke-width=".6" opacity=".4"/>${pictogramme(l, 1.9)}${o.devant}`);
}

export function blocMedailles(ctx) {
  const fs = medailles(donnees(ctx.store));
  const { obtenus, total } = compte(fs);
  // Par défaut, on détaille la famille du dernier médaillon gagné (sinon la première).
  const recente = fs.flatMap((f) => f.paliers.filter((p) => p.obtenu).map((p) => ({ f, d: p.date ?? "" }))).sort((a, b) => b.d.localeCompare(a.d))[0]?.f.id;
  const id = fs.some((f) => f.id === choisie) ? choisie : recente ?? fs[0].id;
  const f = fs.find((x) => x.id === id);
  return html`<section class="bloc medailles" id="medailles">
    ${DEGRADES}
    <div class="titre-bloc"><h3>Tes médaillons</h3><span class="discret">${obtenus} / ${total}</span></div>
    <div class="rangee-medailles" role="tablist" aria-label="Médaillons">${fs.map((x) => html`
      <button role="tab" class="case-medaille${x.id === id ? " active" : ""}" aria-selected="${String(x.id === id)}" data-action="medaille" data-f="${x.id}"
        aria-label="${x.nom} : ${x.palier ? `rareté ${NOMS_PALIERS[x.palier]}` : "pas encore gagné"}">
        ${medaillon(x.icone, x.palier)}
        <span class="pips">${x.paliers.map((p) => html`<i class="${p.obtenu ? `p-${p.palier}` : ""}"></i>`)}</span>
      </button>`)}</div>
    <div class="detail-medaille" role="tabpanel">
      <h4>${f.nom}</h4>
      <ol class="paliers">${f.paliers.map((p) => html`<li class="${p.obtenu ? "obtenu" : ""}">
        ${medaillon(f.icone, p.obtenu ? p.palier : null, 34)}<span><b>${p.nom}</b><span class="rarete p-${p.palier} petit">${NOMS_PALIERS[p.palier]}</span></span>
        <span class="discret petit">${p.obtenu ? (p.date ? dateLisible(p.date) : "gagné") : ""}</span></li>`)}</ol>
      <p class="petit">${f.prochain ? html`<b>Prochain :</b> ${f.prochain.texte}.` : "Tous les paliers sont gagnés. Bravo !"}</p>
      <p class="discret petit">${f.explication}</p>
    </div>
  </section>`;
}

export const actionsMedailles = {
  medaille(el, e, ctx) { choisie = el.dataset.f; ctx.rafraichir(); },
};

/**
 * Annonce les médaillons gagnés depuis la dernière fois (une seule fois chacun).
 * Juste après la mise à jour, l'historique existant est marqué vu sans annonce.
 */
export function annoncerMedailles(ctx) {
  const store = ctx.store;
  const fs = medailles(donnees(store));
  const vues = store.profil.medailles_vues;
  const ids = idsObtenus(fs);
  const neufs = nouveaux(fs, vues);
  if (Array.isArray(vues) && !neufs.length) return;
  store.majProfil({ medailles_vues: [...new Set([...(vues ?? []), ...ids])] });
  if (!neufs.length) return;
  const dernier = neufs.at(-1);
  choisie = fs.find((f) => f.paliers.some((p) => p.id === dernier.id))?.id ?? choisie;
  ctx.toast(neufs.length > 1 ? `${neufs.length} nouveaux médaillons ! Va les voir dans ton profil.` : `Nouveau médaillon : ${dernier.nom} (${NOMS_PALIERS[dernier.palier].toLowerCase()}). Il t'attend dans ton profil.`);
}
