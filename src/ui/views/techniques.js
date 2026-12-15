import { AnimationTechnique } from "../animation.js";
import { JETONS_TECHNIQUE } from "../../domain/animation.js";
import { html } from "../dom.js";
import { enTete } from "../commun.js";
import { ongletsBiblio } from "./pros.js";

import { videosDe, fichesAvecVideo, urlYoutube, urlVignette, urlIntegration, noteGarde, passagesDe, passagesPour, minutes, LANGUES } from "../../domain/videos.js";
import { evaluer, NIVEAUX_MAITRISE } from "../../domain/mesures.js";
import { CATEGORIES, NIVEAUX, categorieDe, filtrer, compterParCategorie, idsDeLaSemaine } from "../../domain/bibliotheque.js";

// État de l'écran (gardé quand on ouvre une fiche puis revient).
const vue = { cat: null, q: "", niveau: null, semaine: false, video: false };
const ORIGINES = { "ffb-blanc": "gant blanc FFBoxe", "ffb-jaune": "gant jaune FFBoxe", "ffb-rouge": "gant rouge FFBoxe" };
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const toutes = (ctx) => ctx.tech.techniques.map((t) => ctx.technique(t.id));

export const techniques = {
  rendre(ctx) {
    const { tech } = ctx;
    const garde = tech.gardes[ctx.store.profil.garde];
    return html`
      ${enTete("Apprendre", `${tech.techniques.length} fiches techniques · ${garde.nom}`)}
      ${ongletsBiblio("techniques")}
      <section class="bloc collant">
        <input class="recherche" type="search" placeholder="Chercher : jab, esquive, 1-2, hook…" value="${vue.q}" data-action="chercher" aria-label="Chercher une technique">
      </section>
      <div id="zone-biblio">${zone(ctx)}</div>
      <p class="discret petit marge">Numérotation des coups : ${Object.entries(tech.numerotation_coups).map(([n, c]) => `${n} ${c}`).join(", ")}.</p>`;
  },
  actions: {
    "biblio-cat"(el, e, ctx) { Object.assign(vue, { cat: el.dataset.c, niveau: null, semaine: false }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-semaine"(el, e, ctx) { Object.assign(vue, { cat: null, niveau: null, semaine: true }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-accueil"(el, e, ctx) { Object.assign(vue, { cat: null, q: "", niveau: null, semaine: false }); ctx.rafraichir(); scrollTo(0, 0); },
    "biblio-video"(el, e, ctx) { vue.video = !vue.video; document.getElementById("zone-biblio").innerHTML = zone(ctx).s; },
    "biblio-niveau"(el, e, ctx) { vue.niveau = el.dataset.n ? Number(el.dataset.n) : null; document.getElementById("zone-biblio").innerHTML = zone(ctx).s; },
    chercher(el, e, ctx) {
      vue.q = el.value;
      // Mise à jour de la zone seule, pour garder le clavier ouvert.
      document.getElementById("zone-biblio").innerHTML = zone(ctx).s;
    },
  },
};

/** Sous la recherche : les catégories, ou la liste filtrée. */
function zone(ctx) {
  const q = vue.q.trim();
  if (!q && !vue.cat && !vue.semaine) return accueilBiblio(ctx);
  const semaine = ctx.store.profil.semaine;
  const base = { q, categorie: q ? null : vue.cat, ids: !q && vue.semaine ? idsDeLaSemaine(ctx.brut.semaines, semaine) : null };
  const avecVideo = fichesAvecVideo(ctx.videos);
  const sansNiveau = filtrer(toutes(ctx), base);
  const liste = filtrer(sansNiveau, { niveau: vue.niveau, avec: vue.video ? avecVideo : null });
  const niveaux = [...new Set(sansNiveau.map((t) => t.niveau))].sort();
  const titre = q ? `${liste.length} résultat${liste.length > 1 ? "s" : ""}` : vue.semaine ? `Semaine ${semaine} du programme` : CAT[vue.cat].nom;
  return html`
    <div class="biblio-titre">
      <button class="lien retour" data-action="biblio-accueil">‹ Catégories</button>
      <h2>${titre}</h2>
      ${!q && vue.cat ? html`<p class="discret petit">${CAT[vue.cat].texte}</p>` : ""}
    </div>
    <div class="puces filtres-niveau" role="group" aria-label="Filtres">
      ${niveaux.length > 1 ? html`<button class="puce ${!vue.niveau ? "active" : ""}" aria-pressed="${!vue.niveau}" data-action="biblio-niveau" data-n="">Tous</button>
      ${niveaux.map((n) => html`<button class="puce ${vue.niveau === n ? "active" : ""}" aria-pressed="${vue.niveau === n}" data-action="biblio-niveau" data-n="${n}">${NIVEAUX[n]}</button>`)}` : ""}
      ${sansNiveau.some((t) => avecVideo.has(t.id)) ? html`<button class="puce ${vue.video ? "active" : ""}" aria-pressed="${vue.video}" data-action="biblio-video">▶ Avec vidéo</button>` : ""}
    </div>
    ${listeTech(liste, ctx, avecVideo)}`;
}

function accueilBiblio(ctx) {
  const n = compterParCategorie(toutes(ctx));
  const semaine = ctx.store.profil.semaine;
  const ids = idsDeLaSemaine(ctx.brut.semaines, semaine);
  return html`
    ${ids.length ? html`<button class="carte-semaine" data-action="biblio-semaine">
      <span class="surtitre">Au programme</span><b>Semaine ${semaine} : ${ids.length} fiche${ids.length > 1 ? "s" : ""}</b><span class="discret petit">${ctx.brut.semaines.find((s) => s.numero === semaine)?.titre ?? ""}</span>
    </button>` : ""}
    <ul class="grille-cat">${CATEGORIES.map((c) => html`<li>
      <button class="cat-tuile ${n[c.id] ? "" : "bientot"}" data-action="biblio-cat" data-c="${c.id}" ${n[c.id] ? "" : "disabled"}>
        <span class="tech-num ${c.id} ${c.lettre.length > 1 ? "seq" : ""}">${c.lettre}</span>
        <b>${c.nom}</b>
        <small>${n[c.id] ? `${n[c.id]} fiche${n[c.id] > 1 ? "s" : ""}` : "Bientôt"}${c.club ? " · au club" : ""}</small>
      </button></li>`)}</ul>`;
}

function listeTech(liste, ctx, avecVideo = new Set()) {
  if (!liste.length) return html`<p class="vide-ligne">Aucune technique ne correspond.</p>`;
  return html`<ul class="liste-tech">${liste.map((t) => html`<li><button data-action="aller" data-route="tech-${t.id}">
    <span class="tech-num ${categorieDe(t)} ${t.sequence ? "seq" : ""}">${t.numero ?? (t.sequence ? t.sequence.map((n) => n.replace(" corps", "c").replace("esquive", "E").replace("pivot", "P")).join("-") : CAT[categorieDe(t)].lettre)}</span>
    <span class="txt"><b>${t.nom}${avecVideo.has(t.id) ? html` <i class="a-video" title="Vidéo disponible">▶</i>` : ""}</b><small>${t.resume}</small></span>
    <span class="niv" title="${NIVEAUX[t.niveau] ?? ""}">${"●".repeat(t.niveau)}${"○".repeat(3 - t.niveau)}</span>
  </button></li>`)}</ul>`;
}

let anim = null;
const ctxVideos = new Map();
const lus = new Map(); // vidéo → passage en cours

/** Lance le lecteur intégré sur un passage (recréé à chaque fois : « revoir » repart du début du passage). */
export function lire(id, i) {
  const v = ctxVideos.get(id);
  const ecran = document.getElementById(`ecran-${id}`);
  if (!v || !ecran) return;
  const p = passagesDe(v)[i] ?? null;
  lus.set(id, i);
  const cadre = document.createElement("iframe");
  Object.assign(cadre, { src: urlIntegration(v, p), title: p ? `${v.titre} : ${p.titre}` : v.titre, allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
  cadre.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
  cadre.className = "video-cadre";
  ecran.replaceChildren(cadre);
  const article = ecran.closest(".video");
  article.querySelectorAll(".passages .puce").forEach((b) => b.classList.toggle("active", Number(b.dataset.p) === i));
  const revoir = article.querySelector(".revoir");
  if (revoir) revoir.hidden = false;
}

/** Lecture des vidéos, partagée avec la leçon avant les rounds (séance). */
export const actionsVideo = {
  "video-lire"(el) { lire(el.dataset.v, Number(el.dataset.p) || 0); },
  "video-revoir"(el) { lire(el.dataset.v, lus.get(el.dataset.v) ?? 0); },
};

/** Vidéos de la fiche : vignette d'abord (rien n'est chargé depuis YouTube avant le toucher). */
export function sectionVideos(ctx, id) {
  const vs = videosDe(ctx.videos, id);
  if (!vs.length) return "";
  for (const v of vs) ctxVideos.set(v.id, { ...v, passages: passagesPour(v, id) });
  const enLigne = navigator.onLine !== false;
  // Dans la copie Claude, le lecteur intégré est bloqué : lien seulement.
  const integrable = enLigne && !globalThis.claude;
  const garde = ctx.store.profil.garde;
  return html`<section class="bloc videos">
    <h3>Vidéo${vs.length > 1 ? "s" : ""} de démonstration</h3>
    ${enLigne ? "" : html`<p class="conseil info hors-ligne">Pas de connexion : les vidéos reviendront avec Internet. Tout le reste de la fiche marche hors connexion.</p>`}
    ${vs.map((v) => {
      const c = ctx.videos.coachs[v.coach];
      const ng = noteGarde(v, garde);
      const ps = passagesPour(v, id);
      const duree = (p) => (p.fin != null ? `${minutes(p.debut)} à ${minutes(p.fin)}` : `dès ${minutes(p.debut)}`);
      return html`<article class="video">
        ${integrable ? html`<div class="video-ecran" id="ecran-${v.id}"><button class="video-vignette" data-action="video-lire" data-v="${v.id}" data-p="0" aria-label="Lire ${ps.length ? `le passage : ${ps[0].titre}` : "la vidéo"}">
          <img src="${urlVignette(v)}" alt="" loading="lazy" onerror="this.remove()"><span class="video-lecture" aria-hidden="true">▶</span>
          ${ps.length ? html`<span class="video-passage">${ps[0].titre} · ${duree(ps[0])}</span>` : ""}
        </button></div>` : ""}
        ${integrable && ps.length > 1 ? html`<div class="puces passages" role="group" aria-label="Passages de la vidéo">${ps.map((p, i) => html`<button class="puce ${i === 0 ? "active" : ""}" data-action="video-lire" data-v="${v.id}" data-p="${i}">${p.titre}<small>${duree(p)}</small></button>`)}</div>` : ""}
        ${integrable && ps.length ? html`<button class="btn lien revoir" data-action="video-revoir" data-v="${v.id}" hidden>↺ Revoir le passage</button>` : ""}
        <p class="video-resume">${v.resume}</p>
        <p class="discret petit">${c.nom} · ${LANGUES[v.langue]}${v.niveau > 1 ? " · pour aller plus loin" : ""}${ps.length ? "" : " · vidéo entière"}</p>
        ${ng ? html`<p class="discret petit">${ng}</p>` : ""}
        <details class="source-video"><summary>Pourquoi cette source ?</summary>
          <p>${c.qualite} <a href="${c.preuve}" target="_blank" rel="noopener">Preuve</a></p>
          <p class="discret petit">« ${v.titre} », chaîne ${v.chaine}. Vérifiée le ${v.verification.date.split("-").reverse().join("/")} : ${ctx.videos.methodes[v.verification.methode]}${ps.length ? ` ${ctx.videos.methodes.chapitres}` : ""}</p>
          ${enLigne ? html`<a class="lien" href="${urlYoutube(v, ps[0])}" target="_blank" rel="noopener">Voir sur YouTube</a>` : ""}
        </details>
      </article>`;
    })}
  </section>`;
}

/** Auto-évaluation en 3 crans : un ressenti, pas une mesure (affiché comme tel dans Progrès). */
function blocMaitrise(ctx, id) {
  const m = ctx.store.maitrise[`m-${id}`];
  const n = m && !m.supprime ? m.niveau : null;
  return html`<section class="bloc maitrise"><h3>Où tu en es</h3>
    <div class="segments trois-crans" role="radiogroup" aria-label="Ta maîtrise de cette technique">${Object.entries(NIVEAUX_MAITRISE).map(([k, nom]) => html`
      <button role="radio" aria-checked="${String(n === Number(k))}" class="${n === Number(k) ? "active" : ""}" data-action="maitrise" data-t="${id}" data-n="${k}">${nom}</button>`)}</div>
    <p class="discret petit">${n ? `Ton avis du ${new Date(m.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. Change-le quand tu progresses.` : "Ton propre avis, à mettre à jour quand tu progresses. Il alimente le tableau de bord."}</p>
  </section>`;
}

export const ficheTechnique = {
  rendre(ctx, id) {
    const t = ctx.technique(id);
    if (!t) return html`<section class="vide"><h2>Technique introuvable</h2><button class="btn principal" data-action="aller" data-route="techniques">Retour</button></section>`;
    const cat = CAT[categorieDe(t)];
    const semaines = ctx.brut.semaines.filter((s) => s.techniques_ids.includes(id) || s.combinaisons_ids.includes(id)).map((s) => s.numero);
    const garde = ctx.tech.gardes[ctx.store.profil.garde];
    return html`
      <header class="entete"><div><button class="lien retour" data-action="retour">‹ Bibliothèque</button><p class="surtitre">${cat.nom} · ${NIVEAUX[t.niveau] ?? ""}${t.lieu === "club" ? " · au club" : ""}</p><h1>${t.nom}</h1></div></header>
      <section class="bloc"><p class="resume">${t.resume}</p>
        <p class="discret petit">Expliqué pour ta garde : ${garde.nom.toLowerCase()} (${garde.description.toLowerCase()})</p>
        ${t.sequence ? html`<p class="sequence">${t.sequence.map((n) => html`<span>${n}</span>`)}</p>` : ""}
        ${semaines.length ? html`<p class="discret petit">Au programme en semaine ${semaines.join(", ")}.</p>` : ""}
      </section>
      ${sectionVideos(ctx, id)}
      <section class="bloc"><h3>Points clés</h3><ul class="coches">${t.points_cles.map((x) => html`<li>${x}</li>`)}</ul></section>
      ${JETONS_TECHNIQUE[id] ? html`<section class="bloc anim-bloc">
        <div id="anim-tech" class="anim"></div>
        <div class="rangee anim-commandes">
          <button class="btn secondaire" data-action="anim-pause">Pause</button>
          <button class="btn secondaire" data-action="anim-ralenti" aria-pressed="false">Ralenti</button>
        </div>
        <p class="discret petit">Vu de face, comme par ton adversaire${ctx.store.profil.garde === "fausse-garde" ? ", en fausse garde : ta main droite est devant (gant cerclé de blanc)" : " : ta main gauche est devant (gant cerclé de blanc)"}.</p>
      </section>` : ""}
      <details class="replie execution"><summary>Exécution pas à pas (${t.execution.length} étapes)</summary><ol class="etapes">${t.execution.map((x) => html`<li>${x}</li>`)}</ol></details>
      ${t.prerequis?.length ? html`<section class="bloc"><h3>À maîtriser avant</h3><div class="puces">${t.prerequis.map((p) => html`<button class="puce lienne" data-action="aller" data-route="tech-${p}">${ctx.technique(p)?.nom ?? p}</button>`)}</div></section>` : ""}
      ${blocMaitrise(ctx, id)}
      <details class="replie"><summary>Erreurs fréquentes (${t.erreurs_frequentes.length})</summary>${t.erreurs_frequentes.map((x) => html`<div class="erreur"><p class="err">${x.erreur}</p><p class="corr">${x.correction}</p></div>`)}</details>
      ${t.exercices?.length ? html`<details class="replie"><summary>Exercices (${t.exercices.length})</summary>${t.exercices.map((x) => html`<div class="exercice-tech"><b>${x.nom}</b><p>${x.consigne}</p></div>`)}</details>` : ""}
      ${t.niveaux?.length ? html`<section class="bloc niveaux-fiche"><h3>Niveaux</h3>${t.niveaux.map((n, i) => html`<details class="replie" ${i === 0 ? "open" : ""}><summary>${n.nom}${ctx.tech.sources?.[n.origine] ? html` <small class="discret">${ORIGINES[n.origine] ?? ""}</small>` : ""}</summary><ul class="coches">${n.consignes.map((c) => html`<li>${c}</li>`)}</ul></details>`)}</section>` : ""}
      ${t.sans_materiel && !(t.materiel ?? []).every((m) => ctx.store.profil.materiel.includes(m)) ? html`<section class="bloc"><p class="conseil info">${t.sans_materiel}</p></section>` : ""}
      ${t.securite ? html`<section class="bloc"><p class="conseil alerte">${securite(t, ctx)}</p></section>` : ""}
      ${t.sources?.length ? html`<section class="bloc sources-fiche"><h3>Sources</h3><ul>${t.sources.map((s) => ctx.tech.sources[s]).filter(Boolean).map((s) => html`<li><a href="${s.url}" target="_blank" rel="noopener">${s.titre}</a></li>`)}</ul></section>` : ""}
`;
  },
  monter(ctx, id) {
    const hote = document.getElementById("anim-tech");
    const jetons = JETONS_TECHNIQUE[id];
    anim?.detruire();
    anim = hote && jetons ? new AnimationTechnique(hote, { jetons, fausseGarde: ctx.store.profil.garde === "fausse-garde" }) : null;
    const b = document.querySelector('[data-action="anim-pause"]');
    if (b && anim) b.textContent = anim.enMarche ? "Pause" : "Lecture";
  },
  demonter() { anim?.detruire(); anim = null; },
  actions: {
    retour(el, e, ctx) { history.length > 1 ? history.back() : ctx.aller("techniques"); },
    ...actionsVideo,
    maitrise(el, e, ctx) {
      const id = el.dataset.t, n = Number(el.dataset.n);
      const m = ctx.store.enregistrerMaitrise(evaluer(ctx.store.maitrise[`m-${id}`], { technique_id: id, niveau: n }));
      ctx.toast(m.niveau ? `Noté : ${NIVEAUX_MAITRISE[m.niveau].toLowerCase()}.` : "Évaluation retirée.");
      ctx.rafraichir();
    },
    "anim-pause"(el) { if (anim) el.textContent = anim.basculer() ? "Pause" : "Lecture"; },
    "anim-ralenti"(el) {
      if (!anim) return;
      const oui = el.getAttribute("aria-pressed") !== "true";
      anim.ralenti(oui); el.setAttribute("aria-pressed", String(oui)); el.classList.toggle("actif", oui);
    },
  },
};

/** Consigne de sécurité adaptée au matériel : sans sac à la maison, celle du sac concerne le club. */
function securite(t, ctx) {
  const auClub = /\bsac\b/.test(t.securite) && t.id !== "sac-de-frappe" && !ctx.store.profil.materiel.includes("sac");
  return auClub ? `Au club : ${t.securite.charAt(0).toLowerCase()}${t.securite.slice(1)}` : t.securite;
}
