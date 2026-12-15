import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noteSeance, difficulteSeance } from "../src/domain/difficulte.js";
import { alleger } from "../src/domain/carnet.js";
import { seanceExpress, seanceMobiliteSeule } from "../src/domain/physique.js";

const prog = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url)));
const bloc = (difficulte_cible, duree_min, type = "technique") => ({ type, difficulte_cible, duree_min });

test("difficulté : moyenne pondérée par la durée, sans le retour au calme", () => {
  assert.equal(noteSeance({ blocs: [bloc(4, 10), bloc(8, 10)] }), 6);
  assert.equal(noteSeance({ blocs: [bloc(2, 30), bloc(8, 10)] }), 3.5);
  assert.equal(noteSeance({ blocs: [bloc(6, 10), bloc(1, 50, "retour_calme")] }), 6);
  assert.equal(noteSeance({ blocs: [] }), null);
  assert.equal(difficulteSeance({ blocs: [bloc(1, 5, "retour_calme")] }).gants, 1);
  assert.equal(difficulteSeance({ blocs: [{ type: "test" }] }), null);
  assert.equal(difficulteSeance(null), null);
});

test("difficulté : seuils des gants", () => {
  const g = (n) => difficulteSeance({ blocs: [bloc(n, 10)] }).gants;
  assert.deepEqual([1, 3, 3.4, 3.5, 4.5, 5.5, 6.4, 6.5, 9, 10].map(g), [1, 1, 1, 2, 3, 4, 4, 5, 5, 5]);
  assert.equal(difficulteSeance({ blocs: [bloc(6, 10)] }).mot, "soutenue");
});

test("difficulté : chaque séance du programme a entre 1 et 5 gants, et la séance B est au moins aussi dure que la A", () => {
  for (const s of prog.semaines) {
    const par = Object.fromEntries(s.seances.map((se) => [se.code, difficulteSeance(se)]));
    for (const d of Object.values(par)) assert.ok(d && d.gants >= 1 && d.gants <= 5);
    assert.ok(par.B.gants >= par.A.gants, `semaine ${s.numero}`);
  }
});

test("difficulté : une séance allégée ou la mobilité seule n'est jamais plus dure", () => {
  const se = prog.semaines[0].seances.find((x) => x.code === "B");
  const base = difficulteSeance(se).gants;
  assert.ok(difficulteSeance(alleger(se, { niveau: "fort" }) ?? se).gants <= base);
  assert.ok(difficulteSeance(seanceExpress(se) ?? se));
  assert.ok(difficulteSeance(seanceMobiliteSeule(1)).gants <= 2);
});
