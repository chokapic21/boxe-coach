import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Mannequin } from "../src/ui/mannequin.js";
import { articulations, poseA, sequence } from "../src/domain/animation.js";

const fichier = readFileSync(new URL("../src/assets/mannequin.glb", import.meta.url));
const charger = () => new Promise((ok, ko) => {
  const ab = fichier.buffer.slice(fichier.byteOffset, fichier.byteOffset + fichier.byteLength);
  new GLTFLoader().parse(ab, "", ok, ko);
});
const P = (pose) => Object.fromEntries(Object.entries(articulations(pose)).map(([k, v]) => [k, new Vector3(v.x, v.y, v.z)]));

test("mannequin : fichier léger avec toutes les pièces attendues", () => {
  assert.ok(fichier.length < 1_000_000);
  const L = fichier.readUInt32LE(12);
  const noms = new Set(JSON.parse(fichier.toString("utf8", 20, 20 + L)).nodes.map((n) => n.name));
  for (const n of ["Head_smooth_faceless", "Torso", "Pelvis", "Upper_arm_L", "Forearm_R", "Red_glove_L", "Elbow_R", "Thigh_L", "Knee_R", "Shin_L", "Boot_R"]) assert.ok(noms.has(n), n);
});

test("mannequin : debout sur le sol, gant du jab loin devant, gants au bout des avant-bras", async () => {
  const m = new Mannequin(await charger());
  const seq = sequence(["1"]);
  let maxX = -Infinity;
  for (let t = 0; t < seq.duree; t += 40) {
    m.poser(P(poseA(seq, t).pose));
    m.racine.updateMatrixWorld(true);
    for (const c of ["Av", "Ar"]) {
      const pied = m.pivots[`pied${c}`].position;
      assert.ok(pied.y > 0 && pied.y < 0.3, `cheville ${c} au-dessus du sol (${pied.y})`);
      const { poing, coude } = m.poings[`gant${c}`];
      assert.ok(Math.abs(poing.distanceTo(coude) - m.long.avantBras) < 0.02);
    }
    maxX = Math.max(maxX, m.poings.gantAv.poing.x);
  }
  // Le gant avant part loin devant la poitrine pendant le jab.
  assert.ok(maxX > 0.45, `allonge du jab ${maxX}`);
});
