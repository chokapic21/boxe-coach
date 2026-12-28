import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basculerDefi, defiDeLaSemaine, lireDefis } from "../src/domain/defis.js";
import { reparer } from "../src/domain/etat.js";
import { rendre } from "../src/domain/garde.js";

const lire = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url)));
const { defis } = lire("defis.json");
const { gardes } = lire("techniques.json");
const lundi = new Date(2026, 11, 28), mardi = new Date(2026, 11, 29), suivant = new Date(2027, 0, 4);

test("défis : identifiants uniques, source datée, textes complets dans les deux gardes", () => {
  assert.equal(new Set(defis.map((d) => d.id)).size, defis.length);
  for (const d of defis) {
    assert.match(d.source.url, /^https:\/\//);
    assert.match(d.source.titre, /20\d\d/);
    assert.ok(d.fois >= 1 && d.fois <= 3 && d.auteur && d.role && d.titre && d.conseil && d.defi, d.id);
    for (const g of Object.values(gardes)) assert.doesNotMatch(JSON.stringify(Object.values(rendre(d, g.variables))), /\{\w+\}/);
  }
});

test("cocher deux jours compte 2, décocher revient en arrière sans modifier l'historique donné", () => {
  const h1 = basculerDefi(defis, {}, lundi), h2 = basculerDefi(defis, h1, mardi);
  assert.equal(defiDeLaSemaine(defis, h2, mardi).fait, 2);
  assert.deepEqual(basculerDefi(defis, h2, mardi), h1);
  assert.deepEqual(basculerDefi(defis, h1, lundi), {});
  assert.equal(h1["2026-12-28"].jours.length, 1);
});

test("nouveau défi le lundi suivant seulement si le précédent a été commencé", () => {
  assert.equal(defiDeLaSemaine(defis, {}, suivant).defi.id, defis[0].id);
  assert.equal(defiDeLaSemaine(defis, basculerDefi(defis, {}, lundi), suivant).defi.id, defis[1].id);
});

test("tous les défis passent une fois, puis le premier revient ; réussi au bon nombre", () => {
  let h = {}; const vus = [];
  for (let s = 0; s < defis.length; s++) {
    const j = (n) => new Date(2027, 0, 4 + 7 * s + n);
    const d = defiDeLaSemaine(defis, h, j(0)).defi;
    vus.push(d.id);
    for (let n = 0; n < d.fois; n++) { assert.equal(defiDeLaSemaine(defis, h, j(n)).reussi, false); h = basculerDefi(defis, h, j(n)); }
    assert.equal(defiDeLaSemaine(defis, h, j(6)).reussi, true);
  }
  assert.deepEqual(vus, defis.map((d) => d.id));
  assert.equal(defiDeLaSemaine(defis, h, new Date(2027, 0, 4 + 7 * defis.length)).defi.id, defis[0].id);
});

test("données abîmées ou défi retiré : rien ne plante", () => {
  assert.deepEqual(lireDefis([1]), {});
  assert.deepEqual(lireDefis({ x: { id: "a", jours: [] }, "2026-12-28": { id: "a", jours: [3, "2026-12-28", "2026-12-28"] } }), { "2026-12-28": { id: "a", jours: ["2026-12-28"] } });
  assert.deepEqual(reparer({ profil: { defis: "non" } }).profil.defis, {});
  assert.equal(defiDeLaSemaine(defis, { "2026-12-28": { id: "disparu", jours: ["2026-12-28"] } }, lundi).fait, 0);
});
