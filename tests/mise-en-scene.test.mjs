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

import { PLANS, plansDuClip, planA, cibleEnAttente } from "../src/domain/mise-en-scene.js";

test("clip : avec des coups, sac puis ring puis balle puis sac de dos ; sans coup, trois angles sans décor", () => {
  assert.deepEqual(plansDuClip(["1", "overhand"]), ["sac", "ring", "balle", "sacDos"]);
  const sans = plansDuClip(["esquive"]);
  assert.equal(sans.length, 3);
  for (const p of sans) assert.equal(PLANS[p].decor, "vide");
  for (const p of Object.values(PLANS)) assert.ok(p.distance > 2 && p.champ > 20);
});

test("clip : un plan par passage de l'enchaînement, puis on recommence", () => {
  const plans = ["a", "b", "c"];
  assert.equal(planA(plans, 0, 1000).plan, "a");
  assert.equal(planA(plans, 1500, 1000).plan, "b");
  assert.equal(planA(plans, 3200, 1000).plan, "a");
  assert.equal(planA(plans, 3200, 1000).boucle, 3);
});

test("balle-cible : elle attend le coup qui arrive, pas celui qui vient de partir", () => {
  const f = [500, 1500];
  assert.equal(cibleEnAttente(f, 100, 3000), 0);
  assert.equal(cibleEnAttente(f, 600, 3000), null, "juste après le jab, elle vole");
  assert.equal(cibleEnAttente(f, 1000, 3000), 1);
  assert.equal(cibleEnAttente(f, 2900, 3000), 0, "en fin de boucle, elle attend le premier coup suivant");
});

import { distancePlan } from "../src/domain/mise-en-scene.js";
test("clip : sur un écran de téléphone en hauteur, la caméra recule pour que tout tienne", () => {
  const p = PLANS.sac;
  assert.equal(distancePlan(p, 3), p.distance, "écran large : la distance du plan suffit");
  const d = distancePlan(p, 0.5);
  assert.ok(d > p.distance);
  assert.ok(Math.abs(Math.tan((p.champ * Math.PI) / 360) * 0.5 * d * 2 - p.largeur) < 1e-9);
});

import { readFileSync } from "node:fs";
import { sequence, animable, JETONS_TECHNIQUE } from "../src/domain/animation.js";
import { MOUVEMENTS_FILMES, decoder, programme } from "../src/domain/mouvements.js";
import { appelsDeTechnique, enMots, fichesDeAppel } from "../src/domain/annonces.js";

test("overhand : animé (poses calculées et mouvement filmé), fiche et combinaison jab + overhand", () => {
  assert.ok(animable("overhand"));
  assert.deepEqual(JETONS_TECHNIQUE["combo-1-overhand"], ["1", "overhand"]);
  assert.ok(sequence(["1", "overhand"]).cles.some((c) => c.jeton === "overhand" && c.frappe));
  const lib = decoder(JSON.parse(readFileSync(new URL("../src/assets/mouvements.json", import.meta.url))));
  const m = MOUVEMENTS_FILMES.overhand;
  assert.ok(lib.clips[m.clip], "clip overhand présent (scripts/overhand.mjs)");
  assert.ok(m.frappe > 0 && m.frappe < lib.clips[m.clip].duree);
  assert.deepEqual(programme(lib, ["1", "overhand"]).jetons, ["1", "overhand"]);
});

test("overhand : le coach vocal sait l'annoncer et la fiche s'ouvre depuis l'appel", () => {
  assert.deepEqual(appelsDeTechnique({ id: "overhand" }), [["overhand"]]);
  assert.equal(enMots(["1", "overhand"]), "jab, overhand");
  assert.deepEqual(fichesDeAppel({ jetons: ["overhand"] }), ["overhand"]);
});

import { echantillon, cr } from "../src/domain/mouvements.js";
test("mouvements filmés : la courbe passe par les images enregistrées et reste souple entre elles", () => {
  assert.equal(cr(0, 1, 2, 3, 0), 1);
  assert.equal(cr(0, 1, 2, 3, 1), 2);
  assert.ok(Math.abs(cr(0, 1, 2, 3, 0.5) - 1.5) < 1e-12, "sur une ligne droite, la courbe reste droite");
  const lib = decoder(JSON.parse(readFileSync(new URL("../src/assets/mouvements.json", import.meta.url))));
  const c = lib.clips["short-head-jab"], B = lib.os.length;
  const p = echantillon(lib, "short-head-jab", 5 / lib.fps);
  for (let k = 0; k < 4; k++) assert.ok(Math.abs(Math.abs(p.q[k]) - Math.abs(c.q[5 * B * 4 + k])) < 1e-6);
  // quaternions toujours unitaires
  for (let t = 0; t < c.duree; t += 0.007) { const e = echantillon(lib, "short-head-jab", t); for (let b = 0; b < B; b++) { const n = Math.hypot(e.q[b * 4], e.q[b * 4 + 1], e.q[b * 4 + 2], e.q[b * 4 + 3]); assert.ok(Math.abs(n - 1) < 1e-5); } }
});
