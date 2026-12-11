import { test } from "node:test";
import assert from "node:assert/strict";
import { ajusterBloc, appliquerAjustements, propositions, appliquer, annuler, etatRecuperation, programmeAjuste, cleBloc, estAjustable } from "../src/domain/progression.js";
import { programmePourProfil } from "../src/domain/programme.js";
import { chronoPourBloc } from "../src/domain/chrono.js";
import { reparer } from "../src/domain/etat.js";
import brut from "../src/data/programme.json" with { type: "json" };

const auj = new Date(2026, 11, 11);
let n = 0;
const seance = (date, blocs, extra = {}) => ({ id: `l${++n}`, date, cree: n, termine: true, blocs, ...extra });
const bloc = (type, exercice_id, cible, note) => ({ type, exercice_id, cible, note });
const parId = (...xs) => Object.fromEntries(xs.map((x) => [x.id, x]));

test("ajuster un bloc : rounds, séries, tours, jamais sous 1, chrono suit", () => {
  const b = { type: "technique", exercice_id: "shadow", format: "3 rounds de 2 min, repos 1 min", rounds: 3, duree_round_s: 120, repos_s: 60, duree_min: 8 };
  const p = ajusterBloc(b, 1);
  assert.equal(p.format, "4 rounds de 2 min, repos 1 min");
  assert.equal(p.rounds, 4);
  assert.equal(p.ajuste, 1);
  assert.equal(chronoPourBloc(p).rounds, 4);
  assert.equal(ajusterBloc({ type: "physique", exercice_id: "gainage", format: "3 × 30 s, repos 30 s", duree_min: 2.5 }, -1).format, "2 × 30 s, repos 30 s");
  assert.equal(chronoPourBloc(ajusterBloc({ type: "cardio", exercice_id: "corde", format: "4 × 1 min, repos 1 min" }, 1)).rounds, 5);
  assert.equal(ajusterBloc({ type: "circuit", format: "2 tours, 30 s entre exercices", tours: 2 }, 1).tours, 3);
  assert.equal(ajusterBloc({ type: "shadow", format: "1 round de 2 min, repos 1 min" }, -1).format, "1 round de 2 min, repos 1 min");
  assert.equal(ajusterBloc({ type: "shadow", format: "2 rounds de 2 min, repos 1 min" }, -1).format, "1 round de 2 min, repos 1 min");
  assert.equal(estAjustable({ type: "cardio", format: "20 min" }), false);
  assert.equal(estAjustable({ type: "echauffement", format: "3 × 2 min" }), false);
});

test("sans ajustement, le programme est strictement identique (aucune régression)", () => {
  const prog = programmePourProfil(brut, { jours_club: [], jours_disponibles: [], materiel: ["corde"] });
  assert.equal(programmeAjuste(prog, {}), prog);
  const s = prog.semaines[0].seances[0];
  assert.equal(appliquerAjustements(s, { "inconnu:x": { delta: 1 } }), s);
});

test("programme ajusté : seul le bloc visé change, dans toutes les semaines", () => {
  const prog = programmePourProfil(brut, { jours_club: [], jours_disponibles: [], materiel: ["corde"] });
  const aj = programmeAjuste(prog, { "physique:gainage": { delta: 1 } });
  const avant = prog.semaines[0].seances[0].blocs, apres = aj.semaines[0].seances[0].blocs;
  const i = avant.findIndex((b) => cleBloc(b) === "physique:gainage");
  assert.equal(apres[i].format, "4 × 30 s, repos 30 s");
  assert.deepEqual(apres.filter((_, k) => k !== i), avant.filter((_, k) => k !== i));
  assert.ok(aj.semaines[0].seances[0].duree_estimee_min >= prog.semaines[0].seances[0].duree_estimee_min);
});

test("trop dur deux fois → un cran de moins ; une seule fois → rien", () => {
  const l1 = seance("2026-12-01", [bloc("physique", "gainage", 6, 9)]);
  assert.equal(propositions({ logs: parId(l1), aujourdhui: auj }).length, 0);
  const l2 = seance("2026-12-04", [bloc("physique", "gainage", 6, 8)]);
  const [p] = propositions({ logs: parId(l1, l2), aujourdhui: auj });
  assert.deepEqual([p.cle, p.sens, p.delta], ["physique:gainage", "baisser", -1]);
  assert.match(p.raison, /9\/10 \(cible 6\) puis 8\/10/);
});

test("trop facile : seulement avec l'objectif technique validé, et pas si fatigue, douleur ou club chargé", () => {
  const f = (extra = {}, ex = ["technique", "shadow"]) => parId(seance("2026-12-01", [bloc(...ex, 5, 2)], extra), seance("2026-12-04", [bloc(...ex, 5, 3)], extra));
  assert.equal(propositions({ logs: f(), aujourdhui: auj })[0].sens, "tenir");
  const ok = propositions({ logs: f({ critere_valide: true }), aujourdhui: auj })[0];
  assert.deepEqual([ok.sens, ok.delta], ["monter", 1]);
  assert.match(propositions({ logs: f({ critere_valide: true, fatigue_avant: 8 }), aujourdhui: auj })[0].bloque, /Fatigue/);
  assert.match(propositions({ logs: f({ critere_valide: true, douleur: true }), aujourdhui: auj })[0].bloque, /douleur/);
  const carnet = { a: { id: "a", date: "2026-12-09", intensite: 9 }, b: { id: "b", date: "2026-12-10", intensite: 8 } };
  assert.match(propositions({ logs: f({ critere_valide: true }, ["cardio", "corde"]), carnet, aujourdhui: auj })[0].bloque, /club/);
  assert.equal(propositions({ logs: f({ critere_valide: true }), carnet, aujourdhui: auj })[0].sens, "monter", "le club chargé ne bloque que le physique");
});

test("après un ajustement, on attend deux nouvelles notes ; jamais au-delà de ±2", () => {
  const logs = parId(seance("2026-12-01", [bloc("physique", "gainage", 6, 9)]), seance("2026-12-04", [bloc("physique", "gainage", 6, 9)]));
  const p = propositions({ logs, aujourdhui: auj })[0];
  const aj = appliquer({}, p, "2026-12-05");
  assert.deepEqual(aj["physique:gainage"].delta, -1);
  assert.equal(propositions({ logs, profil: { ajustements: aj }, aujourdhui: auj }).length, 0);
  const logs2 = { ...logs, ...parId(seance("2026-12-06", [bloc("physique", "gainage", 6, 9)]), seance("2026-12-08", [bloc("physique", "gainage", 6, 9)])) };
  assert.equal(propositions({ logs: logs2, profil: { ajustements: aj }, aujourdhui: auj })[0].delta, -2);
  assert.equal(propositions({ logs: logs2, profil: { ajustements: { "physique:gainage": { delta: -2, le: "2026-12-05" } } }, aujourdhui: auj }).length, 0);
  assert.deepEqual(annuler(aj, "physique:gainage"), {});
});

test("« Pas maintenant » masque la proposition 14 jours", () => {
  const logs = parId(seance("2026-12-01", [bloc("physique", "gainage", 6, 9)]), seance("2026-12-04", [bloc("physique", "gainage", 6, 9)]));
  const p = propositions({ logs, aujourdhui: auj })[0];
  assert.equal(propositions({ logs, profil: { propositions_ignorees: { [p.id]: "2026-12-10" } }, aujourdhui: auj }).length, 0);
  assert.equal(propositions({ logs, profil: { propositions_ignorees: { [p.id]: "2026-11-20" } }, aujourdhui: auj }).length, 1);
});

test("récupération et réparation du profil", () => {
  const r = etatRecuperation({ logs: parId(seance("2026-12-01", [], { fatigue_avant: 8 }), seance("2026-12-02", [], { fatigue_avant: 7 })), aujourdhui: auj });
  assert.equal(r.fatigue_haute, true);
  const e = reparer({ profil: { ajustements: { a: { delta: 5 }, b: { delta: 1, le: "2026-12-01" }, c: "x" }, propositions_ignorees: [] } });
  assert.deepEqual(Object.keys(e.profil.ajustements), ["b"]);
  assert.deepEqual(e.profil.propositions_ignorees, {});
});

import { aRevoir, ajouterRevision } from "../src/domain/progression.js";
test("techniques à revoir : semaines passées, notées 1 ou 2, pas déjà en révision ; 3 au plus", () => {
  const sem = [{ numero: 1, techniques_ids: ["garde", "jab"], combinaisons_ids: ["c11"] }, { numero: 2, techniques_ids: ["direct"], combinaisons_ids: [] }];
  assert.deepEqual(aRevoir({ semaines: sem, semaine: 2, niveaux: { jab: 2, garde: 3, c11: 1, direct: 1 } }), ["jab", "c11"]);
  assert.deepEqual(aRevoir({ semaines: sem, semaine: 2, niveaux: { jab: 2 }, revisions: ["jab"] }), []);
  assert.deepEqual(ajouterRevision(["a", "b", "c"], "d"), ["b", "c", "d"]);
  assert.deepEqual(ajouterRevision(["a"], "a"), ["a"]);
});
