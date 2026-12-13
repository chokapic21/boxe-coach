import { html } from "../dom.js";
import { enTete, dateCourte, TYPES_BLOC, nomBloc } from "../commun.js";
import { stats, seancesTerminees, noteMoyenne, ecartSeance } from "../../domain/coach.js";
import { niveauConseille, pratiquesDe } from "../../domain/pros.js";
import { statsAvancees } from "../../domain/stats.js";
import { TRAVAUX } from "../../domain/carnet.js";
import { serieRessenti, serieClub, seriesTests, geometrieCourbe, historique as histoUnifie, TYPES_HISTORIQUE, periodes, bilan, evolution, statutExercices, testsEnRecul } from "../../domain/analyse.js";
import { seriePoids, dernierPoids, categoriePoids, texteLimites, etatTestDuMois, testsDuMois, nouveauTest, niveauxMaitrise, NIVEAUX_MAITRISE } from "../../domain/mesures.js";
import { dateISO } from "../../domain/jours.js";
import { propositions, appliquer, annuler, cleBloc, ajusterBloc, etatRecuperation, aRevoir, ajouterRevision, REVISIONS_MAX } from "../../domain/progression.js";
import { brut } from "../dom.js";
import { contenuImageMois, nomFichierImage } from "../../domain/image-bilan.js";
import { dessinerImageMois, partagerImage } from "../image-bilan.js";
import { OBJECTIFS } from "../../domain/objectif.js";
import { QUESTIONS_COMBAT, RESULTATS, ARRETS, bilansCombat, comparerBilans } from "../../domain/bilan-combat.js";
import { FORMATS_COMBAT } from "../../domain/combat.js";
import { listeConseils, bilanCombat } from "./bilan-combat.js";

/** Réponses d'un bilan de combat, avec l'écart au combat d'avant quand il existe. */
function reponsesCombat(b, avant = null) {
  const ec = comparerBilans(avant, b);
  const lignes = QUESTIONS_COMBAT.filter((q) => b.reponses?.[q.id] != null);
  return html`<div class="combats-ligne">${lignes.map((q) => html`<span>${q.nom}</span><b>${b.reponses[q.id]}/10${ec[q.id] ? html` <small class="ecart ${ec[q.id] > 0 ? "mieux" : "moins"}">${ec[q.id] > 0 ? "mieux" : "moins bien"} qu'avant</small>` : ""}</b>`)}</div>
    ${!lignes.length ? html`<p class="discret">Aucune note.</p>` : ""}`;
}
const sousTitreCombat = (b) => [RESULTATS[b.resultat], FORMATS_COMBAT[b.format]?.nom, b.arret && b.arret !== "non" ? "arrêté avant la limite" : null].filter(Boolean).join(" · ");

/** Progrès : le dernier combat (s'il y en a un), comparé au précédent. */
function blocCombats(ctx) {
  const tous = bilansCombat(ctx.store.mesures);
  if (!tous.length) return "";
  const b = tous.at(-1), avant = tous.at(-2) ?? null;
  return html`<section class="bloc combats"><h3>${tous.length > 1 ? `Tes combats (${tous.length})` : "Ton combat"}</h3>
    <p class="discret">${dateCourte(b.date)}${sousTitreCombat(b) ? ` · ${sousTitreCombat(b)}` : ""}</p>
    ${reponsesCombat(b, avant)}
    ${b.notes ? html`<p class="citation">${b.notes}</p>` : ""}
    <details class="replie"><summary>Conseils de reprise</summary>${listeConseils(b)}</details></section>`;
}

const ecartTexte = (e) => (e == null ? "" : e >= 2 ? "bien plus dur que prévu" : e >= 1 ? "un peu plus dur que prévu" : e <= -2 ? "bien plus facile que prévu" : e <= -1 ? "un peu plus facile que prévu" : "conforme à la cible");

const vue = { onglet: "progres", filtre: null, periode: "semaine", edition: null };
const LIB_TRAVAUX = Object.fromEntries(TRAVAUX.map((t) => [t.id, t.nom.toLowerCase()]));
const TENDANCE = {
  "plus-facile": "Tes dernières séances te paraissent plus faciles qu'avant : tu progresses.",
  "plus-dur": "Tes dernières séances te paraissent plus dures qu'avant : pense à la récupération.",
  stable: "Ton ressenti est stable d'une séance à l'autre.",
  debut: "Encore quelques séances et je pourrai comparer.",
};

/**
 * Petite courbe SVG (dessinée par l'app, marche hors connexion).
 * @param {{valeurs:(number|null)[], classe:string}[]} series  @param {string[]} etiquettes une par point
 */
function courbe(series, etiquettes, { min = 0, max = 10, titre = "", graduations = [0, 5, 10] } = {}) {
  const L = 300, H = 110;
  const geo = series.map((s) => ({ ...s, ...geometrieCourbe(s.valeurs, { largeur: L, hauteur: H, min, max }) }));
  const yDe = (v) => H - 6 - ((v - min) * (H - 12)) / (max - min || 1);
  const svg = `<svg viewBox="0 0 ${L} ${H}" class="courbe" role="img" aria-label="${titre.replace(/"/g, "")}">`
    + graduations.map((g) => `<line class="grille" x1="0" x2="${L}" y1="${yDe(g)}" y2="${yDe(g)}"/><text class="grad" x="2" y="${yDe(g) - 2}">${g}</text>`).join("")
    + geo.map((g) => `<path class="${g.classe}" d="${g.chemin}"/>` + g.points.map((p) => `<circle class="${g.classe}" cx="${p.x}" cy="${p.y}" r="3"/>`).join("")).join("")
    + `</svg>`;
  return html`<figure class="graphe">${brut(svg)}<figcaption class="axe"><span>${etiquettes[0] ?? ""}</span><span>${etiquettes.at(-1) ?? ""}</span></figcaption></figure>`;
}

const quand = (m) => (m.semaine ? `S${m.semaine}` : dateCourte(m.date));
const pasAssez = (n, quoi) => html`<p class="discret petit">Encore ${n} ${quoi} et la courbe apparaîtra.</p>`;

function progres(ctx) {
  const { store } = ctx, prog = ctx.prog();
  const st = stats(store.logs);
  const sa = statsAvancees({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques });
  const max = Math.max(1, ...sa.semaines.map((w) => w.seances + w.club));
  const ressenti = serieRessenti(store.logs).slice(-12);
  const avecNote = ressenti.filter((r) => r.note != null);
  const fatigues = ressenti.filter((r) => r.fatigue != null);
  const club = serieClub(store.carnet).slice(-12);
  const clubNotes = club.filter((c) => c.intensite != null);
  const tests = seriesTests(store.logs, store.mesures);
  const poids = seriePoids(store.mesures).slice(-12);
  const m = store.profil.mensurations;
  const cat = categoriePoids(dernierPoids(store.mesures)?.valeur ?? null, m.sexe);
  const tm = etatTestDuMois({ logs: store.logs, mesures: store.mesures });
  const etiq = (xs) => xs.map((x) => dateCourte(x.date));
  const niv = niveauxMaitrise(store.maitrise);
  // Tableau de bord épuré : une carte n'apparaît que lorsqu'elle a quelque chose à montrer.
  const actif = st.total + sa.club.cours > 0;
  const aTests = Object.keys(tests).length > 0;
  const montrerTestMois = Boolean(tm.dernier) || st.total > 0;

  // En haut, 3 chiffres ; le détail est rangé dans 2 rubriques repliées (l'écran faisait 4 écrans de long).
  const tuiles = actif ? html`<section class="tuiles trois">
        <div class="tuile"><b>${st.total}</b><span>${st.total > 1 ? "séances" : "séance"}</span></div>
        <div class="tuile"><b>${sa.club.cours}</b><span>${sa.club.cours > 1 ? "cours de club" : "cours de club"}</span></div>
        <div class="tuile"><b>${sa.serie}</b><span>${sa.serie > 1 ? "semaines" : "semaine"} d'affilée</span></div>
      </section>` : "";
  const mesures = [
    actif ? html`<section class="bloc">
        <h3>Entraînements par semaine</h3>
        <p class="legende"><span><i class="m carre seance"></i> séances</span><span><i class="m carre club"></i> club</span></p>
        <div class="volume" role="img" aria-label="Séances et cours de club des 8 dernières semaines">${sa.semaines.map((w, i) => html`
          <div class="col" title="Semaine du ${dateCourte(w.lundi)} : ${w.seances} séance${w.seances > 1 ? "s" : ""}, ${w.club} club">
            <span class="val">${w.seances + w.club || ""}</span>
            <div class="pile">${w.club ? html`<i class="club" style="height:${(w.club / max) * 100}%"></i>` : ""}${w.seances ? html`<i class="seance" style="height:${(w.seances / max) * 100}%"></i>` : ""}</div>
            <span class="lab">${i === sa.semaines.length - 1 ? "cette" : `${Number(w.lundi.slice(8))}/${Number(w.lundi.slice(5, 7))}`}</span>
          </div>`)}</div>
      </section>` : "",
    poids.length ? html`<section class="bloc"><h3>Ton poids</h3>
        <p><b>${poids.at(-1).valeur} kg</b> <span class="discret">le ${dateCourte(poids.at(-1).date)}${cat ? ` · ${cat.nom} (${texteLimites(cat)})` : ""}</span></p>
        ${poids.length >= 2 ? courbe([{ valeurs: poids.map((x) => x.valeur), classe: "mesure" }], etiq(poids), { min: Math.floor(Math.min(...poids.map((x) => x.valeur)) - 2), max: Math.ceil(Math.max(...poids.map((x) => x.valeur)) + 2), titre: "Poids", graduations: [] }) : pasAssez(1, "pesée")}
        <button class="btn lien" data-action="ouvrir-mensurations">Mettre à jour mes mensurations</button>
      </section>` : "",
    montrerTestMois && !tm.du ? html`<section class="bloc test-mois"><h3>Test du mois</h3>
        ${tm.du ? html`<p>${tm.dernier ? `Ton dernier test date de ${tm.jours} jours.` : "Aucun test chiffré pour l'instant."} Un test toutes les 4 semaines montre tes vrais progrès (facultatif, 15 min).</p>
          <button class="btn principal" data-action="aller" data-route="test-mois">Faire le test</button>`
        : html`<p class="discret">Dernier test le ${dateCourte(tm.dernier)}. Prochain à partir du ${dateCourte(tm.prochain)}.</p>`}
      </section>` : "",
    aTests ? html`<section class="bloc"><h3>Tests physiques</h3>
        ${Object.entries(tests).map(([id, ms]) => {
          const d = prog.testsParId[id], u = d?.unite ?? "";
          const vals = ms.map((m) => m.valeur);
          return html`<div class="test-physique"><p><b>${d?.nom ?? id}</b> <span class="discret">${ms.length > 1 ? html`${quand(ms[0])} ${ms[0].valeur} → <b>${quand(ms.at(-1))} ${ms.at(-1).valeur}</b> ${u}` : html`${quand(ms[0])} : ${ms[0].valeur} ${u}`}</span></p>
            ${ms.length > 1 ? courbe([{ valeurs: vals, classe: "mesure" }], etiq(ms), { min: 0, max: Math.max(...vals) * 1.2 || 1, titre: d?.nom ?? id, graduations: [0] }) : ""}
          </div>`;
        })}
      </section>` : "",
  ].filter(Boolean);

  const ressentis = [
    avecNote.length ? html`<section class="bloc"><h3>Difficulté des séances</h3>
        ${avecNote.length >= 2 ? html`
          <p class="legende"><span><i class="m trait note"></i> ressentie</span><span><i class="m trait cible"></i> visée par le programme</span></p>
          ${courbe([{ valeurs: ressenti.map((r) => r.cible), classe: "cible" }, { valeurs: ressenti.map((r) => r.note), classe: "note" }], etiq(ressenti), { titre: "Difficulté ressentie et visée" })}
          ${sa.tendance ? html`<p>${TENDANCE[sa.tendance.sens]}</p>` : ""}` : pasAssez(1, "séance notée")}
      </section>` : "",
    fatigues.length ? html`<section class="bloc"><h3>Fatigue avant la séance</h3>
        ${fatigues.length >= 2 ? html`${courbe([{ valeurs: ressenti.map((r) => r.fatigue), classe: "fatigue" }], etiq(ressenti), { titre: "Fatigue avant la séance" })}
          ${sa.fatigue != null ? html`<p class="discret">Moyenne sur tes 5 dernières séances : <b>${sa.fatigue}/10</b></p>` : ""}` : pasAssez(1, "fatigue notée")}
      </section>` : "",
    clubNotes.length ? html`<section class="bloc">
        <button class="titre-bloc lien-bloc" data-action="aller" data-route="club"><h3>Intensité du club</h3><span class="discret">carnet ›</span></button>
        ${clubNotes.length >= 2 ? courbe([{ valeurs: club.map((c) => c.intensite), classe: "club" }], etiq(club), { titre: "Intensité des cours de club" }) : pasAssez(1, "cours noté")}
        ${sa.club.travaux.length ? html`<p class="discret">Le plus travaillé au club : ${sa.club.travaux.map((t) => `${LIB_TRAVAUX[t.id] ?? t.id} (${t.n})`).join(", ")}.</p>` : ""}
      </section>` : "",
    blocMaitrise(ctx),
    prosPratiques(ctx),
  ].filter(Boolean);

  // Ce qui reste à compléter, en une seule petite carte plutôt qu'une carte vide par sujet.
  const aFaire = [
    !poids.length ? html`<li><button class="btn lien" data-action="ouvrir-mensurations">Ajouter ta taille et ton poids</button><small class="discret">catégorie et suivi du poids</small></li>` : "",
    !Object.keys(niv).length ? html`<li><button class="btn lien" data-action="aller" data-route="techniques">Noter ta maîtrise dans les fiches</button><small class="discret">« À découvrir », « En cours », « Maîtrisé »</small></li>` : "",
  ].filter(Boolean);

  // Test du mois à faire : seule carte « action » laissée visible, sous le bilan.
  const testDu = montrerTestMois && tm.du ? html`<section class="bloc test-mois"><h3>Test du mois</h3>
        <p>${tm.dernier ? `Ton dernier test date de ${tm.jours} jours.` : "Aucun test chiffré pour l'instant."} Un test toutes les 4 semaines montre tes vrais progrès (facultatif, 15 min).</p>
        <button class="btn principal" data-action="aller" data-route="test-mois">Faire le test</button></section>` : "";

  return html`
    ${blocCoach(ctx)}
    ${tuiles}
    ${blocBilan(ctx)}
    ${testDu}
    ${blocCombats(ctx)}
    ${!actif ? html`<section class="bloc"><h3>Ton tableau de bord</h3>
      <p class="discret">Il se remplit au fil de tes séances et de tes cours de club : courbes de difficulté et de fatigue, volume par semaine, tests. Commence par ta première séance.</p>
      <button class="btn secondaire" data-action="aller" data-route="accueil">Voir la séance du jour</button></section>` : ""}
    ${mesures.length ? html`<details class="replie famille mesures">
      <summary><span>Tes mesures<small>entraînements par semaine, tests${poids.length ? ", poids" : ""}</small></span></summary>
      ${mesures}
    </details>` : ""}
    ${ressentis.length ? html`<details class="replie famille ressenti">
      <summary><span>Ton ressenti<small>difficulté, fatigue, club, techniques</small></span></summary>
      ${ressentis}
    </details>` : ""}
    ${aFaire.length ? html`<section class="bloc a-completer"><h3>À compléter</h3><ul class="liste-simple">${aFaire}</ul></section>` : ""}
    ${sa.repartition.length ? html`<details class="replie"><summary>Où va ton temps</summary>
      <ul class="repartition">${sa.repartition.map((r) => html`<li><span>${TYPES_BLOC[r.type] ?? r.type}</span><span class="jauge"><i style="width:${r.part}%"></i></span><span class="discret">${r.minutes} min</span></li>`)}</ul>
      <p class="discret petit">Durées prévues par le programme pour les exercices faits : elles ne sont pas chronométrées.</p>
    </details>` : ""}`;
}

/** Correction d'une séance passée (5.9) : notes, durée réelle, critère, commentaire. Enregistré à chaque changement. */
function editionSeance(l, ctx) {
  return html`<div class="edition-seance">
    <ul class="histo-blocs">${l.blocs.map((b) => html`<li><span>${b.def ? nomBloc(b.def, ctx) : TYPES_BLOC[b.type]}</span>
      <select data-action="histo-note" data-id="${l.id}" data-i="${b.index}" aria-label="Note de ${b.def ? nomBloc(b.def, ctx) : TYPES_BLOC[b.type]}">
        <option value="" ${b.note == null ? "selected" : ""}>–</option>${Array.from({ length: 10 }, (_, k) => k + 1).map((n) => html`<option value="${n}" ${b.note === n ? "selected" : ""}>${n}/10</option>`)}
      </select></li>`)}</ul>
    <label class="champ"><span>Durée réelle (min)</span><input type="number" inputmode="numeric" min="1" max="240" data-action="histo-duree" data-id="${l.id}" value="${l.duree_reelle_min ?? ""}" placeholder="${l.duree_min ?? ""}"></label>
    ${l.code !== "C" ? html`<label class="interrupteur"><input type="checkbox" data-action="histo-critere" data-id="${l.id}" ${l.critere_valide ? "checked" : ""}><span>Objectif de la semaine réussi</span></label>` : ""}
    <label class="champ"><span>Note pour toi</span><textarea rows="2" data-action="histo-commentaire" data-id="${l.id}">${l.commentaire ?? ""}</textarea></label>
    <button class="btn principal" data-action="histo-fin-edition">C'est corrigé</button>
  </div>`;
}

function ligneSeance(l, ctx) {
  const m = noteMoyenne(l), e = ecartSeance(l);
  if (vue.edition === l.id) return html`<details class="histo" open>
    <summary><span class="date">${dateCourte(l.date)}</span><span class="txt"><b>Séance ${l.code} · correction</b><small>${l.titre}</small></span></summary>
    ${editionSeance(l, ctx)}</details>`;
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(l.date)}</span><span class="txt"><b>S${l.semaine}${(l.cycle ?? 1) > 1 ? ` (cycle ${l.cycle})` : ""} · Séance ${l.code}</b><small>${l.titre}${m != null ? ` · ${m.toFixed(1)}/10, ${ecartTexte(e)}` : ""}</small></span></summary>
    ${l.fatigue_avant ? html`<p class="discret">Fatigue avant : ${l.fatigue_avant}/10${l.douleur ? " · douleur signalée" : ""}</p>` : ""}
    <ul class="histo-blocs">${l.blocs.map((b) => html`<li><span>${b.def ? nomBloc(b.def, ctx) : TYPES_BLOC[b.type]}</span><span class="${b.note != null && b.note - b.cible >= 2 ? "dur" : ""}">${b.note != null ? `${b.note}/10` : "–"} <small class="discret">cible ${b.cible}</small></span></li>`)}</ul>
    ${l.commentaire ? html`<p class="citation">${l.commentaire}</p>` : ""}
    ${l.critere_valide ? html`<p class="ok">Critère de la semaine validé</p>` : ""}
    ${l.sans_app ? html`<p class="discret petit">Enregistrée sans l'app, avec une seule note.</p>` : ""}
    <div class="rangee"><button class="btn secondaire" data-action="histo-modifier" data-id="${l.id}">Corriger</button>
    <button class="btn lien danger" data-action="supprimer" data-id="${l.id}">Supprimer</button></div>
  </details>`;
}

function ligneClub(e) {
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(e.date)}</span><span class="txt"><b>Club</b><small>${(e.travaux ?? []).map((t) => LIB_TRAVAUX[t] ?? t).join(", ") || "cours"}${e.intensite != null ? ` · intensité ${e.intensite}/10` : ""}</small></span></summary>
    ${e.duree_min ? html`<p class="discret">Durée : ${e.duree_min} min</p>` : ""}
    ${e.combos?.length ? html`<p class="discret">Combos : ${e.combos.map((c) => c.texte ?? c).join(" · ")}</p>` : ""}
    ${e.notes ? html`<p class="citation">${e.notes}</p>` : ""}
    <button class="btn lien" data-action="aller" data-route="club">Voir le carnet du club</button>
  </details>`;
}

function lignePro(p, ctx) {
  const ex = ctx.pros.exercices.find((x) => x.id === p.exercice_id);
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(p.date)}</span><span class="txt"><b>${ex?.nom ?? p.exercice_id}</b><small>Exercice des pros · niveau ${p.niveau}${p.note != null ? ` · ${p.note}/10` : ""}</small></span></summary>
    ${p.notes ? html`<p class="citation">${p.notes}</p>` : ""}
    <button class="btn lien" data-action="aller" data-route="pro-${p.exercice_id}">Voir l'exercice</button>
  </details>`;
}

function ligneMesure(m, ctx) {
  if (m.type === "bilan-combat") {
    const tous = bilansCombat(ctx.store.mesures), i = tous.findIndex((x) => x.id === m.id);
    return html`<details class="histo">
      <summary><span class="date">${dateCourte(m.date)}</span><span class="txt"><b>Bilan du combat</b><small>${sousTitreCombat(m) || "notes de 0 à 10"}</small></span></summary>
      ${reponsesCombat(m, i > 0 ? tous[i - 1] : null)}
      ${m.notes ? html`<p class="citation">${m.notes}</p>` : ""}
      <button class="btn lien danger" data-action="supprimer-mesure" data-id="${m.id}">Supprimer ce bilan</button>
    </details>`;
  }
  if (m.type === "poids") return html`<div class="histo"><p class="ligne-simple"><span class="date">${dateCourte(m.date)}</span><span class="txt"><b>Pesée</b><small>${m.poids_kg} kg</small></span></p></div>`;
  const prog = ctx.prog();
  const r = Object.entries(m.resultats ?? {}).filter(([, v]) => typeof v === "number");
  return html`<details class="histo">
    <summary><span class="date">${dateCourte(m.date)}</span><span class="txt"><b>Test du mois</b><small>${r.map(([id, v]) => `${prog.testsParId[id]?.nom ?? id} ${v}`).join(" · ") || "rien de chiffré"}</small></span></summary>
    <button class="btn lien danger" data-action="supprimer-mesure" data-id="${m.id}">Supprimer ce test</button>
  </details>`;
}

function historique(ctx) {
  const { store } = ctx;
  const lignes = histoUnifie({ logs: store.logs, carnet: store.carnet, pratiques: store.pratiques, mesures: store.mesures, type: vue.filtre });
  return html`<div class="puces filtres-histo" role="group" aria-label="Filtrer l'historique">
      <button class="puce ${!vue.filtre ? "active" : ""}" aria-pressed="${!vue.filtre}" data-action="filtre-histo" data-t="">Tout</button>
      ${Object.entries(TYPES_HISTORIQUE).map(([t, nom]) => html`<button class="puce ${vue.filtre === t ? "active" : ""}" aria-pressed="${vue.filtre === t}" data-action="filtre-histo" data-t="${t}">${nom}</button>`)}
    </div>
    <section class="bloc">
    ${lignes.length ? lignes.map((x) => (x.type === "seance" ? ligneSeance(x.objet, ctx) : x.type === "club" ? ligneClub(x.objet) : x.type === "mesure" ? ligneMesure(x.objet, ctx) : lignePro(x.objet, ctx)))
      : html`<p class="vide-ligne">${vue.filtre ? "Rien de ce type pour l'instant." : "Rien d'enregistré pour l'instant. Ta première séance apparaîtra ici."}</p>`}
  </section>`;
}

export const suivi = {
  rendre(ctx) {
    return html`
      ${enTete("Progrès", "Ta progression")}
      <div class="segments biblio">
        <button class="${vue.onglet === "progres" ? "active" : ""}" aria-pressed="${vue.onglet === "progres"}" data-action="onglet-suivi" data-o="progres">Tableau de bord</button>
        <button class="${vue.onglet === "historique" ? "active" : ""}" aria-pressed="${vue.onglet === "historique"}" data-action="onglet-suivi" data-o="historique">Historique</button>
      </div>
      ${vue.onglet === "progres" ? progres(ctx) : historique(ctx)}`;
  },
  actions: {
    // Les mensurations sont repliées dans le Profil : on y va et on les ouvre.
    "ouvrir-mensurations"(el, e, ctx) {
      ctx.aller("profil");
      setTimeout(() => { const d = document.getElementById("replie-mensurations"); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } }, 60);
    },
    "onglet-suivi"(el, e, ctx) { vue.onglet = el.dataset.o; ctx.rafraichir(); },
    "filtre-histo"(el, e, ctx) { vue.filtre = el.dataset.t || null; ctx.rafraichir(); },
    "prop-appliquer"(el, e, ctx) {
      const p = propositions({ logs: ctx.store.logs, carnet: ctx.store.carnet, profil: ctx.store.profil }).find((x) => x.id === el.dataset.id);
      if (!p) return;
      ctx.store.majProfil({ ajustements: appliquer(ctx.store.profil.ajustements, p) });
      ctx.toast("Ajustement appliqué aux prochaines séances. Tu peux l'annuler ici.");
      ctx.rafraichir();
    },
    "prop-ignorer"(el, e, ctx) {
      ctx.store.majProfil({ propositions_ignorees: { ...ctx.store.profil.propositions_ignorees, [el.dataset.id]: dateISO() } });
      ctx.toast("D'accord, je te le reproposerai dans 2 semaines si ça ne change pas.");
      ctx.rafraichir();
    },
    "revision-ajouter"(el, e, ctx) {
      ctx.store.majProfil({ revisions: ajouterRevision(ctx.store.profil.revisions, el.dataset.t) });
      ctx.toast("Ajoutée en révision : le coach vocal l'annoncera pendant le shadow.");
      ctx.rafraichir();
    },
    "revision-retirer"(el, e, ctx) {
      ctx.store.majProfil({ revisions: (ctx.store.profil.revisions ?? []).filter((x) => x !== el.dataset.t) });
      ctx.rafraichir();
    },
    "ajust-annuler"(el, e, ctx) {
      ctx.store.majProfil({ ajustements: annuler(ctx.store.profil.ajustements, el.dataset.cle) });
      ctx.toast("Retour au programme prévu pour cet exercice.");
      ctx.rafraichir();
    },
    periode(el, e, ctx) { vue.periode = el.dataset.p; ctx.rafraichir(); },
    async "image-mois"(el, e, ctx) {
      el.disabled = true;
      try {
        const { store } = ctx, donnees = { logs: store.logs, carnet: store.carnet, pratiques: store.pratiques };
        const per = periodes("mois");
        const niv = niveauxMaitrise(store.maitrise);
        const contenu = contenuImageMois({
          a: bilan(donnees, per.courante), b: bilan(donnees, per.precedente), debut: per.courante.debut,
          semaine: store.profil.semaine, cycle: store.profil.cycle ?? 1,
          maitrisees: Object.values(niv).filter((n) => n === 3).length,
          points: pointsASurveiller(ctx, bilan(donnees, per.courante), "mois"),
          objectif: OBJECTIFS[store.profil.objectif]?.court ?? null,
          travaille: techniquesDuMois(ctx, per.courante),
        });
        const blob = await dessinerImageMois(contenu);
        if (!blob) return ctx.toast("Ton navigateur ne sait pas créer l'image.");
        await partagerImage(blob, nomFichierImage(per.courante.debut), ctx.toast);
      } finally { el.disabled = false; }
    },
    async "supprimer-mesure"(el, e, ctx) {
      const m = ctx.store.mesures[el.dataset.id];
      const combat = m?.type === "bilan-combat";
      const ok = await ctx.dialogue({ titre: combat ? "Supprimer ce bilan ?" : "Supprimer ce test ?", texte: combat ? "Ses réponses disparaîtront de Progrès." : "Ses résultats disparaîtront des courbes.", ok: "Supprimer", danger: true });
      if (!ok) return;
      if (m) ctx.store.enregistrerMesure({ ...m, supprime: true });
      ctx.rafraichir();
    },
    "bilan-conseil": (el, e, ctx) => bilanCombat.actions["bilan-conseil"](el, e, ctx),
    "histo-modifier"(el, e, ctx) { vue.edition = el.dataset.id; ctx.rafraichir(); },
    "histo-fin-edition"(el, e, ctx) { vue.edition = null; ctx.toast("Séance corrigée."); ctx.rafraichir(); },
    "histo-note"(el, e, ctx) {
      const l = ctx.store.logs[el.dataset.id], i = Number(el.dataset.i), n = el.value === "" ? null : Number(el.value);
      ctx.store.enregistrerLog({ ...l, blocs: l.blocs.map((b) => (b.index === i ? { ...b, note: n, fait: n != null || b.fait } : b)) });
    },
    "histo-duree"(el, e, ctx) { const l = ctx.store.logs[el.dataset.id], v = Number(el.value); ctx.store.enregistrerLog({ ...l, duree_reelle_min: el.value !== "" && v >= 1 && v <= 240 ? Math.round(v) : null }); },
    "histo-critere"(el, e, ctx) { const l = ctx.store.logs[el.dataset.id]; ctx.store.enregistrerLog({ ...l, critere_valide: el.checked }); },
    "histo-commentaire"(el, e, ctx) { const l = ctx.store.logs[el.dataset.id]; ctx.store.enregistrerLog({ ...l, commentaire: el.value }); },
    async supprimer(el, e, ctx) {
      const ok = await ctx.dialogue({ titre: "Supprimer cette séance ?", texte: "Elle disparaîtra de l'historique et des statistiques.", ok: "Supprimer", danger: true });
      if (!ok) return;
      ctx.store.supprimerLog(el.dataset.id);
      ctx.rafraichir();
    },
  },
};

function prosPratiques(ctx) {
  const faits = ctx.pros.exercices.map((e) => ({ e, ps: pratiquesDe(ctx.store.pratiques, e.id) })).filter((x) => x.ps.length);
  if (!faits.length) return "";
  return html`<section class="bloc"><h3>Exercices des pros</h3>
    <ul class="histo-blocs">${faits.map(({ e, ps }) => {
      const c = niveauConseille(ctx.store.pratiques, e);
      return html`<li><button class="lien-ligne" data-action="aller" data-route="pro-${e.id}">${e.nom}</button><span>${ps.length} fois · niveau ${c.niveau}/${e.niveaux.length}${c.sens === "monter" ? " ↑" : c.sens === "descendre" ? " ↓" : ""}</span></li>`;
    })}</ul></section>`;
}

const signe = (x, unite = "") => (x == null ? "" : x === 0 ? "=" : `${x > 0 ? "+" : ""}${x}${unite}`);

/** Noms des techniques des semaines du programme travaillées pendant la période. */
function techniquesDuMois(ctx, { debut, fin }) {
  const prog = ctx.prog();
  const semaines = [...new Set(seancesTerminees(ctx.store.logs).filter((l) => l.date >= debut && l.date <= fin && l.code !== "C").map((l) => l.semaine))].sort((x, y) => x - y);
  return semaines.flatMap((n) => prog.semaines[n - 1]?.techniques_ids ?? []).map((id) => ctx.technique(id)?.nom).filter(Boolean);
}

/** Points à surveiller : exercices trop durs deux fois de suite, tests en recul, douleurs. */
function pointsASurveiller(ctx, a, lib) {
  const { store } = ctx, prog = ctx.prog();
  const ex = statutExercices(store.logs, []);
  const recul = testsEnRecul(seriesTests(store.logs, store.mesures));
  const nomEx = (id) => prog.exercicesParId[id]?.nom ?? id;
  return [
    ...ex.dur.map((x) => `${nomEx(x.id)} : noté ${x.notes.join(" puis ")}/10, plus dur que prévu deux fois de suite.`),
    ...recul.map((r) => `${prog.testsParId[r.id]?.nom ?? r.id} : ${r.avant} → ${r.apres} ${prog.testsParId[r.id]?.unite ?? ""} au dernier test.`),
    ...(a.ressenti.douleurs ? [`Douleur signalée ${a.ressenti.douleurs} fois ce ${lib}.`] : []),
  ];
}

/** Bilan de la semaine ou du mois, comparé à la période précédente. Mesures et ressenti séparés. */
function blocBilan(ctx) {
  const { store } = ctx, prog = ctx.prog();
  const donnees = { logs: store.logs, carnet: store.carnet, pratiques: store.pratiques };
  let per = periodes(vue.periode);
  let a = bilan(donnees, per.courante), b = bilan(donnees, per.precedente);
  // Début de semaine encore vide : on montre la semaine passée plutôt qu'un « 0 » décourageant.
  const vide = (x) => !x.mesures.seances && !x.mesures.club;
  const semainePassee = vue.periode === "semaine" && vide(a) && !vide(b);
  if (semainePassee) {
    const il7 = new Date(); il7.setDate(il7.getDate() - 7);
    per = periodes("semaine", il7);
    a = bilan(donnees, per.courante); b = bilan(donnees, per.precedente);
  }
  const ex = statutExercices(store.logs, []);
  const niv = niveauxMaitrise(store.maitrise);
  const semaine = prog.semaines[store.profil.semaine - 1];
  const aTravailler = [...(semaine?.techniques_ids ?? []), ...(semaine?.combinaisons_ids ?? [])].filter((id) => (niv[id] ?? 0) < 3);
  const nomEx = (id) => prog.exercicesParId[id]?.nom ?? id;
  const lib = vue.periode === "mois" ? "mois" : "semaine";
  const ligne = (nom, x, y, unite = "") => html`<li><span>${nom}</span><b>${x ?? "–"}${x != null ? unite : ""}</b><small class="discret">${x != null && y != null ? `${signe(evolution(x, y), unite)} vs ${lib} d'avant` : y != null ? `${y}${unite} ${lib} d'avant` : ""}</small></li>`;
  const points = pointsASurveiller(ctx, a, lib);
  return html`<section class="bloc bilan">
    <div class="titre-bloc"><h3>Bilan</h3>
      <div class="segments petit-seg" role="group" aria-label="Période du bilan">
        <button class="${vue.periode === "semaine" ? "active" : ""}" aria-pressed="${vue.periode === "semaine"}" data-action="periode" data-p="semaine">Semaine</button>
        <button class="${vue.periode === "mois" ? "active" : ""}" aria-pressed="${vue.periode === "mois"}" data-action="periode" data-p="mois">Mois</button>
      </div></div>
    <p class="discret petit">${semainePassee ? "Semaine dernière (rien de noté cette semaine pour l'instant) : du" : "Du"} ${dateCourte(per.courante.debut)} au ${dateCourte(per.courante.fin).replace(/\.$/, "")}.</p>
    <p class="sous-titre mesures">Mesuré</p>
    <ul class="comparaison">
      ${ligne("Séances", a.mesures.seances, b.mesures.seances)}
      ${ligne("Cours de club", a.mesures.club, b.mesures.club)}
      ${a.mesures.minutes_reelles != null || b.mesures.minutes_reelles != null ? ligne(`Temps réel${a.mesures.minutes_saisies < a.mesures.seances ? ` (${a.mesures.minutes_saisies} séance${a.mesures.minutes_saisies > 1 ? "s" : ""} chronométrée${a.mesures.minutes_saisies > 1 ? "s" : ""})` : ""}`, a.mesures.minutes_reelles, b.mesures.minutes_reelles, " min") : ""}
      ${a.mesures.rounds != null || b.mesures.rounds != null ? ligne("Rounds", a.mesures.rounds, b.mesures.rounds) : ""}
    </ul>
    <p class="sous-titre ressenti">Ressenti</p>
    <ul class="comparaison">
      ${ligne("Difficulté moyenne", a.ressenti.difficulte, b.ressenti.difficulte, "/10")}
      ${ligne("Fatigue avant séance", a.ressenti.fatigue, b.ressenti.fatigue, "/10")}
      ${a.ressenti.club != null || b.ressenti.club != null ? ligne("Intensité du club", a.ressenti.club, b.ressenti.club, "/10") : ""}
    </ul>
    ${points.length ? html`<p class="sous-titre">Points à surveiller</p><ul class="points">${points.map((x) => html`<li>${x}</li>`)}</ul>` : ""}
    ${ex.facile.length ? html`<p class="sous-titre">Trop facile</p><ul class="points ok">${ex.facile.map((x) => html`<li>${nomEx(x.id)} : noté ${x.notes.join(" puis ")}/10, nettement sous la cible.</li>`)}</ul>` : ""}
    ${aTravailler.length ? html`<p class="sous-titre">Techniques de la semaine ${store.profil.semaine} pas encore maîtrisées</p>
      <div class="puces">${aTravailler.slice(0, 3).map((id) => html`<button class="puce lienne" data-action="aller" data-route="tech-${id}">${ctx.technique(id)?.nom ?? id}${niv[id] ? ` · ${NIVEAUX_MAITRISE[niv[id]].toLowerCase()}` : ""}</button>`)}
        ${aTravailler.length > 3 ? html`<button class="puce lienne" data-action="aller" data-route="techniques">+ ${aTravailler.length - 3} autre${aTravailler.length - 3 > 1 ? "s" : ""}</button>` : ""}</div>` : ""}
    ${vue.periode === "mois" ? html`<button class="btn secondaire large image-mois" data-action="image-mois">Créer l'image du mois</button>
      <p class="discret petit">Une image à envoyer à ton entraîneur ou à garder dans tes photos.</p>` : ""}
  </section>`;
}

/** Maîtrise technique (auto-évaluation) : un ressenti, compté par cran. */
function blocMaitrise(ctx) {
  const niv = niveauxMaitrise(ctx.store.maitrise);
  const ids = Object.keys(niv);
  if (!ids.length) return "";
  const parNiv = [3, 2, 1].map((n) => ({ n, ids: ids.filter((id) => niv[id] === n) })).filter((x) => x.ids.length);
  return html`<section class="bloc"><h3>Maîtrise technique</h3><p class="discret petit">Ton avis, fiche par fiche.</p>
    ${parNiv.map((x) => html`<p class="sous-titre">${NIVEAUX_MAITRISE[x.n]} (${x.ids.length})</p>
      <div class="puces">${x.ids.map((id) => html`<button class="puce lienne" data-action="aller" data-route="tech-${id}">${ctx.technique(id)?.nom ?? id}</button>`)}</div>`)}
  </section>`;
}

/** Écran du test du mois (facultatif) : tests chiffrés du programme, adaptés au matériel. */
const brouillon = { resultats: {} };
export const testMois = {
  rendre(ctx) {
    const prog = ctx.prog();
    const tests = testsDuMois(ctx.brut.tests, ctx.store.profil.materiel);
    return html`
      <header class="entete"><div><button class="lien retour" data-action="aller" data-route="suivi">‹ Progrès</button><p class="surtitre">Facultatif · environ 15 min</p><h1>Test du mois</h1></div></header>
      <section class="bloc"><p>Après un échauffement de 5 à 10 minutes, fais chaque test une fois, avec 3 minutes de repos entre deux. Laisse vide ce que tu ne fais pas.</p></section>
      <section class="bloc tests">${tests.map((t) => html`<label class="champ"><span>${t.nom} <small class="discret">${t.consigne}</small></span><span class="avec-unite"><input type="number" inputmode="numeric" min="0" data-action="test-valeur" data-t="${t.id}" value="${brouillon.resultats[t.id] ?? ""}"><small>${t.unite}</small></span></label>`)}</section>
      <section class="bloc"><button class="btn principal large" data-action="test-enregistrer">Enregistrer le test</button>
        <p class="discret petit">${prog.avertissement ?? ""}</p></section>`;
  },
  actions: {
    "test-valeur"(el) { brouillon.resultats[el.dataset.t] = el.value === "" ? null : Number(el.value); },
    "test-enregistrer"(el, e, ctx) {
      const r = Object.fromEntries(Object.entries(brouillon.resultats).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v >= 0));
      if (!Object.keys(r).length) return ctx.toast("Entre au moins un résultat.");
      ctx.store.enregistrerMesure(nouveauTest({ date: dateISO(), resultats: r }));
      brouillon.resultats = {};
      ctx.toast("Test enregistré.");
      ctx.aller("suivi");
    },
  },
};

/** Nom lisible d'une clé de bloc (« shadow:shadow » → « Shadow · Shadow boxing »). */
function nomCle(cle, ctx) {
  if (cle === "circuit") return "Circuit de renforcement";
  const [type, ex] = cle.split(":");
  return `${TYPES_BLOC[type] ?? type} · ${ctx.prog().exercicesParId[ex]?.nom ?? ex}`;
}

/** Exemple concret du changement, pris dans la semaine en cours (sinon la première semaine où le bloc existe). */
function exemple(cle, delta, ctx) {
  const brut = ctx.prog().semaines;
  const ordre = [...brut.filter((s) => s.numero === ctx.store.profil.semaine), ...brut];
  for (const s of ordre) for (const se of s.seances) for (const b of se.blocs) {
    if (cleBloc(b) !== cle) continue;
    const base = { ...b, format: b.format_programme ?? b.format, rounds: b.rounds && b.ajuste ? b.rounds - b.ajuste : b.rounds };
    const apres = ajusterBloc(base, delta);
    return { semaine: s.numero, code: se.code, avant: base.format, apres: apres.format };
  }
  return null;
}

/** Coach de progression : propositions (à appliquer d'un geste) et ajustements en cours (annulables). */
function blocCoach(ctx) {
  const { store } = ctx;
  const props = propositions({ logs: store.logs, carnet: store.carnet, profil: store.profil });
  const ajust = Object.entries(store.profil.ajustements ?? {});
  const rec = etatRecuperation({ logs: store.logs, carnet: store.carnet });
  const revisions = store.profil.revisions ?? [];
  const revoir = aRevoir({ semaines: ctx.brut.semaines, semaine: store.profil.semaine, niveaux: niveauxMaitrise(store.maitrise), revisions });
  const blocRevision = revoir.length || revisions.length ? html`<p class="sous-titre">Techniques à revoir</p>
    <p class="discret petit">Des semaines passées, notées « À découvrir » ou « En cours » dans leur fiche. En révision, le coach vocal les annonce pendant ton shadow (${REVISIONS_MAX} au plus).</p>
    ${revisions.length ? html`<ul class="ajustements">${revisions.map((id) => html`<li><span><b>${ctx.technique(id)?.nom ?? id}</b><small class="discret">en révision</small></span><button class="btn lien" data-action="revision-retirer" data-t="${id}">Retirer</button></li>`)}</ul>` : ""}
    ${revoir.length ? html`<div class="puces">${revoir.map((id) => html`<button class="puce" data-action="revision-ajouter" data-t="${id}">+ ${ctx.technique(id)?.nom ?? id}</button>`)}</div>` : ""}` : "";
  // Rien à proposer : la carte reste cachée (le principe est expliqué dans la séance, au moment de noter).
  if (!props.length && !ajust.length && !blocRevision) return "";
  return html`<section class="bloc coach-prog"><h3>Coach de progression</h3>
    ${props.map((p) => {
      const ex = p.sens !== "tenir" ? exemple(p.cle, p.delta, ctx) : null;
      return html`<article class="proposition ${p.sens}">
        <p class="type">${p.sens === "monter" ? "Un cran de plus" : p.sens === "baisser" ? "Un cran de moins" : "On garde pour l'instant"}</p>
        <b>${nomCle(p.cle, ctx)}</b>
        <p class="discret petit">${p.raison}</p>
        ${p.bloque ? html`<p class="petit">${p.bloque}</p>` : ""}
        ${ex ? html`<p class="petit">Par exemple, semaine ${ex.semaine} séance ${ex.code} : ${ex.avant} → <b>${ex.apres}</b></p>` : ""}
        ${p.sens !== "tenir" ? html`<div class="rangee"><button class="btn principal" data-action="prop-appliquer" data-id="${p.id}">Appliquer</button><button class="btn secondaire" data-action="prop-ignorer" data-id="${p.id}">Pas maintenant</button></div>`
          : html`<button class="btn lien" data-action="prop-ignorer" data-id="${p.id}">Compris</button>`}
      </article>`;
    })}
    ${ajust.length ? html`<p class="sous-titre">Ajustements en cours</p>
      <ul class="ajustements">${ajust.map(([cle, a]) => html`<li><span><b>${nomCle(cle, ctx)}</b><small class="discret">${a.delta > 0 ? "+" : "−"}${Math.abs(a.delta)} ${Math.abs(a.delta) > 1 ? "crans" : "cran"} depuis le ${dateCourte(a.le)}</small></span>
        <button class="btn lien" data-action="ajust-annuler" data-cle="${cle}">Revenir au programme</button></li>`)}</ul>` : ""}
    ${blocRevision}
    ${rec.fatigue_haute || rec.douleur ? html`<p class="discret petit">Récupération d'abord : aucune hausse n'est proposée tant que la fatigue reste haute ou qu'une douleur est signalée.</p>` : ""}
  </section>`;
}
