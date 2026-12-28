// Carte « Défi de la semaine » de l'accueil.
import defisData from "../data/defis.json";
import techniquesData from "../data/techniques.json";
import { html } from "./dom.js";
import { rendre } from "../domain/garde.js";
import { basculerDefi, defiDeLaSemaine } from "../domain/defis.js";

export function carteDefi(profil, auj = new Date()) {
  const { defi, fait, reussi, aujourdhui } = defiDeLaSemaine(defisData.defis, profil.defis, auj);
  const d = rendre(defi, techniquesData.gardes[profil.garde].variables);
  return html`<section class="bloc defi">
    <div class="titre-bloc"><h3>Défi de la semaine</h3><span class="discret" aria-label="${fait} fois sur ${d.fois}">${fait}/${d.fois}</span></div>
    <p class="defi-titre"><b>${d.titre}</b></p>
    <p>${d.defi}</p>
    ${reussi ? html`<p class="defi-reussi">Défi réussi. Le prochain arrive lundi.</p>` : ""}
    ${!reussi || aujourdhui ? html`<button class="btn secondaire large" data-action="defi-fait" aria-pressed="${aujourdhui}">${aujourdhui ? "✓ Fait aujourd'hui" : "Je l'ai fait aujourd'hui"}</button>` : ""}
    <details class="defi-source"><summary>Le conseil de ${d.auteur}</summary>
      <p>${d.conseil}</p>
      <p class="discret petit">${d.auteur}, ${d.role}. Source : <a href="${d.source.url}" target="_blank" rel="noopener">${d.source.titre}</a>. Conseil résumé en français ; l'exercice est proposé par l'app.</p>
    </details></section>`;
}

export function cocherDefi(ctx) {
  const defis = basculerDefi(defisData.defis, ctx.store.profil.defis);
  ctx.store.majProfil({ defis });
  const e = defiDeLaSemaine(defisData.defis, defis);
  if (e.reussi && e.aujourdhui) ctx.toast("Défi de la semaine réussi. Bravo.");
  ctx.rafraichir();
}
