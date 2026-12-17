// Boxeur en 3D (5.18) : un corps humain modelé à partir des articulations calculées par domain/animation.js
// (bassin, buste qui se tord, bras et jambes musclés, tête, gants de cuir, chaussures), éclairé comme sur un ring.
// Pas d'effets de dessin animé : seul un éclat discret marque l'arrivée du coup.
// Rendu WebGL avec three.js ; la fausse garde est le reflet exact de l'image (comme dans le dessin plat).
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Mesh, Group, Vector3, Quaternion, Matrix4,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, LatheGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry,
  CircleGeometry, RingGeometry, BufferGeometry, BufferAttribute, Vector2, CanvasTexture, PCFSoftShadowMap, ACESFilmicToneMapping,
  SRGBColorSpace, AdditiveBlending, DoubleSide, CatmullRomCurve3, TorusGeometry, PlaneGeometry, BoxGeometry,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PMREMGenerator } from "three";
import { sequence, poseA, vivant, articulations, VUES, ORDRE_VUES } from "../domain/animation.js";
import { chargerHumain, Humain } from "./humain.js";
import { decoder, programme, instant, echantillon, ATTENTE } from "../domain/mouvements.js";
import { COUPS, avecSac, avancer, vitesseRalenti, Sac, titreEnchainement, clesAppui, appui, PLANS, plansDuClip, planA, cibleEnAttente, distancePlan } from "../domain/mise-en-scene.js";

/** Fichier du corps humain, servi à côté de la page (absent dans la copie artifact : le corps modelé reste). */
export const URL_HUMAIN = "boxeur.glb";
/** Mouvements filmés (capture de mouvement), servis à côté de la page. */
export const URL_MOUVEMENTS = "mouvements.json";

let promesseMouvements = null;
/** Charge une fois les mouvements filmés (ou ceux que la page embarque dans globalThis.__mouvements). */
export function chargerMouvements() {
  if (globalThis.__mouvements) return Promise.resolve(decoder(globalThis.__mouvements));
  promesseMouvements ??= fetch(URL_MOUVEMENTS).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(decoder)
    .catch((e) => { promesseMouvements = null; throw e; });
  return promesseMouvements;
}

const NOMS = { "1": "jab", "2": "direct", "3": "crochet avant", "4": "crochet arrière", "5": "uppercut avant", "6": "uppercut arrière",
  overhand: "overhand", "1c": "jab au corps", "2c": "direct au corps", blocage: "blocage", parade: "parade", retrait: "retrait", esquive: "esquive",
  rotation: "rotation", avance: "pas avant", recule: "pas arrière", "lateral-d": "pas de côté", "lateral-g": "pas de côté", pivot: "pivot", garde: "garde" };
const CHIFFRES = { "1c": "1", "2c": "2" };
const COURT = { overhand: "OH", blocage: "bloc", parade: "parade", retrait: "retrait", esquive: "esquive", rotation: "rotation", avance: "avance", recule: "recule",
  "lateral-d": "côté", "lateral-g": "côté", pivot: "pivot", garde: "garde" };
const GANT_DU_COUP = { "1": "gantAv", "3": "gantAv", "5": "gantAv", "1c": "gantAv", "2": "gantAr", overhand: "gantAr", "4": "gantAr", "6": "gantAr", "2c": "gantAr" };

/** Le navigateur sait-il dessiner en 3D ? */
export function webglDisponible() {
  try {
    const c = document.createElement("canvas");
    return !!(globalThis.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

const Y = new Vector3(0, 1, 0);
const V = (p) => new Vector3(p.x, p.y, p.z);
const posMonde = (o) => o.getWorldPosition(new Vector3());

// Matières : peau mate, cuir rouge verni, short noir, liserés or.
const matieres = () => ({
  peau: new MeshPhysicalMaterial({ color: 0xa96d48, roughness: 0.5, sheen: 0.35, sheenRoughness: 0.6, sheenColor: 0xffc4a0, clearcoat: 0.08, clearcoatRoughness: 0.5 }),
  yeux: new MeshPhysicalMaterial({ color: 0x1a120c, roughness: 0.15, clearcoat: 1 }),
  blanc: new MeshStandardMaterial({ color: 0xece6dc, roughness: 0.35 }),
  chaussette: new MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.95 }),
  cheveux: new MeshStandardMaterial({ color: 0x120d09, roughness: 0.95 }),
  sourcils: new MeshStandardMaterial({ color: 0x1d140d, roughness: 0.9 }),
  gant: new MeshPhysicalMaterial({ color: 0xc0141c, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 }),
  // Bandes de boxe et short en satin (5.23), comme dans la vidéo de démonstration.
  bande: new MeshPhysicalMaterial({ color: 0xc0151d, roughness: 0.62, sheen: 0.6, sheenRoughness: 0.5, sheenColor: 0xff6060 }),
  satin: new MeshPhysicalMaterial({ color: 0xc8141c, roughness: 0.42, sheen: 1, sheenRoughness: 0.4, sheenColor: 0xff7a7a, clearcoat: 0.12, clearcoatRoughness: 0.5, side: DoubleSide }),
  ceinture: new MeshStandardMaterial({ color: 0x9e0f15, roughness: 0.55, side: DoubleSide }),
  // Sac de frappe : cuir rouge verni, comme dans la vidéo de démonstration.
  sac: new MeshPhysicalMaterial({ color: 0xa50e16, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.18 }),
  sacHaut: new MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.5, metalness: 0.4 }),
  chaine: new MeshStandardMaterial({ color: 0x9a9a9e, roughness: 0.3, metalness: 0.9 }),
  // Gants du corps lisse : avant en or, arrière en bronze.
  gantOr: new MeshPhysicalMaterial({ color: 0xe0ac3c, roughness: 0.28, metalness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.2 }),
  gantBronze: new MeshPhysicalMaterial({ color: 0xb8862a, roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
  poignetAv: new MeshPhysicalMaterial({ color: 0xd6ad4c, roughness: 0.3, metalness: 0.6, clearcoat: 0.5 }),
  poignetAr: new MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.6 }),
  short: new MeshPhysicalMaterial({ color: 0x141110, roughness: 0.38, sheen: 1, sheenRoughness: 0.35, sheenColor: 0x6a5a40, side: DoubleSide }),
  or: new MeshPhysicalMaterial({ color: 0xd6ad4c, roughness: 0.28, metalness: 0.7 }),
  chaussure: new MeshStandardMaterial({ color: 0x0f0d0b, roughness: 0.45 }),
  semelle: new MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.7 }),
  levres: new MeshStandardMaterial({ color: 0x8a4c3a, roughness: 0.6 }),
  protege: new MeshStandardMaterial({ color: 0xd6ad4c, roughness: 0.4, metalness: 0.3 }),
});

/** Membre musclé : profil de rayons le long de l'os (0 → longueur), bouts arrondis. */
function membre(longueur, profil, mat) {
  const pts = [];
  const r0 = profil[0], r1 = profil[profil.length - 1];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new Vector2(Math.sin(a) * r0, -Math.cos(a) * r0 * 0.9)); }
  profil.forEach((r, i) => pts.push(new Vector2(r, (i / (profil.length - 1)) * longueur)));
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new Vector2(Math.cos(a) * r1, longueur + Math.sin(a) * r1 * 0.9)); }
  const m = new Mesh(new LatheGeometry(pts, 20), mat);
  m.castShadow = true;
  return m;
}

/** Place un objet dont l'axe local Y doit aller de a vers b. */
function orienter(obj, a, b) {
  const d = new Vector3().subVectors(b, a).normalize();
  obj.position.copy(a);
  obj.quaternion.setFromUnitVectors(Y, d);
}

/** Torse : anneaux elliptiques des hanches aux épaules, qui se tordent avec la rotation du buste. */
class Torse {
  constructor(mat, anneaux = 14, points = 28) {
    this.A = anneaux; this.P = points;
    const g = new BufferGeometry();
    this.pos = new Float32Array((anneaux * points + 1) * 3);
    g.setAttribute("position", new BufferAttribute(this.pos, 3));
    const idx = [];
    for (let i = 0; i < anneaux - 1; i++) for (let j = 0; j < points; j++) {
      const a = i * points + j, b = i * points + ((j + 1) % points), c = a + points, d = b + points;
      idx.push(a, c, b, b, c, d);
    }
    const haut = anneaux * points;
    for (let j = 0; j < points; j++) idx.push((anneaux - 1) * points + j, haut, (anneaux - 1) * points + ((j + 1) % points));
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new Mesh(g, mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }
  /**
   * @param niveaux [{ s, centre, lat (vers le côté avant), larg, prof, avant (bombé devant) }]
   */
  maj(niveaux, sommet) {
    const { P, pos } = this;
    let k = 0;
    for (const n of niveaux) {
      const lat = n.lat, av = n.av;
      for (let j = 0; j < P; j++) {
        const t = (j / P) * Math.PI * 2;
        const c = Math.cos(t), s = Math.sin(t);
        // Super-ellipse un peu carrée (dos plat, poitrine bombée devant).
        const ex = Math.sign(c) * Math.abs(c) ** 0.8, ez = Math.sign(s) * Math.abs(s) ** 0.9;
        const pr = n.prof * (s > 0 ? n.avant : 1);
        pos[k++] = n.centre.x + lat.x * n.larg * ex + av.x * pr * ez;
        pos[k++] = n.centre.y + lat.y * n.larg * ex + av.y * pr * ez;
        pos[k++] = n.centre.z + lat.z * n.larg * ex + av.z * pr * ez;
      }
    }
    pos[k++] = sommet.x; pos[k++] = sommet.y; pos[k++] = sommet.z;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
}

/** Halo doux de l'impact (dégradé radial, sans contour). */
function textureEclat() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,235,230,0.5)"); gr.addColorStop(1, "rgba(255,220,210,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

/** Gant de boxe : poing rembourré, pouce collé, manchette. Axe Y = direction de l'avant-bras. */
function fabriquerGant(m, avant) {
  const g = new Group();
  // Corps du gant d'un seul tenant (profil tourné puis lissé) : poignet → paume rembourrée → bout arrondi.
  const profil = [[0, 0.044], [0.03, 0.05], [0.06, 0.066], [0.095, 0.077], [0.125, 0.077], [0.15, 0.068], [0.168, 0.05], [0.178, 0.026], [0.181, 0]];
  const courbe = new CatmullRomCurve3(profil.map(([y, r]) => new Vector3(r, y, 0)));
  const poing = new Mesh(new LatheGeometry(courbe.getPoints(40).map((p) => new Vector2(Math.max(0, p.x), p.y)), 40), m.gant);
  poing.scale.set(0.94, 1, 1.18); poing.position.set(0, 0.005, 0.012);
  const pouce = new Mesh(new CapsuleGeometry(0.022, 0.06, 8, 16), m.gant);
  pouce.position.set(0.058, 0.085, 0.034); pouce.rotation.set(0.35, 0, -0.18);
  const manchette = new Mesh(new CylinderGeometry(0.046, 0.044, 0.075, 32), avant ? m.poignetAv : m.poignetAr);
  manchette.position.set(0, -0.01, 0);
  const lisere = new Mesh(new TorusGeometry(0.047, 0.004, 8, 40), m.or);
  lisere.rotation.x = Math.PI / 2; lisere.position.set(0, 0.026, 0);
  for (const x of [poing, pouce, manchette, lisere]) { x.castShadow = true; g.add(x); }
  return g;
}

/** Tête : crâne, mâchoire, nez, oreilles, cheveux courts, protège-dents. Regarde vers +x (l'adversaire). */
function fabriquerTete(m) {
  const g = new Group();
  const crane = new Mesh(new SphereGeometry(1, 32, 24), m.peau);
  crane.scale.set(0.098, 0.112, 0.088);
  const machoire = new Mesh(new SphereGeometry(1, 24, 16), m.peau);
  machoire.scale.set(0.072, 0.06, 0.07); machoire.position.set(0.026, -0.058, 0);
  const nez = new Mesh(new CapsuleGeometry(0.012, 0.03, 4, 8), m.peau);
  nez.position.set(0.094, -0.008, 0); nez.rotation.z = 0.35;
  const sourcils = new Mesh(new CapsuleGeometry(0.012, 0.09, 4, 8), m.peau);
  sourcils.position.set(0.078, 0.03, 0); sourcils.rotation.x = Math.PI / 2;
  const cheveux = new Mesh(new SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), m.cheveux);
  cheveux.scale.set(0.103, 0.118, 0.093); cheveux.position.set(-0.008, 0.006, 0); cheveux.rotation.z = 0.35;
  const levres = new Mesh(new CapsuleGeometry(0.008, 0.026, 4, 8), m.levres);
  levres.position.set(0.084, -0.056, 0); levres.rotation.x = Math.PI / 2;
  const yeux = [-1, 1].flatMap((c) => {
    const blanc = new Mesh(new SphereGeometry(0.0135, 14, 10), m.blanc); blanc.position.set(0.074, 0.012, c * 0.034);
    const pupille = new Mesh(new SphereGeometry(0.0075, 12, 8), m.yeux); pupille.position.set(0.086, 0.012, c * 0.034);
    const sourcil = new Mesh(new CapsuleGeometry(0.006, 0.026, 4, 8), m.sourcils); sourcil.position.set(0.086, 0.034, c * 0.034); sourcil.rotation.set(Math.PI / 2, 0, -0.2 * c);
    return [blanc, pupille, sourcil];
  });
  const oreilles = [-1, 1].map((c) => { const o = new Mesh(new SphereGeometry(1, 12, 10), m.peau); o.scale.set(0.016, 0.028, 0.012); o.position.set(-0.005, -0.005, c * 0.088); return o; });
  for (const x of [crane, machoire, nez, sourcils, cheveux, levres, ...yeux, ...oreilles]) { x.castShadow = true; g.add(x); }
  return g;
}

/** Sac de frappe suspendu : pivot (en haut, hors champ), chaîne, sac arrondi. Axe Y vers le haut. */
export const SAC = { rayon: 0.17, haut: 1.78, bas: 0.62, pivot: 2.9 };
function fabriquerSac(m) {
  const pivot = new Group();
  const L = SAC.haut - SAC.bas, R = SAC.rayon;
  // profil : fond arrondi, flancs droits légèrement bombés, épaule arrondie en haut
  const pts = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new Vector2(Math.sin(a) * R, (1 - Math.cos(a)) * 0.06)); }
  for (let i = 1; i <= 8; i++) { const u = i / 8; pts.push(new Vector2(R * (1 + Math.sin(u * Math.PI) * 0.025), 0.06 + u * (L - 0.12))); }
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new Vector2(Math.cos(a) * R, L - 0.06 + Math.sin(a) * 0.05)); }
  pts.push(new Vector2(0, L - 0.01));
  const sac = new Mesh(new LatheGeometry(pts, 48), m.sac);
  sac.castShadow = true; sac.position.y = -(SAC.pivot - SAC.bas);
  const capot = new Mesh(new CylinderGeometry(R * 0.55, R * 0.7, 0.03, 32), m.sacHaut);
  capot.position.y = -(SAC.pivot - SAC.haut) + 0.005;
  const chaine = new Mesh(new CylinderGeometry(0.008, 0.008, SAC.pivot - SAC.haut, 8), m.chaine);
  chaine.position.y = -(SAC.pivot - SAC.haut) / 2;
  pivot.add(sac, capot, chaine);
  return { pivot, sac };
}

/** Bandes de boxe (5.23, comme la vidéo) : poing bandé et poignet. Axe Y = direction de l'avant-bras. */
function fabriquerBande(mat) {
  const g = new Group();
  const poing = new Mesh(new CapsuleGeometry(0.043, 0.035, 8, 20), mat);
  poing.scale.set(1, 1, 1.22); poing.position.set(0, 0.04, 0.008);
  const poignet = new Mesh(new CylinderGeometry(0.036, 0.034, 0.08, 20), mat);
  poignet.position.set(0, -0.03, 0);
  const pouce = new Mesh(new CapsuleGeometry(0.016, 0.03, 6, 12), mat);
  pouce.position.set(0.035, 0.03, 0.03); pouce.rotation.set(0.3, 0, -0.35);
  // plis du tissu
  for (const y of [-0.055, -0.02, 0.01]) { const pli = new Mesh(new TorusGeometry(0.036, 0.004, 6, 24), mat); pli.rotation.x = Math.PI / 2; pli.position.y = y; g.add(pli); }
  for (const x of [poing, poignet, pouce]) { x.castShadow = true; g.add(x); }
  return g;
}

/**
 * Short de boxe ample en satin (5.23) : bassin et deux jambes larges qui suivent les cuisses, ceinture côtelée.
 * Remis en place à chaque image d'après les os du corps humain.
 */
class ShortBoxe {
  constructor(matTissu, matCeinture, largeur) {
    const R = largeur * 0.86;
    this.R = R;
    this.groupe = new Group();
    const profil = [[1.0, 0.2], [1.01, 0.15], [1.03, 0.08], [1.05, 0.0], [1.06, -0.06], [1.04, -0.1]].map(([k, y]) => new Vector2(R * k, y));
    this.bassin = new Mesh(new LatheGeometry(profil, 40), matTissu);
    this.bassin.scale.set(1, 1, 0.74);
    this.ceinture = new Mesh(new CylinderGeometry(R * 1.02, R * 1.03, 0.055, 40, 1, true), matCeinture);
    this.ceinture.scale.set(1, 1, 0.76); this.ceinture.position.y = 0.2;
    this.haut = new Group(); this.haut.add(this.bassin, this.ceinture);
    this.jambes = [0, 1].map(() => {
      const j = new Mesh(new CylinderGeometry(R * 0.7, R * 0.74, 0.28, 28, 3, true), matTissu);
      j.geometry.translate(0, -0.14, 0);
      return j;
    });
    for (const m of [this.bassin, this.ceinture, ...this.jambes]) { m.castShadow = true; m.frustumCulled = false; }
    this.groupe.add(this.haut, ...this.jambes);
  }
  /** @param h Humain posé */
  maj(h) {
    const o = h.os, P = (n) => posMonde(o[n]);
    const g = P("LeftUpLeg"), d = P("RightUpLeg"), centre = g.clone().add(d).multiplyScalar(0.5);
    const haut = P("Spine").sub(P("Hips")).normalize();
    const lat = g.clone().sub(d).normalize();
    const avant = new Vector3().crossVectors(lat, haut).normalize();
    const lat2 = new Vector3().crossVectors(haut, avant).normalize();
    this.haut.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(lat2, haut, avant));
    this.haut.position.copy(centre).addScaledVector(haut, -0.06);
    [["LeftUpLeg", "LeftLeg", g], ["RightUpLeg", "RightLeg", d]].forEach(([a, b, depart], i) => {
      const j = this.jambes[i];
      const dir = P(b).sub(depart).normalize();
      // la jambe du short part du bassin, légèrement écartée, et pend un peu (le tissu ne colle pas à la cuisse)
      const vers = dir.clone().lerp(new Vector3(0, -1, 0), 0.12).normalize().negate();
      j.position.copy(depart).addScaledVector(haut, 0.02);
      j.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), vers);
    });
  }
}

/** Ring du mode clip : plancher clair, cordes sombres sur deux côtés, poteaux. */
function fabriquerRing() {
  const g = new Group();
  const sol = new Mesh(new BoxGeometry(14, 0.04, 14), new MeshStandardMaterial({ color: 0xdcdcde, roughness: 0.85 }));
  sol.position.set(0.5, -0.021, 5.4); sol.receiveShadow = true; g.add(sol);
  const corde = new MeshPhysicalMaterial({ color: 0x1b1b1d, roughness: 0.45, clearcoat: 0.4 });
  const poteau = new MeshStandardMaterial({ color: 0x111113, roughness: 0.4, metalness: 0.6 });
  const [x0, x1, z0, z1] = [-1.7, 2.7, -1.55, 1.9];
  for (const y of [0.5, 0.88, 1.26]) {
    const fond = new Mesh(new CylinderGeometry(0.022, 0.022, x1 - x0, 12), corde);
    fond.rotation.z = Math.PI / 2; fond.position.set((x0 + x1) / 2, y, z0); fond.castShadow = true; g.add(fond);
    const cote = new Mesh(new CylinderGeometry(0.022, 0.022, z1 - z0, 12), corde);
    cote.rotation.x = Math.PI / 2; cote.position.set(x0, y, (z0 + z1) / 2); cote.castShadow = true; g.add(cote);
  }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1]]) {
    const p = new Mesh(new CylinderGeometry(0.05, 0.05, 1.4, 16), poteau); p.position.set(x, 0.7, z); p.castShadow = true; g.add(p);
  }
  return g;
}

/** Casque de l'adversaire : calotte, joues et nuque, construit regardant vers +x (comme la tête au repos). */
function fabriquerCasque(mat, r) {
  const g = new Group();
  const calotte = new Mesh(new SphereGeometry(r, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
  calotte.scale.set(1.02, 1.08, 1.04);
  const joues = [-1, 1].map((c) => { const j = new Mesh(new CapsuleGeometry(r * 0.32, r * 0.55, 6, 12), mat); j.position.set(r * 0.42, -r * 0.42, c * r * 0.78); j.rotation.z = 0.25; return j; });
  const nuque = new Mesh(new SphereGeometry(r * 0.95, 24, 12, Math.PI * 0.25, Math.PI * 1.5, Math.PI * 0.45, Math.PI * 0.25), mat);
  nuque.rotation.y = Math.PI;
  for (const x of [calotte, ...joues, nuque]) { x.castShadow = true; g.add(x); }
  return g;
}

/** Sol du studio : flaque de lumière sous le projecteur. */
function texturesol() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d");
  const r = x.createRadialGradient(256, 256, 10, 256, 256, 256);
  // Studio noir (5.21) : une flaque de lumière blanche sous le projecteur, le reste se perd dans le noir.
  r.addColorStop(0, "rgba(34,34,36,.95)"); r.addColorStop(0.45, "rgba(16,16,18,.8)"); r.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = r; x.fillRect(0, 0, 512, 512);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Place un gant : manchette au poignet, poing dans l'axe de l'avant-bras, pouce vers le haut. */
function placerGant(g, poing, coude) {
  const dir = new Vector3().subVectors(poing, coude).normalize();
  g.position.copy(poing).addScaledVector(dir, -0.03);
  const xAxe = new Vector3().crossVectors(dir, new Vector3(0, 0, -1)).normalize();
  if (xAxe.lengthSq() < 1e-6) xAxe.set(1, 0, 0);
  const zAxe = new Vector3().crossVectors(xAxe, dir).normalize();
  g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(xAxe, dir, zAxe));
}

let vueChoisie = (() => { try { return localStorage.getItem("boxe.anim.vue") || "trois-quarts"; } catch { return "trois-quarts"; } })();
if (!VUES[vueChoisie]) vueChoisie = "trois-quarts";

export class Animation3D {
  /** @param {HTMLElement} hote @param {{ jetons: string[], fausseGarde: boolean }} o */
  constructor(hote, { jetons, fausseGarde, clip = false }) {
    this.clip = clip;
    this.hote = hote;
    this.seq = sequence(jetons);
    this.fausseGarde = fausseGarde;
    this.vue = vueChoisie;
    this.vitesse = 1;
    this.t = 0;
    this.horloge = 0;
    this.enMarche = !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    hote.innerHTML = "";
    hote.classList.add("anim", "anim-3d");
    const scene = new Scene();
    this.scene = scene;
    const toile = document.createElement("canvas");
    toile.className = "anim-toile";
    toile.setAttribute("role", "img");
    toile.setAttribute("aria-label", `Animation : ${this.seq.jetons.map((j) => NOMS[j] ?? j).join(", ")}. Toucher pour mettre en pause.`);
    if (fausseGarde) toile.style.transform = "scaleX(-1)";
    const r = new WebGLRenderer({ canvas: toile, antialias: true, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
    r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = SRGBColorSpace;
    this.rendu = r;
    this.camera = new PerspectiveCamera(30, 1, 0.1, 20);

    // Lumières : grande lumière chaude de face, contre-jour doré qui détache la silhouette, ambiance douce.
    // Reflets réalistes : une pièce éclairée sert d'environnement (peau, cuir et satin réagissent comme en vrai).
    const pmrem = new PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
    pmrem.dispose();
    scene.add(new HemisphereLight(0xffffff, 0x111114, 0.45));
    const cle = new DirectionalLight(0xffffff, 2.5);
    cle.position.set(2.2, 3.4, 2.6); cle.castShadow = true;
    cle.shadow.mapSize.set(2048, 2048);
    Object.assign(cle.shadow.camera, { left: -1, right: 1.1, top: 2, bottom: -0.15, near: 1, far: 7 });
    cle.shadow.radius = 4; cle.shadow.bias = -0.0005;
    cle.target.position.set(0.2, 0.8, 0);
    scene.add(cle, cle.target);
    const contre = new DirectionalLight(0xdfe6ff, 2.6);
    contre.position.set(-2.5, 2.2, -2.2);
    scene.add(contre);
    // Deuxième contre-jour or, de l'autre côté : un liseré doré dessine tout le contour du boxeur.
    const contre2 = new DirectionalLight(0xffffff, 1.6);
    contre2.position.set(-1.5, 2.6, 2.8);
    scene.add(contre2);
    const appoint = new DirectionalLight(0x9fb3d9, 0.35);
    appoint.position.set(-1, 1, 3);
    scene.add(appoint);
    const sol = this.sol = new Mesh(new CircleGeometry(2, 64), new MeshStandardMaterial({ map: texturesol(), transparent: true, roughness: 0.9 }));
    sol.rotation.x = -Math.PI / 2; sol.position.set(0.1, 0, 0); sol.receiveShadow = true;
    scene.add(sol);
    // Ombres de contact sous les pieds : le boxeur est posé au sol, pas flottant.
    const texContact = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const x = c.getContext("2d"); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new CanvasTexture(c);
    })();
    this.contacts = [0, 1].map(() => {
      const m = new Mesh(new PlaneGeometry(0.34, 0.2), new MeshBasicMaterial({ map: texContact, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.003; scene.add(m); return m;
    });

    // Corps
    const m = matieres(); this.mat = m;
    this.m = m;
    const C = { bras: 0.3, avantBras: 0.28, cuisse: 0.45, tibia: 0.44 };
    const corps = new Group();
    scene.add(corps);
    this.corps = corps;
    this.membres = {
      brasAv: membre(C.bras, [0.052, 0.053, 0.054, 0.052, 0.048, 0.044, 0.042], m.peau),
      brasAr: membre(C.bras, [0.052, 0.053, 0.054, 0.052, 0.048, 0.044, 0.042], m.peau),
      avantBrasAv: membre(C.avantBras, [0.041, 0.044, 0.043, 0.039, 0.035, 0.032], m.peau),
      avantBrasAr: membre(C.avantBras, [0.041, 0.044, 0.043, 0.039, 0.035, 0.032], m.peau),
      cuisseAv: membre(C.cuisse, [0.088, 0.087, 0.082, 0.075, 0.066, 0.056, 0.05], m.peau),
      cuisseAr: membre(C.cuisse, [0.088, 0.087, 0.082, 0.075, 0.066, 0.056, 0.05], m.peau),
      tibiaAv: membre(C.tibia, [0.049, 0.05, 0.048, 0.042, 0.036, 0.031, 0.029], m.peau),
      tibiaAr: membre(C.tibia, [0.049, 0.05, 0.048, 0.042, 0.036, 0.031, 0.029], m.peau),
      cou: membre(0.12, [0.05, 0.05, 0.052], m.peau),
    };
    for (const x of Object.values(this.membres)) corps.add(x);
    // Short : bas du tronc + deux jambes larges, ceinture or.
    this.shortCuisses = ["Av", "Ar"].map(() => { const s = membre(0.2, [0.102, 0.1, 0.097, 0.095], m.short); corps.add(s); return s; });
    this.torse = new Torse(m.peau);
    this.bassin = new Torse(m.short, 7, 28);
    this.ceinture = new Torse(m.or, 3, 28);
    corps.add(this.torse.mesh, this.bassin.mesh, this.ceinture.mesh);
    this.deltoides = [0, 1].map(() => { const d = new Mesh(new SphereGeometry(1, 20, 14), m.peau); d.scale.set(0.066, 0.095, 0.064); d.castShadow = true; corps.add(d); return d; });
    this.trapeze = new Mesh(new SphereGeometry(1, 20, 14), m.peau); this.trapeze.castShadow = true; corps.add(this.trapeze);
    this.coudes = [0, 1].map(() => { const d = new Mesh(new SphereGeometry(0.042, 20, 14), m.peau); corps.add(d); return d; });
    this.genoux = [0, 1].map(() => { const d = new Mesh(new SphereGeometry(0.05, 20, 14), m.peau); corps.add(d); return d; });
    // Muscles posés sur les membres (biceps, triceps, avant-bras, quadriceps, mollets) : la silhouette n'est plus un tube.
    const muscle = (sx, sy, sz) => { const d = new Mesh(new SphereGeometry(1, 22, 16), m.peau); d.scale.set(sx, sy, sz); d.castShadow = true; corps.add(d); return d; };
    this.muscles = ["Av", "Ar"].map(() => ({
      biceps: muscle(0.036, 0.085, 0.032), triceps: muscle(0.04, 0.1, 0.03), avantBras: muscle(0.04, 0.085, 0.034),
      quadri: muscle(0.07, 0.15, 0.045), mollet: muscle(0.045, 0.1, 0.04),
    }));
    this.pecs = [0, 1].map(() => muscle(0.072, 0.052, 0.026));
    this.abdos = muscle(0.08, 0.12, 0.018);
    this.chaussettes = [0, 1].map(() => { const c = membre(0.07, [0.037, 0.036, 0.035], m.chaussette); corps.add(c); return c; });
    this.ourlets = [0, 1].map(() => { const c = new Mesh(new CylinderGeometry(0.097, 0.097, 0.018, 28, 1, true), m.or); corps.add(c); return c; });
    this.tete = fabriquerTete(m); corps.add(this.tete);
    this.gants = { gantAv: fabriquerBande(m.bande), gantAr: fabriquerBande(m.bande) };
    scene.add(this.gants.gantAv, this.gants.gantAr);
    this.pieds = [0, 1].map(() => {
      const g = new Group();
      const tige = new Mesh(new CylinderGeometry(0.045, 0.05, 0.13, 20), m.chaussure); tige.position.y = 0.0; tige.castShadow = true;
      const pied = new Mesh(new CapsuleGeometry(0.042, 0.15, 6, 14), m.chaussure); pied.rotation.z = Math.PI / 2; pied.scale.set(1, 1, 0.92); pied.position.set(0.06, -0.045, 0); pied.castShadow = true;
      const semelle = new Mesh(new CapsuleGeometry(0.044, 0.16, 6, 14), m.semelle); semelle.rotation.z = Math.PI / 2; semelle.scale.set(0.35, 1, 0.95); semelle.position.set(0.06, -0.078, 0);
      const bande = new Mesh(new CylinderGeometry(0.0505, 0.0505, 0.014, 20), m.or); bande.position.y = 0.05;
      g.add(tige, pied, semelle, bande); corps.add(g); return g;
    });

    // Éclat discret quand le coup arrive au bout.
    this.eclat = new Mesh(new PlaneGeometry(0.34, 0.34), new MeshBasicMaterial({ map: textureEclat(), color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.eclat.visible = false; scene.add(this.eclat);

    // Sac de frappe (5.21) : seulement si la fiche contient un coup. Il encaisse chaque coup et se balance.
    if (avecSac(this.seq.jetons)) {
      const { pivot, sac } = fabriquerSac(m);
      pivot.position.set(1.0, SAC.pivot, -0.05);
      scene.add(pivot);
      this.sac = { pivot, mesh: sac, physique: new Sac(), frisson: 0, dernier: null };
      // Mode clip (5.22) : ring (l'adversaire arrive avec le corps humain) et balle-cible.
      if (clip) {
        this.ring = fabriquerRing(); this.ring.visible = false; scene.add(this.ring);
        const balle = new Mesh(new SphereGeometry(0.075, 24, 16), m.sac); balle.castShadow = true; balle.visible = false;
        scene.add(balle);
        this.balle = { mesh: balle, vole: false, v: new Vector3() };
      }
    }
    this.plans = clip ? plansDuClip(this.seq.jetons) : null;
    this.plan = clip ? PLANS[this.plans[0]] : null;

    // Légende (HTML) : nom du mouvement, coups de l'enchaînement.
    this.legende = document.createElement("div");
    this.legende.className = "anim-legende";
    const combo = this.seq.jetons.length > 1 && new Set(this.seq.jetons).size > 1;
    this.legende.innerHTML = combo
      ? `<div class="anim-jetons">${this.seq.jetons.map((j, i) => `<span data-i="${i}">${CHIFFRES[j] ?? (/^\d$/.test(j) ? j : COURT[j] ?? j)}</span>`).join("")}</div>`
      : "";
    // Par-dessus l'image, comme dans la vidéo : le titre de l'enchaînement (dernier coup en rouge)
    // et le nom du coup en cours, en grand, qui apparaît d'un coup.
    this.cadre = document.createElement("div");
    this.cadre.className = "anim-cadre";
    // fondu au noir entre deux plans du clip
    if (clip) { this.noir = document.createElement("div"); this.noir.className = "anim-noir"; }
    const mots = titreEnchainement(this.seq.jetons, NOMS);
    this.cadre.innerHTML = (combo ? `<p class="anim-titre" aria-hidden="true">${mots.map((x, i) => `<span${i === mots.length - 1 ? ' class="finale"' : ""}>${x}</span>`).join("<i>+</i>")}${clip ? "<i>=</i>💀" : ""}</p>` : "")
      + `<p class="anim-etiquette"> </p>`;
    this.dernierRang = combo ? this.seq.jetons.length - 1 : -2;
    this.etiquette = this.cadre.querySelector(".anim-etiquette");
    this.puces = [...this.legende.querySelectorAll(".anim-jetons span")];
    toile.addEventListener("click", () => this.basculer());
    this.toile = toile;
    hote.__anim = this; // pour les tests de bout en bout
    this.cadre.prepend(toile);
    if (this.noir) this.cadre.append(this.noir);
    hote.append(this.cadre, this.legende);
    this.majTemps();
    this.placerSac();
    this.placerCamera();
    this.taille();
    this.surTaille = () => this.taille();
    addEventListener("resize", this.surTaille);
    this.dessiner(0);
    this.dernier = performance.now();
    const boucle = (now) => {
      if (this.detruit) return;
      const dt = Math.min(64, now - this.dernier);
      this.surveillerFluidite(now - this.dernier);
      if (this.enMarche) {
        // Ralenti au moment où le coup arrive (5.21) : le temps de l'animation et du sac ralentit ensemble.
        const avant = this.t;
        this.t = avancer(this.t, dt * this.vitesse, this.frappes, this.duree);
        this.horloge += this.t - avant;
        this.dessiner(this.horloge);
      }
      this.dernier = now;
      this.raf = requestAnimationFrame(boucle);
    };
    this.raf = requestAnimationFrame(boucle);
    // Page de démonstration : elle donne elle-même l'adresse du corps (globalThis.__boxeurUrl).
    if (globalThis.__boxeurUrl || (!globalThis.claude && location.protocol !== "file:")) {
      const mouvements = chargerMouvements().catch(() => null);
      chargerHumain(globalThis.__boxeurUrl ?? URL_HUMAIN).then(async (gltf) => {
        const lib = await mouvements;
        if (this.detruit) return;
        // Mouvements filmés quand chaque mouvement de la fiche en a un ; sinon les poses calculées.
        if (lib) {
          const prog = programme(lib, jetons);
          if (prog.jetons.length && prog.jetons.length === this.seq.jetons.length) { this.filme = { lib, prog }; this.t = 0; }
        }
        this.majTemps();
        this.humain = new Humain(gltf);
        this.scene.add(this.humain.racine);
        this.short = new ShortBoxe(this.mat.satin, this.mat.ceinture, this.humain.largeurHanches);
        this.scene.add(this.short.groupe);
        this.corps.visible = false;
        this.hote.classList.add("anim-humain");
        this.lib = lib;
        if (this.ring && lib) this.creerAdversaire(gltf);
        this.placerSac();
        this.dessiner(this.horloge);
      }).catch(() => { /* pas de fichier : on garde le corps modelé */ });
    }
  }

  taille() {
    if (this.clip) {
      const l = this.hote.clientWidth || innerWidth, h = this.hote.clientHeight || innerHeight;
      this.rendu.setSize(l, h, false);
      this.toile.style.width = `${l}px`; this.toile.style.height = `${h}px`;
      this.camera.aspect = l / h; this.camera.updateProjectionMatrix();
      return;
    }
    // Dans la leçon et la fiche rapide du chrono, le boxeur ne prend pas plus de 40 % de la hauteur.
    const haut = this.hote.closest(".lecon, .fiche-rapide-boite") ? innerHeight * 0.4 / 1.05 : 340;
    const l = Math.max(180, Math.min(340, haut, this.hote.clientWidth || 300));
    const h = Math.round(l * 1.05);
    this.rendu.setSize(l, h, false);
    this.toile.style.width = `${l}px`; this.toile.style.height = `${h}px`;
    this.camera.aspect = l / h; this.camera.updateProjectionMatrix();
  }

  /**
   * Fluidité (5.23) : si le téléphone n'arrive pas à suivre (moins de ~45 images par seconde en moyenne),
   * l'image est dessinée un peu moins fine (jusqu'à trois fois). Le mouvement reste fluide.
   */
  surveillerFluidite(ecart) {
    if (!(ecart > 0 && ecart < 250) || !this.enMarche) return;
    const F = (this.fluidite ??= { n: 0, somme: 0, niveau: 0 });
    F.n++; F.somme += ecart;
    if (F.n < 45) return;
    const moyenne = F.somme / F.n;
    F.n = 0; F.somme = 0;
    if (moyenne < 22 || F.niveau >= 3) return;
    F.niveau++;
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2) * [1, 0.8, 0.65, 0.5][F.niveau];
    this.rendu.setPixelRatio(Math.max(1, ratio));
    this.taille();
  }

  /** Durée d'une boucle (ms) et instants où les coups arrivent, pour le ralenti. */
  majTemps() {
    if (this.filme) {
      const { prog } = this.filme;
      this.duree = prog.duree * 1000;
      this.frappes = prog.segments.filter((g) => g.frappe != null && COUPS.has(g.jeton)).map((g) => g.frappe * 1000);
    } else {
      this.duree = this.seq.duree;
      this.frappes = this.seq.cles.filter((c) => c.frappe && COUPS.has(c.jeton)).map((c) => c.t);
    }
  }

  /**
   * Place le sac là où les poings arrivent (au milieu des coups de la fiche), puis calcule le petit pas d'appui
   * qui amène chaque coup au contact (un crochet est plus court qu'un jab).
   * Le poing qui frappe = celui qui va le plus loin vers le sac autour de l'instant du coup.
   */
  placerSac() {
    if (!this.sac) return;
    const t0 = this.t, portees = [];
    this.mesure = true;
    for (const f of this.frappes) {
      let best = null;
      for (let d = -150; d <= 100; d += 25) {
        this.t = f + d;
        const mains = this.dessiner(this.horloge);
        for (const k of ["gantAv", "gantAr"]) { const p = mains[k].poing; if (!best || p.x > best.x) best = { x: p.x, y: p.y, z: p.z }; }
      }
      portees.push(best);
    }
    this.mesure = false; this.t = t0;
    if (!portees.length) return;
    const tri = portees.map((p) => p.x).sort((a, b) => a - b), mediane = tri[Math.floor(tri.length / 2)];
    const z = portees.reduce((a, p) => a + p.z, 0) / portees.length;
    // le poing s'enfonce un peu dans le cuir : le coup porte
    const contact = mediane + 0.03;
    this.sac.pivot.position.set(Math.max(0.55, contact + SAC.rayon), SAC.pivot, Math.max(-0.3, Math.min(0.2, z)));
    this.cles = clesAppui(this.frappes, portees.map((p) => contact - p.x), this.duree);
    // Balle-cible : là où chaque coup arrive (un peu devant le poing, à sa hauteur).
    this.cibles = portees.map((p) => new Vector3(contact + 0.07, p.y, p.z));
    // Adversaire : sa tête là où les coups arrivent.
    if (this.adv) this.adv.x = contact + 0.1 - this.adv.teteDevant;
  }

  placerCamera(horloge = 0) {
    // Caméra qui « respire » : elle tourne et monte très lentement de quelques degrés, comme un caméraman.
    const P = this.plan;
    const a = ((P ? P.angle : VUES[this.vue].angle) * Math.PI) / 180 + Math.sin(horloge * 0.00035) * 0.06;
    // Avec le sac (ou l'adversaire, la balle), le cadre s'élargit pour montrer les deux côte à côte.
    const sacX = this.sac && (!P || P.decor !== "vide") ? this.sac.pivot.position.x : null;
    const vise = new Vector3(sacX ? (0.2 + sacX) / 2 : 0.24, 0.96 + Math.sin(horloge * 0.00023) * 0.015, 0);
    const d = P ? distancePlan(P, this.camera.aspect) : sacX ? 4.25 : 3.7;
    const y = P ? P.hauteur : 1.28;
    this.camera.position.set(vise.x + Math.sin(a) * d, y + Math.sin(horloge * 0.00027) * 0.04, vise.z + Math.cos(a) * d);
    this.camera.lookAt(vise);
  }

  /** Construit le corps pour l'instant courant. `horloge` sert au rebond et à la traînée. */
  dessiner(horloge = 0) {
    // Mode clip : un plan par passage de l'enchaînement, avec une coupe au noir.
    if (this.plans && !this.mesure) {
      const { boucle, plan } = planA(this.plans, this.t, this.duree);
      if (boucle !== this.boucle) {
        if (this.boucle != null && this.noir) { this.noir.classList.remove("coupe"); void this.noir.offsetWidth; this.noir.classList.add("coupe"); }
        this.boucle = boucle; this.plan = PLANS[plan];
        if (this.ring) this.ring.visible = this.plan.decor === "ring";
        this.sol.visible = this.plan.decor !== "ring";
        if (this.balle) { this.balle.vole = false; this.balle.mesh.visible = false; }
        if (this.sac) { this.sac.physique = new Sac(); }
      }
    }
    this.placerCamera(horloge);
    let { pose, jeton, rang, impact } = poseA(this.seq, this.t);
    const film = this.filme && this.humain ? instant(this.filme.lib, this.filme.prog, this.t / 1000) : null;
    if (film) ({ jeton, rang, impact } = film);
    // Le rebond ne s'arrête pas pendant un coup, il diminue seulement.
    const force = jeton && !["garde"].includes(jeton) ? 0.35 : 1;
    const p = vivant(pose, horloge, force);
    const j = articulations(p);
    // Pas d'appui vers le sac (pas pendant la mesure des portées).
    const tt0 = ((this.t % this.duree) + this.duree) % this.duree;
    const decal = this.mesure ? 0 : appui(this.cles, tt0);
    const P = Object.fromEntries(Object.entries(j).map(([k, v]) => [k, V(v).add(new Vector3(decal, 0, 0))]));
    this.etat = { j, jeton, rang, impact };
    // Le corps : humain réaliste quand il est chargé, sinon le corps modelé ici.
    let mains;
    if (this.humain) {
      this.humain.racine.position.x = 0;
      if (film) this.humain.poserFilme(film.pose, this.filme.lib.os);
      else this.humain.poser(P);
      this.humain.racine.position.x = film ? decal : 0;
      mains = {};
      for (const c of ["Av", "Ar"]) {
        const main = posMonde(this.humain.main(c));
        const coude = posMonde(this.humain.main(c).parent);
        const dir = new Vector3().subVectors(main, coude).normalize();
        mains[`gant${c}`] = { poing: main.addScaledVector(dir, 0.05), coude };
      }
    } else {
      this.poserCorpsModele(P);
      mains = { gantAv: { poing: P.gantAv, coude: P.coudeAv }, gantAr: { poing: P.gantAr, coude: P.coudeAr } };
    }
    this.mains = mains;
    if (this.mesure) return mains;
    if (this.humain && this.short) this.short.maj(this.humain);
    // Ombres de contact : sous chaque pied, plus pâles quand le talon se lève.
    const pieds = this.humain
      ? [["Left", 0], ["Right", 1]].map(([g]) => [posMonde(this.humain.os[`${g}Foot`]), posMonde(this.humain.os[`${g}ToeBase`])])
      : [[P.chevilleAv, P.orteilAv], [P.chevilleAr, P.orteilAr]];
    pieds.forEach(([c, o], i) => {
      const m = this.contacts[i];
      m.position.set((c.x + o.x) / 2, 0.003, (c.z + o.z) / 2);
      m.rotation.z = Math.atan2(-(o.z - c.z), o.x - c.x);
      m.material.opacity = Math.max(0.25, 1 - Math.max(0, Math.min(c.y, o.y) - 0.06) * 6);
    });
    // Gants : manchette au poignet, poing dans l'axe de l'avant-bras.
    for (const k of ["gantAv", "gantAr"]) placerGant(this.gants[k], mains[k].poing, mains[k].coude);
    // Éclat quand le coup arrive au bout.
    const gant = GANT_DU_COUP[jeton];
    if (impact && gant) {
      const u = impact.ms / 260;
      this.eclat.visible = true;
      this.eclat.position.copy(mains[gant].poing).add(new Vector3(0.05, 0, 0));
      this.eclat.lookAt(this.camera.position);
      this.eclat.scale.setScalar(0.7 + u * 0.9);
      this.eclat.material.opacity = 0.75 * (1 - u) * (1 - u);
    } else this.eclat.visible = false;
    const frappeur = mains.gantAv.poing.x > mains.gantAr.poing.x ? mains.gantAv : mains.gantAr;
    // Un coup vient de toucher (une seule fois par coup) ?
    let touche = false;
    if (impact && COUPS.has(jeton) && this.dernierCoup !== rang) { this.dernierCoup = rang; touche = true; }
    if (!impact) this.dernierCoup = null;
    const dt = Math.max(0, Math.min(0.25, (horloge - (this.horlogePrec ?? horloge)) / 1000));
    this.horlogePrec = horloge;
    this.animerSac(horloge, dt, touche, jeton, frappeur);
    this.animerAdversaire(horloge, dt, touche, jeton);
    this.animerBalle(dt, touche, frappeur, tt0);
    // Petit zoom pendant le ralenti (l'image se resserre sur l'impact), puis retour.
    const tt = ((this.t % this.duree) + this.duree) % this.duree;
    const lent = this.frappes.length ? 1 - (vitesseRalenti(this.frappes, tt, this.duree) - 0.28) / 0.72 : 0;
    const fov = (this.plan?.champ ?? 30) * (1 - lent * 0.087);
    if (Math.abs(this.camera.fov - fov) > 1e-3) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.rendu.render(this.scene, this.camera);
    const texte = jeton ? NOMS[jeton] ?? jeton : " ";
    if (this.etiquette.textContent !== texte) {
      this.etiquette.textContent = texte;
      // le mot apparaît d'un coup (animation CSS relancée) ; le dernier coup de l'enchaînement est en rouge
      this.etiquette.classList.remove("pop");
      void this.etiquette.offsetWidth;
      this.etiquette.classList.toggle("pop", !!jeton);
      this.etiquette.classList.toggle("finale", rang === this.dernierRang);
      this.etiquette.classList.toggle("long", texte.length > 10);
    }
    this.puces.forEach((x, i) => x.classList.toggle("actif", i === rang));
  }

  /** Le sac encaisse : poussé dans la direction du coup, il se balance puis revient ; le cuir frémit. */
  animerSac(horloge, dt, touche, jeton, main) {
    const S = this.sac;
    if (!S) return;
    // de face, le sac cacherait le boxeur ; dans le clip, il n'est là que dans les plans « sac »
    S.pivot.visible = this.plan ? this.plan.decor === "sac" : this.vue !== "face";
    if (touche && S.pivot.visible) {
      const c = S.pivot.position;
      const dx = c.x - main.poing.x, dz = c.z - main.poing.z;
      // les coups arrière (direct, crochet, uppercut arrière) poussent plus fort
      S.physique.frapper(dx, dz, GANT_DU_COUP[jeton] === "gantAr" ? 0.3 : 0.2);
      S.frisson = 1;
    }
    S.physique.avancer(dt);
    S.frisson = Math.max(0, S.frisson - dt * 4);
    S.pivot.rotation.set(-S.physique.az, 0, S.physique.ax);
    const f = Math.sin(horloge * 0.06) * 0.035 * S.frisson;
    S.mesh.scale.set(1 - f, 1, 1 + f);
  }

  /** Adversaire du ring (mode clip) : même corps, short et gants bleus, casque bleu, en garde face au boxeur. */
  creerAdversaire(gltf) {
    const h = new Humain(gltf, { teinte: 218 });
    h.racine.rotation.y = Math.PI; // il regarde le boxeur (vers −x)
    const bleu = new MeshPhysicalMaterial({ color: 0x1f4fd6, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 });
    const m = { ...this.mat, gant: bleu, poignetAv: this.mat.chaussure, poignetAr: this.mat.chaussure };
    const gants = { gantAv: fabriquerGant(m, true), gantAr: fabriquerGant(m, false) };
    const casque = fabriquerCasque(new MeshPhysicalMaterial({ color: 0x1f4fd6, roughness: 0.35, clearcoat: 0.6 }), h.hautTete * 0.62);
    const groupe = new Group();
    const satinBleu = this.mat.satin.clone(); satinBleu.color.set(0x1f4fd6); satinBleu.sheenColor.set(0x7fa0ff);
    const ceintureBleue = this.mat.ceinture.clone(); ceintureBleue.color.set(0x163a9e);
    const short = new ShortBoxe(satinBleu, ceintureBleue, h.largeurHanches);
    groupe.add(h.racine, gants.gantAv, gants.gantAr, casque, short.groupe);
    groupe.visible = false;
    this.scene.add(groupe);
    this.adv = { h, gants, casque, short, groupe, recul: 0, x: 1.3, teteDevant: 0 };
    // Où est sa tête par rapport à lui, en garde (pour la placer là où les coups arrivent).
    this.poserAdversaire(0);
    this.adv.teteDevant = posMonde(h.os.Head).x - h.racine.position.x;
  }

  poserAdversaire(horloge) {
    const A = this.adv, { h } = A;
    const clip = this.lib.clips[ATTENTE];
    h.poserFilme(echantillon(this.lib, ATTENTE, ((horloge / 1000) % clip.duree + clip.duree) % clip.duree), this.lib.os);
    // Il encaisse : recule, buste et tête partent en arrière, puis revient en garde.
    h.racine.position.x = A.x + 0.14 * A.recul;
    h.tournerOs("Spine", new Vector3(0, 0, 1), -0.45 * A.recul);
    h.tournerOs("Neck", new Vector3(0, 0, 1), -0.4 * A.recul);
    h.racine.updateMatrixWorld(true);
    // Gants sur ses mains, casque sur sa tête.
    for (const c of ["Av", "Ar"]) {
      const main = posMonde(h.main(c)), coude = posMonde(h.main(c).parent);
      const dir = new Vector3().subVectors(main, coude).normalize();
      placerGant(A.gants[`gant${c}`], main.addScaledVector(dir, 0.075), coude);
    }
    A.short.maj(h);
    const q = h.os.Head.getWorldQuaternion(new Quaternion()).multiply(h.teteRepos.clone().invert());
    A.casque.quaternion.copy(q);
    A.casque.position.copy(posMonde(h.os.Head)).add(new Vector3(0, h.hautTete * 0.42, 0).applyQuaternion(q));
  }

  animerAdversaire(horloge, dt, touche, jeton) {
    const A = this.adv;
    if (!A) return;
    A.groupe.visible = this.plan?.decor === "ring";
    if (!A.groupe.visible) return;
    if (touche) A.recul = Math.min(1.3, A.recul + (GANT_DU_COUP[jeton] === "gantAr" ? 1 : 0.6));
    A.recul *= Math.exp(-dt * 3.2);
    this.poserAdversaire(horloge);
  }

  /** Balle-cible (mode clip) : attend le coup là où il arrive, puis s'envole et retombe. */
  animerBalle(dt, touche, main, tt) {
    const B = this.balle;
    if (!B || !this.cibles?.length) return;
    if (this.plan?.decor !== "balle") { B.mesh.visible = false; return; }
    const m = B.mesh;
    if (touche) {
      const d = new Vector3().subVectors(m.position, main.coude).setY(0).normalize();
      B.v.set(d.x * 3.4, 1.4, d.z * 3.4); B.vole = true;
    }
    const i = cibleEnAttente(this.frappes, tt, this.duree);
    if (B.vole) {
      B.v.y -= 9.8 * dt;
      m.position.addScaledVector(B.v, dt);
      if (m.position.y < 0.075) { m.position.y = 0.075; B.v.y = Math.abs(B.v.y) * 0.45; B.v.x *= 0.7; B.v.z *= 0.7; }
      // la balle revient pour le coup suivant quand il approche
      if (i != null && !touche && tt > 0 && Math.abs(((this.frappes[i] - tt + this.duree) % this.duree)) < 450) B.vole = false;
    }
    if (!B.vole) {
      if (i == null) { m.visible = false; return; }
      m.position.copy(this.cibles[i]);
      m.position.y += Math.sin(tt * 0.006) * 0.01; // elle flotte
    }
    m.visible = true;
  }

  /** Corps modelé ici (en attendant le corps humain, ou s'il ne peut pas être chargé). */
  poserCorpsModele(P) {
    const M = this.membres;
    orienter(M.brasAv, P.eAv, P.coudeAv); orienter(M.avantBrasAv, P.coudeAv, P.gantAv);
    orienter(M.brasAr, P.eAr, P.coudeAr); orienter(M.avantBrasAr, P.coudeAr, P.gantAr);
    orienter(M.cuisseAv, P.hAv, P.genouAv); orienter(M.tibiaAv, P.genouAv, P.chevilleAv);
    orienter(M.cuisseAr, P.hAr, P.genouAr); orienter(M.tibiaAr, P.genouAr, P.chevilleAr);
    this.coudes[0].position.copy(P.coudeAv); this.coudes[1].position.copy(P.coudeAr);
    this.genoux[0].position.copy(P.genouAv); this.genoux[1].position.copy(P.genouAr);
    // Muscles : orientés selon le pli du coude ou du genou.
    const pli = (a, mi, b, defaut) => {
      const axe = new Vector3().subVectors(b, a).normalize();
      const e = new Vector3().subVectors(mi, new Vector3().addVectors(a, b).multiplyScalar(0.5));
      e.addScaledVector(axe, -e.dot(axe));
      return e.lengthSq() > 1e-6 ? e.normalize() : defaut.clone();
    };
    const poser = (mesh, a, b, t, normale, decal) => {
      const y = new Vector3().subVectors(b, a).normalize();
      const z = new Vector3().copy(normale).addScaledVector(y, -normale.dot(y)).normalize();
      const x = new Vector3().crossVectors(y, z);
      mesh.position.copy(a).lerp(b, t).addScaledVector(z, decal);
      mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    };
    for (const [i, e, c, g, h, k, ch] of [[0, P.eAv, P.coudeAv, P.gantAv, P.hAv, P.genouAv, P.chevilleAv], [1, P.eAr, P.coudeAr, P.gantAr, P.hAr, P.genouAr, P.chevilleAr]]) {
      const mu = this.muscles[i];
      const coude = pli(e, c, g, new Vector3(0, -1, 0));
      const dedans = coude.clone().negate();
      poser(mu.biceps, e, c, 0.55, dedans, 0.026);
      poser(mu.triceps, e, c, 0.42, coude, 0.022);
      poser(mu.avantBras, c, g, 0.3, dedans, 0.01);
      const genou = pli(h, k, ch, new Vector3(1, 0, 0));
      poser(mu.quadri, h, k, 0.6, genou, 0.028);
      poser(mu.mollet, k, ch, 0.3, genou.clone().negate(), 0.02);
      const haut = new Vector3().subVectors(k, ch).normalize();
      const bas = new Vector3().copy(ch).addScaledVector(haut, 0.045);
      orienter(this.chaussettes[i], bas, new Vector3().copy(bas).addScaledVector(haut, 0.07));
      const dirC = new Vector3().subVectors(k, h).normalize();
      this.ourlets[i].position.copy(h).addScaledVector(dirC, 0.2);
      this.ourlets[i].quaternion.setFromUnitVectors(Y, dirC);
    }
    orienter(this.shortCuisses[0], P.hAv, P.genouAv); orienter(this.shortCuisses[1], P.hAr, P.genouAr);

    // Repères du tronc : axe latéral (vers le côté avant) et avant, aux hanches et aux épaules.
    const latH = new Vector3().subVectors(P.hAv, P.hAr).normalize();
    const latE = new Vector3().subVectors(P.eAv, P.eAr).normalize();
    const centreH = new Vector3().addVectors(P.hAv, P.hAr).multiplyScalar(0.5);
    const centreE = new Vector3().addVectors(P.eAv, P.eAr).multiplyScalar(0.5);
    const dos = new Vector3().subVectors(centreE, centreH).normalize();
    const avantDe = (lat) => new Vector3().crossVectors(lat, dos).normalize().multiplyScalar(-1);
    const niveau = (s, larg, prof, bombe) => {
      const lat = new Vector3().copy(latH).lerp(latE, Math.min(1, Math.max(0, s))).normalize();
      const av = avantDe(lat);
      // le côté « avant » doit regarder l'adversaire (+x)
      if (av.x < 0) av.multiplyScalar(-1);
      const centre = new Vector3().copy(centreH).lerp(centreE, s).addScaledVector(av, s > 0.4 && s < 1 ? 0.012 : 0);
      return { centre, lat, av, larg, prof, avant: bombe };
    };
    const coupe = [
      [-0.02, 0.135, 0.095, 1.05], [0.08, 0.13, 0.09, 1.05], [0.2, 0.122, 0.086, 1.08], [0.32, 0.126, 0.088, 1.1], [0.45, 0.14, 0.093, 1.15],
      [0.57, 0.155, 0.1, 1.22], [0.68, 0.168, 0.106, 1.25], [0.78, 0.175, 0.104, 1.2], [0.87, 0.175, 0.095, 1.12], [0.94, 0.165, 0.085, 1.02],
      [0.99, 0.145, 0.075, 0.95], [1.03, 0.115, 0.066, 0.9], [1.07, 0.08, 0.058, 0.9], [1.1, 0.05, 0.05, 0.9],
    ];
    this.torse.maj(coupe.map(([s, l, pr, b]) => niveau(s, l, pr, b)), new Vector3().copy(centreH).lerp(centreE, 1.11));
    const coupeShort = [[-0.3, 0.15, 0.105, 1.05], [-0.24, 0.165, 0.114, 1.05], [-0.16, 0.164, 0.113, 1.05], [-0.08, 0.158, 0.11, 1.05], [0, 0.152, 0.106, 1.06], [0.07, 0.146, 0.1, 1.07], [0.13, 0.14, 0.098, 1.07]];
    this.bassin.maj(coupeShort.map(([s, l, pr, b]) => niveau(s, l, pr, b)), new Vector3().copy(centreH).lerp(centreE, 0.13));
    this.ceinture.maj([[0.12, 0.142, 0.1, 1.07], [0.15, 0.141, 0.099, 1.07], [0.18, 0.139, 0.097, 1.07]].map(([s, l, pr, b]) => niveau(s, l, pr, b)), new Vector3().copy(centreH).lerp(centreE, 0.18));
    // Épaules, pectoraux, trapèzes.
    this.deltoides[0].position.copy(P.eAv); this.deltoides[1].position.copy(P.eAr);
    // Deltoïdes : un muscle allongé qui suit le haut du bras.
    for (const [i, e, c] of [[0, P.eAv, P.coudeAv], [1, P.eAr, P.coudeAr]]) {
      const d = new Vector3().subVectors(c, e).normalize();
      this.deltoides[i].position.copy(e).addScaledVector(d, 0.035).addScaledVector(dos, 0.005);
      this.deltoides[i].quaternion.setFromUnitVectors(Y, d);
    }
    for (const [i, cote] of [[0, 1], [1, -1]]) {
      const n = niveau(0.8, 0, 0, 1);
      this.pecs[i].position.copy(n.centre).addScaledVector(n.lat, cote * 0.07).addScaledVector(n.av, 0.078);
      this.pecs[i].quaternion.setFromRotationMatrix(new Matrix4().makeBasis(n.lat, dos, n.av));
    }
    const nA = niveau(0.42, 0, 0, 1);
    this.abdos.position.copy(nA.centre).addScaledVector(nA.av, 0.074);
    this.abdos.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(nA.lat, dos, nA.av));
    const nT = niveau(1.0, 0, 0, 1);
    this.trapeze.position.copy(centreE).addScaledVector(dos, 0.02).addScaledVector(nT.av, -0.02);
    this.trapeze.scale.set(0.15, 0.05, 0.07);
    this.trapeze.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(nT.lat, dos, nT.av));
    // Cou et tête : le regard reste sur l'adversaire, menton rentré.
    const baseCou = new Vector3().copy(centreE).addScaledVector(dos, 0.03);
    const hautCou = new Vector3().copy(P.tete).add(new Vector3(-0.01, -0.08, 0));
    orienter(M.cou, baseCou, hautCou);
    this.tete.position.copy(P.tete);
    const lacet = Math.atan2(-nT.av.z, nT.av.x) * 0.35;
    this.tete.rotation.set(0, lacet, -0.12 + (P.tete.x - P.cou.x - 0.03) * 0.8);
    // Pieds : la chaussure suit la direction de la pointe.
    for (const [i, c, o] of [[0, P.chevilleAv, P.orteilAv], [1, P.chevilleAr, P.orteilAr]]) {
      const g = this.pieds[i];
      g.position.copy(c);
      // La pointe reste au sol, le talon se lève : la chaussure pivote autour de l'avant du pied.
      const d = new Vector3().subVectors(o, c); const yaw = Math.atan2(-d.z, d.x);
      const leve = Math.max(0, c.y - 0.085);
      g.rotation.set(0, yaw, -Math.atan2(leve, 0.13));
      g.position.y = Math.max(c.y, 0.085);
    }
  }

  basculer() { this.enMarche = !this.enMarche; this.hote.classList.toggle("en-pause", !this.enMarche); this.surChangement?.(); if (!this.enMarche) this.dessiner(this.horloge); return this.enMarche; }
  ralenti(oui) { this.vitesse = oui ? 0.35 : 1; }
  angleSuivant() {
    this.vue = ORDRE_VUES[(ORDRE_VUES.indexOf(this.vue) + 1) % ORDRE_VUES.length];
    vueChoisie = this.vue;
    try { localStorage.setItem("boxe.anim.vue", this.vue); } catch { /* stockage indisponible */ }
    this.placerCamera();
    this.dessiner(this.horloge);
    return VUES[this.vue].nom;
  }
  get nomVue() { return VUES[this.vue].nom; }
  detruire() {
    this.detruit = true; cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.surTaille);
    this.scene.traverse((o) => { o.geometry?.dispose?.(); });
    this.rendu.dispose();
    this.rendu.forceContextLoss?.();
  }
}
