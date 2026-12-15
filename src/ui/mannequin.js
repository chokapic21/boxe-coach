// Boxeur « mannequin » (5.18) : le modèle fourni par l'utilisateur (src/assets/mannequin.glb), fait de pièces
// rigides sans squelette (tête, buste, bras, avant-bras + gant, cuisses, tibias, chaussures).
// Chaque pièce est rattachée à une articulation et suit nos poses (domain/animation.js) :
// bassin et buste tournés comme les nôtres, bras et jambes par cinématique inverse aux longueurs du modèle.
import { Vector3, Quaternion, Matrix4, Group, Box3, Mesh, MeshStandardMaterial, Color, BufferAttribute } from "three";

const NOS = { bras: 0.3, avantBras: 0.28, cuisse: 0.45, tibia: 0.44 };
const Y = new Vector3(0, 1, 0);
const OR = new Color(0xd6ad4c);
/** Taille voulue du modèle (il mesure 2,23 m dans le fichier). */
const HAUTEUR = 1.78;

/** Pièces du modèle, par morceau du corps. X = L ou R. */
const MORCEAUX = {
  bassin: ["Pelvis", "Hip_L", "Hip_R", "Boxing_trunks", "Waistband", "Red_waist_trim"],
  buste: ["Torso", "Chest_left", "Chest_right", "Abdomen", "Ab_segment_1.43", "Ab_segment_1.34", "Ab_segment_1.25", "Oblique_L", "Oblique_R", "Deltoid_L", "Deltoid_R"],
  tete: ["Head_smooth_faceless", "Neck"],
  bras: ["Upper_arm_X", "Biceps_X", "Triceps_X"],
  avantBras: ["Elbow_X", "Forearm_X", "Wrist_X", "Red_glove_X", "Glove_cuff_X", "Glove_white_badge_X"],
  cuisse: ["Thigh_X", "Quadriceps_X", "Trunk_leg_X", "Trunk_stripe_X"],
  tibia: ["Knee_X", "Shin_X", "Calf_X", "Boot_upper_X"],
  pied: ["Boot_X", "Boot_sole_X", "Lace_X0", "Lace_X1", "Lace_X2", "Lace_X3"],
};

/** Coude ou genou : position du milieu pour aller de `racine` à `cible`, plié vers `pole`. */
export function ik2(racine, cible, l1, l2, pole) {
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

/** Repère orthonormé (axe, référence) → matrice de rotation. */
function repere(axe, ref) {
  const a = axe.clone().normalize();
  const r = ref.clone().addScaledVector(a, -ref.dot(a));
  if (r.lengthSq() < 1e-8) r.copy(Math.abs(a.y) < 0.9 ? Y : new Vector3(1, 0, 0)).addScaledVector(a, -(Math.abs(a.y) < 0.9 ? a.y : a.x));
  r.normalize();
  const c = new Vector3().crossVectors(a, r);
  return new Matrix4().makeBasis(a, r, c);
}
/** Rotation qui amène le repère de repos (axe0, ref0) sur le repère voulu (axe, ref). */
function rotation(axe0, ref0, axe, ref) {
  const m = repere(axe, ref).multiply(repere(axe0, ref0).transpose());
  return new Quaternion().setFromRotationMatrix(m);
}
const perp = (v, a) => v.clone().addScaledVector(a, -v.dot(a));

/** Axe principal d'un nuage de points (cylindres du modèle) : renvoie les deux bouts. */
function bouts(geo) {
  const p = geo.attributes.position, n = p.count, c = new Vector3(), v = new Vector3();
  for (let i = 0; i < n; i++) c.add(v.fromBufferAttribute(p, i));
  c.divideScalar(n);
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).sub(c);
    const a = [v.x, v.y, v.z];
    for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) cov[r * 3 + s] += a[r] * a[s];
  }
  let ax = new Vector3(0.3, 1, 0.2);
  for (let k = 0; k < 40; k++) {
    ax = new Vector3(
      cov[0] * ax.x + cov[1] * ax.y + cov[2] * ax.z,
      cov[3] * ax.x + cov[4] * ax.y + cov[5] * ax.z,
      cov[6] * ax.x + cov[7] * ax.y + cov[8] * ax.z,
    ).normalize();
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const t = v.fromBufferAttribute(p, i).sub(c).dot(ax); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const A = c.clone().addScaledVector(ax, lo), B = c.clone().addScaledVector(ax, hi);
  return A.y > B.y ? [A, B] : [B, A]; // [haut, bas]
}

export class Mannequin {
  /** @param gltf le modèle chargé (GLTFLoader) */
  constructor(gltf) {
    this.gantsPropres = true;
    this.racine = new Group();
    const meshes = {};
    gltf.scene.updateMatrixWorld(true);
    // Le fichier est « z en haut », face vers −y : on passe en y haut, face vers l'adversaire (+x), à la bonne taille.
    const box0 = new Box3().setFromObject(gltf.scene);
    const k = HAUTEUR / (box0.max.z - box0.min.z);
    const conv = new Matrix4().makeRotationY(Math.PI / 2).multiply(new Matrix4().makeRotationX(-Math.PI / 2)).premultiply(new Matrix4().makeScale(k, k, k));
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(conv);
      g.computeVertexNormals();
      // Couleurs du fichier écrites en sRGB : on les repasse en linéaire (sinon rouge délavé, peau pâle).
      const col = g.attributes.color;
      if (col) {
        const f = new Float32Array(col.count * 3), c = new Color();
        for (let i = 0; i < col.count; i++) { c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).convertSRGBToLinear(); f.set([c.r, c.g, c.b], i * 3); }
        g.setAttribute("color", new BufferAttribute(f, 3));
      }
      meshes[o.name] = { geo: g, nom: o.name };
    });
    // Côté avant (orthodoxe) = −z après conversion = pièces « _R » du fichier.
    const nomCote = (n, c) => n.replace("X", c === "Av" ? "R" : "L");
    const centre = (n) => { meshes[n].geo.computeBoundingBox(); return meshes[n].geo.boundingBox.getCenter(new Vector3()); };
    const boite = (n) => { meshes[n].geo.computeBoundingBox(); return meshes[n].geo.boundingBox; };
    const R = {}; // articulations au repos
    for (const c of ["Av", "Ar"]) {
      const n = (x) => nomCote(x, c);
      const [ep] = bouts(meshes[n("Upper_arm_X")].geo);
      const [hanche] = bouts(meshes[n("Thigh_X")].geo);
      const [, cheville] = bouts(meshes[n("Shin_X")].geo);
      const b = boite(n("Boot_X"));
      R[`e${c}`] = ep; R[`coude${c}`] = centre(n("Elbow_X")); R[`gant${c}`] = centre(n("Red_glove_X"));
      R[`h${c}`] = hanche; R[`genou${c}`] = centre(n("Knee_X")); R[`cheville${c}`] = cheville;
      R[`orteil${c}`] = new Vector3(b.max.x, b.min.y + 0.04, (b.min.z + b.max.z) / 2);
    }
    const bn = boite("Neck");
    R.cou = new Vector3((bn.min.x + bn.max.x) / 2, bn.min.y, (bn.min.z + bn.max.z) / 2);
    R.bassin = new Vector3().addVectors(R.hAv, R.hAr).multiplyScalar(0.5);
    R.sol = new Box3().setFromBufferAttribute(meshes.Boot_sole_R.geo.attributes.position).min.y;
    this.R = R;
    const L = (a, b) => R[a].distanceTo(R[b]);
    this.long = { bras: L("eAv", "coudeAv"), avantBras: L("coudeAv", "gantAv"), cuisse: L("hAv", "genouAv"), tibia: L("genouAv", "chevilleAv") };
    this.kJ = (this.long.cuisse + this.long.tibia) / (NOS.cuisse + NOS.tibia);
    this.kB = (this.long.bras + this.long.avantBras) / (NOS.bras + NOS.avantBras);

    // Matières : peau satinée, cuir des gants et chaussures brillant, poignet du gant avant doré.
    const matiere = (nom) => {
      const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
      if (/glove|Boot(?!_sole)|cuff/i.test(nom)) m.roughness = 0.35;
      if (/trunk|Trunk|Waist|trim/i.test(nom)) m.roughness = 0.42;
      if (nom === "Glove_cuff_R") { m.vertexColors = false; m.color = OR.clone(); m.metalness = 0.6; m.roughness = 0.3; }
      return m;
    };
    // Pivots : chaque morceau tourne autour de son articulation.
    const pivots = {};
    const creer = (cle, noms, ancre) => {
      const pivot = new Group();
      for (const nom of noms) {
        const m = meshes[nom];
        if (!m) continue;
        const g = m.geo.clone().translate(-ancre.x, -ancre.y, -ancre.z);
        const mesh = new Mesh(g, matiere(nom));
        mesh.castShadow = true; mesh.name = nom;
        pivot.add(mesh);
      }
      this.racine.add(pivot);
      pivots[cle] = pivot;
    };
    creer("bassin", MORCEAUX.bassin, R.bassin);
    creer("buste", MORCEAUX.buste, R.bassin);
    creer("tete", MORCEAUX.tete, R.cou);
    for (const c of ["Av", "Ar"]) {
      const n = (l) => l.map((x) => nomCote(x, c));
      creer(`bras${c}`, n(MORCEAUX.bras), R[`e${c}`]);
      creer(`avantBras${c}`, n(MORCEAUX.avantBras), R[`coude${c}`]);
      creer(`cuisse${c}`, n(MORCEAUX.cuisse), R[`h${c}`]);
      creer(`tibia${c}`, n(MORCEAUX.tibia), R[`genou${c}`]);
      creer(`pied${c}`, n(MORCEAUX.pied), R[`cheville${c}`]);
    }
    this.pivots = pivots;
    this.poings = { gantAv: { poing: R.gantAv.clone(), coude: R.coudeAv.clone() }, gantAr: { poing: R.gantAr.clone(), coude: R.coudeAr.clone() } };
  }

  /**
   * Pose le corps. P : nos articulations (Vector3), repère du boxeur orthodoxe (x vers l'adversaire, côté avant vers −z).
   */
  poser(P) {
    const { R, pivots: Pv, kJ, kB, long } = this;
    const placer = (cle, pos, q) => { Pv[cle].position.copy(pos); Pv[cle].quaternion.copy(q); };
    const decal = R.chevilleAv.y - 0.08 * kJ;
    const S = (v) => new Vector3(v.x * kJ, v.y * kJ + decal, v.z * kJ);
    // Bassin et buste.
    const centreH = new Vector3().addVectors(P.hAv, P.hAr).multiplyScalar(0.5);
    const centreE = new Vector3().addVectors(P.eAv, P.eAr).multiplyScalar(0.5);
    const latH = new Vector3().subVectors(P.hAv, P.hAr).normalize();
    const latE = new Vector3().subVectors(P.eAv, P.eAr).normalize();
    const dos = new Vector3().subVectors(centreE, centreH).normalize();
    const lat0 = new Vector3(0, 0, -1);
    const qBassin = rotation(Y, lat0, Y.clone().lerp(dos, 0.5), latH);
    const qBuste = rotation(Y, lat0, dos, latE);
    const bassin = S(centreH);
    placer("bassin", bassin, qBassin);
    placer("buste", bassin, qBuste);
    const ou = (q, repos, origine) => repos.clone().sub(R.bassin).applyQuaternion(q).add(origine);
    const cou = ou(qBuste, R.cou, bassin);
    // Tête : suit le buste, regarde un peu plus l'adversaire, penche comme la nôtre.
    const axeTete = new Vector3().subVectors(P.tete, P.cou).normalize().lerp(dos, 0.3);
    const latTete = latE.clone().multiplyScalar(0.4).add(lat0.clone().multiplyScalar(0.6));
    placer("tete", cou, rotation(Y, lat0, axeTete, latTete));
    // Bras : la cible du gant part de l'épaule du modèle (même allonge relative que chez nous).
    const poings = {};
    for (const c of ["Av", "Ar"]) {
      const epaule = ou(qBuste, R[`e${c}`], bassin);
      const versGant = new Vector3().subVectors(P[`gant${c}`], P[`e${c}`]).multiplyScalar(kB);
      const pole = new Vector3().subVectors(P[`coude${c}`], new Vector3().addVectors(P[`e${c}`], P[`gant${c}`]).multiplyScalar(0.5));
      const r = ik2(epaule, epaule.clone().add(versGant), long.bras, long.avantBras, pole);
      const haut = new Vector3().subVectors(r.milieu, epaule).normalize();
      const bas = new Vector3().subVectors(r.bout, r.milieu).normalize();
      const axe0 = new Vector3().subVectors(R[`coude${c}`], R[`e${c}`]).normalize();
      const axe1 = new Vector3().subVectors(R[`gant${c}`], R[`coude${c}`]).normalize();
      // Biceps vers le pli du coude (ou vers le haut, bras tendu) ; dos du gant vers le haut et l'avant.
      const pli = perp(bas, haut).add(perp(new Vector3(0.3, 0.6, 0), haut).multiplyScalar(0.12));
      placer(`bras${c}`, epaule, rotation(axe0, new Vector3(1, 0, 0), haut, pli));
      placer(`avantBras${c}`, r.milieu, rotation(axe1, new Vector3(1, 0, 0), bas, new Vector3(1, 1, 0)));
      poings[`gant${c}`] = { poing: r.bout.clone(), coude: r.milieu.clone() };
    }
    this.poings = poings;
    // Jambes : chevilles où sont les nôtres, genoux pliés vers l'avant, pointe du pied dans notre direction.
    for (const c of ["Av", "Ar"]) {
      const hanche = ou(qBassin, R[`h${c}`], bassin);
      const cheville = S(P[`cheville${c}`]);
      const pole = new Vector3().subVectors(P[`genou${c}`], new Vector3().addVectors(P[`h${c}`], P[`cheville${c}`]).multiplyScalar(0.5));
      if (pole.lengthSq() < 1e-6) pole.set(1, 0, 0);
      const r = ik2(hanche, cheville, long.cuisse, long.tibia, pole);
      const haut = new Vector3().subVectors(r.milieu, hanche).normalize();
      const bas = new Vector3().subVectors(r.bout, r.milieu).normalize();
      const genou = pole.clone().add(new Vector3(0.2, 0, 0));
      placer(`cuisse${c}`, hanche, rotation(new Vector3().subVectors(R[`genou${c}`], R[`h${c}`]), new Vector3(1, 0, 0), haut, genou));
      placer(`tibia${c}`, r.milieu, rotation(new Vector3().subVectors(R[`cheville${c}`], R[`genou${c}`]), new Vector3(1, 0, 0), bas, genou));
      const pointe = new Vector3().subVectors(P[`orteil${c}`], P[`cheville${c}`]);
      placer(`pied${c}`, r.bout, rotation(new Vector3().subVectors(R[`orteil${c}`], R[`cheville${c}`]), Y, pointe, Y));
    }
  }
}
