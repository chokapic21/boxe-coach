import test from "node:test";
import assert from "node:assert/strict";
import { conseilObjectif, lireObjectif, OBJECTIFS } from "../src/domain/objectif.js";
import { reparer } from "../src/domain/etat.js";

test("objectif : lecture prudente et valeur par défaut", () => {
  assert.equal(lireObjectif("endurance"), "endurance");
  assert.equal(lireObjectif("toString"), null);
  assert.equal(reparer({ profil: {} }).profil.objectif, null);
  assert.equal(reparer({ profil: { objectif: "n'importe" } }).profil.objectif, null);
  assert.ok(OBJECTIFS.combat.source.url.startsWith("https://www.ffboxe.com/"));
});

test("objectif : conseil seulement quand il change quelque chose", () => {
  assert.equal(conseilObjectif({ objectif: null, cAFaire: true }), null);
  assert.match(conseilObjectif({ objectif: "endurance", cAFaire: true }).texte, /course/);
  assert.equal(conseilObjectif({ objectif: "endurance", cAFaire: false }), null);
  const logs = { a: { termine: true, semaine: 2, critere_valide: true } };
  assert.match(conseilObjectif({ objectif: "technique", logs: {}, semaine: 2 }).texte, /semaine 2/);
  assert.equal(conseilObjectif({ objectif: "technique", logs, semaine: 2 }), null);
  assert.ok(conseilObjectif({ objectif: "technique", logs, semaine: 3 }));
  assert.equal(conseilObjectif({ objectif: "technique", logs: {}, semaine: 2, critereAttendu: false }), null);
  assert.equal(conseilObjectif({ objectif: "combat", cAFaire: true }), null);
});
