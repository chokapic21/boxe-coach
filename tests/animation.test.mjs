import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GARDE, CORPS, vivant, sequence, poseA, pose, articulations, projeter, miroir, ik, JETONS_TECHNIQUE, animable, ORDRE_VUES, CADRE } from "../src/domain/animation.js";

const lire = (n) => JSON.parse(readFileSync(new URL(`../src/data/${n}`, import.meta.url)));
const tech = lire("techniques.json"), v5 = lire("fiches-v5.json");
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("chaque technique de la bibliothèque a une animation", () => {
  for (const t of tech.techniques) {
    const j = JETONS_TECHNIQUE[t.id];
    assert.ok(j?.length, `pas d'animation pour ${t.id}`);
    assert.ok(j.every(animable), `mouvement inconnu dans ${t.id}`);
  }
});

test("fiches V5 de boxe animées (shadow, sac, déplacements, tactique), pas le renforcement", () => {
  for (const id of ["shadow-boxing", "sac-de-frappe", "echelle-de-rythme", "carre-boxe", "contre-attaque", "gaucher-contre-droitier"]) {
    assert.ok(v5.fiches.some((f) => f.id === id), id);
    assert.ok(JETONS_TECHNIQUE[id]?.every(animable), id);
  }
  assert.equal(JETONS_TECHNIQUE["renforcement-boxe"], undefined);
});

test("la séquence part de la garde et y revient", () => {
  const s = sequence(["1", "2"]);
  assert.deepEqual(poseA(s, 0).pose, GARDE);
  assert.deepEqual(poseA(s, s.duree - 1).pose, GARDE);
  assert.ok(s.cles.every((c, i) => i === 0 || c.t >= s.cles[i - 1].t), "temps croissants");
});

test("le jab envoie le gant avant vers l'adversaire, le direct le gant arrière", () => {
  const g = articulations(GARDE);
  const jab = articulations(pose("jab")), direct = articulations(pose("direct"));
  assert.ok(jab.gantAv.x > g.gantAv.x + 0.3, "jab : le gant avant part");
  assert.ok(dist(jab.gantAr, jab.tete) < dist(g.gantAr, g.tete) + 0.02, "jab : le gant arrière reste au menton");
  assert.ok(direct.gantAr.x > g.gantAr.x + 0.4, "direct : le gant arrière part");
  assert.ok(direct.gantAv.x < g.gantAv.x, "direct : le gant avant revient protéger");
  // Bras tendu au bout du coup (coude presque droit).
  const tendu = dist(jab.eAv, jab.gantAv) / (CORPS.bras + CORPS.avantBras);
  assert.ok(tendu > 0.97, `bras tendu au jab (${tendu.toFixed(2)})`);
});

test("le direct fait tourner les épaules et lever le talon arrière", () => {
  const g = articulations(GARDE), d = articulations(pose("direct"));
  assert.ok(d.eAr.x > g.eAr.x + 0.1, "l'épaule arrière avance");
  assert.ok(d.chevilleAr.y > g.chevilleAr.y, "le talon arrière se lève");
});

test("crochet : le gant passe par le côté (arc), l'uppercut part d'en bas", () => {
  const arme = articulations(pose("crochetAvArme")), mi = articulations(pose("crochetAvMi")), fin = articulations(pose("crochetAv"));
  assert.ok(arme.gantAv.z < mi.gantAv.z && mi.gantAv.z < fin.gantAv.z, "le crochet balaie de côté");
  assert.ok(Math.abs(fin.coudeAv.y - fin.gantAv.y) < 0.12, "coude à hauteur du poing au crochet");
  const bas = articulations(pose("uppercutAvArme")), haut = articulations(pose("uppercutAv"));
  assert.ok(bas.gantAv.y < haut.gantAv.y - 0.3, "uppercut : de bas en haut");
  assert.ok(bas.bassin.y < GARDE.bassin.y, "uppercut : on plie les jambes pour armer");
});

test("cinématique inverse : bras et jambes gardent leur longueur dans toutes les poses", () => {
  for (const jetons of Object.values(JETONS_TECHNIQUE)) {
    const s = sequence(jetons);
    for (let t = 0; t < s.duree; t += 37) {
      const j = articulations(poseA(s, t).pose);
      for (const [a, b, l] of [["eAv", "coudeAv", CORPS.bras], ["coudeAv", "gantAv", CORPS.avantBras], ["eAr", "coudeAr", CORPS.bras], ["coudeAr", "gantAr", CORPS.avantBras],
        ["hAv", "genouAv", CORPS.cuisse], ["genouAv", "chevilleAv", CORPS.tibia], ["hAr", "genouAr", CORPS.cuisse], ["genouAr", "chevilleAr", CORPS.tibia]]) {
        assert.ok(Math.abs(dist(j[a], j[b]) - l) < 1e-6, `${jetons} t=${t} ${a}-${b}`);
      }
      assert.ok(j.genouAv.x > j.chevilleAv.x - 0.25, "le genou ne plie pas à l'envers");
    }
  }
});

test("cinématique inverse : cible hors de portée → membre tendu vers la cible", () => {
  const r = ik({ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, 0.3, 0.3, { x: 0, y: -1, z: 0 });
  assert.ok(Math.abs(r.bout.x - 0.6) < 1e-5 && Math.abs(r.milieu.y) < 1e-3);
  const plie = ik({ x: 0, y: 0, z: 0 }, { x: 0.4, y: 0, z: 0 }, 0.3, 0.3, { x: 0, y: -1, z: 0 });
  assert.ok(plie.milieu.y < -0.1, "le coude part du côté demandé");
});

test("interpolation continue et en boucle ; le coup en cours est repéré", () => {
  const s = sequence(["1", "2"]);
  const a = poseA(s, 85).pose.gAv.x;
  assert.ok(a > GARDE.gAv.x && a < pose("jab").gAv.x);
  assert.deepEqual(poseA(s, s.duree + 170).pose, poseA(s, 170).pose, "boucle");
  assert.equal(poseA(s, 100).jeton, "1"); assert.equal(poseA(s, 100).rang, 0);
  const t2 = s.cles.find((c) => c.jeton === "2").t;
  assert.equal(poseA(s, t2 - 10).jeton, "2"); assert.equal(poseA(s, t2 - 10).rang, 1);
  assert.equal(poseA(s, s.duree - 5).rang, -1, "en garde entre deux boucles");
});

test("impact : signalé juste après que le coup arrive au bout, pas en garde", () => {
  const s = sequence(["1"]);
  const frappe = s.cles.find((c) => c.frappe).t;
  assert.ok(poseA(s, frappe + 30).impact?.ms >= 29);
  assert.equal(poseA(s, frappe - 30).impact, null);
  assert.equal(poseA(s, s.duree - 5).impact, null);
  assert.ok(!sequence(["esquive"]).cles.some((c) => c.frappe), "pas d'éclat sur une esquive");
});

test("pas : les pieds bougent ; esquive : pieds plantés, la tête sort de l'axe", () => {
  const g = articulations(GARDE), av = articulations(pose("avance")), lat = articulations(pose("lateralD")), e = articulations(pose("esquive"));
  assert.ok(av.chevilleAv.x > g.chevilleAv.x + 0.15 && av.chevilleAr.x > g.chevilleAr.x + 0.15);
  assert.ok(lat.chevilleAr.z > g.chevilleAr.z + 0.15);
  assert.ok(dist(e.chevilleAv, g.chevilleAv) < 1e-9 && dist(e.chevilleAr, g.chevilleAr) < 1e-9);
  assert.ok(e.tete.z > g.tete.z + 0.1 && e.tete.y < g.tete.y);
  assert.ok(Math.abs(dist(e.gantAr, e.tete) - dist(g.gantAr, g.tete)) < 0.03, "esquive : la garde suit la tête");
  const r = articulations(pose("rouleBas"));
  assert.ok(r.gantAv.y < g.gantAv.y - 0.1 && r.gantAv.y > r.tete.y - 0.3, "rotation : les gants descendent avec la tête");
  const pv = articulations(pose("pivot"));
  assert.ok(Math.hypot(pv.chevilleAv.x - g.chevilleAv.x, pv.chevilleAv.z - g.chevilleAv.z) < 1e-9, "pivot : le pied avant reste le centre (sur la pointe)");
  assert.ok(dist(pv.chevilleAr, g.chevilleAr) > 0.3, "pivot : le pied arrière tourne autour");
});

test("projection : boxeur dans le cadre, tourné vers l'adversaire, gros plan sur ce qui est près", () => {
  for (const vue of ORDRE_VUES) {
    for (const nom of ["jab", "direct", "crochetAr", "avance", "lateralG", "rouleBas", "pivot"]) {
      const s = projeter(articulations(pose(nom)), { vue });
      for (const [k, q] of Object.entries(s)) {
        assert.ok(q.x > 4 && q.x < CADRE.l - 4 && q.y > 4 && q.y <= CADRE.sol + 12, `${vue} ${nom} ${k} hors cadre (${q.x.toFixed(0)}, ${q.y.toFixed(0)})`);
      }
    }
  }
  const tq = projeter(articulations(pose("jab")), { vue: "trois-quarts" });
  assert.ok(tq.gantAv.x > tq.tete.x + 25, "trois quarts : le jab part vers la droite de l'écran");
  const pr = projeter(articulations(pose("jab")), { vue: "profil" }), fa = projeter(articulations(pose("jab")), { vue: "face" });
  assert.ok(pr.gantAv.x - pr.tete.x > fa.gantAv.x - fa.tete.x, "de profil le jab se voit plus long que de face");
  assert.ok(fa.gantAv.k > pr.gantAv.k, "de face le gant qui arrive est plus gros");
});

test("fausse garde : reflet exact à l'écran, le boxeur regarde vers la gauche", () => {
  const j = articulations(pose("jab"));
  const o = projeter(j), fg = projeter(j, { fausseGarde: true });
  for (const k of Object.keys(o)) assert.ok(Math.abs(fg[k].x - (CADRE.l - o[k].x)) < 1e-9 && fg[k].y === o[k].y);
  assert.ok(fg.gantAv.x < fg.tete.x);
  const mm = miroir(miroir(o));
  for (const k of Object.keys(o)) assert.ok(Math.abs(mm[k].x - o[k].x) < 1e-9);
});

test("chaîne du mouvement : hanches avant les épaules, gant en dernier ; coup sec", () => {
  const s = sequence(["2"]);
  const fin = s.cles.find((c) => c.frappe).t;
  const p = poseA(s, fin * 0.3).pose, g = GARDE, d = pose("direct");
  const part = (a, b, v) => (v - a) / (b - a);
  const hanches = part(g.buste.hanches, d.buste.hanches, p.buste.hanches), epaules = part(g.buste.rot, d.buste.rot, p.buste.rot), gant = part(g.gAr.x, d.gAr.x, p.gAr.x);
  assert.ok(hanches > epaules && epaules > gant, `${hanches.toFixed(2)} > ${epaules.toFixed(2)} > ${gant.toFixed(2)}`);
  const tard = poseA(s, fin * 0.8).pose;
  assert.ok(part(g.gAr.x, d.gAr.x, tard.gAr.x) > 0.85, "le gant arrive vite au bout (coup sec)");
});

test("vivant : petit rebond autour de la pose, rien qui dérive", () => {
  const vals = [];
  for (let t = 0; t < 2560; t += 40) vals.push(vivant(GARDE, t).bassin.y - GARDE.bassin.y);
  assert.ok(Math.max(...vals) > 0.008 && Math.min(...vals) < -0.008 && Math.max(...vals.map(Math.abs)) < 0.02);
  assert.deepEqual(vivant(GARDE, 1234, 0), GARDE);
});

test("les mouvements inconnus sont ignorés", () => {
  const s = sequence(["~truc", "1"]);
  assert.ok(s.cles.some((c) => c.jeton === "1"));
  assert.ok(!s.cles.some((c) => c.jeton === "~truc"));
  assert.deepEqual(s.jetons, ["1"]);
});
