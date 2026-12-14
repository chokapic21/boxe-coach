// Bilan après le combat : s'ouvre tout seul le lendemain du combat (voir app.js), questions notées de 0 à 10.
import { html } from "../dom.js";
import { dateISO } from "../../domain/jours.js";
import { lireCombat, dateCombatLisible } from "../../domain/combat.js";
import { QUESTIONS_COMBAT, RESULTATS, ARRETS, nouveauBilanCombat, bilanDu, conseilsBilan } from "../../domain/bilan-combat.js";
import { lireObjectif } from "../../domain/objectif.js";

// Réponses en cours (non enregistrées tant qu'on n'a pas touché « Enregistrer »).
const brouillon = { date: null, reponses: {}, resultat: null, arret: null, notes: "" };
const vue = { fait: null };

/** Échelle de 0 à 10 (11 boutons), avec le sens de 0 et de 10 écrit dessous. */
function echelle0a10(q, valeur) {
  return html`<fieldset class="question-combat"><legend>${q.nom}</legend>
    <div class="noteur onze" role="radiogroup" aria-label="${q.nom}, de 0 à 10">
      ${Array.from({ length: 11 }, (_, n) => html`<button type="button" role="radio" aria-checked="${String(valeur === n)}" class="pastille-note ${valeur === n ? "choisie or" : ""}" data-action="bilan-note" data-q="${q.id}" data-n="${n}">${n}</button>`)}
    </div>
    <p class="bornes"><span>0 = ${q.bas}</span><span>10 = ${q.haut}</span></p></fieldset>`;
}

/** Les conseils d'un bilan enregistré (aussi utilisés dans Progrès). */
export function listeConseils(bilan) {
  return html`${conseilsBilan(bilan).map((c) => html`<p class="conseil ${c.niveau === "bravo" ? "info" : c.niveau}">${c.texte}${c.action ? html` <button class="btn lien" data-action="bilan-conseil" ${c.action.objectif ? html`data-objectif="${c.action.objectif}"` : html`data-route="${c.action.route}"`}>${c.action.nom}</button>` : ""}</p>`)}`;
}

export const bilanCombat = {
  rendre(ctx) {
    const p = ctx.store.profil, c = lireCombat(p.combat);
    const fait = vue.fait ? ctx.store.mesures[vue.fait] : null;
    if (fait) {
      return html`<section class="bilan-combat">
        <p class="surtitre">Bilan du combat · ${dateCombatLisible(fait.date)}</p>
        <h1>Merci. Voici ta reprise.</h1>
        ${listeConseils(fait)}
        <p class="discret">Cette semaine, tes séances sont plus légères (environ 40 % de volume en moins). Tu retrouves ce bilan dans Progrès.</p>
        <button class="btn principal large" data-action="bilan-fin">Revenir à l'accueil</button></section>`;
    }
    if (!c) return html`<section class="vide"><h2>Pas de combat enregistré</h2><button class="btn principal" data-action="aller" data-route="accueil">Revenir à l'accueil</button></section>`;
    if (brouillon.date !== c.date) Object.assign(brouillon, { date: c.date, reponses: {}, resultat: null, arret: null, notes: "" });
    const deja = bilanDu(ctx.store.mesures, c.date);
    return html`<section class="bilan-combat">
      <p class="surtitre">Combat du ${dateCombatLisible(c.date)}</p>
      <h1>Bilan du combat</h1>
      <p class="discret">${deja ? "Tu l'as déjà rempli : tes nouvelles réponses remplaceront les anciennes." : "1 minute. Réponds à ce que tu veux, laisse le reste. Ça sert à régler ta reprise et à préparer le prochain."}</p>
      ${QUESTIONS_COMBAT.map((q) => echelle0a10(q, brouillon.reponses[q.id] ?? null))}
      <fieldset class="question-combat"><legend>Résultat</legend><div class="puces">
        ${Object.entries(RESULTATS).map(([id, nom]) => html`<button type="button" class="puce ${brouillon.resultat === id ? "active" : ""}" aria-pressed="${brouillon.resultat === id}" data-action="bilan-resultat" data-v="${id}">${nom}</button>`)}</div></fieldset>
      <fieldset class="question-combat"><legend>L'arbitre a arrêté le combat pour toi ?</legend><div class="choix-liste">
        ${Object.entries(ARRETS).map(([id, a]) => html`<button type="button" class="option ${brouillon.arret === id ? "active" : ""}" aria-pressed="${brouillon.arret === id}" data-action="bilan-arret" data-v="${id}">${a.nom}</button>`)}</div></fieldset>
      <label class="champ"><span>Ce que tu retiens <small class="discret">(facultatif)</small></span><textarea rows="3" maxlength="500" data-action="bilan-notes" placeholder="Ce qui a marché, ce que tu veux travailler…">${brouillon.notes}</textarea></label>
      <button class="btn principal large" data-action="bilan-enregistrer">Enregistrer le bilan</button>
      <div class="rangee"><button class="btn lien" data-action="bilan-plus-tard">Plus tard</button><button class="btn lien" data-action="bilan-ignorer">Ne pas faire ce bilan</button></div>
    </section>`;
  },
  actions: {
    "bilan-note"(el, e, ctx) {
      const q = el.dataset.q, n = Number(el.dataset.n);
      brouillon.reponses[q] = brouillon.reponses[q] === n ? null : n;
      ctx.rafraichir();
    },
    "bilan-resultat"(el, e, ctx) { brouillon.resultat = brouillon.resultat === el.dataset.v ? null : el.dataset.v; ctx.rafraichir(); },
    "bilan-arret"(el, e, ctx) { brouillon.arret = brouillon.arret === el.dataset.v ? null : el.dataset.v; ctx.rafraichir(); },
    "bilan-notes"(el) { brouillon.notes = el.value; },
    "bilan-enregistrer"(el, e, ctx) {
      const c = lireCombat(ctx.store.profil.combat);
      if (!c) return;
      const b = ctx.store.enregistrerMesure(nouveauBilanCombat({ date: c.date, format: c.format, ...brouillon }));
      brouillon.date = null;
      vue.fait = b.id;
      ctx.rafraichir(); scrollTo(0, 0);
    },
    "bilan-plus-tard"(el, e, ctx) { ctx.store.majProfil({ bilan_combat_plus_tard: dateISO() }); ctx.toast("D'accord, je te le redemande demain."); ctx.aller("accueil"); },
    async "bilan-ignorer"(el, e, ctx) {
      if (!(await ctx.dialogue({ titre: "Ne pas faire ce bilan ?", texte: "Il ne s'ouvrira plus pour ce combat. Ta semaine de reprise reste plus légère.", ok: "Ne pas le faire" }))) return;
      ctx.store.majProfil({ bilan_combat_ignore: ctx.store.profil.combat?.date ?? null });
      ctx.aller("accueil");
    },
    "bilan-conseil"(el, e, ctx) {
      if (el.dataset.objectif) { ctx.store.majProfil({ objectif: lireObjectif(el.dataset.objectif) }); ctx.toast("Objectif « Tenir les rounds » choisi."); ctx.rafraichir(); }
      else { vue.fait = null; ctx.aller(el.dataset.route); }
    },
    "bilan-fin"(el, e, ctx) { vue.fait = null; ctx.aller("accueil"); scrollTo(0, 0); },
  },
};
