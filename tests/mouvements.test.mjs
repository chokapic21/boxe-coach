import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decoder, programme, instant, echantillon, tempsClip, MOUVEMENTS_FILMES, ATTENTE } from "../src/domain/mouvements.js";
import { JETONS_TECHNIQUE, animable } from "../src/domain/animation.js";

const lib = decoder(JSON.parse(readFileSync(new URL("../src/assets/mouvements.json", import.meta.url))));
const norme = (q, i) => Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]);

test("chaque mouvement de l'animation a un mouvement filmé présent dans le fichier", () => {
  for (const j of Object.keys(MOUVEMENTS_FILMES)) assert.ok(animable(j), j);
  for (const m of Object.values(MOUVEMENTS_FILMES)) assert.ok(lib.clips[m.clip], m.clip);
  assert.ok(lib.clips[ATTENTE]);
});

test("chaque fiche de la bibliothèque est entièrement filmée", () => {
  for (const [fiche, jetons] of Object.entries(JETONS_TECHNIQUE)) {
    const p = programme(lib, jetons);
    assert.equal(p.jetons.length, jetons.filter(animable).length, fiche);
  }
});

test("les poses décodées sont des rotations valides", () => {
  for (const nom of Object.keys(lib.clips)) {
    const p = echantillon(lib, nom, 0.37);
    for (let i = 0; i < p.q.length; i += 4) assert.ok(Math.abs(norme(p.q, i) - 1) < 1e-3, nom);
    assert.ok(p.h[1] > 0.6 && p.h[1] < 1.2, `${nom} : bassin à hauteur d'homme`);
  }
});

test("aller-retour, envers et tenue : le temps du clip", () => {
  const seg = { debut: 1, fin: 2, allerRetour: true, tenir: 0.5 };
  assert.equal(tempsClip(seg, 0), 1);
  assert.equal(tempsClip(seg, 1.2), 2);
  assert.equal(tempsClip(seg, 2), 1.5);
  assert.equal(tempsClip({ debut: 0, fin: 1, inverse: true }, 0.25), 0.75);
});

test("enchaînement : les jetons défilent dans l'ordre et le coup arrive", () => {
  const p = programme(lib, ["1", "2", "3", "2"]);
  const vus = [], impacts = new Set();
  for (let t = 0; t < p.duree; t += 0.02) {
    const r = instant(lib, p, t);
    if (r.jeton && vus.at(-1) !== r.rang) vus.push(r.rang);
    if (r.impact) impacts.add(r.rang);
  }
  assert.deepEqual(vus, [0, 1, 2, 3]);
  assert.equal(impacts.size, 4);
});

test("la boucle se referme : même pose au début et à la fin, même après des pas et un pivot", () => {
  for (const j of [["avance", "lateral-d"], ["pivot"], ["1", "2", "pivot"]]) {
    const p = programme(lib, j);
    const a = instant(lib, p, 0).pose, b = instant(lib, p, p.duree - 1e-4).pose;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(a.h[k] - b.h[k]) < 0.03, `${j} bassin ${k}`);
    for (let i = 0; i < a.q.length; i += 4) {
      const d = Math.abs(a.q[i] * b.q[i] + a.q[i + 1] * b.q[i + 1] + a.q[i + 2] * b.q[i + 2] + a.q[i + 3] * b.q[i + 3]);
      assert.ok(d > 0.99, `${j} os ${i / 4}`);
    }
  }
});

test("un pas déplace vraiment le boxeur, sans saut entre deux images", () => {
  const p = programme(lib, ["avance"]);
  let avant = instant(lib, p, 0).pose.h, plus = 0;
  for (let t = 0.02; t < p.duree; t += 0.02) {
    const h = instant(lib, p, t).pose.h;
    assert.ok(Math.hypot(h[0] - avant[0], h[2] - avant[2]) < 0.06, `saut à ${t.toFixed(2)} s`);
    plus = Math.max(plus, h[2] - instant(lib, p, 0).pose.h[2]);
    avant = h;
  }
  assert.ok(plus > 0.05, "il avance");
});
