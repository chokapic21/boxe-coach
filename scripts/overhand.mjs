// Fabrique le mouvement « overhand » (5.22) à partir du direct filmé (cross-punch, Mixamo) :
// il n'existe pas de prise d'overhand dans nos mouvements filmés. On garde le vrai direct (jambes, hanches,
// rotation) et on y ajoute ce qui fait l'overhand : le coude qui monte (le poing passe par-dessus),
// le buste qui plonge vers l'avant et du côté du bras avant, un geste un peu plus ample et plus lent.
// Usage : node scripts/overhand.mjs [mouvements.json]   (réécrit le fichier, clip « overhand »)
import fs from "fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Vector3, Quaternion } from "three";
import { decoder, echantillon } from "../src/domain/mouvements.js";

const FICHIER = process.argv[2] ?? "src/assets/mouvements.json";
const SOURCE = "cross-punch", NOM = "overhand";
/** Le geste est étiré (plus ample, plus lent) ; l'impact de la source est à 0,4 s. */
export const ETIREMENT = 1.3;

const brut = JSON.parse(fs.readFileSync(FICHIER, "utf8"));
delete brut.clips[NOM];
const lib = decoder(brut);
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
/** Le corps sans ses textures (Node ne sait pas décoder les images) : seul le squelette sert ici. */
function sansImages(buf) {
  const lj = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + lj).toString());
  delete g.images; delete g.textures; delete g.samplers;
  for (const m of g.materials ?? []) { delete m.normalTexture; delete m.pbrMetallicRoughness?.baseColorTexture; }
  let js = Buffer.from(JSON.stringify(g)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const bin = buf.subarray(20 + lj), tete = Buffer.alloc(20);
  tete.writeUInt32LE(0x46546c67, 0); tete.writeUInt32LE(2, 4); tete.writeUInt32LE(20 + js.length + bin.length, 8);
  tete.writeUInt32LE(js.length, 12); tete.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([tete, js, bin]);
}
const glb = await new GLTFLoader().parseAsync(ab(sansImages(fs.readFileSync("src/assets/boxeur.glb"))), "");
const T = glb.scene; T.updateMatrixWorld(true);
const os = Object.fromEntries(lib.os.map((n) => [n, T.getObjectByName(n)]));
const wq = (o) => o.getWorldQuaternion(new Quaternion());
function setWorldQ(o, q) { o.quaternion.copy(wq(o.parent).invert().multiply(q)); o.updateMatrixWorld(true); }
/** Tourne un os dans le repère du modèle (axe, angle), ses enfants suivent. */
function tourner(o, axe, angle) { setWorldQ(o, new Quaternion().setFromAxisAngle(axe, angle).multiply(wq(o))); }
const cloche = (t, c, l) => Math.exp(-(((t - c) / l) ** 2));
const deg = Math.PI / 180;
// Repère du modèle : face vers +z, haut +y, son côté gauche (bras avant d'un droitier) vers +x.
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

const src = lib.clips[SOURCE];
const n = Math.round((src.n - 1) * ETIREMENT) + 1;
const Q = new Int16Array(n * lib.os.length * 4), H = new Int16Array(n * 3);
for (let f = 0; f < n; f++) {
  const t = f / lib.fps / ETIREMENT; // temps dans le direct d'origine
  const p = echantillon(lib, SOURCE, t);
  lib.os.forEach((nm, i) => {
    const q = new Quaternion(p.q[i * 4], p.q[i * 4 + 1], p.q[i * 4 + 2], p.q[i * 4 + 3]);
    if (i === 0) setWorldQ(os[nm], q); else os[nm].quaternion.copy(q);
  });
  os.Hips.position.copy(os.Hips.parent.worldToLocal(new Vector3(...p.h)));
  T.updateMatrixWorld(true);
  // Buste : plonge vers l'avant et vers le bras avant pendant le coup, puis remonte.
  const plonge = cloche(t, 0.43, 0.2);
  tourner(os.Spine, X, 46 * deg * plonge);
  tourner(os.Spine, Z, -18 * deg * plonge);
  // Bras arrière : le coude monte avant l'impact (le poing passe par-dessus), puis redescend un peu à l'arrivée.
  // (le buste plonge : le bras vise plus haut pour que le poing arrive quand même à hauteur de tête)
  const monte = 42 * cloche(t, 0.3, 0.14) + 44 * cloche(t, 0.46, 0.16);
  tourner(os.RightArm, X, -monte * deg);
  tourner(os.RightArm, Z, 30 * deg * cloche(t, 0.3, 0.13));
  // la tête suit le buste mais reste un peu levée (les yeux sur la cible)
  tourner(os.Neck, X, -18 * deg * plonge);
  T.updateMatrixWorld(true);
  lib.os.forEach((nm, i) => {
    const l = i === 0 ? wq(os[nm]) : os[nm].quaternion, o = (f * lib.os.length + i) * 4;
    Q[o] = Math.round(l.x * 32767); Q[o + 1] = Math.round(l.y * 32767); Q[o + 2] = Math.round(l.z * 32767); Q[o + 3] = Math.round(l.w * 32767);
  });
  const h = p.h;
  H[f * 3] = Math.round(h[0] * 10000); H[f * 3 + 1] = Math.round(h[1] * 10000); H[f * 3 + 2] = Math.round(h[2] * 10000);
}
const b64 = (arr) => Buffer.from(arr.buffer).toString("base64");
brut.clips[NOM] = { n, q: b64(Q), h: b64(H) };
fs.writeFileSync(FICHIER, JSON.stringify(brut));
process.stderr.write(`${NOM} : ${n} images (depuis ${SOURCE})\n`);
