import { html } from "../dom.js";
import { enTete } from "../commun.js";
import { blocMedailles, actionsMedailles } from "../medailles.js";
import { blocCapacites } from "../capacites.js";
import { JOURS, dateISO } from "../../domain/jours.js";
import { placerEnSemaine, texteChangementSemaine } from "./seance.js";
import { VERSION_ETAT } from "../../domain/etat.js";
import { categoriePoids, texteLimites, lireTaille, lireAllonge, lirePoids, nouvellePesee, dernierPoids, ecartAllonge, SOURCE_CATEGORIES } from "../../domain/mesures.js";
import { fichierSauvegarde, lireSauvegarde, texteResume } from "../../domain/sauvegarde.js";
import { calendrierIcs } from "../../domain/rappels.js";
import { mettreAJourWidget, scriptPourWidget } from "../widget.js";
import { LIEN_DEPOT, LIEN_CLE, lireCle } from "../../domain/planning-github.js";
import { liaison, relier, delier, synchroniser } from "../planning-github.js";
import { OBJECTIFS, lireObjectif } from "../../domain/objectif.js";
import { FORMATS_COMBAT, SOURCES_COMBAT, lireCombat, phaseCombat, messageCombat, joursAvant } from "../../domain/combat.js";

const LIB_COPIE = { "avant-restauration": "Avant la dernière restauration", illisible: "Données illisibles mises de côté" };

/** Propose le fichier : partage (iPhone : « Enregistrer dans Fichiers ») si possible, sinon téléchargement. Renvoie false si annulé. */
async function proposerFichier(f, ctx) {
  const fichier = typeof File === "function" ? new File([f.texte], f.nom, { type: f.type }) : null;
  if (fichier && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: f.nom }); ctx.toast("Sauvegarde prête."); return true; }
    catch (err) { if (err?.name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(new Blob([f.texte], { type: f.type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: f.nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  ctx.toast("Fichier de sauvegarde enregistré.");
  return true;
}

/** Objectif personnel : change le conseil mis en avant, pas le programme. */
function blocObjectif(p) {
  const o = OBJECTIFS[p.objectif];
  return html`<section class="bloc objectif"><label class="champ"><span>Ton objectif (facultatif)</span>
    <select data-action="objectif"><option value="" ${!o ? "selected" : ""}>Pas d'objectif précis</option>
      ${Object.entries(OBJECTIFS).map(([id, x]) => html`<option value="${id}" ${p.objectif === id ? "selected" : ""}>${x.nom}</option>`)}</select></label>
    <p class="discret petit">${o ? o.texte : "Choisis-en un : le coach mettra en avant ce qui compte pour toi. Le programme reste le même."}${o?.source ? html` <a href="${o.source.url}" target="_blank" rel="noopener">Source FFBoxe</a>` : ""}</p></section>`;
}

/** Préparation à un combat : une date, un format de rounds ; la semaine en cours s'adapte aux jours restants. */
function blocCombat(p) {
  const c = lireCombat(p.combat);
  const mc = messageCombat(phaseCombat(c));
  const passe = c && joursAvant(c.date) < 0;
  return html`<section class="bloc combat" id="combat"><h3>Préparer un combat</h3>
    <p class="discret">${passe ? "Ce combat est passé. Mets la date du prochain : une nouvelle préparation commence." : c ? "Tes séances s'adaptent aux jours qui restent." : "Mets la date de ton combat : tes séances s'adaptent aux jours qui restent."}</p>
    <label class="champ"><span>Date du combat</span><input type="date" data-action="combat-date" min="${dateISO()}" value="${c?.date ?? ""}"></label>
    ${c ? html`<label class="champ"><span>Format des rounds</span><select data-action="combat-format">
        ${Object.entries(FORMATS_COMBAT).map(([id, f]) => html`<option value="${id}" ${c.format === id ? "selected" : ""}>${f.nom} (${f.detail})</option>`)}</select></label>
      ${mc ? html`<p class="conseil info"><b>${mc.titre}.</b> ${mc.texte}</p>` : ""}
      <button class="btn lien" data-action="combat-retirer">Retirer le combat</button>` : ""}
    <details class="replie"><summary>Comment les séances s'adaptent</summary>
      <ul class="petit">
        <li><b>8 à 4 semaines avant</b> : les rounds de shadow passent au format du combat.</li>
        <li><b>4 à 2 semaines avant</b> : rounds un cran plus intenses, simulation de combat (les rounds du combat en shadow, 8/10) dans la séance physique.</li>
        <li><b>2 dernières semaines (affûtage)</b> : 40 % puis 60 % de volume en moins, même intensité, plus de tests. C'est ce que recommandent les études et Boxing Science pour arriver frais.</li>
        <li><b>La veille</b> : seulement 15 min d'activation légère. <b>Le jour J</b> : pas de séance.</li>
      </ul>
      <p class="discret petit">Le sparring et le feu vert pour combattre restent l'affaire de ton entraîneur. Il faut une licence FFBoxe et un certificat médical boxe.</p>
      <p class="discret petit">Sources : ${SOURCES_COMBAT.map((s, i) => html`${i ? " · " : ""}<a href="${s.url}" target="_blank" rel="noopener">${s.titre}</a>`)}</p>
    </details></section>`;
}

/**
 * Rappels : l'iPhone ne laisse pas une app web programmer ses propres notifications sans serveur.
 * Le Calendrier le fait très bien : on lui donne les séances de la semaine type, avec une alerte.
 */
function blocRappels(ctx) {
  const p = ctx.store.profil;
  return html`<section class="bloc rappels"><h3>Rappels</h3>
    <p class="discret">Ajoute tes séances au Calendrier de l'iPhone : il te prévient à l'heure choisie, chaque semaine, même app fermée.</p>
    <label class="champ"><span>Heure de la séance</span><input type="time" data-action="rappel-heure" value="${p.rappel_heure ?? "18:00"}"></label>
    <label class="interrupteur"><input type="checkbox" data-action="rappel-club" ${p.rappel_club !== false ? "checked" : ""}><span>Rappel à 21 h 30 les jours de club pour noter le cours</span></label>
    <button class="btn secondaire large" data-action="rappels-calendrier">Ajouter au Calendrier</button>
    <p class="discret petit">Si tu changes tes jours de club, supprime l'ancien rendez-vous dans le Calendrier et ajoute le nouveau.</p>
  </section>`;
}

/**
 * Widget iPhone de l'app Claude (5.25) : l'app lui envoie le planning par un dépôt GitHub public.
 * Tant que ce n'est pas relié, les 3 étapes ; ensuite, l'état du dernier envoi.
 */
function blocWidget(p) {
  const l = liaison();
  const le = l?.le ? new Date(l.le).toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : null;
  const contenu = globalThis.claude ? html`<p class="discret">Pour relier le widget, ouvre la version installée de l'app, pas celle dans Claude.</p>`
    : l ? html`<p class="discret">${l.erreur ? html`<b>Dernier envoi raté.</b> ${l.erreur}` : `Relié. Dernier envoi : ${le}.`}</p>
      <button class="btn secondaire large" data-action="planning-envoyer">Envoyer maintenant</button>
      <button class="btn lien" data-action="planning-delier">Ne plus envoyer</button>
      <p class="discret petit">Chaque changement part tout seul. Le widget se met à jour quand l'iPhone le recharge, souvent en 30 minutes ou plus.</p>`
    : html`<p class="discret">Relie le widget de l'app Claude : il suivra tes jours de club, tes séances décalées et tes séances faites.</p>
      <details class="replie"><summary>Relier le widget (5 minutes)</summary>
        <ol class="etapes">
          <li><a href="${LIEN_DEPOT}" target="_blank" rel="noopener">Crée le dépôt public</a> : touche <b>Create repository</b> en bas.</li>
          <li><a href="${LIEN_CLE}" target="_blank" rel="noopener">Crée la clé</a> : à « Repository access », choisis <b>Only select repositories</b> puis <b>boxe-planning</b>. Touche <b>Generate token</b> et copie la clé.</li>
          <li>Colle la clé ici, puis touche <b>Relier</b>.</li>
        </ol>
        <label class="champ"><span>Clé GitHub</span><input type="password" id="cle-github" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
        <button class="btn principal large" data-action="planning-relier">Relier</button>
        <p class="discret petit">La clé reste sur ce téléphone et ne sert qu'à ce dépôt. Ne la donne à personne. Elle dure 1 an.</p>
        <p class="discret petit"><b>Visible par tout le monde :</b> tes jours de séance et de club, les séances décalées et faites. Jamais tes notes, ta fatigue ni tes mesures.</p>
      </details>`;
  return html`<section class="bloc widget" id="widget"><h3>Widget iPhone</h3>${contenu}${widgetScriptable(p)}</section>`;
}

/**
 * Widget iPhone : une app web n'en a pas sur iOS. L'app gratuite Scriptable sert d'intermédiaire :
 * on copie un script qui contient la semaine type et le combat (pas les notes ni l'historique).
 */
function widgetScriptable(p) {
  return html`<details class="replie"><summary>Ancien widget (avec Scriptable)</summary>
    <p class="discret">Ta prochaine séance et le compte à rebours de ton combat sur l'écran d'accueil, avec l'app gratuite <b>Scriptable</b>.</p>
    ${p.widget_installe ? html`<button class="btn principal large" data-action="widget-maj">Mettre à jour le widget</button>
    <p class="discret petit">Un toucher : Scriptable s'ouvre et le widget reçoit tes séances faites, tes jours de club et ton combat. Reviens ensuite avec le lien en haut à gauche.</p>` : ""}
    <button class="btn secondaire large" data-action="widget-copier">Copier le script du widget</button>
    <textarea id="texte-widget" rows="4" readonly hidden></textarea>
    <details class="replie"><summary>Installer le widget (2 minutes)</summary>
      <ol class="etapes">
        <li>Installe <b>Scriptable</b> depuis l'App Store (gratuite).</li>
        <li>Ici, touche <b>Copier le script du widget</b>.</li>
        <li>Ouvre Scriptable, touche <b>+</b> en haut à droite, puis appuie longuement dans la page blanche et choisis <b>Coller</b>.</li>
        <li>Touche le titre « Untitled Script » en haut et renomme-le <b>Boxe</b>. Touche ▶ en bas pour voir l'aperçu, puis <b>Done</b> en haut à gauche.</li>
        <li>Sur l'écran d'accueil, appuie longuement sur un espace vide, touche <b>Modifier</b> puis <b>Ajouter un widget</b>, cherche <b>Scriptable</b>, choisis une taille et touche <b>Ajouter le widget</b>.</li>
        <li>Appuie longuement sur le nouveau widget, touche <b>Modifier le widget</b>, et à « Script » choisis <b>Boxe</b>.</li>
      </ol>
      <p class="discret petit">Ensuite, après une séance ou si tu changes tes jours de club ou ton combat, touche <b>Mettre à jour le widget</b> (ici ou à la fin d'une séance). Le script doit bien s'appeler <b>Boxe</b>.</p>
      <p class="discret petit">Le widget ne voit ni tes notes ni ton historique : seulement ton planning, ton combat et les jours où une séance ou un cours a été fait. Après 21 h, il passe au lendemain.</p>
    </details></details>`;
}

/** Ouvre le fichier .ics : sur iPhone, Safari propose « Ajouter au calendrier » ; ailleurs, il est téléchargé. */
function ouvrirIcs(texte) {
  const url = URL.createObjectURL(new Blob([texte], { type: "text/calendar;charset=utf-8" }));
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const a = Object.assign(document.createElement("a"), { href: url, ...(iphone ? {} : { download: "boxe-coach-rappels.ics" }) });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Enregistre un fichier de sauvegarde de l'état actuel et retient la date (pour le rappel mensuel). */
export async function sauvegarderFichier(ctx) {
  const ok = await proposerFichier(fichierSauvegarde(ctx.store.etat), ctx);
  if (ok) ctx.store.majProfil({ derniere_sauvegarde: new Date().toISOString() });
  return ok;
}

/** Restaure après confirmation. Ne remplace jamais : fusionne, et garde une copie de l'avant. */
async function restaurer(texte, ctx) {
  const r = lireSauvegarde(texte);
  if (!r.ok) return ctx.toast(r.erreur);
  const ok = await ctx.dialogue({ titre: "Restaurer ?", texte: `Cette sauvegarde contient ${texteResume(r.resume)}. Elle sera fusionnée avec tes données actuelles : aucune séance n'est effacée. Tes réglages (garde, jours de club, matériel) seront ceux de la sauvegarde.`, ok: "Restaurer" });
  if (!ok) return;
  ctx.store.importer(r.etat);
  ctx.toast(`Sauvegarde restaurée : ${texteResume(ctx.store.resume())}.`);
  ctx.rafraichir();
}

/** Catégorie de poids (texte seul, mis à jour pendant la saisie sans redessiner l'écran). */
function texteCategorie(ctx) {
  const m = ctx.store.profil.mensurations, poids = dernierPoids(ctx.store.mesures)?.valeur ?? null;
  if (poids == null) return "Entre ton poids pour voir ta catégorie.";
  if (!m.sexe) return "Choisis Homme ou Femme : les catégories ne sont pas les mêmes.";
  const c = categoriePoids(poids, m.sexe);
  const e = ecartAllonge(m);
  return `Catégorie amateur : ${c.nom} (${texteLimites(c)}).` + (e != null ? ` Allonge ${e >= 0 ? "+" : ""}${e} cm par rapport à ta taille.` : "");
}

/** Mensurations : taille, poids (gardé comme pesée datée), allonge. */
export function blocMensurations(ctx) {
  const m = ctx.store.profil.mensurations, poids = dernierPoids(ctx.store.mesures);
  const sexe = (v, nom) => html`<button class="${m.sexe === v ? "active" : ""}" aria-pressed="${m.sexe === v}" data-action="sexe" data-s="${v}">${nom}</button>`;
  return html`<section class="bloc mensurations" id="mensurations">
    <h3>Tes mensurations</h3>
    <div class="segments">${sexe("homme", "Homme")}${sexe("femme", "Femme")}</div>
    <div class="trois-champs">
      <label class="champ"><span>Taille</span><span class="avec-unite"><input type="text" inputmode="decimal" data-action="mensuration" data-k="taille_cm" value="${m.taille_cm ?? ""}" placeholder="175"><small>cm</small></span></label>
      <label class="champ"><span>Poids</span><span class="avec-unite"><input type="text" inputmode="decimal" data-action="poids" value="${poids?.valeur ?? ""}" placeholder="70"><small>kg</small></span></label>
      <label class="champ"><span>Allonge <small class="discret">(facultatif)</small></span><span class="avec-unite"><input type="text" inputmode="decimal" data-action="mensuration" data-k="allonge_cm" value="${m.allonge_cm ?? ""}" placeholder="178"><small>cm</small></span></label>
    </div>
    <p class="categorie" id="texte-categorie" aria-live="polite">${texteCategorie(ctx)}</p>
    <p class="discret petit">Allonge : bras écartés à l'horizontale, du bout d'un majeur à l'autre. Chaque nouveau poids est daté : tu suivras son évolution dans Progrès${poids ? ` (dernier : ${poids.valeur} kg)` : ""}. Catégories : <a href="${SOURCE_CATEGORIES.url}" target="_blank" rel="noopener">${SOURCE_CATEGORIES.titre}</a>.</p>
  </section>`;
}

const majCategorie = (ctx) => { const el = document.getElementById("texte-categorie"); if (el) el.textContent = texteCategorie(ctx); };

/** Formulaire commun au profil et à l'accueil du premier lancement (garde, jours, matériel). Les mensurations sont à part : facultatives, elles ne sont pas demandées au premier lancement. */
export function formulaireReglages(ctx) {
  const p = ctx.store.profil, prog = ctx.prog();
  const interrupteur = (m) => html`<label class="interrupteur"><input type="checkbox" data-action="materiel" data-m="${m.id}" ${p.materiel.includes(m.id) ? "checked" : ""}><span>${m.nom}</span></label>`;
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
      <div class="materiel">${prog.materiel_possible.map(interrupteur)}</div>
      <p class="discret petit">Sans sac, les rounds de sac deviennent du shadow. Sans corde, la corde est simulée.</p>
      <details class="replie"><summary>Petit matériel en plus (facultatif)</summary>
        <div class="materiel">${ctx.pros.materiel_extra.map(interrupteur)}</div>
        <p class="discret petit">Élastique, balles et médecine-ball servent à certains exercices des pros.</p>
      </details>
    </section>`;
}

export const actionsReglages = {
  sexe(el, e, ctx) {
    const m = ctx.store.profil.mensurations;
    ctx.store.majProfil({ mensurations: { ...m, sexe: m.sexe === el.dataset.s ? null : el.dataset.s } });
    ctx.rafraichir();
  },
  mensuration(el, e, ctx) {
    const k = el.dataset.k, v = (k === "taille_cm" ? lireTaille : lireAllonge)(el.value);
    if (el.value.trim() !== "" && v == null) return;
    ctx.store.majProfil({ mensurations: { ...ctx.store.profil.mensurations, [k]: v } });
    majCategorie(ctx);
  },
  poids(el, e, ctx) {
    const v = lirePoids(el.value);
    if (v == null) return;
    ctx.store.enregistrerMesure(nouvellePesee({ poids_kg: v }));
    majCategorie(ctx);
  },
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
    const copies = ["avant-restauration", "illisible", ...Array.from({ length: VERSION_ETAT - 1 }, (_, i) => `avant-v${i + 2}`)].map((n) => ctx.store.copie(n)).filter((c) => c?.etat);
    const sync = { local: "Données enregistrées sur cet appareil.", sync: "Synchronisation en cours…", ok: "Données enregistrées sur cet appareil et dans ton compte Claude.", erreur: "Données enregistrées sur cet appareil. La copie dans ton compte n'a pas pu se faire." }[ctx.store.statutSync];
    return html`
      ${enTete("Profil", "Réglages du coach")}
      ${blocCapacites(ctx)}
      ${blocMedailles(ctx)}
      <section class="bloc">
        <label class="champ"><span>Prénom (facultatif)</span><input type="text" autocomplete="given-name" value="${p.prenom}" data-action="prenom" maxlength="30"></label>
        <label class="champ"><span>Semaine du programme</span>
          <select data-action="semaine">${Array.from({ length: 8 }, (_, i) => html`<option value="${i + 1}" ${p.semaine === i + 1 ? "selected" : ""}>Semaine ${i + 1} : ${ctx.brut.semaines[i].titre}</option>`)}</select></label>
        ${(p.cycle ?? 1) > 1 ? html`<label class="champ"><span>Cycle</span>
          <select data-action="cycle">${[1, 2, 3].map((c) => html`<option value="${c}" ${(p.cycle ?? 1) === c ? "selected" : ""}>${c === 1 ? "Cycle 1 : programme de base" : `Cycle ${c} : semaines 5 à 8 renforcées (${c === 2 ? "un exercice sur deux" : "tous les exercices"})`}</option>`)}</select></label>` : ""}
      </section>
      ${blocObjectif(p)}
      ${blocCombat(p)}
      ${formulaireReglages(ctx)}
      <details class="replie" id="replie-mensurations"><summary>Tes mensurations (facultatif)</summary>${blocMensurations(ctx)}</details>
      ${blocRappels(ctx)}
      ${blocWidget(p)}
      ${installation()}
      <section class="bloc sauvegarde">
        <h3>Sauvegarde</h3>
        <p class="discret">${sync} ${p.derniere_sauvegarde ? `Dernier fichier de sauvegarde : le ${new Date(p.derniere_sauvegarde).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}.` : "Aucun fichier de sauvegarde pour l'instant."}</p>
        <p class="discret petit">Garde de temps en temps un fichier de sauvegarde (dans Fichiers ou iCloud) : si tu changes de téléphone ou effaces les données du navigateur, tu pourras tout retrouver.</p>
        <div class="rangee">
          <button class="btn secondaire" data-action="enregistrer-fichier">Enregistrer un fichier</button>
          <label class="btn secondaire fichier">Ouvrir un fichier<input type="file" accept=".json,application/json,text/plain" data-action="ouvrir-fichier" hidden></label>
        </div>
        <details class="replie"><summary>Par copier-coller</summary>
          <div class="rangee">
            <button class="btn secondaire" data-action="exporter">Copier une sauvegarde</button>
            <button class="btn secondaire" data-action="montrer-import">Restaurer</button>
          </div>
          <div id="zone-import" hidden>
            <label class="champ"><span>Colle ici une sauvegarde copiée</span><textarea rows="4" id="texte-import"></textarea></label>
            <button class="btn principal" data-action="importer">Restaurer cette sauvegarde</button>
          </div>
        </details>
        ${copies.length ? html`<details class="replie"><summary>Copies de sécurité</summary>
          <p class="discret petit">L'app garde ici tes données telles qu'elles étaient juste avant une restauration ou une mise à jour.</p>
          ${copies.map((c) => html`<button class="btn lien" data-action="telecharger-copie" data-nom="${c.nom}">${LIB_COPIE[c.nom] ?? c.nom} (${new Date(c.le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}) : enregistrer</button>`)}
        </details>` : ""}
      </section>
      <button class="btn secondaire large" data-action="aller" data-route="tuto">Comment ça marche</button>
      <p class="discret petit marge">Boxe Coach · version 5.24 · ${ctx.brut.avertissement}</p>`;
  },
  actions: {
    ...actionsReglages,
    ...actionsMedailles,
    "rappel-heure"(el, e, ctx) { if (/^\d\d:\d\d$/.test(el.value)) ctx.store.majProfil({ rappel_heure: el.value }); },
    "rappel-club"(el, e, ctx) { ctx.store.majProfil({ rappel_club: el.checked }); },
    "rappels-calendrier"(el, e, ctx) {
      const p = ctx.store.profil;
      ouvrirIcs(calendrierIcs({ codes: ctx.prog().semaine_type.codes, heure: p.rappel_heure ?? "18:00", club: p.rappel_club !== false, url: location.href.split("#")[0] }));
      ctx.store.majProfil({ rappels_ajoutes: dateISO() });
      ctx.toast("Rappels prêts : valide l'ajout dans le Calendrier.");
    },
    "combat-date"(el, e, ctx) {
      const p = ctx.store.profil;
      if (!el.value) return;
      const c = lireCombat({ date: el.value, format: p.combat?.format });
      if (!c || c.date < dateISO()) return ctx.toast("Choisis une date à venir.");
      // Un combat prévu : l'objectif devient « premier combat » s'il n'y en avait pas.
      ctx.store.majProfil({ combat: c, ...(p.objectif ? {} : { objectif: "combat" }) });
      ctx.rafraichir();
    },
    "combat-format"(el, e, ctx) { const c = lireCombat({ ...ctx.store.profil.combat, format: el.value }); if (c) { ctx.store.majProfil({ combat: c }); ctx.rafraichir(); } },
    async "combat-retirer"(el, e, ctx) {
      if (!(await ctx.dialogue({ titre: "Retirer le combat ?", texte: "Les séances reviennent au programme normal. Les séances déjà faites restent dans l'historique.", ok: "Retirer" }))) return;
      ctx.store.majProfil({ combat: null });
      ctx.rafraichir();
    },
    objectif(el, e, ctx) { ctx.store.majProfil({ objectif: lireObjectif(el.value) }); ctx.rafraichir(); },
    prenom(el, e, ctx) { ctx.store.majProfil({ prenom: el.value.trim().slice(0, 30) }); },
    cycle(el, e, ctx) { ctx.store.majProfil({ cycle: Number(el.value) }); ctx.toast(`Cycle ${el.value} sélectionné.`); },
    async semaine(el, e, ctx) {
      const n = Number(el.value);
      if (n === ctx.store.profil.semaine) return;
      if (!(await ctx.dialogue({ titre: `Te placer en semaine ${n} ?`, texte: texteChangementSemaine(ctx, n), ok: `Semaine ${n}` }))) { el.value = String(ctx.store.profil.semaine); return; }
      placerEnSemaine(ctx, n);
      ctx.toast(`Semaine ${n} sélectionnée.`);
      ctx.rafraichir();
    },
    async "planning-relier"(el, e, ctx) {
      const lu = lireCle(document.getElementById("cle-github").value);
      if (!lu.ok) return ctx.toast(lu.erreur);
      el.disabled = true;
      const r = await relier(ctx, lu.cle);
      el.disabled = false;
      ctx.toast(r.ok ? "Relié. Ton planning est envoyé." : r.erreur);
      if (r.ok) ctx.rafraichir();
    },
    async "planning-envoyer"(el, e, ctx) {
      el.disabled = true;
      const r = await synchroniser(ctx, { force: true });
      el.disabled = false;
      ctx.toast(r?.ok ? "Planning envoyé." : r?.erreur ?? "Rien à envoyer.");
      ctx.rafraichir();
    },
    async "planning-delier"(el, e, ctx) {
      if (!(await ctx.dialogue({ titre: "Ne plus envoyer ?", texte: "La clé est effacée de ce téléphone et le widget ne suivra plus l'app. Ce qui est déjà en ligne y reste : pour l'effacer, supprime le dépôt boxe-planning sur GitHub.", ok: "Ne plus envoyer" }))) return;
      delier();
      ctx.rafraichir();
    },
    async "widget-copier"(el, e, ctx) {
      const texte = scriptPourWidget(ctx);
      ctx.store.majProfil({ widget_installe: true });
      try { await navigator.clipboard.writeText(texte); ctx.toast("Script copié. Colle-le dans Scriptable."); ctx.rafraichir(); }
      catch {
        const t = document.getElementById("texte-widget");
        t.hidden = false; t.value = texte; t.select();
        ctx.toast("Copie automatique refusée : sélectionne le texte et copie-le.");
      }
    },
    "widget-maj"(el, e, ctx) { mettreAJourWidget(ctx); },
    async exporter(el, e, ctx) {
      const texte = JSON.stringify(ctx.store.etat);
      try { await navigator.clipboard.writeText(texte); ctx.store.majProfil({ derniere_sauvegarde: new Date().toISOString() }); ctx.toast("Sauvegarde copiée. Colle-la dans tes notes pour la garder."); }
      catch {
        document.getElementById("zone-import").hidden = false;
        const t = document.getElementById("texte-import");
        t.value = texte; t.select();
        ctx.toast("Copie automatique refusée : sélectionne le texte et copie-le.");
      }
    },
    "montrer-import"() { document.getElementById("zone-import").hidden = false; },
    async importer(el, e, ctx) { await restaurer(document.getElementById("texte-import").value, ctx); },
    async "enregistrer-fichier"(el, e, ctx) { if (await sauvegarderFichier(ctx)) ctx.rafraichir(); },
    async "ouvrir-fichier"(el, e, ctx) {
      const f = el.files?.[0];
      el.value = "";
      if (!f) return;
      if (f.size > 5_000_000) return ctx.toast("Ce fichier est trop gros pour être une sauvegarde Boxe Coach.");
      await restaurer(await f.text(), ctx);
    },
    async "telecharger-copie"(el, e, ctx) {
      const c = ctx.store.copie(el.dataset.nom);
      if (!c?.etat) return;
      const f = fichierSauvegarde(c.etat, new Date(c.le));
      await proposerFichier({ ...f, nom: f.nom.replace("sauvegarde", `copie-${c.nom}`) }, ctx);
    },
  },
};

export const bienvenue = {
  rendre(ctx) {
    return html`
      <section class="bienvenue">
        <p class="surtitre">Boxe anglaise · coach personnel</p>
        <h1>Quelques réglages, et on commence.</h1>
        <p>Ta garde, tes jours et ton matériel : ton programme de 8 semaines se cale dessus. Tout se change plus tard dans le profil.</p>
      </section>
      ${formulaireReglages(ctx)}
      <section class="bloc"><button class="btn principal large" data-action="fin-bienvenue">C'est parti</button>
      <p class="discret petit">${ctx.brut.avertissement}</p></section>`;
  },
  actions: {
    ...actionsReglages,
    "fin-bienvenue"(el, e, ctx) { ctx.store.majProfil({ onboarding_fait: true, semaine_debut: ctx.store.profil.semaine_debut ?? null, debut: ctx.store.profil.debut ?? dateISO() }); ctx.aller(ctx.store.profil.tuto_vu ? "accueil" : "tuto"); },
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
