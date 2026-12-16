// Médaillons de progression sur le profil : une rangée de 7 médaillons (le meilleur palier de chaque famille),
// le détail de celui qu'on touche, et une annonce discrète quand on en gagne un nouveau.
import { html, brut } from "./dom.js";
import { ICONES } from "./commun.js";
import { medailles, compte, idsObtenus, nouveaux, NOMS_PALIERS } from "../domain/medailles.js";

const TEINTES = {
  bronze: ["#e3a874", "#9a5f30", "#5c3518"],
  argent: ["#f4f6f8", "#b9bfc7", "#6c727b"],
  or: ["#fbe7a6", "#d6ad4c", "#8a6418"],
};
const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const dateLisible = (iso) => { const [a, m, j] = iso.split("-").map(Number); return fmtDate.format(new Date(a, m - 1, j)); };

let choisie = null;

const donnees = (store) => ({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques, maitrise: store.maitrise });

/** Dégradés partagés par tous les médaillons de l'écran (définis une seule fois). */
const DEGRADES = brut(`<svg width="0" height="0" class="defs-medailles" aria-hidden="true"><defs>${Object.entries(TEINTES).map(([p, [c, m, f]]) =>
  `<linearGradient id="med-${p}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".55" stop-color="${m}"/><stop offset="1" stop-color="${f}"/></linearGradient>`).join("")}</defs></svg>`);

/** Un médaillon rond : anneau métallique au palier atteint, pictogramme de la famille au centre. */
export function medaillon(icone, palier, taille = 52) {
  const teinte = palier ? TEINTES[palier][1] : "#4a4236";
  return html`<svg class="medaillon ${palier ? `p-${palier}` : "verrou"}" width="${taille}" height="${taille}" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="${palier ? `url(#med-${palier})` : "#211c15"}"/>
    <circle cx="32" cy="32" r="24" fill="#120f0b"/>
    <circle cx="32" cy="32" r="21.5" fill="none" stroke="${teinte}" stroke-opacity=".45" stroke-width="1" ${palier ? "" : 'stroke-dasharray="2 3"'}/>
    <svg x="18" y="18" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${teinte}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${brut(ICONES[icone] ?? "")}</svg>
  </svg>`;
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
        aria-label="${x.nom} : ${x.palier ? `palier ${NOMS_PALIERS[x.palier]}` : "pas encore gagné"}">
        ${medaillon(x.icone, x.palier)}
        <span class="pips">${x.paliers.map((p) => html`<i class="${p.obtenu ? `p-${p.palier}` : ""}"></i>`)}</span>
      </button>`)}</div>
    <div class="detail-medaille" role="tabpanel">
      <h4>${f.nom}</h4>
      <ol class="paliers">${f.paliers.map((p) => html`<li class="${p.obtenu ? "obtenu" : ""}">
        <i class="pastille p-${p.palier}"></i><span><b>${p.nom}</b> <span class="discret petit">${NOMS_PALIERS[p.palier]}</span></span>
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
