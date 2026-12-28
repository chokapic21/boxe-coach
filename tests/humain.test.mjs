import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("corps humain : un GLB léger, avec le squelette attendu", () => {
  const b = readFileSync(new URL("../src/assets/boxeur.glb", import.meta.url));
  assert.equal(b.toString("ascii", 0, 4), "glTF");
  assert.ok(b.length < 2_000_000, `fichier trop lourd pour un téléphone (${b.length} octets)`);
  const L = b.readUInt32LE(12);
  const j = JSON.parse(b.toString("utf8", 20, 20 + L));
  const os = new Set(j.nodes.map((n) => n.name));
  for (const n of ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand",
    "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]) assert.ok(os.has(n), `os ${n}`);
  assert.equal(j.skins.length, 1);
});
