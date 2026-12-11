import { test } from "node:test";
import assert from "node:assert/strict";
import { serieRessenti, serieClub, seriesTests, geometrieCourbe, historique } from "../src/domain/analyse.js";

let n = 0;
const log = (date, notes, extra = {}) => ({ id: `l${++n}`, code: "A", semaine: 1, date, cree: n, maj: n, termine: true,
  blocs: notes.map(([cible, note], i) => ({ index: i, type: "x", cible, note, resultats: {} })), ...extra });
const parId = (...xs) => Object.fromEntries(xs.map((x) => [x.id, x]));

test("ressenti : moyenne des notes et de la cible sur les mêmes blocs, retour au calme ignoré", () => {
  const l = log("2026-12-01", [[4, 6], [6, null], [5, 8]], { fatigue_avant: 3 });
  l.blocs.push({ type: "retour_calme", cible: 1, note: 1 });
  assert.deepEqual(serieRessenti(parId(l)), [{ date: "2026-12-01", code: "A", semaine: 1, note: 7, cible: 4.5, fatigue: 3 }]);
});

test("ressenti : séance sans note → pas de point inventé ; séances non terminées ou supprimées exclues", () => {
  const r = serieRessenti(parId(log("2026-12-02", [[4, null]]), log("2026-12-03", [[4, 5]], { termine: false }), log("2026-12-04", [[4, 5]], { supprime: true })));
  assert.equal(r.length, 1);
  assert.equal(r[0].note, null);
  assert.equal(r[0].fatigue, null);
});

test("club : cours « pas de club » et supprimés exclus, dans l'ordre", () => {
  const c = { a: { id: "a", date: "2026-12-05", intensite: 7, cree: 2 }, b: { id: "b", date: "2026-12-02", intensite: 9, cree: 1 },
    x: { id: "x", date: "2026-12-03", absent: true, supprime: true }, y: { id: "y", date: "2026-12-04", supprime: true, intensite: 3 } };
  assert.deepEqual(serieClub(c).map((e) => e.intensite), [9, 7]);
});

test("tests physiques : seuls les nombres sont des mesures", () => {
  const l1 = log("2026-12-01", []), l2 = log("2026-12-20", []);
  l1.blocs = [{ resultats: { "test-pompes": 12, "test-shadow": true, "test-gainage": null } }];
  l2.semaine = 8; l2.blocs = [{ resultats: { "test-pompes": 18 } }];
  assert.deepEqual(seriesTests(parId(l1, l2)), { "test-pompes": [{ date: "2026-12-01", semaine: 1, valeur: 12 }, { date: "2026-12-20", semaine: 8, valeur: 18 }] });
});

test("courbe : points dans le cadre, valeurs manquantes sautées, bornes respectées", () => {
  const g = geometrieCourbe([0, null, 10, 15], { largeur: 100, hauteur: 50, min: 0, max: 10, marge: 0 });
  assert.deepEqual(g.points.map((p) => [p.x, p.y]), [[0, 50], [66.7, 0], [100, 0]]);
  assert.equal(g.chemin, "M0 50 L66.7 0 L100 0");
  assert.equal(geometrieCourbe([5], { largeur: 100, hauteur: 50, marge: 0 }).points[0].x, 50);
  assert.equal(geometrieCourbe([]).chemin, "");
});

test("historique unifié : séances, club et pros mêlés, du plus récent au plus ancien, filtrable", () => {
  const logs = parId(log("2026-12-01", [[4, 5]]));
  const carnet = { c: { id: "c", date: "2026-12-03", intensite: 8, cree: 5 }, z: { id: "z", date: "2026-12-04", absent: true, cree: 6 } };
  const pratiques = { p: { id: "p", date: "2026-12-02", exercice_id: "x", niveau: 1, note: 6, cree: 4 } };
  assert.deepEqual(historique({ logs, carnet, pratiques }).map((h) => h.type), ["club", "pros", "seance"]);
  assert.deepEqual(historique({ logs, carnet, pratiques, type: "club" }).map((h) => h.id), ["c"]);
  assert.deepEqual(historique({}), []);
});
