// Accueil volontairement épuré : UNE action principale, la semaine en un coup d'œil, UN conseil.
import { html } from "../dom.js";
import { enTete, icone, dateLongue, COURT_SEANCE, LEGENDE_SEANCES, noteur, gantsSeance } from "../commun.js";
import { seanceSansApp } from "../../domain/etat.js";
import { JOURS, nomJour, lundiDe, ajouterJours, dateISO } from "../../domain/jours.js";
import { conseils, planDuJour, prochaineSeance } from "../../domain/coach.js";
import { conseilObjectif } from "../../domain/objectif.js";
import { phaseCombat, messageCombat } from "../../domain/combat.js";
import { bilanPossible } from "../../domain/bilan-combat.js";
import { etatTestDuMois } from "../../domain/mesures.js";
import { allegementDuJour, alleger } from "../../domain/carnet.js";
import { rappelSauvegarde } from "../../domain/sauvegarde.js";
import { sauvegarderFichier } from "./profil.js";
import { tempsProposes } from "../../domain/physique.js";
import { propositions, suiteDuProgramme } from "../../domain/progression.js";
import { clubANoter, entreesDuJour } from "../../domain/carnet.js";
import { ouvrirNote } from "./carnet.js";
import { carteDefi, cocherDefi } from "../defi.js";

// Panneau « Je l'ai faite sans l'app » ouvert sur la carte du jour (id de la séance du programme).
const vueAccueil = { sansApp: null };

const NOMS_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const dateLisibleCourte = (iso) => { const [a, m, j] = iso.split("-").map(Number); const d = new Date(a, m - 1, j); return `${NOMS_JOURS[d.getDay()]} ${j}/${m}`; };

// Les rappels de club passent en dernier : ils revenaient 4 jours sur 7 et cachaient le reste.
const PRIORITE = ["douleur", "trop-dur", "sauvegarde", "trop-facile", "trop-facile-sans-critere", "sparring", "progression", "test-mois", "veille-club", "jour-club", "objectif"];

/** Noter d'un coup une séance faite sans l'app : une seule note, comparée à la moyenne visée. */
function panneauSansApp(seance) {
  const blocs = seance.blocs.filter((b) => b.type !== "retour_calme");
  const vise = Math.round(blocs.reduce((s, b) => s + (b.difficulte_cible ?? 5), 0) / Math.max(1, blocs.length));
  return html`<div class="sans-app">
    <p><b>Globalement, c'était dur ?</b> <span class="discret">Vise environ ${vise}/10</span></p>
    ${noteur({ action: "sans-app-note", valeur: null, attrs: `data-seance="${seance.id}"`, libelle: "Difficulté de la séance", echelle: true })}
    <button class="btn lien" data-action="sans-app-annuler">Annuler</button></div>`;
}

/** Le conseil le plus important du moment (un seul). */
export function conseilPrincipal(liste) {
  const rang = (c) => { const i = PRIORITE.indexOf(c.id); return i < 0 ? PRIORITE.length : i; };
  return [...liste].sort((a, b) => rang(a) - rang(b))[0] ?? null;
}

export const accueil = {
  rendre(ctx) {
    const { store } = ctx;
    const p = store.profil, prog = ctx.prog();
    const auj = new Date(), isoAuj = dateISO(auj);
    const sem = prog.semaines[p.semaine - 1];
    const codeJour = prog.semaine_type.codes[nomJour(auj)];
    const enCours = p.seance_en_cours && store.logs[p.seance_en_cours] && !store.logs[p.seance_en_cours].termine && !store.logs[p.seance_en_cours].supprime ? store.logs[p.seance_en_cours] : null;
    const plan = planDuJour({ codes: prog.semaine_type.codes, logs: store.logs, semaine: p.semaine, aujourdhui: auj });
    const { es, ecoulee } = plan;
    const faitesParDate = {};
    for (const l of Object.values(store.logs)) if (l.termine && !l.supprime) (faitesParDate[l.date] ??= []).push(l.code);
    const allege = allegementDuJour({ carnet: store.carnet, profil: p, logs: store.logs, aujourdhui: auj });
    const aNoter = clubANoter(store.carnet, p.jours_club, auj, nomJour, p.debut);
    const dejaFaite = (faitesParDate[isoAuj] ?? []).length > 0;
    const proposition = plan.type === "seance" ? plan : null;
    const seance = proposition ? sem.seances.find((s) => s.code === proposition.code) : null;
    const liste = conseils({ logs: store.logs, profil: p, aujourdhui: auj });
    // Séances jugées nettement trop dures : le coach conseille de refaire la semaine, l'écran aussi.
    const tropDur = liste.some((c) => c.id === "trop-dur");
    // Après la semaine 8 : cycle suivant (semaines 5 à 8 avec un cran de plus), choix de l'utilisateur.
    const cycle = p.cycle ?? 1;
    const suite = suiteDuProgramme({ semaine: p.semaine, cycle });
    const libSuite = suite.nouveauCycle ? `le cycle ${suite.cycle}` : `la semaine ${suite.semaine}`;
    const boutonsSuite = () => tropDur
      ? html`<button class="btn principal large" data-action="refaire-semaine" data-alleger="1">Refaire la semaine ${p.semaine} en plus léger</button>
        <button class="btn lien" data-action="semaine-suivante">Passer quand même à ${libSuite}</button>`
      : html`<button class="btn principal large" data-action="semaine-suivante">Commencer ${libSuite}</button>
        <button class="btn lien" data-action="refaire-semaine">Refaire la semaine ${p.semaine}</button>`;
    const texteCycle = suite.cycle === 2
      ? "Cycle 2 : les semaines 5 à 8 reviennent, avec un round, un tour ou une série de plus sur un exercice sur deux. La montée reste douce."
      : `Cycle ${suite.cycle} : les semaines 5 à 8 reviennent, avec un cran de plus sur ${suite.cycle === 3 ? "tous les exercices" : "un exercice sur deux"} par rapport au cycle d'avant.`;

    // Prochaine séance, pour les jours sans séance à faire : on sait toujours ce qui vient.
    const pro = prochaineSeance({ codes: prog.semaine_type.codes, logs: store.logs, semaine: p.semaine, aujourdhui: auj });
    const proSe = pro && !pro.nouvelleSemaine ? sem.seances.find((x) => x.code === pro.code) : null;
    const quand = pro ? (pro.date.getTime() - new Date(auj.getFullYear(), auj.getMonth(), auj.getDate()).getTime() < 1.5 * 86400000 ? "demain" : NOMS_JOURS[pro.date.getDay()]) : "";
    const texteProchaine = pro ? `Prochaine séance : ${quand} · ${COURT_SEANCE[pro.code]}${proSe ? ` (${proSe.duree_estimee_min} min)` : ""}${pro.rattrapage ? ", à rattraper" : pro.nouvelleSemaine ? `, semaine ${suite.semaine}` : ""}` : "";

    // Préparation combat : où on en est (jours restants, phase).
    const phase = phaseCombat(p.combat, auj);
    const mc = messageCombat(phase, { clubAujourdhui: codeJour === "club" });
    const bilanAFaire = bilanPossible({ profil: p, mesures: store.mesures, aujourdhui: auj });

    // Une seule carte principale, par ordre de priorité.
    let carte;
    // Les 2 jours après le combat : récupération, pas de séance proposée (choix prudent de l'app).
    const recupCombat = phase?.id === "apres" && phase.jours >= -2 && !enCours && !aNoter;
    if (recupCombat) {
      carte = html`<section class="carte-jour calme">
        <p class="etiquette">Lendemain de combat · J+${-phase.jours}</p><h2>Récupération</h2>
        <p class="discret">Pas de séance aujourd'hui${phase.jours === -1 ? " ni demain" : ""} : marche, mobilité, sommeil, et bien manger. La reprise légère commence ${phase.jours === -1 ? "après-demain" : "demain"}.</p>
        ${bilanAFaire ? html`<button class="btn secondaire large" data-action="aller" data-route="bilan-combat">Faire le bilan du combat</button>` : ""}</section>`;
    } else if (phase?.id === "jour" && !enCours) {
      carte = html`<section class="carte-jour calme">
        <p class="etiquette">Aujourd'hui</p><h2>${mc.titre}</h2>
        <p class="discret">${mc.texte}</p>
        ${bilanAFaire ? html`<button class="btn secondaire large" data-action="aller" data-route="bilan-combat">Combat fini ? Faire le bilan</button>` : ""}</section>`;
    } else if (enCours) {
      carte = html`<section class="carte-jour">
        <p class="etiquette">Séance en cours</p>
        <h2>Séance ${enCours.code} : ${enCours.titre}</h2>
        ${enCours.date && enCours.date < isoAuj ? html`<p class="discret">Commencée ${dateLisibleCourte(enCours.date)} et pas terminée.</p>` : ""}
        <button class="btn principal large" data-action="aller" data-route="seance">Reprendre</button>
        ${enCours.date && enCours.date < isoAuj ? html`<button class="btn lien" data-action="abandonner-en-cours">L'abandonner et voir la séance du jour</button>` : ""}</section>`;
    } else if (aNoter) {
      carte = html`<section class="carte-jour">
        <p class="etiquette">Club ${aNoter === isoAuj ? "aujourd'hui" : "hier"}</p>
        <h2>Comment s'est passé le cours ?</h2>
        <p class="discret">30 secondes : intensité, travail du jour, combos appris.</p>
        <button class="btn principal large" data-action="noter-club" data-date="${aNoter}">Noter le cours</button>
        <button class="btn lien" data-action="ignorer-club" data-date="${aNoter}">Pas de club finalement</button></section>`;
    } else if (plan.type === "passer") {
      // Semaine finie et nouvelle semaine du calendrier : passer à la suite est l'action du jour.
      carte = html`<section class="carte-jour">
        <p class="etiquette">Semaine ${p.semaine} terminée</p>
        <h2>${tropDur ? `Semaine ${p.semaine} : ${sem.titre}` : suite.nouveauCycle ? `${cycle === 1 ? "Programme de 8 semaines terminé. Bravo." : `Cycle ${cycle} terminé. Bravo.`}` : `Semaine ${suite.semaine} : ${prog.semaines[p.semaine].titre}`}</h2>
        <p class="discret">${tropDur ? "Tes deux dernières séances étaient nettement trop dures : refaire la semaine est plus sûr." : suite.nouveauCycle ? texteCycle : `Avant de passer, vérifie le critère de la semaine ${p.semaine} : ${sem.critere_validation.charAt(0).toLowerCase()}${sem.critere_validation.slice(1)}`}</p>
        ${boutonsSuite()}</section>`;
    } else if (seance && !dejaFaite) {
      const prevue = proposition.statut === "prevue";
      // Séance de boxe dont le jour est passé : on la rattrape d'abord, le footing reste possible un jour de footing.
      const rattrapage = proposition.statut === "rattrapage";
      const footing = rattrapage && codeJour === "C" && !es.C ? sem.seances.find((s) => s.code === "C") : null;
      // Séance décalée aujourd'hui (fatigue, douleur) : on ne la repropose pas comme l'action du jour.
      const reportee = p.reportee_le === isoAuj;
      const active = (prevue || rattrapage) && !reportee;
      carte = html`<section class="carte-jour ${active ? "" : "calme"}">
        <p class="etiquette">${reportee ? "Décalée à demain, repose-toi" : prevue ? "Aujourd'hui" : rattrapage ? (ecoulee ? `À rattraper (semaine ${p.semaine})` : "À rattraper cette semaine") : "Jour de repos prévu"} · séance ${seance.code}</p>
        <h2>${seance.titre}</h2>
        ${allege ? html`<p class="conseil info">${allege.texte}</p>` : ""}<p class="discret ligne-gants">${gantsSeance(allege ? alleger(seance, allege) : seance)}<span>${allege ? "Version allégée · " : ""}${allege ? alleger(seance, allege).duree_estimee_min : seance.duree_estimee_min} min environ</span></p>
        <button class="btn ${active ? "principal" : "secondaire"} large" data-action="commencer" data-seance="${seance.id}">${active ? "Commencer" : "La faire quand même"}</button>
        ${vueAccueil.sansApp === seance.id ? panneauSansApp(seance) : html`<details class="options-jour"><summary>Autres choix</summary>
          ${tempsProposes(seance).length ? html`<div class="temps-dispo" role="group" aria-label="Temps disponible"><span>J'ai seulement</span>${tempsProposes(seance).map((m) => html`<button class="puce" data-action="commencer" data-seance="${seance.id}" data-minutes="${m}">${m} min</button>`)}</div>` : ""}
          ${allege ? html`<button class="btn lien" data-action="commencer" data-seance="${seance.id}" data-normale="1">Version normale (non allégée)</button>` : ""}
          ${footing ? html`<button class="btn lien" data-action="commencer" data-seance="${footing.id}">Faire plutôt la course prévue (séance C)</button>` : ""}
          <button class="btn lien" data-action="sans-app" data-seance="${seance.id}">Je l'ai déjà faite sans l'app</button>
          ${ecoulee ? html`<button class="btn lien" data-action="semaine-suivante">Laisser tomber et passer à ${libSuite}</button>` : ""}
        </details>`}</section>`;
    } else {
      // Cours du jour déjà noté : on le dit, plutôt que « Profite du club » après coup.
      const clubNote = codeJour === "club" && entreesDuJour(store.carnet, isoAuj).some((e) => !e.absent);
      const titre = dejaFaite ? "Séance faite. Bravo." : clubNote ? "Cours noté. Bravo." : codeJour === "club" ? "Entraînement au club" : "Repos";
      carte = html`<section class="carte-jour calme">
        <p class="etiquette">Aujourd'hui</p><h2>${titre}</h2>
        <p class="discret">${codeJour === "club" && !clubNote ? "Profite du club." : "La récupération fait partie de l'entraînement."}</p>
        ${texteProchaine ? html`<p class="prochaine">${texteProchaine}</p>` : ""}</section>`;
    }

    // Un seul conseil : le plus important.
    if (entreesDuJour(store.carnet, isoAuj).some((e) => e.travaux.includes("sparring"))) liste.push({ id: "sparring", niveau: "alerte", texte: "Sparring aujourd'hui : pas de renforcement lourd (règle de Crawford)." });
    const props = propositions({ logs: store.logs, carnet: store.carnet, profil: p, aujourdhui: auj }).filter((x) => x.sens !== "tenir");
    if (props.length) liste.push({ id: "progression", niveau: "info", route: "suivi", texte: `Ton coach de progression a ${props.length > 1 ? `${props.length} ajustements` : "un ajustement"} à te proposer, d'après tes notes.` });
    const rappel = rappelSauvegarde(store.etat, auj);
    if (rappel) liste.push({ id: "sauvegarde", niveau: "info", action: "sauvegarder", bouton: "Sauvegarder", texte: rappel.jours == null ? "Tes séances ne sont enregistrées que sur ce téléphone. Garde une sauvegarde dans Fichiers ou iCloud : 10 secondes, et rien ne se perd." : `Ta dernière sauvegarde date de ${rappel.jours} jours. Pense à en garder une nouvelle dans Fichiers ou iCloud.` });
    // Test du mois dû : rappelé ici une fois qu'on s'entraîne régulièrement (les tests de la semaine 1 comptent).
    const nbSeances = Object.values(store.logs).filter((l) => l.termine && !l.supprime).length;
    if (nbSeances >= 4 && etatTestDuMois({ logs: store.logs, mesures: store.mesures, aujourdhui: auj }).du) liste.push({ id: "test-mois", niveau: "info", route: "test-mois", texte: "Test du mois : 15 minutes pour mesurer tes progrès (facultatif)." });
    // Objectif personnel : le conseil le moins prioritaire, seulement quand il change quelque chose.
    const co = conseilObjectif({ objectif: p.objectif, logs: store.logs, semaine: p.semaine, cAFaire: !es.C, critereAttendu: !!sem?.critere_validation });
    if (co) liste.push(co);
    // Rappels de club seulement quand ils changent quelque chose : veille de club avec la séance physique (B) proposée.
    const utile = (c) => (c.id === "veille-club" ? !enCours && seance?.code === "B" && !dejaFaite : c.id === "jour-club" ? false : true);
    const conseil = conseilPrincipal(liste.filter((c) => utile(c) && !(es.complete && c.id === "trop-dur")));
    const lundi = lundiDe(auj);

    return html`
      ${enTete(p.prenom ? `Salut ${p.prenom}` : "Ton coach", dateLongue(auj), html`<button class="btn-icone" data-action="aller" data-route="profil" aria-label="Profil">${icone("profil")}</button>`)}
      ${carte}
      ${mc && phase.id !== "jour" ? (phase.id === "apres" && bilanAFaire
        ? html`<button class="bandeau-combat" data-action="aller" data-route="bilan-combat"><b>${mc.titre}</b><span>Bilan du combat pas encore fait : touche ici, 1 minute.</span></button>`
        : html`<button class="bandeau-combat" data-action="voir-combat"><b>${mc.titre}</b><span>${mc.texte}</span></button>`) : ""}
      <section class="bloc">
        <button class="titre-bloc lien-bloc" data-action="aller" data-route="programme"><h3>Semaine ${p.semaine}/8${cycle > 1 ? ` · cycle ${cycle}` : ""}</h3><span class="discret">${sem.titre} ›</span></button>
        <div class="semaine">${JOURS.map((j, i) => {
          const d = ajouterJours(lundi, i), iso = dateISO(d), code = prog.semaine_type.codes[j];
          const fait = (faitesParDate[iso] ?? []).length > 0;
          return html`<div class="jour ${iso === isoAuj ? "auj" : ""} ${code ? "c-" + code : ""} ${fait ? "fait" : ""}">
            <span class="j">${j.slice(0, 3)}</span><span class="n">${d.getDate()}</span><span class="code">${fait ? "✓" : code ? (code === "club" ? "Club" : COURT_SEANCE[code] ?? code) : "·"}</span></div>`;
        })}</div>
        <p class="legende-semaine">${LEGENDE_SEANCES}</p>
      </section>
      ${recupCombat || phase?.id === "jour" ? "" : carteDefi(p, auj)}
      <nav class="liste-raccourcis" aria-label="Outils">
        <button data-action="aller" data-route="chrono"><span class="ico-carre">${icone("chrono")}</span><span><b>Chrono libre</b><small>Rounds et récupération</small></span><span class="chev" aria-hidden="true">›</span></button>
        <button data-action="aller" data-route="programme"><span class="ico-carre">${icone("programme")}</span><span><b>Programme</b><small>8 semaines et calendrier</small></span><span class="chev" aria-hidden="true">›</span></button>
      </nav>
      ${es.complete && plan.type !== "passer" ? html`<section class="bloc carte-suite">
        <h3>Semaine ${p.semaine} terminée</h3>
        <p class="discret">${tropDur ? "Tes deux dernières séances étaient nettement trop dures : refaire la semaine est plus sûr." : suite.nouveauCycle ? texteCycle : `Avant de passer, vérifie le critère de la semaine ${p.semaine} : ${sem.critere_validation.charAt(0).toLowerCase()}${sem.critere_validation.slice(1)}`}</p>
        <div class="rangee">${tropDur
          ? html`<button class="btn principal" data-action="refaire-semaine" data-alleger="1">Refaire en plus léger</button><button class="btn secondaire" data-action="semaine-suivante">${suite.nouveauCycle ? `Cycle ${suite.cycle}` : `Semaine ${suite.semaine}`}</button>`
          : html`<button class="btn principal" data-action="semaine-suivante">${suite.nouveauCycle ? `Cycle ${suite.cycle}` : `Semaine ${suite.semaine}`}</button><button class="btn secondaire" data-action="refaire-semaine">Refaire</button>`}</div>
      </section>` : ""}
      ${conseil ? html`<p class="conseil ${conseil.niveau}">${conseil.texte}${conseil.route ? html` <button class="btn lien" data-action="aller" data-route="${conseil.route}">Voir</button>` : ""}${conseil.action ? html` <button class="btn lien" data-action="${conseil.action}">${conseil.bouton}</button>` : ""}</p>` : ""}`;
  },
  actions: {
    "defi-fait"(el, e, ctx) { cocherDefi(ctx); },
    "voir-combat"(el, e, ctx) { ctx.aller("profil"); requestAnimationFrame(() => document.getElementById("combat")?.scrollIntoView({ block: "start" })); },
    "sans-app"(el, e, ctx) { vueAccueil.sansApp = el.dataset.seance; ctx.rafraichir(); },
    "sans-app-annuler"(el, e, ctx) { vueAccueil.sansApp = null; ctx.rafraichir(); },
    "sans-app-note"(el, e, ctx) {
      const prog = ctx.prog(), p = ctx.store.profil;
      const sem = prog.semaines.find((s) => s.seances.some((x) => x.id === el.dataset.seance));
      const seance = sem.seances.find((x) => x.id === el.dataset.seance);
      ctx.store.enregistrerLog(seanceSansApp({ seance, semaine: sem.numero, cycle: p.cycle ?? 1, date: dateISO(), note: Number(el.dataset.n) }));
      vueAccueil.sansApp = null;
      ctx.toast(`Séance ${seance.code} enregistrée. Bravo.`);
      ctx.rafraichir();
    },
    async sauvegarder(el, e, ctx) { if (await sauvegarderFichier(ctx)) ctx.rafraichir(); },
    "noter-club"(el, e, ctx) { ouvrirNote(ctx, { date: el.dataset.date }); },
    "ignorer-club"(el, e, ctx) {
      ctx.store.enregistrerClub({ id: `c-absent-${el.dataset.date}`, date: el.dataset.date, absent: true, supprime: true, travaux: [], combos: [], cree: Date.now() });
      ctx.rafraichir();
    },
    "semaine-suivante"(el, e, ctx) {
      const p = ctx.store.profil;
      const suite = suiteDuProgramme({ semaine: p.semaine, cycle: p.cycle ?? 1 });
      // Nouveau cycle : les séances des semaines 5 à 8 du cycle d'avant restent dans l'historique mais ne comptent plus pour le suivi.
      if (suite.nouveauCycle) for (const l of Object.values(ctx.store.logs)) if (l.semaine >= suite.semaine && l.termine && !l.supprime && !l.semaine_archivee) ctx.store.enregistrerLog({ ...l, semaine_archivee: true });
      ctx.store.majProfil({ semaine: suite.semaine, cycle: suite.cycle, semaine_debut: dateISO(), semaine_allegee: null });
      ctx.toast(suite.nouveauCycle ? `Cycle ${suite.cycle}, semaine ${suite.semaine} : c'est parti.` : `Semaine ${suite.semaine} : c'est parti.`);
      ctx.rafraichir();
    },
    async "abandonner-en-cours"(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Abandonner la séance commencée ?", texte: "Elle sera retirée, avec les notes déjà saisies.", ok: "Abandonner", danger: true });
      if (!ok) return;
      ctx.store.supprimerLog(ctx.store.profil.seance_en_cours);
      ctx.store.majProfil({ seance_en_cours: null });
      ctx.rafraichir();
    },
    async "refaire-semaine"(el, e, ctx) {
      const alleger = el.dataset.alleger === "1";
      const ok = await ctx.dialogue({ titre: "Refaire la semaine ?", texte: `Tes séances déjà faites restent dans l'historique. La semaine repart de zéro pour le suivi.${alleger ? " Ses séances auront un round et un tour de circuit en moins." : ""}`, ok: "Refaire" });
      if (!ok) return;
      const n = ctx.store.profil.semaine;
      ctx.store.majProfil({ semaine_allegee: alleger ? n : null });
      for (const l of Object.values(ctx.store.logs)) if (l.semaine === n && l.termine && !l.supprime && !l.semaine_archivee) ctx.store.enregistrerLog({ ...l, semaine_archivee: true });
      ctx.rafraichir();
    },
  },
};
