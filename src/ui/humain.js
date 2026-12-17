// Boxeur humain réaliste (5.18) : un corps MakeHuman (domaine public, fabriqué avec l'outil ara3d, voir README)
// que l'on fait bouger avec les articulations calculées par domain/animation.js.
// Les os du modèle sont orientés un par un : bassin, colonne qui se tord, tête qui regarde l'adversaire,
// bras et jambes par cinématique inverse à deux segments (longueurs du modèle), pieds selon la pointe.
import { Vector3, Quaternion, Group, Box3, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, BufferAttribute, CanvasTexture, SRGBColorSpace } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as clonerSquelette } from "three/examples/jsm/utils/SkeletonUtils.js";

const NOS = { bras: 0.3, avantBras: 0.28, cuisse: 0.45, tibia: 0.44 };
const Y = new Vector3(0, 1, 0);

const promesses = new Map();
/** Charge chaque modèle une seule fois (le service worker le garde ensuite pour le hors-ligne). */
export function chargerHumain(url) {
  // url peut aussi être le fichier déjà en mémoire (ArrayBuffer), pour une page qui l'embarque.
  const charger = () => (url instanceof ArrayBuffer ? new GLTFLoader().parseAsync(url, "") : new GLTFLoader().loadAsync(url));
  if (!promesses.has(url)) promesses.set(url, charger().catch((e) => { promesses.delete(url); throw e; }));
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

/**
 * Pas de visage : les sommets de la tête sont lissés (lissage de Taubin, qui ne fait pas rétrécir)
 * jusqu'à une forme de tête douce, sans nez, yeux ni oreilles marqués.
 */
function lisserTete(modele) {
  let peau = null;
  modele.traverse((o) => { if (o.isSkinnedMesh && o.material.name === "Skin") peau = o; });
  if (!peau) return;
  const geo = peau.geometry, pos = geo.attributes.position, nor = geo.attributes.normal;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const os = peau.skeleton.bones.map((b) => b.name);
  const tete = os.indexOf("Head");
  // Tous les sommets portés par la tête (peau, yeux, bouche : le tableau est commun).
  const ids = [], poids = [];
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === tete) w += sw.getComponent(i, k);
    if (w > 0.02) { ids.push(i); poids.push(w); }
  }
  if (!ids.length) return;
  const P = ids.map((i) => new Vector3().fromBufferAttribute(pos, i));
  const boite = new Box3();
  P.forEach((q, k) => { if (poids[k] > 0.9) boite.expandByPoint(q); });
  const centre = boite.getCenter(new Vector3());
  // Rayon lissé à grande échelle : chaque point prend la moyenne (gaussienne) des rayons dans sa direction.
  const D = P.map((q) => q.clone().sub(centre)), R = D.map((d) => d.length()), U = D.map((d, k) => d.clone().divideScalar(R[k] || 1));
  const cosMin = Math.cos(0.42), s2 = 2 * 0.17 * 0.17;
  ids.forEach((i, k) => {
    let somme = 0, tot = 0;
    for (let j = 0; j < ids.length; j++) {
      const c = U[k].dot(U[j]);
      if (c < cosMin) continue;
      const a = Math.acos(Math.min(1, c)), w = Math.exp(-(a * a) / s2) * poids[j];
      somme += R[j] * w; tot += w;
    }
    const r = tot ? somme / tot : R[k];
    const f = Math.min(1, Math.max(0, (poids[k] - 0.15) * 1.6));
    const q = centre.clone().addScaledVector(U[k], R[k] + (r - R[k]) * f);
    pos.setXYZ(i, q.x, q.y, q.z);
    // normale : direction radiale, mêlée à l'ancienne près du cou
    const n0 = new Vector3().fromBufferAttribute(nor, i), n1 = U[k].clone().lerp(n0, 1 - f).normalize();
    nor.setXYZ(i, n1.x, n1.y, n1.z);
  });
  pos.needsUpdate = true; nor.needsUpdate = true;
}

/**
 * Relief des muscles : les creux de la peau (entre pectoraux, abdos, bras et épaule…) sont un peu assombris,
 * comme le ferait la lumière ambiante. Calculé une fois, sur la forme au repos, en couleurs de sommets.
 */
function ombrerCreux(modele) {
  let peau = null;
  modele.traverse((o) => { if (o.isSkinnedMesh && o.material.name === "Skin") peau = o; });
  if (!peau) return;
  const geo = peau.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, ix = geo.index;
  const n = pos.count, somme = new Float32Array(n), nb = new Uint16Array(n);
  const A = new Vector3(), B = new Vector3(), N = new Vector3();
  const lien = (a, b) => {
    A.fromBufferAttribute(pos, a); B.fromBufferAttribute(pos, b); N.fromBufferAttribute(nor, a);
    const d = B.sub(A), l = d.length() || 1;
    somme[a] += d.dot(N) / l; nb[a]++;
  };
  for (let f = 0; f < ix.count; f += 3) {
    const a = ix.getX(f), b = ix.getX(f + 1), c = ix.getX(f + 2);
    lien(a, b); lien(a, c); lien(b, a); lien(b, c); lien(c, a); lien(c, b);
  }
  let creux = Float32Array.from(somme, (v, i) => (nb[i] ? v / nb[i] : 0));
  // lissage pour des ombres douces, pas des taches
  const vois = Array.from({ length: n }, () => []);
  for (let f = 0; f < ix.count; f += 3) { const t = [ix.getX(f), ix.getX(f + 1), ix.getX(f + 2)]; for (const a of t) for (const b of t) if (a !== b) vois[a].push(b); }
  for (let it = 0; it < 6; it++) creux = Float32Array.from(creux, (v, i) => { const vs = vois[i]; if (!vs.length) return v; let m = v; for (const j of vs) m += creux[j]; return m / (vs.length + 1); });
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 1 - Math.min(0.42, Math.max(0, creux[i]) * 7) + Math.min(0.06, Math.max(0, -creux[i]) * 0.6);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  const attr = new BufferAttribute(col, 3);
  modele.traverse((o) => { if (o.isMesh && o.geometry.attributes.position === pos) o.geometry.setAttribute("color", attr); });
}

/**
 * Copie de la texture du corps où le short (les zones colorées) prend une autre teinte (0-360°) :
 * sert à l'adversaire en bleu (5.22). Le gris du corps ne change pas.
 */
function texteRecoloree(map, teinte) {
  const img = map.image, c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max === 0 || (max - min) / max < 0.25) continue;
    // même luminosité et saturation, autre teinte
    const v = max, s = (max - min) / max, h = teinte / 60, k = (n) => (n + h) % 6;
    const f = (n) => v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
    p[i] = f(5) * 255; p[i + 1] = f(3) * 255; p[i + 2] = f(1) * 255;
  }
  x.putImageData(d, 0, 0);
  const t = new CanvasTexture(c);
  t.flipY = map.flipY; t.colorSpace = SRGBColorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT;
  return t;
}

export class Humain {
  /** @param gltf résultat de chargerHumain @param o.teinte teinte du short (degrés), pour un deuxième boxeur */
  constructor(gltf, { teinte = null } = {}) {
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
      peau: new MeshPhysicalMaterial({ vertexColors: true, color: 0x8f8e8b, roughness: 0.6, metalness: 0, sheen: 0.3, sheenRoughness: 0.6, sheenColor: 0xffffff, clearcoat: 0.08, clearcoatRoughness: 0.6 }),
      short: new MeshPhysicalMaterial({ color: 0xb4862a, roughness: 0.38, metalness: 0.15, sheen: 1, sheenRoughness: 0.35, sheenColor: 0xffd890, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      or: new MeshPhysicalMaterial({ color: 0x15120e, roughness: 0.5 }),
      chaussure: new MeshPhysicalMaterial({ color: 0x0c0a08, roughness: 0.5, sheen: 0.25, sheenColor: 0x5a4a30, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    };
    const matiere = (nom) => /^(Skin|Eyes)$/.test(nom) ? M.peau
      : /shorts fabric/i.test(nom) ? M.short
      : /waistband/i.test(nom) ? M.or
      : /stitching/i.test(nom) ? M.short
      : /Sneaker laces/i.test(nom) ? M.or
      : /Sneaker|Shoes|Boot/i.test(nom) ? M.chaussure : null;
    // Corps avec ses propres textures (Quaternius : relief des muscles dans la carte de normales) ou corps lisse (MakeHuman).
    let texture = null;
    modele.traverse((o) => { if (o.isMesh && o.material.name === "Skin" && o.material.map) texture = o.material; });
    if (texture) M.peau = new MeshPhysicalMaterial({ map: teinte == null ? texture.map : texteRecoloree(texture.map, teinte), normalMap: texture.normalMap, roughness: 0.62, metalness: 0, sheen: 0.15, sheenRoughness: 0.6, sheenColor: 0xffffff, clearcoat: 0.06, clearcoatRoughness: 0.5 });
    lisserTete(modele);
    if (!texture) ombrerCreux(modele);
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
    // Passage du repère du modèle à celui du parent du bassin (fixe : ce parent ne bouge jamais).
    modele.updateMatrixWorld(true);
    const mParent = new Matrix4().copy(modele.matrixWorld).invert().multiply(os.Hips.parent.matrixWorld);
    const qParent = new Quaternion(); mParent.decompose(new Vector3(), qParent, new Vector3());
    this.parentBassin = { m: mParent.clone().invert(), q: qParent.invert() };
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
    // Hauteur du crâne au-dessus de l'os de la tête (pour poser un casque).
    this.hautTete = new Box3().setFromObject(modele).max.y - posMonde(os.Head).y;
    // Écart des hanches (pour habiller le bassin d'un short ample).
    this.largeurHanches = posMonde(os.LeftUpLeg).distanceTo(posMonde(os.RightUpLeg));
  }

  /**
   * Pose filmée (domain/mouvements.js) : chaque os reçoit directement son orientation enregistrée.
   * @param pose { q: Float32Array (x,y,z,w par os), h: [x,y,z] bassin } @param noms noms des os, dans l'ordre de q
   */
  poserFilme(pose, noms) {
    const { os } = this;
    noms.forEach((n, i) => { const b = os[n]; if (b) b.quaternion.set(pose.q[i * 4], pose.q[i * 4 + 1], pose.q[i * 4 + 2], pose.q[i * 4 + 3]); });
    // Le bassin est donné dans le repère du modèle : on le ramène dans celui de son parent.
    os.Hips.quaternion.premultiply(this.parentBassin.q);
    os.Hips.position.set(pose.h[0], pose.h[1], pose.h[2]).applyMatrix4(this.parentBassin.m);
    for (const g of ["Left", "Right"]) os[`${g}Hand`].scale.setScalar(0.45);
    this.racine.updateMatrixWorld(true);
  }

  /** Tourne un os dans le repère du monde (réaction à un coup, par exemple) ; ses enfants suivent. */
  tournerOs(nom, axe, angle) {
    if (!angle) return;
    this.racine.updateMatrixWorld(true);
    tournerMonde(this.os[nom], new Quaternion().setFromAxisAngle(axe, angle));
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
      os[`${g}Hand`].scale.setScalar(0.45);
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
