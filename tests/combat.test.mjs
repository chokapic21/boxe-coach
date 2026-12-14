// Préparation à un combat : phases selon la date, format des rounds, affûtage, veille.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { programmePourProfil } from "../src/domain/programme.js";
import { enrichirPhysique } from "../src/domain/physique.js";
import { programmeAjuste } from "../src/domain/progression.js";
import { chronoPourBloc } from "../src/domain/chrono.js";
import { etatVide, reparer, nouvelleSeance } from "../src/domain/etat.js";
import { notesParBloc } from "../src/domain/progression.js";
import { lireCombat, joursAvant, phaseCombat, programmeCombat, seancePourCombat, reduireVolume, messageCombat, FORMATS_COMBAT, SOURCES_COMBAT } from "../src/domain/combat.js";
import { ajouterJours, dateISO } from "../src/domain/jours.js";

const brut = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url)));
const profil = { ...etatVide().profil, jours_club: ["mardi", "jeudi"], materiel: ["bandes", "gants", "corde", "telephone"] };
const prog = enrichirPhysique(programmePourProfil(brut, profil));
const AUJ = new Date(2026, 11, 14); // lundi 14 déc. 2026
const dans = (n) => dateISO(ajouterJours(AUJ, n));
const combat = (n, format = "3x2") => ({ date: dans(n), format });
const seance = (p, sem, code) => p.semaines[sem - 1].seances.find((s) => s.code === code);
const total = (se) => se.blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0);

test("combat : lecture prudente de la date et du format", () => {
  assert.equal(lireCombat(null), null);
  assert.equal(lireCombat({ date: "2026-02-30" }), null);
  assert.equal(lireCombat({ date: "demain" }), null);
  assert.deepEqual(lireCombat({ date: "2027-03-06" }), { date: "2027-03-06", format: "3x2" });
  assert.deepEqual(lireCombat({ date: "2027-03-06", format: "3x3" }), { date: "2027-03-06", format: "3x3" });
  assert.equal(lireCombat({ date: "2027-03-06", format: "12x3" }).format, "3x2");
  assert.equal(etatVide().profil.combat, null);
  assert.equal(reparer({ profil: { combat: { date: "x" } } }).profil.combat, null);
  assert.deepEqual(reparer({ profil: { combat: { date: "2027-03-06", format: "3x3" } } }).profil.combat, { date: "2027-03-06", format: "3x3" });
});

test("combat : format FFBoxe (Règle 9) et sources", () => {
  assert.deepEqual([FORMATS_COMBAT["3x2"].rounds, FORMATS_COMBAT["3x2"].round_s, FORMATS_COMBAT["3x2"].repos_s], [3, 120, 60]);
  assert.equal(FORMATS_COMBAT["3x3"].round_s, 180);
  assert.ok(SOURCES_COMBAT.some((s) => s.url.startsWith("https://www.ffboxe.com/")));
  assert.ok(SOURCES_COMBAT.some((s) => s.url.startsWith("https://boxingscience.co.uk/")));
});

test("combat : phases selon les jours restants", () => {
  assert.equal(joursAvant(dans(10), AUJ), 10);
  const ph = (n) => phaseCombat(combat(n), AUJ)?.id ?? null;
  assert.equal(ph(90), "avant");
  assert.equal(ph(56), "construction");
  assert.equal(ph(29), "construction");
  assert.equal(ph(28), "specifique");
  assert.equal(ph(15), "specifique");
  assert.equal(ph(14), "affutage");
  assert.equal(ph(8), "affutage");
  assert.equal(ph(7), "affutage2");
  assert.equal(ph(2), "affutage2");
  assert.equal(ph(1), "veille");
  assert.equal(ph(0), "jour");
  assert.equal(ph(-1), "apres");
  assert.equal(ph(-7), "apres");
  assert.equal(ph(-8), null);
  assert.equal(phaseCombat(null, AUJ), null);
  assert.equal(phaseCombat(combat(90), AUJ).debutCamp, dans(34));
});

test("combat : sans combat ou hors camp, le programme est identique", () => {
  assert.equal(programmeCombat(prog, null, 3, AUJ), prog);
  assert.equal(programmeCombat(prog, combat(90), 3, AUJ), prog);
  assert.equal(programmeCombat(prog, combat(0), 3, AUJ), prog);
  assert.equal(programmeCombat(prog, combat(-8), 3, AUJ), prog);
});

test("combat : seule la semaine en cours change", () => {
  const p = programmeCombat(prog, combat(20), 6, AUJ);
  assert.equal(p.semaines[4], prog.semaines[4]);
  assert.notEqual(p.semaines[5], prog.semaines[5]);
});

test("combat, construction : rounds de shadow au format du combat, même nombre de rounds", () => {
  const p = programmeCombat(prog, combat(40, "3x3"), 6, AUJ);
  const a = seance(p, 6, "A"), a0 = seance(prog, 6, "A");
  const sh = a.blocs.find((b) => b.type === "technique"), sh0 = a0.blocs.find((b) => b.type === "technique");
  assert.equal(sh.rounds, sh0.rounds);
  assert.equal(sh.duree_round_s, 180);
  assert.equal(sh.format, "3 rounds de 3 min, repos 1 min");
  assert.deepEqual(chronoPourBloc(sh), { ...chronoPourBloc(sh), rounds: 3, round_s: 180, repos_s: 60 });
  // Shadow de la séance B (format seulement en texte) : converti aussi, le chrono suit.
  const b = seance(p, 6, "B").blocs.find((x) => x.type === "shadow");
  assert.equal(chronoPourBloc(b).round_s, 180);
  // Pas de simulation en construction, pas de changement de difficulté.
  assert.ok(!seance(p, 6, "B").blocs.some((x) => x.simulation));
  assert.equal(sh.difficulte_cible, sh0.difficulte_cible);
  // Le corde, le circuit, le footing ne changent pas.
  assert.deepEqual(seance(p, 6, "B").blocs.find((x) => x.type === "circuit"), seance(prog, 6, "B").blocs.find((x) => x.type === "circuit"));
  assert.deepEqual(seance(p, 6, "C").blocs, seance(prog, 6, "C").blocs);
});

test("combat, spécifique : un cran plus intense (8 max) et simulation dans la séance B", () => {
  const p = programmeCombat(prog, combat(20), 6, AUJ);
  const b = seance(p, 6, "B");
  const sim = b.blocs.find((x) => x.simulation);
  assert.ok(sim);
  assert.equal(b.blocs.at(-1).type, "retour_calme");
  assert.equal(b.blocs.at(-2), sim);
  assert.deepEqual([sim.rounds, sim.duree_round_s, sim.repos_s, sim.difficulte_cible], [3, 120, 60, 8]);
  assert.deepEqual(chronoPourBloc(sim).rounds, 3);
  assert.ok(!seance(p, 6, "A").blocs.some((x) => x.simulation));
  const a = seance(p, 6, "A"), a0 = seance(prog, 6, "A");
  a.blocs.forEach((x, i) => {
    if (x.intensifie) assert.equal(x.difficulte_cible, Math.min(8, a0.blocs[i].difficulte_cible + 1));
    assert.ok(x.difficulte_cible <= 8 || x.difficulte_cible === a0.blocs[i].difficulte_cible);
  });
  assert.ok(a.blocs.some((x) => x.intensifie));
  // Physique (gainage) : pas plus intense.
  assert.equal(a.blocs.find((x) => x.type === "physique").difficulte_cible, a0.blocs.find((x) => x.type === "physique").difficulte_cible);
  assert.equal(b.duree_estimee_min, Math.round(total(b)));
});

test("combat, affûtage : 40 % puis 60 % de volume en moins, intensité gardée, pas de tests", () => {
  for (const [jours, mini, maxi] of [[10, 0.35, 0.75], [4, 0.2, 0.6]]) {
    for (const sem of [6, 8]) for (const code of ["A", "B", "C"]) {
      const se = seance(programmeCombat(prog, combat(jours), sem, AUJ), sem, code), se0 = seance(prog, sem, code);
      assert.ok(!se.blocs.some((b) => b.type === "test"), `tests retirés S${sem}${code}`);
      // Volume des blocs de travail (hors échauffement, retour au calme, simulation ajoutée) nettement plus bas.
      const travail = (s) => s.blocs.filter((b) => !["echauffement", "retour_calme", "test"].includes(b.type) && !b.simulation).reduce((t, b) => t + b.duree_min, 0);
      const ratio = travail(se) / travail(se0);
      assert.ok(ratio <= maxi && ratio >= mini * 0.5, `S${sem}${code} J-${jours} : ratio ${ratio.toFixed(2)}`);
      for (const b of se.blocs) {
        if (b.simulation) continue;
        const b0 = se0.blocs.find((x) => x.type === b.type && x.exercice_id === b.exercice_id);
        if (b0) assert.ok(b.difficulte_cible >= b0.difficulte_cible, "intensité gardée");
        if (b.rounds) assert.ok(b.rounds >= 1);
      }
    }
  }
});

test("combat, affûtage : réduction d'un bloc", () => {
  assert.equal(reduireVolume({ type: "cardio", exercice_id: "corde", format: "3 × 3 min, repos 1 min", duree_min: 11, difficulte_cible: 7 }, 0.4).format, "2 × 3 min, repos 1 min");
  const c = reduireVolume({ type: "circuit", format: "3 tours, 30 s entre exercices", tours: 3, duree_min: 21 }, 0.6);
  assert.equal(c.tours, 1);
  assert.equal(c.format, "1 tour, 30 s entre exercices");
  assert.equal(reduireVolume({ type: "cardio", exercice_id: "footing-boxeur", format: "20 min", duree_min: 20 }, 0.6).format, "8 min");
  assert.equal(reduireVolume({ type: "cardio", exercice_id: "footing-boxeur", format: "10 min", duree_min: 10 }, 0.6).format, "5 min");
  const r = reduireVolume({ type: "technique", exercice_id: "shadow", format: "3 rounds de 2 min, repos 1 min", rounds: 3, duree_round_s: 120, repos_s: 60, duree_min: 8, difficulte_cible: 5 }, 0.6);
  assert.deepEqual([r.rounds, r.format, r.duree_min, r.difficulte_cible], [1, "1 round de 2 min", 2, 5]);
  const ech = { type: "echauffement", exercice_id: "corde", format: "3 × 2 min, repos 30 s", duree_min: 7 };
  assert.equal(reduireVolume(ech, 0.6), ech);
  // Un ajustement du coach de progression reste affiché tel quel, l'affûtage s'ajoute.
  const aj = reduireVolume({ type: "physique", exercice_id: "gainage", format: "4 × 30 s, repos 30 s", duree_min: 3.5, ajuste: 1, format_programme: "3 × 30 s, repos 30 s" }, 0.4);
  assert.equal(aj.ajuste, 1);
  assert.equal(aj.format, "2 × 30 s, repos 30 s");
});

test("combat : la veille, une activation légère à la place de chaque séance", () => {
  const p = programmeCombat(prog, combat(1), 6, AUJ);
  for (const code of ["A", "B", "C"]) {
    const se = seance(p, 6, code);
    assert.equal(se.id, seance(prog, 6, code).id);
    assert.equal(se.titre, "Activation de la veille");
    assert.ok(se.duree_estimee_min <= 15);
    assert.ok(se.blocs.every((b) => b.difficulte_cible <= 3));
    assert.equal(Math.round(total(se)), se.duree_estimee_min);
  }
});

test("combat : les ajustements et la progression restent cohérents", () => {
  const ajuste = programmeAjuste(prog, { "technique:shadow": { delta: 1 } });
  const p = programmeCombat(ajuste, combat(40), 6, AUJ);
  const sh = seance(p, 6, "A").blocs.find((b) => b.type === "technique");
  assert.equal(sh.rounds, 4);
  assert.equal(sh.ajuste, 1);
  // La simulation et l'activation ne comptent pas pour le coach de progression.
  const b = seance(programmeCombat(prog, combat(20), 6, AUJ), 6, "B");
  const l = nouvelleSeance({ seance: b, semaine: 6, date: "2026-12-14" });
  assert.equal(l.combat, "specifique");
  l.termine = true;
  l.blocs.forEach((x) => { x.note = 9; });
  const notes = notesParBloc({ [l.id]: l });
  assert.equal(notes["shadow:shadow"].length, 1);
});

test("combat : messages de l'accueil", () => {
  assert.equal(messageCombat(null), null);
  assert.match(messageCombat(phaseCombat(combat(40), AUJ)).titre, /J-40 · construction/);
  assert.match(messageCombat(phaseCombat(combat(90), AUJ)).texte, /8 semaines avant/);
  assert.match(messageCombat(phaseCombat(combat(1), AUJ), { clubAujourdhui: true }).texte, /sparring/);
  assert.match(messageCombat(phaseCombat(combat(-2), AUJ)).texte, /règle 10/);
  assert.match(messageCombat(phaseCombat(combat(-2), AUJ)).titre, /J\+2/);
  for (const n of [90, 40, 20, 10, 4, 1, 0, -2]) assert.ok(messageCombat(phaseCombat(combat(n), AUJ)).texte.length > 10);
});

test("combat : semaine de reprise (J+1 à J+7), volume réduit, pas de simulation ni de format du combat", () => {
  const p = programmeCombat(prog, combat(-2), 6, AUJ);
  for (const code of ["A", "B"]) {
    const se = seance(p, 6, code), se0 = seance(prog, 6, code);
    assert.equal(se.combat, "apres");
    assert.ok(!se.blocs.some((b) => b.simulation || b.format_combat || b.type === "test"));
    assert.ok(total(se) < total(se0));
  }
});
