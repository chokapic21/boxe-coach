// Point d'entrée : charge les données, le stockage, et affiche l'écran demandé dans l'URL (#accueil, #chrono…).
import programmeBrut from "../data/programme.json";
import techniquesData from "../data/techniques.json";
import prosData from "../data/pros.json";
import videosData from "../data/videos.json";
import fichesV5 from "../data/fiches-v5.json";
import fichesPhysique from "../data/fiches-physique.json";
import { Store, stockageLocal } from "../store/store.js";
import { distantClaude } from "../store/distant-claude.js";
import { programmePourProfil } from "../domain/programme.js";
import { programmeAjuste, programmeDuCycle } from "../domain/progression.js";
import { enrichirPhysique } from "../domain/physique.js";
import { programmeCombat } from "../domain/combat.js";
import { dateISO } from "../domain/jours.js";
import { rendreTechnique } from "../domain/garde.js";
import { reserveAppels } from "../domain/annonces.js";
import { combosDuClub, allegementDuJour } from "../domain/carnet.js";
import { carnet, noteClub } from "./views/carnet.js";
import { tuto } from "./views/tuto.js";
import { bilanCombat } from "./views/bilan-combat.js";
import { bilanAOuvrir } from "../domain/bilan-combat.js";
import { prosListe, proFiche } from "./views/pros.js";
import { html, deleguer } from "./dom.js";
import { reglerAudio } from "./session-audio.js";
import { icone } from "./commun.js";
import { annoncerMedailles } from "./medailles.js";
import { accueil } from "./views/accueil.js";
import { programme } from "./views/programme.js";
import { seance, commencerSeance } from "./views/seance.js";
import { chronoVue } from "./views/chrono.js";
import { techniques, ficheTechnique } from "./views/techniques.js";
import { suivi, testMois } from "./views/suivi.js";
import { profil, bienvenue } from "./views/profil.js";

const VUES = { accueil, programme, seance, chrono: chronoVue, techniques, suivi, profil, bienvenue, club: carnet, "club-note": noteClub, pros: prosListe, "test-mois": testMois, tuto, "bilan-combat": bilanCombat };
// Trois espaces (choix du 11 déc.) : Aujourd'hui (séance, chrono, programme), Apprendre (techniques, pros), Progrès (suivi, carnet du club).
const ONGLETS = [["accueil", "Aujourd'hui", "gant"], ["techniques", "Apprendre", "techniques"], ["suivi", "Progrès", "suivi"]];
const ONGLET_DE = { seance: "accueil", programme: "accueil", chrono: "accueil", profil: "accueil", bienvenue: "accueil", club: "suivi", "club-note": "suivi", pros: "techniques", "test-mois": "suivi", tuto: "accueil", "bilan-combat": "suivi" };

// Écriture refusée par le téléphone : on le dit une fois par lancement, sans bloquer l'app.
let echecSignale = false;
const store = new Store({ local: stockageLocal(), surEchecEcriture: () => { if (!echecSignale) { echecSignale = true; ctx.toast("Impossible d'enregistrer sur ce téléphone (mémoire pleine ?). Fais une sauvegarde depuis le Profil."); } } });
// Bibliothèque : les 25 fiches d'origine + les fiches V5 (shadow, sac, physique, tactique…).
// Le coach vocal et le programme gardent les 25 fiches d'origine.
const bibliotheque = { ...techniquesData, techniques: [...techniquesData.techniques, ...fichesV5.fiches, ...fichesPhysique.fiches], sources: { ...techniquesData.sources, ...fichesV5.sources, ...fichesPhysique.sources } };

let cacheProg = { cle: null, val: null };
let cacheTech = { garde: null, map: new Map() };
const ctx = {
  store, brut: programmeBrut, tech: bibliotheque, pros: prosData, videos: videosData,
  prog() {
    const p = store.profil;
    // Préparation combat : la semaine en cours dépend de la date du jour (jours restants avant le combat).
    const auj = dateISO();
    const cle = JSON.stringify([p.jours_club, p.jours_disponibles, p.materiel, p.ajustements, p.cycle, p.combat, p.semaine, auj]);
    if (cacheProg.cle !== cle) cacheProg = { cle, val: programmeCombat(programmeAjuste(programmeDuCycle(enrichirPhysique(programmePourProfil(programmeBrut, p)), p.cycle), p.ajustements), p.combat, p.semaine, new Date()) };
    return cacheProg.val;
  },
  technique(id) {
    const g = store.profil.garde;
    if (cacheTech.garde !== g) cacheTech = { garde: g, map: new Map() };
    if (!cacheTech.map.has(id)) {
      const t = bibliotheque.techniques.find((x) => x.id === id);
      cacheTech.map.set(id, t ? rendreTechnique(t, g, techniquesData.gardes) : null);
    }
    return cacheTech.map.get(id);
  },
  /** Réglages du coach vocal pour un chrono (focus : techniques du bloc en cours). */
  vocal(focus = []) {
    const p = store.profil;
    return {
      reserve: reserveAppels({ techniques: techniquesData.techniques, semaines: programmeBrut.semaines, semaine: p.semaine, combosClub: combosDuClub(store.carnet), focus: focus.length ? [...new Set([...focus, ...(p.revisions ?? [])])] : focus }),
      reglages: { ...p.vocal },
      variables: techniquesData.gardes[p.garde].variables,
      surBascule: (actif) => store.majProfil({ vocal: { ...store.profil.vocal, actif } }),
      // Pour revoir les derniers coups en pause : fiche adaptée à la garde, animation en miroir en fausse garde.
      fiche: (id) => ctx.technique(id),
      fausseGarde: p.garde === "fausse-garde",
    };
  },
  aller(route) {
    if (location.hash === `#${route}`) rendre();
    else location.hash = route;
  },
  rafraichir() { rendre({ garderDefilement: true }); },
  toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false; t.classList.add("visible");
    clearTimeout(t._m); t._m = setTimeout(() => { t.classList.remove("visible"); t.hidden = true; }, 3200);
  },
  dialogue({ titre, texte, ok = "OK", annuler = "Annuler", danger = false }) {
    const d = document.getElementById("dialogue");
    d.innerHTML = html`<div class="dialogue-boite" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${titre}</h2><p>${texte}</p>
      <div class="rangee"><button class="btn secondaire" data-r="0">${annuler}</button><button class="btn ${danger ? "danger-plein" : "principal"}" data-r="1">${ok}</button></div></div>`.s;
    d.hidden = false;
    d.querySelector('[data-r="1"]').focus();
    return new Promise((resoudre) => {
      d.onclick = (e) => {
        const b = e.target.closest("[data-r]");
        if (!b && e.target !== d) return;
        d.hidden = true; d.onclick = null;
        resoudre(b?.dataset.r === "1");
      };
    });
  },
};

let vueActive = null;
function routeCourante() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!store.profil.onboarding_fait) return { nom: "bienvenue" };
  if (h.startsWith("tech-")) return { nom: "fiche", param: h.slice(5) };
  if (h.startsWith("pro-")) return { nom: "pro", param: h.slice(4) };
  return { nom: VUES[h] && h !== "bienvenue" ? h : "accueil" };
}

function rendre({ garderDefilement = false } = {}) {
  const r = routeCourante();
  const vue = r.nom === "fiche" ? ficheTechnique : r.nom === "pro" ? proFiche : VUES[r.nom];
  const y = scrollY;
  if (vueActive && vueActive !== vue) vueActive.demonter?.();
  else if (vueActive === vue) vue.demonter?.();
  vueActive = vue;
  const main = document.getElementById("vue");
  // Un réglage modifié ne doit pas refermer la section repliée où il se trouve.
  const ouverts = garderDefilement ? new Set([...main.querySelectorAll("details[open] > summary")].map((s) => s.textContent)) : new Set();
  try {
    main.innerHTML = vue.rendre(ctx, r.param).s;
    if (ouverts.size) main.querySelectorAll("details > summary").forEach((s) => { if (ouverts.has(s.textContent)) s.parentElement.open = true; });
  } catch (err) {
    console.error(err);
    main.innerHTML = html`<section class="vide"><h2>Oups, cet écran a planté</h2><p>${String(err?.message ?? err)}</p><button class="btn principal" data-action="aller" data-route="accueil">Revenir à l'accueil</button></section>`.s;
  }
  vue.monter?.(ctx, r.param);
  const onglet = r.nom === "fiche" || r.nom === "pro" ? "techniques" : ONGLET_DE[r.nom] ?? r.nom;
  // Pendant une séance (et à l'accueil du premier lancement), pas d'onglets : l'écran ne montre que l'exercice.
  const sansOnglets = ["bienvenue", "seance", "tuto", "bilan-combat"].includes(r.nom);
  document.getElementById("onglets").hidden = sansOnglets;
  document.body.classList.toggle("sans-onglets", sansOnglets);
  document.querySelectorAll("#onglets button").forEach((b) => b.setAttribute("aria-current", b.dataset.route === onglet ? "page" : "false"));
  if (garderDefilement) scrollTo(0, y);
  // Nouveau médaillon gagné : annoncé une fois, hors séance et hors chrono (pour ne pas gêner l'effort).
  if (!["bienvenue", "seance", "chrono", "tuto"].includes(r.nom)) {
    try { annoncerMedailles(ctx); } catch (err) { console.error(err); }
  }
}

function actionsDe() {
  return {
    aller: (el) => { ctx.aller(el.dataset.route); scrollTo(0, 0); },
    commencer: (el) => commencerSeance(ctx, el.dataset.seance, { express: el.dataset.express === "1", minutes: Number(el.dataset.minutes) || null, allege: el.dataset.normale || el.dataset.express ? null : allegementDuJour({ carnet: store.carnet, profil: store.profil, logs: store.logs }) }),
    ...(vueActive?.actions ?? {}),
  };
}

function demarrer() {
  // Musique de l'utilisateur sous la voix et la cloche : réglage appliqué au lancement et à chaque changement.
  reglerAudio(store.profil.audio);
  store.ecouter((e) => reglerAudio(e.profil.audio));
  document.getElementById("onglets").innerHTML = ONGLETS.map(([id, nom, ico]) => html`<button data-action="aller" data-route="${id}">${icone(ico)}<span>${nom}</span></button>`.s).join("");
  const racine = document.body;
  const appeler = (el, e) => { const fn = actionsDe()[el.dataset.action]; if (fn) fn(el, e, ctx); };
  const champ = (el) => ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
  racine.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (el && !champ(el)) appeler(el, e);
  });
  racine.addEventListener("change", (e) => {
    const el = e.target.closest("[data-action]");
    if (el && champ(el) && (el.type === "checkbox" || el.type === "file" || el.type === "date" || el.tagName === "SELECT")) appeler(el, e);
  });
  racine.addEventListener("input", (e) => {
    const el = e.target.closest("[data-action]");
    if (el && champ(el) && el.type !== "checkbox" && el.type !== "file" && el.type !== "date" && el.tagName !== "SELECT") appeler(el, e);
  });
  addEventListener("hashchange", () => { rendre(); scrollTo(0, 0); });
  // Bilan du combat : s'ouvre tout seul à l'ouverture de l'app (et au retour dans l'app), une fois par jour.
  let bilanPropose = null;
  const proposerBilan = () => {
    const auj = dateISO();
    if (bilanPropose === auj || !store.profil.onboarding_fait || !bilanAOuvrir({ profil: store.profil, mesures: store.mesures })) return false;
    if (["seance", "chrono", "bilan-combat"].includes(routeCourante().nom)) return false;
    bilanPropose = auj;
    history.replaceState(null, "", "#bilan-combat");
    return true;
  };
  proposerBilan();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && proposerBilan()) rendre(); });
  // Les vidéos ont besoin d'Internet : on met à jour la fiche ouverte quand la connexion change.
  const surReseau = () => { if (routeCourante().nom === "fiche") rendre({ garderDefilement: true }); };
  addEventListener("online", surReseau);
  addEventListener("offline", surReseau);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.getElementById("dialogue").hidden) document.getElementById("dialogue").click(); });
  rendre();
  // Copie dans le compte Claude quand l'app tourne comme artifact (sinon : local seulement).
  distantClaude().then((d) => d && store.brancherDistant(d)).then(() => { if (!["chrono", "seance"].includes(routeCourante().nom)) ctx.rafraichir(); }).catch(() => {});
  // Demande au navigateur de ne pas effacer les données de l'app quand il manque de place.
  navigator.storage?.persist?.().catch(() => {});
  if ("serviceWorker" in navigator && location.protocol === "https:" && !globalThis.claude) {
    // Mise à jour : si une nouvelle version prend la main pendant que l'app est ouverte
    // (app restée en arrière-plan), on propose de recharger, sans interrompre une séance.
    const avaitUnControleur = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (avaitUnControleur) bandeauMiseAJour(); });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
  }
}

/** Bandeau discret « nouvelle version » : un toucher recharge l'app. */
function bandeauMiseAJour() {
  if (document.getElementById("maj")) return;
  const b = document.createElement("button");
  b.id = "maj"; b.className = "bandeau-maj"; b.type = "button";
  b.textContent = "Nouvelle version de l'app : toucher pour l'afficher";
  b.addEventListener("click", () => location.reload());
  document.body.append(b);
}

demarrer();
