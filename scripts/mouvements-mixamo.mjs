// Transpose les mouvements Mixamo (FBX sans peau, 30 i/s) sur notre boxeur (src/assets/boxeur.glb).
// Usage : node scripts/mouvements-mixamo.mjs <dossier des .fbx> [sortie]  → src/assets/mouvements.json
// Seuls les clips cités dans src/domain/mouvements.js sont gardés. Méthode : pour chaque os, la rotation
// du vrai boxeur par rapport à sa pose de repos (en T) est appliquée à notre os, mis lui aussi en T.
import fs from "fs";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Vector3, Quaternion, AnimationMixer } from "three";
import { MOUVEMENTS_FILMES, ATTENTE } from "../src/domain/mouvements.js";
const DOSSIER = process.argv[2], SORTIE = process.argv[3] ?? "src/assets/mouvements.json";
const CLIPS = process.env.CLIPS ? process.env.CLIPS.split(",") : [...new Set([ATTENTE, ...Object.values(MOUVEMENTS_FILMES).map((m) => m.clip)])];
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const glb = await new GLTFLoader().parseAsync(ab(fs.readFileSync(process.env.CORPS ?? "src/assets/boxeur.glb")), "");
const T = glb.scene; T.updateMatrixWorld(true);
const OS = ["Hips","Spine","Spine1","Spine2","Neck","Head","LeftShoulder","LeftArm","LeftForeArm","LeftHand","RightShoulder","RightArm","RightForeArm","RightHand","LeftUpLeg","LeftLeg","LeftFoot","LeftToeBase","RightUpLeg","RightLeg","RightFoot","RightToeBase"];
const ENFANT = { Spine:"Spine1", Spine1:"Spine2", Spine2:"Neck", Neck:"Head", LeftShoulder:"LeftArm", LeftArm:"LeftForeArm", LeftForeArm:"LeftHand", RightShoulder:"RightArm", RightArm:"RightForeArm", RightForeArm:"RightHand", LeftUpLeg:"LeftLeg", LeftLeg:"LeftFoot", LeftFoot:"LeftToeBase", LeftToeBase:"LeftToe_End", RightUpLeg:"RightLeg", RightLeg:"RightFoot", RightFoot:"RightToeBase", RightToeBase:"RightToe_End" };
const tb = Object.fromEntries(OS.concat(["LeftToe_End","RightToe_End","HeadTop_End"]).map((n) => [n, T.getObjectByName(n)]));
const wq = (o) => o.getWorldQuaternion(new Quaternion()), wp = (o) => o.getWorldPosition(new Vector3());
function setWorldQ(o, q) { o.quaternion.copy(wq(o.parent).invert().multiply(q)); o.updateMatrixWorld(true); }
function viser(o, e, dir) { const cur = wp(e).sub(wp(o)).normalize(); const q = new Quaternion().setFromUnitVectors(cur, dir.clone().normalize()); setWorldQ(o, q.multiply(wq(o))); }
const reposT = Object.fromEntries(OS.map((n) => [n, tb[n].quaternion.clone()]));
const hipsRepos = tb.Hips.position.clone();

let refSrc = null;
function charger(slug) {
  const g = new FBXLoader().parse(ab(fs.readFileSync(`${DOSSIER}/${slug}.fbx`)), "");
  g.updateMatrixWorld(true);
  const sb = Object.fromEntries(OS.concat(["LeftToe_End","RightToe_End"]).map((n) => [n, g.getObjectByName("mixamorig" + n)]));
  return { g, sb, clip: g.animations[0] };
}
// Pose T de la cible alignée sur la pose de repos de la source (directions os → enfant).
const src0 = charger(CLIPS[0]);
for (const n of OS) if (ENFANT[n] && tb[ENFANT[n]] && src0.sb[ENFANT[n]]) viser(tb[n], tb[ENFANT[n]], wp(src0.sb[ENFANT[n]]).sub(wp(src0.sb[n])));
T.updateMatrixWorld(true);
const tRest = Object.fromEntries(OS.map((n) => [n, wq(tb[n])]));
const hauteurT = wp(tb.Hips).y, hipsRestW = wp(tb.Hips);

const FPS = 30, out = { fps: FPS, os: OS, clips: {} };
const b64 = (arr) => Buffer.from(arr.buffer).toString("base64");
for (const slug of CLIPS) {
  const { g, sb, clip } = charger(slug);
  const sRest = Object.fromEntries(OS.map((n) => [n, wq(sb[n])]));
  const sHips0 = wp(sb.Hips), k = hauteurT / sHips0.y;
  const mixer = new AnimationMixer(g); mixer.clipAction(clip).play();
  const n = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const Q = new Int16Array(n * OS.length * 4), H = new Int16Array(n * 3);
  for (let f = 0; f < n; f++) {
    // pas clip.duration pile : le clip bouclerait et repartirait à 0
    mixer.setTime(Math.min(clip.duration - 1e-4, f / FPS)); g.updateMatrixWorld(true);
    // bassin
    const d = wp(sb.Hips).sub(sHips0).multiplyScalar(k);
    const cible = hipsRestW.clone().add(d);
    tb.Hips.position.copy(tb.Hips.parent.worldToLocal(cible));
    OS.forEach((nm, i) => {
      const q = wq(sb[nm]).multiply(sRest[nm].clone().invert()).multiply(tRest[nm]);
      setWorldQ(tb[nm], q);
      // Le bassin est noté dans le repère du modèle (son parent peut être tourné, ex. Z en haut) ; les autres os, en local.
      const l = i === 0 ? wq(tb[nm]) : tb[nm].quaternion; const o = (f * OS.length + i) * 4;
      Q[o] = Math.round(l.x * 32767); Q[o + 1] = Math.round(l.y * 32767); Q[o + 2] = Math.round(l.z * 32767); Q[o + 3] = Math.round(l.w * 32767);
    });
    const p = wp(tb.Hips); H[f * 3] = Math.round(p.x * 10000); H[f * 3 + 1] = Math.round(p.y * 10000); H[f * 3 + 2] = Math.round(p.z * 10000);
  }
  out.clips[slug] = { n, q: b64(Q), h: b64(H) };
  process.stderr.write(`${slug} ${n}\n`);
}
fs.writeFileSync(SORTIE, JSON.stringify(out));
