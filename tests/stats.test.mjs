import { test } from "node:test";
import assert from "node:assert/strict";
import { statsAvancees } from "../src/domain/stats.js";

const bloc = (type, note, cible, duree) => ({ type, note, cible, fait: note != null, def: { type, duree_min: duree } });
const log = (id, date, notes, extra = {}) => ({ id, date, cree: 1, code: "A", termine: true, duree_min: 40, blocs: notes.map(([t, n, c, d]) => bloc(t, n, c, d)), ...extra });
const auj = new Date(2026, 11, 10); // jeudi

test("rien du tout : stats vides mais bien formées", () => {
  const s = statsAvancees({ aujourdhui: auj });
  assert.equal(s.semaines.length, 8);
  assert.equal(s.semaines.at(-1).lundi, "2026-12-07");
  assert.equal(s.serie, 0);
  assert.equal(s.tendance, null);
  assert.deepEqual(s.repartition, []);
  assert.deepEqual(s.club, { cours: 0, intensite: null, travaux: [] });
});

test("volume par semaine, série et club", () => {
  const logs = { a: log("a", "2026-11-24", [["technique", 5, 5, 10]]), b: log("b", "2026-12-02", [["physique", 6, 5, 20]]), x: { ...log("x", "2026-12-03", []), supprime: true } };
  const carnet = { c: { date: "2026-12-08", intensite: 8, travaux: ["sparring", "pattes"] }, d: { date: "2026-12-01", intensite: 6, travaux: ["pattes"] }, z: { date: "2026-11-17", absent: true, supprime: true } };
  const s = statsAvancees({ logs, carnet, aujourdhui: auj });
  const sem = Object.fromEntries(s.semaines.map((w) => [w.lundi, w]));
  assert.deepEqual(sem["2026-11-30"], { lundi: "2026-11-30", seances: 1, club: 1, pros: 0, minutes: 40 });
  assert.equal(sem["2026-12-07"].club, 1);
  assert.equal(s.serie, 3, "3 semaines actives d'affilée");
  assert.deepEqual(s.club, { cours: 2, intensite: 7, travaux: [{ id: "pattes", n: 2 }, { id: "sparring", n: 1 }] });
  assert.deepEqual(s.repartition.map((r) => [r.type, r.part]), [["physique", 67], ["technique", 33]]);
});

test("semaine en cours encore vide : la série n'est pas cassée", () => {
  const logs = { a: log("a", "2026-12-01", [["technique", 5, 5, 10]]) };
  assert.equal(statsAvancees({ logs, aujourdhui: auj }).serie, 1);
});

test("tendance : les séances deviennent plus faciles", () => {
  const logs = {};
  [8, 8, 7, 5, 5, 4].forEach((n, i) => { logs[i] = log(String(i), `2026-12-0${i + 1}`, [["technique", n, 5, 10]], { fatigue_avant: 4 }); });
  const s = statsAvancees({ logs, aujourdhui: auj });
  assert.equal(s.tendance.sens, "plus-facile");
  assert.equal(s.tendance.recent, -0.3);
  assert.equal(s.fatigue, 4);
});

test("tests physiques : première et dernière mesure", () => {
  const t = (id, date, sem, v) => ({ id, date, cree: 1, termine: true, semaine: sem, blocs: [{ type: "test", resultats: { pompes: v } }] });
  const s = statsAvancees({ logs: { a: t("a", "2026-11-02", 1, 12), b: t("b", "2026-12-07", 8, 20) }, aujourdhui: auj });
  assert.deepEqual(s.tests, [{ id: "pompes", premier: { semaine: 1, v: 12 }, dernier: { semaine: 8, v: 20 }, mesures: 2 }]);
});
