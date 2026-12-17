import { test } from "node:test";
import assert from "node:assert/strict";
import { COUPS, avecSac, vitesseRalenti, avancer, RALENTI, Sac, titreEnchainement, clesAppui, appui, APPUI } from "../src/domain/mise-en-scene.js";

test("le sac n'apparaît que pour une fiche avec au moins un coup", () => {
  assert.equal(avecSac(["1", "2"]), true);
  assert.equal(avecSac(["esquive", "3"]), true);
  assert.equal(avecSac(["esquive", "rotation"]), false);
  assert.equal(avecSac(["avance", "recule"]), false);
  for (const j of ["1", "2", "3", "4", "5", "6", "1c", "2c"]) assert.ok(COUPS.has(j));
});

test("ralenti : vitesse normale loin d'un coup, la plus lente pile au coup", () => {
  const frappes = [500, 1500];
  assert.equal(vitesseRalenti(frappes, 1000, 3000), 1);
  assert.ok(Math.abs(vitesseRalenti(frappes, 500, 3000) - RALENTI.min) < 1e-9);
  const juste = vitesseRalenti(frappes, 500 + RALENTI.apres / 2, 3000);
  assert.ok(juste > RALENTI.min && juste < 1);
  assert.equal(vitesseRalenti([], 500, 3000), 1);
});

test("ralenti : un coup en fin de boucle ralentit aussi le tout début", () => {
  assert.ok(vitesseRalenti([2950], 20, 3000) < 1);
});

test("avancer : une boucle avec un coup dure plus longtemps qu'à vitesse normale, mais pas sans fin", () => {
  let t = 0, ms = 0;
  while (t < 1000) { t = avancer(t, 16, [500], 2000); ms += 16; }
  assert.ok(ms > 1100 && ms < 1800, `durée vue : ${ms} ms`);
  assert.equal(avancer(0, 100, [], 2000), 100);
});

test("sac : il part dans la direction du coup, revient au calme, ne dépasse pas l'angle maximum", () => {
  const s = new Sac();
  s.frapper(1, 0, 0.3);
  s.avancer(0.1);
  assert.ok(s.ax > 0 && Math.abs(s.az) < 1e-9);
  const fort = new Sac();
  fort.frapper(0, 1, 50);
  for (let i = 0; i < 10; i++) { fort.avancer(0.05); assert.ok(Math.abs(fort.az) <= fort.max + 1e-12); }
  for (let i = 0; i < 400; i++) s.avancer(0.05);
  assert.ok(s.calme);
});

test("sac : une image qui saute (onglet en arrière-plan) ne le fait pas exploser", () => {
  const s = new Sac();
  s.frapper(1, 1, 0.3);
  s.avancer(10);
  assert.ok(Number.isFinite(s.ax) && Math.abs(s.ax) <= s.max);
});

test("titre de l'enchaînement en majuscules", () => {
  assert.deepEqual(titreEnchainement(["1", "2"], { "1": "jab", "2": "direct" }), ["JAB", "DIRECT"]);
});

test("pas d'appui : nul au début et à la fin, tenu pendant le coup, borné", () => {
  const cles = clesAppui([500, 1500], [0.08, -0.5], 3000);
  assert.equal(appui(cles, 0), 0);
  assert.equal(appui(cles, 3000), 0);
  assert.ok(Math.abs(appui(cles, 500) - 0.08) < 1e-9);
  assert.ok(Math.abs(appui(cles, 1500) + APPUI.max) < 1e-9);
  for (let i = 1; i < cles.length; i++) assert.ok(cles[i].t >= cles[i - 1].t);
});

test("pas d'appui : deux coups collés gardent des temps croissants et un passage continu", () => {
  const cles = clesAppui([400, 600], [0.1, -0.1], 1500);
  for (let i = 1; i < cles.length; i++) assert.ok(cles[i].t >= cles[i - 1].t);
  let avant = appui(cles, 0);
  for (let t = 5; t <= 1500; t += 5) { const v = appui(cles, t); assert.ok(Math.abs(v - avant) < 0.02, `saut à ${t} ms`); avant = v; }
});
