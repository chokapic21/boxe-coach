import { html } from "../dom.js";
import { enTete } from "../commun.js";
import { JOURS } from "../../domain/jours.js";
import { reparer } from "../../domain/etat.js";

/** Formulaire commun au profil et à l'accueil du premier lancement. */
export function formulaireReglages(ctx) {
  const p = ctx.store.profil, prog = ctx.prog();
  const jour = (j, cle) => html`<button class="jour-choix ${p[cle].includes(j) ? "actif" : ""}" aria-pressed="${p[cle].includes(j)}" data-action="basculer-jour" data-cle="${cle}" data-j="${j}">${j.slice(0, 3)}</button>`;
  return html`
    <section class="bloc">
      <h3>Ta garde</h3>
      <div class="choix-garde">${Object.entries(ctx.tech.gardes).map(([id, g]) => html`
        <button class="option ${p.garde === id ? "active" : ""}" aria-pressed="${p.garde === id}" data-action="garde" data-g="${id}"><b>${g.nom}</b><small>${g.description}</small></button>`)}</div>
      <p class="discret petit">Toutes les fiches techniques s'adaptent : « main avant », « pied arrière »… sont écrits pour ta garde.</p>
    </section>
    <section class="bloc">
      <h3>Jours de club</h3>
      <div class="jours">${JOURS.map((j) => jour(j, "jours_club"))}</div>
      <p class="discret petit">${p.jours_club.length ? "Le programme place tes séances perso autour, jamais la séance physique la veille du club." : "Aucun jour coché : tu pourras les ajouter dès que tu les connais."}</p>
    </section>
    <section class="bloc">
      <h3>Jours où tu peux t'entraîner seul</h3>
      <div class="jours">${JOURS.map((j) => jour(j, "jours_disponibles"))}</div>
    </section>
    <section class="bloc">
      <h3>Ton matériel</h3>
      <div class="materiel">${[...prog.materiel_possible, ...ctx.pros.materiel_extra].map((m) => html`<label class="interrupteur"><input type="checkbox" data-action="materiel" data-m="${m.id}" ${p.materiel.includes(m.id) ? "checked" : ""}><span>${m.nom}</span></label>`)}</div>
      <p class="discret petit">Sans sac, les rounds de sac deviennent du shadow. Sans corde, la corde est simulée. Élastique, balles et médecine-ball servent à certains exercices des pros.</p>
    </section>`;
}

export const actionsReglages = {
  garde(el, e, ctx) { ctx.store.majProfil({ garde: el.dataset.g }); ctx.rafraichir(); },
  "basculer-jour"(el, e, ctx) {
    const cle = el.dataset.cle, j = el.dataset.j, liste = ctx.store.profil[cle];
    const nouv = liste.includes(j) ? liste.filter((x) => x !== j) : JOURS.filter((x) => x === j || liste.includes(x));
    if (cle === "jours_disponibles" && !nouv.length) return ctx.toast("Garde au moins un jour disponible.");
    ctx.store.majProfil({ [cle]: nouv });
    ctx.rafraichir();
  },
  materiel(el, e, ctx) {
    const m = el.dataset.m, liste = ctx.store.profil.materiel;
    ctx.store.majProfil({ materiel: el.checked ? [...new Set([...liste, m])] : liste.filter((x) => x !== m) });
    ctx.rafraichir();
  },
};

export const profil = {
  rendre(ctx) {
    const p = ctx.store.profil;
    const sync = { local: "Données enregistrées sur cet appareil.", sync: "Synchronisation en cours…", ok: "Données enregistrées sur cet appareil et dans ton compte Claude.", erreur: "Données enregistrées sur cet appareil. La copie dans ton compte n'a pas pu se faire." }[ctx.store.statutSync];
    return html`
      ${enTete("Profil", "Réglages du coach")}
      <section class="bloc">
        <label class="champ"><span>Prénom (facultatif)</span><input type="text" autocomplete="given-name" value="${p.prenom}" data-action="prenom" maxlength="30"></label>
        <label class="champ"><span>Semaine du programme</span>
          <select data-action="semaine">${Array.from({ length: 8 }, (_, i) => html`<option value="${i + 1}" ${p.semaine === i + 1 ? "selected" : ""}>Semaine ${i + 1} : ${ctx.brut.semaines[i].titre}</option>`)}</select></label>
      </section>
      ${formulaireReglages(ctx)}
      ${installation()}
      <details class="replie"><summary>Hypothèses à confirmer</summary>
        <ul class="hypotheses">${ctx.brut.hypotheses.filter((h) => h.a_confirmer).map((h) => html`<li>${h.texte}</li>`)}</ul>
        <p class="discret petit">Si l'une d'elles est fausse pour toi, dis-le dans le projet : le programme sera ajusté.</p>
      </details>
      <section class="bloc">
        <h3>Sauvegarde</h3>
        <p class="discret">${sync}</p>
        <div class="rangee">
          <button class="btn secondaire" data-action="exporter">Copier une sauvegarde</button>
          <button class="btn secondaire" data-action="montrer-import">Restaurer</button>
        </div>
        <div id="zone-import" hidden>
          <label class="champ"><span>Colle ici une sauvegarde copiée</span><textarea rows="4" id="texte-import"></textarea></label>
          <button class="btn principal" data-action="importer">Restaurer cette sauvegarde</button>
        </div>
      </section>
      <p class="discret petit marge">Boxe Coach · version 4.0 · ${ctx.brut.avertissement}</p>`;
  },
  actions: {
    ...actionsReglages,
    prenom(el, e, ctx) { ctx.store.majProfil({ prenom: el.value.trim().slice(0, 30) }); },
    semaine(el, e, ctx) { ctx.store.majProfil({ semaine: Number(el.value) }); ctx.toast(`Semaine ${el.value} sélectionnée.`); },
    async exporter(el, e, ctx) {
      const texte = JSON.stringify(ctx.store.etat);
      try { await navigator.clipboard.writeText(texte); ctx.toast("Sauvegarde copiée. Colle-la dans tes notes pour la garder."); }
      catch {
        document.getElementById("zone-import").hidden = false;
        const t = document.getElementById("texte-import");
        t.value = texte; t.select();
        ctx.toast("Copie automatique refusée : sélectionne le texte et copie-le.");
      }
    },
    "montrer-import"() { document.getElementById("zone-import").hidden = false; },
    async importer(el, e, ctx) {
      let donnees;
      try { donnees = JSON.parse(document.getElementById("texte-import").value); } catch { return ctx.toast("Ce texte n'est pas une sauvegarde valide."); }
      const r = reparer(donnees);
      const ok = await ctx.dialogue({ titre: "Restaurer ?", texte: `${Object.keys(r.logs).length} séances trouvées. Elles seront fusionnées avec tes données actuelles, rien n'est effacé.`, ok: "Restaurer" });
      if (!ok) return;
      ctx.store.importer(donnees);
      ctx.toast("Sauvegarde restaurée.");
      ctx.rafraichir();
    },
  },
};

export const bienvenue = {
  rendre(ctx) {
    return html`
      <section class="bienvenue">
        <p class="surtitre">Boxe anglaise · coach personnel</p>
        <h1>Trois réglages, et on commence.</h1>
        <p>Ton programme de 8 semaines se cale autour de ton club et de ton matériel. Tu pourras tout changer plus tard dans le profil.</p>
      </section>
      ${formulaireReglages(ctx)}
      <section class="bloc"><button class="btn principal large" data-action="fin-bienvenue">C'est parti</button>
      <p class="discret petit">${ctx.brut.avertissement}</p></section>`;
  },
  actions: {
    ...actionsReglages,
    "fin-bienvenue"(el, e, ctx) { ctx.store.majProfil({ onboarding_fait: true, semaine_debut: ctx.store.profil.semaine_debut ?? null }); ctx.aller("accueil"); },
  },
};

/** Aide à l'installation sur l'écran d'accueil (masquée une fois l'app installée). */
function installation() {
  const installee = navigator.standalone || globalThis.matchMedia?.("(display-mode: standalone)").matches;
  if (installee) return "";
  if (globalThis.claude) return html`<section class="bloc"><h3>Installer sur l'iPhone</h3>
    <p class="discret">Ici, l'app tourne dans Claude. La version installable (plein écran, hors ligne) sera à une autre adresse. Pour y garder ton historique : « Copier une sauvegarde » ici, puis « Restaurer » là-bas.</p></section>`;
  return html`<section class="bloc"><h3>Installer sur l'iPhone</h3>
    <ol class="etapes"><li>Ouvre cette page dans <b>Safari</b>.</li><li>Touche le bouton <b>Partager</b> (carré avec une flèche).</li><li>Choisis <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</li></ol>
    <p class="discret petit">Ensuite, lance Boxe Coach depuis son icône : plein écran, et ça marche sans réseau.</p></section>`;
}
