import { html } from "../dom.js";
import { nomBloc, noteur, TYPES_BLOC, gantsSeance } from "../commun.js";
import { conseilFatigue, progressionExercice, motDuCoach } from "../../domain/coach.js";
import { chronoPourBloc } from "../../domain/chrono.js";
import { estAjustable } from "../../domain/progression.js";
import { seanceMobiliteSeule, seanceExpress } from "../../domain/physique.js";
import { dateISO } from "../../domain/jours.js";
import { ChronoUI } from "../chrono-ui.js";
import { mettreAJourWidget } from "../widget.js";
import { nouvelleSeance, dateDeFin } from "../../domain/etat.js";
import { seancesAArchiver } from "../../domain/coach.js";
import { alleger } from "../../domain/carnet.js";
import { leconsAFaire, marquerVue } from "../../domain/lecons.js";
import { JETONS_TECHNIQUE } from "../../domain/animation.js";
import { AnimationTechnique } from "../animation.js";
import { sectionVideos, actionsVideo } from "./techniques.js";

const logEnCours = (ctx) => {
  const l = ctx.store.logs[ctx.store.profil.seance_en_cours];
  return l && !l.termine && !l.supprime ? l : null;
};

function majBloc(ctx, i, patch) {
  const l = logEnCours(ctx);
  const blocs = l.blocs.map((b) => (b.index === i ? { ...b, ...patch } : b));
  ctx.store.enregistrerLog({ ...l, blocs });
}

let chrono = null;
let animLecon = null;
// Séance qu'on vient de terminer : son bilan s'affiche une fois, avant de revenir à l'accueil.
const vueSeance = { bilan: null };

/** Le mot du coach en fin de séance, en phrases simples. */
function rendreBilan(ctx, l) {
  const m = motDuCoach(l, ctx.store.logs);
  const nom = (id) => ctx.prog().exercicesParId[id]?.nom ?? id;
  const phrase = (x) => ({
    "sans-note": "Tu n'as noté aucun exercice. La prochaine fois, note-les : c'est avec ces notes que le coach adapte la suite.",
    "trop-dur": "Plus dur que prévu. Si la prochaine séance l'est aussi, le coach te proposera d'alléger.",
    "trop-facile": "Plus facile que prévu. Si ça se confirme à la prochaine séance, le coach te proposera d'en ajouter.",
    juste: "Pile dans la difficulté visée : c'est le bon niveau, continue comme ça.",
    monter: `${nom(x.exercice_id)} : deux fois à l'aise. La prochaine fois, tu peux ajouter un round ou 2 répétitions.`,
    descendre: `${nom(x.exercice_id)} : noté 9 ou 10. La prochaine fois, enlève un round ou quelques répétitions.`,
    critere: "Objectif de la semaine réussi.",
    douleur: "Tu as signalé une douleur : ménage la zone, et consulte si elle dure plus de quelques jours.",
  })[x.type];
  return html`<section class="bloc etape fin-seance bilan-seance">
    <p class="etiquette">Séance ${l.code} terminée</p>
    <h2>${m.ton === "alerte" ? "Bien tenu" : "Beau travail"}</h2>
    <p class="surtitre">Le mot du coach</p>
    ${m.lignes.map((x) => html`<p class="mot mot-${x.type}">${phrase(x)}</p>`)}
    <button class="btn principal large" data-action="fin-bilan">Retour à l'accueil</button>
    ${ctx.store.profil.widget_installe ? html`<button class="btn lien" data-action="widget-maj">Mettre à jour le widget</button>` : ""}
  </section>`;
}


/** Retire la séance commencée (rien d'important n'a encore été saisi : on est avant le premier exercice). */
function retirerEnCours(ctx) {
  ctx.store.supprimerLog(ctx.store.profil.seance_en_cours);
  ctx.store.majProfil({ seance_en_cours: null });
}

/**
 * Se placer dans la semaine n du programme. Les séances déjà faites de cette semaine passent dans l'historique
 * pour que la semaine reparte de zéro (sinon revenir en semaine 1 la montrerait aussitôt « terminée »).
 */
export function placerEnSemaine(ctx, n) {
  const p = ctx.store.profil;
  if (n === p.semaine) return;
  for (const l of seancesAArchiver(ctx.store.logs, n)) ctx.store.enregistrerLog({ ...l, semaine_archivee: true });
  ctx.store.majProfil({ semaine: n, semaine_debut: dateISO(), semaine_allegee: null });
}

/** Texte de confirmation pour se placer en semaine n (null si rien à demander). */
export function texteChangementSemaine(ctx, n) {
  const deja = seancesAArchiver(ctx.store.logs, n).length;
  return `Tu es en semaine ${ctx.store.profil.semaine}. L'accueil te proposera les séances de la semaine ${n}.${deja ? ` Tes ${deja > 1 ? `${deja} séances déjà faites` : "séance déjà faite"} dans cette semaine restent dans l'historique, et la semaine repart de zéro.` : ""}`;
}

function rendreAvant(ctx, l) {
  const cf = conseilFatigue(l.fatigue_avant, l.douleur);
  return html`
    ${l.allegee ? html`<p class="conseil info">${typeof l.allegee === "string" ? l.allegee : "Séance allégée."}</p>` : ""}
    <section class="bloc etape">
      <h2>Comment tu te sens ?</h2>
      <p class="discret">1 = en pleine forme, 10 = épuisé.</p>
      ${noteur({ action: "fatigue", valeur: l.fatigue_avant, libelle: "Fatigue avant la séance" })}
      <label class="interrupteur"><input type="checkbox" data-action="douleur" ${l.douleur ? "checked" : ""}><span>J'ai une douleur (poignet, épaule, genou…)</span></label>
      ${cf ? html`<p class="conseil ${cf.niveau}">${cf.texte}</p>
        <div class="choix-fatigue">
          ${cf.niveau === "alerte" && !l.mobilite_seule ? html`<button class="btn secondaire large" data-action="remplacer-par-c">Seulement la mobilité (10 min)</button>` : ""}
          <button class="btn secondaire large" data-action="decaler">${cf.niveau === "stop" ? "Arrêter pour aujourd'hui" : "Décaler à demain"}</button>
        </div>` : ""}
      <p class="discret ligne-gants">${gantsSeance({ blocs: l.blocs.map((b) => b.def) })}<span>${l.blocs.length} exercices, environ ${Math.round(l.blocs.reduce((s, b) => s + (b.def.duree_min ?? 0), 0))} min.</span></p>
    </section>`;
}

/** « Ensuite : … » : ce qui vient après l'exercice en cours (le suivant, ou la fin de la séance). */
export function texteEnsuite(ctx, l, b) {
  const k = l.blocs.findIndex((x) => x.index === b.index);
  const suivant = k >= 0 ? l.blocs[k + 1] : null;
  if (!suivant) return "fin de la séance";
  const d = suivant.def;
  return `${nomBloc(d, ctx)}${d.format ? ` · ${d.format}` : ""}`;
}

function rendreBloc(ctx, l, b) {
  const prog = ctx.prog();
  const echelle = Object.fromEntries(prog.echelle_difficulte.map((e) => [e.note, e]));
  const d = b.def;
  const ch = chronoPourBloc(d);
  // Seulement les exercices réglables en rounds, tours ou séries (pas l'échauffement, le footing en minutes, les tests).
  const pe = b.exercice_id && estAjustable(d) ? progressionExercice(ctx.store.logs, b.exercice_id) : null;
  const techs = (d.technique_ids ?? []).map((id) => ctx.technique(id)).filter(Boolean);
  const ex = d.exercice_id ? prog.exercicesParId[d.exercice_id] : null;
  const lecons = ch ? leconsAAfficher(ctx, l, d) : [];
  return html`<article class="exo etape ${b.note != null ? "note" : ""}" id="bloc-${b.index}">
    <p class="type">${TYPES_BLOC[d.type] ?? d.type}${d.allege ? " · allégé" : ""}${d.simulation ? " · prépa combat" : d.affute ? " · affûtage (moins de volume)" : d.format_combat ? " · format du combat" : ""}${d.express ? " · raccourci" : ""}${d.intensifie ? " · un cran plus intense" : ""}${d.renfort ? ` · cycle ${(ctx.store.profil.cycle ?? 1)} : +${d.renfort}` : ""}${d.ajuste ? ` · ajusté ${d.ajuste > 0 ? "+" : "−"}${Math.abs(d.ajuste)} (coach de progression)` : ""}</p>
    <h2>${nomBloc(d, ctx)}</h2>
    <p class="format gros">${d.format}</p>
    ${d.consigne ? html`<p class="consigne fort">${d.consigne}</p>` : ex ? html`<p class="consigne">${ex.consigne}</p>` : ""}
    ${d.type === "circuit" ? html`<ol class="circuit">${d.exercices.map((x) => html`<li><b>${prog.exercicesParId[x.exercice_id]?.nom}</b> · ${x.quantite}</li>`)}</ol>` : ""}
    ${techs.length ? html`<div class="puces">${techs.map((t) => html`<button class="puce lienne" data-action="aller" data-route="tech-${t.id}">${t.nom}</button>`)}</div>` : ""}
    ${d.type === "test" ? html`<div class="tests">${d.test_ids.map((id) => {
      const t = prog.testsParId[id];
      return t.unite === "vidéo"
        ? html`<label class="interrupteur"><input type="checkbox" data-action="resultat-video" data-i="${b.index}" data-t="${id}" ${b.resultats?.[id] ? "checked" : ""}><span>${t.nom} : ${t.consigne}</span></label>`
        : html`<label class="champ"><span>${t.nom} <small class="discret">${t.consigne}</small></span><span class="avec-unite"><input type="number" inputmode="numeric" min="0" data-action="resultat" data-i="${b.index}" data-t="${id}" value="${b.resultats?.[id] ?? ""}"><small>${t.unite}</small></span></label>`;
    })}</div>` : ""}
    ${ch && lecons.length ? html`<p class="lecon-annonce">Nouveau cette semaine : <b>${lecons.map((id) => ctx.technique(id)?.nom ?? id).join(", ")}</b>. ${lecons.length > 1 ? "Une courte leçon par technique passe" : "Une courte leçon passe"} avant les rounds.</p>` : ""}
    ${ch ? html`<button class="btn principal large" data-action="chrono-bloc" data-i="${b.index}">${lecons.length ? "▶ Leçon, puis le chrono" : "⏱ Lancer le chrono"}</button>` : ""}
    <div class="noter">
      <p>C'était dur ? <span class="discret">Vise environ ${b.cible}/10</span>${b.note ? html` <b>${b.note}/10 · ${echelle[b.note].libelle}</b>` : ""}</p>
      ${noteur({ action: "note", valeur: b.note, attrs: `data-i="${b.index}"`, echelle: true })}
      ${pe ? html`<p class="progression ${pe.sens}">${pe.texte}</p>` : ""}
    </div>
  </article>`;
}

/** Techniques nouvelles de cet exercice dont la leçon n'a pas encore été vue. */
function leconsAAfficher(ctx, l, d) {
  return leconsAFaire({ semaines: ctx.brut.semaines, semaine: l.semaine, ids: (d.technique_ids ?? []).filter((id) => ctx.technique(id)), vues: ctx.store.profil.lecons_vues, maitrise: ctx.store.maitrise });
}

function ouvrirCalque() {
  const calque = document.getElementById("calque-chrono");
  calque.hidden = false;
  document.body.classList.add("sans-defilement");
  return calque;
}
function fermerCalque() {
  animLecon?.detruire(); animLecon = null;
  chrono?.detruire(); chrono = null;
  const calque = document.getElementById("calque-chrono");
  if (calque) { calque.hidden = true; calque.innerHTML = ""; }
  document.body.classList.remove("sans-defilement");
}

/** Leçon avant les rounds : animation, vidéo (passage choisi pour la fiche), 3 points clés. */
function montrerLecon(ctx, b, ids, k) {
  const id = ids[k], t = ctx.technique(id);
  const calque = ouvrirCalque();
  animLecon?.detruire(); animLecon = null;
  calque.innerHTML = html`<section class="lecon">
    <div class="seance-entete entete"><div><p class="surtitre">Leçon${ids.length > 1 ? ` ${k + 1}/${ids.length}` : ""} · avant les rounds</p><h1>${t.nom}</h1></div>
      <button class="btn-icone" data-action="lecon-fermer" aria-label="Fermer la leçon">✕</button></div>
    <p class="resume">${t.resume}</p>
    ${JETONS_TECHNIQUE[id] ? html`<section class="bloc anim-bloc"><div id="anim-lecon" class="anim"></div>
      <p class="discret petit">Vu de face, comme par ton adversaire${ctx.store.profil.garde === "fausse-garde" ? ", en fausse garde : ta main droite est devant (gant cerclé de blanc)" : " : ta main gauche est devant (gant cerclé de blanc)"}.</p></section>` : ""}
    ${sectionVideos(ctx, id)}
    <section class="bloc"><h3>À retenir</h3><ul class="coches">${t.points_cles.slice(0, 3).map((x) => html`<li>${x}</li>`)}</ul></section>
    <button class="btn principal large" data-action="lecon-suite" data-i="${b.index}" data-k="${k}">${k + 1 < ids.length ? "Compris, leçon suivante" : "Compris, place aux rounds"}</button>
    <button class="btn lien" data-action="lecon-passer" data-i="${b.index}">${ids.length - k > 1 ? "Passer les leçons" : "Passer la leçon"} et lancer le chrono</button>
  </section>`.s;
  calque.scrollTop = 0;
  const hote = document.getElementById("anim-lecon");
  if (hote) animLecon = new AnimationTechnique(hote, { jetons: JETONS_TECHNIQUE[id], fausseGarde: ctx.store.profil.garde === "fausse-garde" });
}

function lancerChrono(ctx, i) {
  const b = logEnCours(ctx).blocs.find((x) => x.index === i);
  fermerCalque();
  const calque = ouvrirCalque();
  const fermer = () => { fermerCalque(); ctx.rafraichir(); document.querySelector(".noter")?.scrollIntoView({ block: "center" }); };
  const shadow = ["shadow", "sac"].includes(b.def.exercice_id) && ["technique", "combinaisons", "shadow"].includes(b.def.type);
  chrono = new ChronoUI(calque, { config: chronoPourBloc(b.def), son: ctx.store.profil.son, titre: nomBloc(b.def, ctx), ensuite: texteEnsuite(ctx, logEnCours(ctx), b), surFermer: fermer,
    vocal: shadow ? ctx.vocal(b.def.technique_ids ?? []) : null });
}

/** Les leçons de l'exercice en cours (figées à l'ouverture : en marquer une vue ne décale pas les suivantes). */
let leconsOuvertes = [];
const marquerLecons = (ctx, ids) => {
  let vues = ctx.store.profil.lecons_vues ?? [];
  for (const id of ids) vues = marquerVue(vues, id);
  ctx.store.majProfil({ lecons_vues: vues });
};

function rendreFin(ctx, l) {
  const sem = ctx.prog().semaines[l.semaine - 1];
  const notes = l.blocs.filter((b) => b.note != null).length;
  return html`<section class="bloc etape fin-seance">
    <h2>Bien joué</h2>
    <p class="discret">${notes} exercice${notes > 1 ? "s notés" : " noté"} sur ${l.blocs.length}.</p>
    ${sem && l.code !== "C" ? html`<label class="interrupteur"><input type="checkbox" data-action="critere" ${l.critere_valide ? "checked" : ""}><span>Objectif de la semaine réussi : ${sem.critere_validation}</span></label>` : ""}
    <div class="deux-champs">
      <label class="champ"><span>Durée réelle <small class="discret">(facultatif)</small></span><span class="avec-unite"><input type="number" inputmode="numeric" min="1" max="240" data-action="duree-reelle" value="${l.duree_reelle_min ?? ""}" placeholder="${l.duree_min ?? ""}"><small>min</small></span></label>
      ${l.code !== "C" && !l.mobilite_seule ? html`<label class="champ"><span>Rounds faits <small class="discret">(facultatif)</small></span><span class="avec-unite"><input type="number" inputmode="numeric" min="0" max="60" data-action="rounds-faits" value="${l.rounds_faits ?? ""}"><small>rounds</small></span></label>` : ""}
    </div>
    <p class="discret petit">Ce que tu as vraiment fait : le tableau de bord le compte comme une mesure, à part de la durée prévue.</p>
    <label class="champ"><span>Une note pour toi ? (facultatif)</span><textarea rows="3" data-action="commentaire">${l.commentaire}</textarea></label>
    <button class="btn principal large" data-action="terminer">Terminer la séance</button>
    <button class="btn lien danger" data-action="abandonner">Abandonner cette séance</button>
  </section>`;
}

export const seance = {
  rendre(ctx) {
    const l = logEnCours(ctx);
    const fini = !l && vueSeance.bilan ? ctx.store.logs[vueSeance.bilan] : null;
    if (fini) return rendreBilan(ctx, fini);
    if (!l) return html`<section class="vide"><h2>Pas de séance en cours</h2><p>La séance du jour t'attend sur l'accueil.</p><button class="btn principal" data-action="aller" data-route="accueil">Revenir à l'accueil</button></section>`;
    const total = l.blocs.length + 2; // avant + blocs + fin
    const etape = Math.min(Math.max(l.etape ?? 0, 0), total - 1);
    const corps = etape === 0 ? rendreAvant(ctx, l) : etape === total - 1 ? rendreFin(ctx, l) : rendreBloc(ctx, l, l.blocs[etape - 1]);
    const titreEtape = etape === 0 ? "Avant de commencer" : etape === total - 1 ? "Fin de séance" : `Exercice ${etape} sur ${l.blocs.length}`;
    return html`
      <header class="entete seance-entete">
        <div><p class="surtitre">Séance ${l.code}${l.allegee ? " · allégée" : ""} · ${titreEtape}</p><h1>${l.titre}</h1></div>
        <button class="btn-icone" data-action="aller" data-route="accueil" aria-label="Revenir à l'accueil (la séance reste enregistrée)">✕</button>
      </header>
      <div class="pas" aria-hidden="true">${Array.from({ length: total }, (_, k) => {
        const b = l.blocs[k - 1];
        const fait = k < etape || (b && b.note != null);
        return html`<i class="${k === etape ? "actif" : fait ? "fait" : ""}"></i>`;
      })}</div>
      ${corps}
      <nav class="nav-etapes">
        ${etape > 0 && etape < total - 1 ? html`<p class="ensuite"><span>Ensuite</span> ${texteEnsuite(ctx, l, l.blocs[etape - 1])}</p>` : ""}
        ${etape > 0 ? html`<button class="btn secondaire" data-action="etape" data-pas="-1">‹ Précédent</button>` : html`<span></span>`}
        ${etape < total - 1 ? html`<button class="btn principal" data-action="etape" data-pas="1">${etape === 0 ? "C'est parti" : "Suivant ›"}</button>` : ""}
      </nav>
      <div id="calque-chrono" class="calque" hidden></div>`;
  },
  demonter() { chrono?.detruire(); chrono = null; animLecon?.detruire(); animLecon = null; },
  actions: {
    etape(el, e, ctx) {
      const l = logEnCours(ctx);
      const total = l.blocs.length + 2;
      const n = Math.min(Math.max((l.etape ?? 0) + Number(el.dataset.pas), 0), total - 1);
      ctx.store.enregistrerLog({ ...l, etape: n });
      ctx.rafraichir();
      scrollTo(0, 0);
    },
    fatigue(el, e, ctx) { const l = logEnCours(ctx); ctx.store.enregistrerLog({ ...l, fatigue_avant: Number(el.dataset.n) }); ctx.rafraichir(); },
    douleur(el, e, ctx) { const l = logEnCours(ctx); ctx.store.enregistrerLog({ ...l, douleur: el.checked }); ctx.rafraichir(); },
    critere(el, e, ctx) { const l = logEnCours(ctx); ctx.store.enregistrerLog({ ...l, critere_valide: el.checked }); },
    "duree-reelle"(el, e, ctx) { const l = logEnCours(ctx), v = Number(el.value); ctx.store.enregistrerLog({ ...l, duree_reelle_min: el.value !== "" && v >= 1 && v <= 240 ? Math.round(v) : null }); },
    "rounds-faits"(el, e, ctx) { const l = logEnCours(ctx), v = Number(el.value); ctx.store.enregistrerLog({ ...l, rounds_faits: el.value !== "" && v >= 0 && v <= 60 ? Math.round(v) : null }); },
    commentaire(el, e, ctx) { const l = logEnCours(ctx); ctx.store.enregistrerLog({ ...l, commentaire: el.value }); },
    note(el, e, ctx) {
      const i = Number(el.dataset.i), n = Number(el.dataset.n);
      const l = logEnCours(ctx);
      const actuel = l.blocs.find((b) => b.index === i).note;
      majBloc(ctx, i, actuel === n ? { note: null, fait: false } : { note: n, fait: true });
      ctx.rafraichir();
    },
    resultat(el, e, ctx) {
      const i = Number(el.dataset.i), b = logEnCours(ctx).blocs.find((x) => x.index === i);
      majBloc(ctx, i, { resultats: { ...b.resultats, [el.dataset.t]: el.value === "" ? null : Number(el.value) } });
    },
    "resultat-video"(el, e, ctx) {
      const i = Number(el.dataset.i), b = logEnCours(ctx).blocs.find((x) => x.index === i);
      majBloc(ctx, i, { resultats: { ...b.resultats, [el.dataset.t]: el.checked } });
    },
    "chrono-bloc"(el, e, ctx) {
      const i = Number(el.dataset.i);
      const b = logEnCours(ctx).blocs.find((x) => x.index === i);
      leconsOuvertes = leconsAAfficher(ctx, logEnCours(ctx), b.def);
      if (leconsOuvertes.length) montrerLecon(ctx, b, leconsOuvertes, 0);
      else lancerChrono(ctx, i);
    },
    "lecon-suite"(el, e, ctx) {
      const i = Number(el.dataset.i), k = Number(el.dataset.k);
      marquerLecons(ctx, [leconsOuvertes[k]]);
      if (k + 1 < leconsOuvertes.length) montrerLecon(ctx, logEnCours(ctx).blocs.find((x) => x.index === i), leconsOuvertes, k + 1);
      else lancerChrono(ctx, i);
    },
    // Passer : la leçon ne reviendra pas (la fiche reste dans Apprendre).
    "lecon-passer"(el, e, ctx) { marquerLecons(ctx, leconsOuvertes); lancerChrono(ctx, Number(el.dataset.i)); },
    "lecon-fermer"(el, e, ctx) { fermerCalque(); ctx.rafraichir(); },
    ...actionsVideo,
    "widget-maj"(el, e, ctx) { mettreAJourWidget(ctx); },
    "fin-bilan"(el, e, ctx) { vueSeance.bilan = null; ctx.aller("accueil"); },
    "remplacer-par-c"(el, e, ctx) {
      const l = logEnCours(ctx);
      retirerEnCours(ctx);
      const n = l.semaine;
      const nl = ctx.store.enregistrerLog({ ...nouvelleSeance({ seance: seanceMobiliteSeule(n), semaine: n, cycle: ctx.store.profil.cycle ?? 1, date: dateISO() }), mobilite_seule: true, fatigue_avant: l.fatigue_avant, etape: 1 });
      ctx.store.majProfil({ seance_en_cours: nl.id });
      ctx.rafraichir(); scrollTo(0, 0);
    },
    decaler(el, e, ctx) {
      retirerEnCours(ctx);
      ctx.store.majProfil({ reportee_le: dateISO() });
      ctx.toast("Pas de séance aujourd'hui. Elle t'attendra à l'accueil.");
      ctx.aller("accueil");
    },
    async terminer(el, e, ctx) {
      const l = logEnCours(ctx);
      const manquants = l.blocs.filter((b) => b.note == null && b.type !== "retour_calme").length;
      if (manquants) {
        const ok = await ctx.dialogue({ titre: "Terminer quand même ?", texte: `${manquants} exercice${manquants > 1 ? "s ne sont pas notés" : " n'est pas noté"}. Le coach s'appuie sur ces notes pour adapter la suite.`, ok: "Terminer" });
        if (!ok) return;
      }
      ctx.store.enregistrerLog({ ...l, termine: true, date: dateDeFin(l), fini: Date.now() });
      ctx.store.majProfil({ seance_en_cours: null });
      vueSeance.bilan = l.id;
      ctx.rafraichir();
      scrollTo(0, 0);
    },
    async abandonner(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Abandonner la séance ?", texte: "Elle sera retirée, avec les notes déjà saisies.", ok: "Abandonner", danger: true });
      if (!ok) return;
      ctx.store.supprimerLog(ctx.store.profil.seance_en_cours);
      ctx.store.majProfil({ seance_en_cours: null });
      ctx.aller("accueil");
    },
  },
};

/** Démarre une séance du programme (ou reprend celle en cours). */
export async function commencerSeance(ctx, seanceId, { allege = null, express = false, minutes = null } = {}) {
  const { store } = ctx;
  const prog = ctx.prog();
  const sem = prog.semaines.find((s) => s.seances.some((se) => se.id === seanceId));
  const se0 = sem.seances.find((x) => x.id === seanceId);
  // « J'ai X minutes » : la séance (allégée si le club l'a demandé) est taillée au temps choisi.
  const base = allege ? alleger(se0, allege) : se0;
  const se = minutes ? seanceExpress(base, minutes) ?? base : express ? seanceExpress(se0) ?? se0 : base;
  const cours = logEnCours(ctx);
  vueSeance.bilan = null;
  if (cours && cours.seance_id === seanceId) return ctx.aller("seance");
  // Séance d'une semaine plus loin que la semaine en cours : sans changer de semaine, elle ne compterait
  // nulle part et l'accueil continuerait de proposer l'ancienne semaine. On le dit et on y place l'utilisateur.
  if (sem.numero > store.profil.semaine) {
    const ok = await ctx.dialogue({ titre: `Passer en semaine ${sem.numero} ?`, texte: `Cette séance fait partie de la semaine ${sem.numero}. ${texteChangementSemaine(ctx, sem.numero)}`, ok: `Passer en semaine ${sem.numero}` });
    if (!ok) return;
    placerEnSemaine(ctx, sem.numero);
  }
  if (cours) {
    const ok = await ctx.dialogue({ titre: "Une séance est déjà en cours", texte: `La séance ${cours.code} n'est pas terminée. La remplacer par la séance ${se.code} ?`, ok: "Remplacer", danger: true });
    if (!ok) return ctx.aller("seance");
    store.supprimerLog(cours.id);
  }
  const l = store.enregistrerLog(nouvelleSeance({ seance: se, semaine: sem.numero, cycle: store.profil.cycle ?? 1, date: dateISO() }));
  store.majProfil({ seance_en_cours: l.id });
  ctx.aller("seance");
  scrollTo(0, 0);
}
