import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GARDE, sequence, poseA, miroir, JETONS_TECHNIQUE, animable } from "../src/domain/animation.js";

const tech = JSON.parse(readFileSync(new URL("../src/data/techniques.json", import.meta.url)));

test("chaque technique de la bibliothèque a une animation", () => {
  for (const t of tech.techniques) {
    const j = JETONS_TECHNIQUE[t.id];
    assert.ok(j?.length, `pas d'animation pour ${t.id}`);
    assert.ok(j.every(animable), `mouvement inconnu dans ${t.id}`);
  }
});

test("la séquence part de la garde et y revient", () => {
  const s = sequence(["1", "2"]);
  assert.deepEqual(poseA(s, 0).pose, GARDE);
  assert.deepEqual(poseA(s, s.duree - 1).pose, GARDE);
  assert.ok(s.cles.every((c, i) => i === 0 || c.t >= s.cles[i - 1].t), "temps croissants");
});

test("le jab avance le gant avant, pas le gant arrière", () => {
  const s = sequence(["1"]);
  const pic = poseA(s, 160).pose;
  assert.ok(pic.gAv.s > 1.8 && Math.abs(pic.gAr.s - GARDE.gAr.s) < 1e-9);
  assert.equal(poseA(s, 160).jeton, "1");
  const s2 = sequence(["2"]);
  const pic2 = poseA(s2, 190).pose;
  assert.ok(pic2.gAr.s > 1.8 && pic2.gAv.s <= GARDE.gAv.s);
});

test("interpolation continue entre deux images clés", () => {
  const s = sequence(["1"]);
  const mi = poseA(s, 80).pose.gAv.s;
  assert.ok(mi > GARDE.gAv.s && mi < 2);
  assert.deepEqual(poseA(s, s.duree + 160).pose, poseA(s, 160).pose, "boucle");
});

test("miroir pour la fausse garde : le bras avant passe de l'autre côté", () => {
  const m = miroir(GARDE);
  assert.equal(m.gAv.x, 200 - GARDE.gAv.x);
  assert.ok(m.gAv.x < 100 && GARDE.gAv.x > 100);
  assert.deepEqual(miroir(m), GARDE);
});

test("les mouvements inconnus sont ignorés", () => {
  const s = sequence(["~truc", "1"]);
  assert.ok(s.cles.some((c) => c.jeton === "1"));
  assert.ok(!s.cles.some((c) => c.jeton === "~truc"));
});

test("squelette : les pas déplacent les pieds, les esquives non", async () => {
  const { pose, squelette } = await import("../src/domain/animation.js");
  const g = squelette(GARDE), l = squelette(pose("lateralD")), e = squelette(pose("esquive"));
  assert.ok(l.jambes[0][2].x > g.jambes[0][2].x, "pas latéral : le pied bouge");
  assert.equal(e.jambes[0][2].x, g.jambes[0][2].x, "esquive : pieds plantés");
  assert.ok(e.tete.x < g.tete.x, "esquive : la tête sort de l'axe");
});
