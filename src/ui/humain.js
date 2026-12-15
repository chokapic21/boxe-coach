// Boxeur humain réaliste (5.18) : un corps MakeHuman (domaine public, fabriqué avec l'outil ara3d, voir README)
// que l'on fait bouger avec les articulations calculées par domain/animation.js.
// Les os du modèle sont orientés un par un : bassin, colonne qui se tord, tête qui regarde l'adversaire,
// bras et jambes par cinématique inverse à deux segments (longueurs du modèle), pieds selon la pointe.
import { Vector3, Quaternion, Group, Box3, MeshPhysicalMaterial, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as clonerSquelette } from "three/examples/jsm/utils/SkeletonUtils.js";

const NOS = { bras: 0.3, avantBras: 0.28, cuisse: 0.45, tibia: 0.44 };
const Y = new Vector3(0, 1, 0);

const promesses = new Map();
/** Charge chaque modèle une seule fois (le service worker le garde ensuite pour le hors-ligne). */
export function chargerHumain(url) {
  if (!promesses.has(url)) promesses.set(url, new GLTFLoader().loadAsync(url).catch((e) => { promesses.delete(url); throw e; }));
  return promesses.get(url);
}

const tmpQ = new Quaternion(), tmpQ2 = new Quaternion(), tmpV = new Vector3(), tmpV2 = new Vector3();
const posMonde = (o, v = new Vector3()) => o.getWorldPosition(v);

/** Tourne un os dans le repère du monde (q appliqué par-dessus son orientation actuelle). */
function tournerMonde(os, q) {
  const parent = os.parent;
  const qMonde = os.getWorldQuaternion(new Quaternion());
  const qParent = parent.getWorldQuaternion(new Quaternion());
  os.quaternion.copy(qParent.invert().multiply(q.clone().multiply(qMonde)));
  os.updateMatrixWorld(true);
}

/** Oriente l'os pour que la direction os → enfant devienne `dir` (fraction f du chemin). */
function viser(os, enfant, dir, f = 1) {
  const a = posMonde(os), b = posMonde(enfant, tmpV2);
  const cur = b.sub(a).normalize();
  const q = new Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
  if (f < 1) q.slerp(new Quaternion(), 1 - f);
  tournerMonde(os, q);
}

/** Tourne l'os autour de `axe` pour amener le vecteur `cur` (latéral actuel) sur `voulu`. */
function tordre(os, axe, cur, voulu, f = 1) {
  const n = axe.clone().normalize();
  const c = cur.clone().addScaledVector(n, -cur.dot(n)).normalize();
  const v = voulu.clone().addScaledVector(n, -voulu.dot(n)).normalize();
  let ang = Math.atan2(new Vector3().crossVectors(c, v).dot(n), c.dot(v));
  if (!Number.isFinite(ang)) return;
  tournerMonde(os, new Quaternion().setFromAxisAngle(n, ang * f));
}

/** Coude ou genou : position du milieu pour aller de `racine` à `cible`, plié vers `pole`. */
function ik2(racine, cible, l1, l2, pole) {
  const d = new Vector3().subVectors(cible, racine);
  let L = Math.min(d.length(), l1 + l2 - 1e-4);
  L = Math.max(L, Math.abs(l1 - l2) + 1e-4);
  const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (p.lengthSq() < 1e-8) p.set(0, -1, 0);
  return { milieu: racine.clone().addScaledVector(dir, a).addScaledVector(p.normalize(), h), bout: racine.clone().addScaledVector(dir, L) };
}

export class Humain {
  /** @param gltf résultat de chargerHumain */
  constructor(gltf) {
    this.racine = new Group();
    const modele = clonerSquelette(gltf.scene);
    // Le modèle regarde vers +z : on le tourne vers l'adversaire (+x). Son côté gauche passe vers −z = côté avant.
    modele.rotation.y = Math.PI / 2;
    this.racine.add(modele);
    this.modele = modele;
    const os = {};
    // Style « silhouette » : un corps humain lisse d'une seule matière, sans visage ni cheveux,
    // short noir satiné à ceinture or, chaussures noires.
    const M = {
      peau: new MeshPhysicalMaterial({ color: 0x3d3024, roughness: 0.34, metalness: 0.45, sheen: 1, sheenRoughness: 0.4, sheenColor: 0xc9a05a, clearcoat: 0.7, clearcoatRoughness: 0.25 }),
      short: new MeshPhysicalMaterial({ color: 0x0e0c0a, roughness: 0.62, sheen: 1, sheenRoughness: 0.5, sheenColor: 0x5a4a30 }),
      or: new MeshPhysicalMaterial({ color: 0xd6ad4c, roughness: 0.3, metalness: 0.7 }),
      chaussure: new MeshStandardMaterial({ color: 0x100e0b, roughness: 0.4 }),
    };
    const matiere = (nom) => /^Skin$/.test(nom) ? M.peau
      : /shorts fabric/i.test(nom) ? M.short
      : /waistband|drawstring/i.test(nom) ? M.or
      : /stitching/i.test(nom) ? M.short
      : /Sneaker laces/i.test(nom) ? M.or
      : /Sneaker/i.test(nom) ? M.chaussure : null;
    modele.traverse((o) => {
      if (o.isBone) os[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.frustumCulled = false;
        const m = matiere(o.material.name);
        if (m) o.material = m;
        else o.visible = false; // yeux, sourcils, cils, détails de peau
      }
    });
    this.os = os;
    for (const b of Object.values(os)) b.userData.repos = b.quaternion.clone();
    this.racine.updateMatrixWorld(true);
    const L = (a, b) => posMonde(os[a]).distanceTo(posMonde(os[b]));
    this.long = {
      bras: L("LeftArm", "LeftForeArm"), avantBras: L("LeftForeArm", "LeftHand"),
      cuisse: L("LeftUpLeg", "LeftLeg"), tibia: L("LeftLeg", "LeftFoot"),
    };
    this.echelleJambes = (this.long.cuisse + this.long.tibia) / (NOS.cuisse + NOS.tibia);
    this.echelleBras = (this.long.bras + this.long.avantBras) / (NOS.bras + NOS.avantBras);
    this.hanchesRepos = posMonde(os.Hips).clone();
    this.basPied = new Box3().setFromObject(modele).min.y;
    this.chevilleRepos = posMonde(os.LeftFoot).y - this.basPied;
    // Orientation de la tête au repos (regarde l'adversaire).
    this.teteRepos = os.Head.getWorldQuaternion(new Quaternion());
  }

  /** Main du modèle (pour y attacher un gant). */
  main(cote) { return this.os[cote === "Av" ? "LeftHand" : "RightHand"]; }

  /**
   * Pose le corps. P : nos articulations (Vector3), repère du boxeur orthodoxe (x vers l'adversaire, côté avant vers −z).
   */
  poser(P) {
    const { os } = this;
    for (const b of Object.values(os)) b.quaternion.copy(b.userData.repos);
    const kJ = this.echelleJambes, kB = this.echelleBras;
    // Cibles à l'échelle du modèle. La cheville du modèle est plus haute ou plus basse que la nôtre : on corrige.
    const decalCheville = this.chevilleRepos - 0.08 * kJ;
    const S = (v, dy = 0) => new Vector3(v.x * kJ, v.y * kJ + dy, v.z * kJ);
    // Bassin : position et orientation (axe des hanches, haut vers le cou).
    const centreH = new Vector3().addVectors(P.hAv, P.hAr).multiplyScalar(0.5);
    const hanches = os.Hips;
    const cible = S(centreH, decalCheville + this.basPied);
    const parent = hanches.parent;
    parent.updateMatrixWorld(true);
    hanches.position.copy(parent.worldToLocal(cible.clone()));
    hanches.updateMatrixWorld(true);
    const latH = new Vector3().subVectors(P.hAv, P.hAr).normalize();
    const latE = new Vector3().subVectors(P.eAv, P.eAr).normalize();
    const centreE = new Vector3().addVectors(P.eAv, P.eAr).multiplyScalar(0.5);
    const dos = new Vector3().subVectors(centreE, centreH).normalize();
    const lateralModele = (g, d) => new Vector3().subVectors(posMonde(os[g]), posMonde(os[d]));
    viser(hanches, os.Spine, dos, 0.5);
    tordre(hanches, Y, lateralModele("LeftUpLeg", "RightUpLeg"), latH);
    // Colonne : chaque vertèbre prend une part de la flexion et de la torsion jusqu'aux épaules.
    const chaine = [["Spine", "Spine1", 1 / 3], ["Spine1", "Spine2", 1 / 2], ["Spine2", "Neck", 1]];
    for (const [a, b, f] of chaine) {
      viser(os[a], os[b], dos, f);
      const axe = new Vector3().subVectors(posMonde(os[b]), posMonde(os[a])).normalize();
      tordre(os[a], axe, lateralModele("LeftArm", "RightArm"), latE, f);
    }
    // Tête : regarde l'adversaire, menton rentré, suit un peu le buste.
    const avant = new Vector3().crossVectors(latE, dos).multiplyScalar(-1);
    if (avant.x < 0) avant.multiplyScalar(-1);
    const lacet = Math.atan2(-avant.z, avant.x) * 0.3;
    const penche = new Vector3().subVectors(P.tete, P.cou);
    const qTete = new Quaternion().setFromAxisAngle(Y, lacet)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -0.16 + penche.x * 0.6))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), penche.z * 1.5));
    const voulu = qTete.multiply(this.teteRepos);
    const qp = os.Head.parent.getWorldQuaternion(new Quaternion());
    os.Head.quaternion.copy(qp.invert().multiply(voulu));
    os.Head.updateMatrixWorld(true);
    // Bras : la cible du gant est prise depuis l'épaule du modèle (même allonge relative que chez nous).
    for (const c of ["Av", "Ar"]) {
      const g = c === "Av" ? "Left" : "Right";
      // La clavicule suit un peu le bras (épaule qui monte et avance) : pas d'épaule pointue quand le bras se lève.
      if (os[`${g}Shoulder`]) {
        const vers = new Vector3().subVectors(P[`coude${c}`], P[`e${c}`]).normalize();
        const clav = new Vector3().subVectors(posMonde(os[`${g}Arm`]), posMonde(os[`${g}Shoulder`])).normalize();
        viser(os[`${g}Shoulder`], os[`${g}Arm`], clav.lerp(vers, 0.35).normalize(), 0.5);
      }
      const epaule = posMonde(os[`${g}Arm`]);
      const versGant = new Vector3().subVectors(P[`gant${c}`], P[`e${c}`]).multiplyScalar(kB);
      const coude = new Vector3().subVectors(P[`coude${c}`], new Vector3().addVectors(P[`e${c}`], P[`gant${c}`]).multiplyScalar(0.5));
      const r = ik2(epaule, epaule.clone().add(versGant), this.long.bras, this.long.avantBras, coude);
      viser(os[`${g}Arm`], os[`${g}ForeArm`], new Vector3().subVectors(r.milieu, epaule));
      viser(os[`${g}ForeArm`], os[`${g}Hand`], new Vector3().subVectors(r.bout, r.milieu));
      // Poing dans l'axe de l'avant-bras.
      const qAvantBras = os[`${g}ForeArm`].getWorldQuaternion(new Quaternion());
      const qpm = os[`${g}Hand`].parent.getWorldQuaternion(new Quaternion());
      os[`${g}Hand`].quaternion.copy(qpm.invert().multiply(qAvantBras));
      // La main est cachée dans le gant : on la replie pour que les doigts ne percent pas le cuir.
      os[`${g}Hand`].scale.setScalar(0.55);
      os[`${g}Hand`].updateMatrixWorld(true);
    }
    // Jambes : cheville posée où la nôtre est, genou plié vers l'avant.
    for (const c of ["Av", "Ar"]) {
      const g = c === "Av" ? "Left" : "Right";
      const hanche = posMonde(os[`${g}UpLeg`]);
      const cheville = S(P[`cheville${c}`], decalCheville + this.basPied);
      const genou = new Vector3().subVectors(P[`genou${c}`], new Vector3().addVectors(P[`h${c}`], P[`cheville${c}`]).multiplyScalar(0.5));
      if (genou.lengthSq() < 1e-6) genou.set(1, 0, 0);
      const r = ik2(hanche, cheville, this.long.cuisse, this.long.tibia, genou);
      viser(os[`${g}UpLeg`], os[`${g}Leg`], new Vector3().subVectors(r.milieu, hanche));
      viser(os[`${g}Leg`], os[`${g}Foot`], new Vector3().subVectors(r.bout, r.milieu));
      // Pied : pointe dans notre direction, talon levé quand le nôtre l'est.
      if (os[`${g}ToeBase`]) {
        const d = new Vector3().subVectors(P[`orteil${c}`], P[`cheville${c}`]);
        viser(os[`${g}Foot`], os[`${g}ToeBase`], d);
      }
    }
  }
}
