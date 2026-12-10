import { test } from "node:test";
import assert from "node:assert/strict";
import { calendrierMois, resumeMois } from "../src/domain/calendrier.js";

const codes = { lundi: "A", mardi: "club", mercredi: "B", jeudi: "club", vendredi: "C", samedi: null, dimanche: null };
const log = (id, date, code, notes = [5]) => ({ id, date, code, titre: "x", termine: true, blocs: notes.map((n, i) => ({ index: i, note: n, cible: 5 })) });

test("grille de décembre 2026 : semaines complètes du lundi au dimanche", () => {
  const cal = calendrierMois(2026, 11, { aujourdhui: new Date(2026, 11, 10) });
  assert.equal(cal.titre, "décembre 2026");
  assert.ok(cal.semaines.every((s) => s.length === 7));
  assert.equal(cal.semaines[0][0].iso, "2026-11-30");
  assert.equal(cal.semaines.at(-1).at(-1).iso, "2027-01-03");
  assert.equal(cal.semaines.flat().filter((j) => j.dansMois).length, 31);
});

test("fait, prévu, club : le passé montre le fait, le futur le prévu", () => {
  const logs = { a: log("a", "2026-12-07", "A", [4, 6]), x: { ...log("x", "2026-12-08", "B"), supprime: true } };
  const carnet = { c: { id: "c", date: "2026-12-08", intensite: 8, travaux: ["sparring"] }, z: { id: "z", date: "2026-12-03", absent: true, supprime: true } };
  const cal = calendrierMois(2026, 11, { logs, carnet, codes, joursClub: ["mardi", "jeudi"], aujourdhui: new Date(2026, 11, 9) });
  const j = Object.fromEntries(cal.semaines.flat().map((d) => [d.iso, d]));
  assert.deepEqual(j["2026-12-07"].faites, [{ code: "A", titre: "x", note: 5 }]);
  assert.equal(j["2026-12-08"].faites.length, 0, "séance supprimée ignorée");
  assert.equal(j["2026-12-08"].club[0].intensite, 8);
  assert.equal(j["2026-12-03"].club.length, 0, "« pas de club » n'apparaît pas");
  assert.equal(j["2026-12-09"].prevue, "B");
  assert.equal(j["2026-12-10"].clubPrevu, true);
  assert.equal(j["2026-12-01"].clubPrevu, false, "pas de club prévu dans le passé");
  assert.equal(j["2026-12-14"].prevue, "A", "la semaine suivante repart à A");
  assert.deepEqual(resumeMois(cal), { jours: 2, seances: 1, club: 1 });
});

test("séance de la semaine déjà faite un autre jour : plus proposée", () => {
  const logs = { b: log("b", "2026-12-08", "B") };
  const cal = calendrierMois(2026, 11, { logs, codes, aujourdhui: new Date(2026, 11, 9) });
  const j = Object.fromEntries(cal.semaines.flat().map((d) => [d.iso, d]));
  assert.equal(j["2026-12-09"].prevue, null);
});
