// Animations des techniques, faites maison (5.18) : un boxeur articulé en 3D simple, vu de trois quarts.
// Chaque mouvement est une suite de poses clés ; on interpole entre elles, puis on calcule les coudes
// et les genoux (cinématique inverse à deux segments) et on projette à l'écran.
// Les poses sont écrites pour un orthodoxe (gauche devant) ; la fausse garde est le reflet exact à l'écran.
//
// Repère du boxeur, en mètres : x vers l'adversaire, y vers le haut, z vers son côté droit.
// Pour l'orthodoxe, le côté avant (gauche) est donc vers −z.

const v3 = (x, y, z) => ({ x, y, z });
const plus = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const moins = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const fois = (a, k) => v3(a.x * k, a.y * k, a.z * k);
const scal = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norme = (a) => Math.hypot(a.x, a.y, a.z);
const unit = (a) => { const n = norme(a) || 1; return fois(a, 1 / n); };
const rad = (d) => (d * Math.PI) / 180;

/** Longueurs du corps (m). */
export const CORPS = { bras: 0.3, avantBras: 0.28, cuisse: 0.45, tibia: 0.44, cheville: 0.08, epaules: 0.19, hanches: 0.11, cou: 0.5, tete: 0.11 };

/** Pose de garde orthodoxe. Tous les champs sont des nombres, pour pouvoir interpoler. */
export const GARDE = {
  pas: { x: 0, z: 0, rot: 0 },               // déplacement de tout le boxeur ; rot = pivot (degrés) autour du pied avant
  bassin: { x: 0, y: 0.9, z: 0 },
  buste: { rot: 40, hanches: 32, x: 0.05, y: 0, z: 0 }, // rot : épaule avant tournée vers l'adversaire ; x/y/z : penché
  gAv: { x: 0.4, y: 1.45, z: -0.15 },        // gant avant (suit le haut du corps : position en garde, tête non penchée)
  gAr: { x: 0.21, y: 1.46, z: 0.06 },        // gant arrière, collé au menton
  cAv: { x: 0, y: -1, z: -0.5 },             // direction vers laquelle pointe le coude
  cAr: { x: 0, y: -1, z: 0.5 },
  pAv: { x: 0.28, z: -0.13, talon: 0, rot: -12 }, // rot : direction de la pointe du pied (degrés)
  pAr: { x: -0.3, z: 0.17, talon: 0.02, rot: 42 },  // talon arrière légèrement levé, comme en vrai
};

// Poses clés : seuls les champs qui changent par rapport à la garde.
const P = {
  jab: { buste: { rot: 58, x: 0.09, z: 0.02 }, gAv: { x: 0.86, y: 1.5, z: -0.06 }, cAv: { x: 0, y: -1, z: -0.15 } },
  direct: { buste: { rot: -8, hanches: 4, x: 0.13 }, bassin: { x: 0.04 }, gAr: { x: 0.9, y: 1.5, z: -0.02 }, gAv: { x: 0.22, y: 1.5, z: -0.1 }, cAr: { x: 0, y: -1, z: 0.1 }, pAr: { talon: 0.05, rot: 8 } },
  crochetAvArme: { buste: { rot: 50 }, gAv: { x: 0.4, y: 1.46, z: -0.36 }, cAv: { x: -0.2, y: 0.1, z: -1 } },
  crochetAvMi: { buste: { rot: 18, hanches: 18 }, gAv: { x: 0.6, y: 1.48, z: -0.18 }, cAv: { x: -0.3, y: 0.25, z: -1 } },
  crochetAv: { buste: { rot: -12, hanches: 8, x: 0.07 }, gAv: { x: 0.48, y: 1.48, z: 0.12 }, cAv: { x: -0.4, y: 0.3, z: -1 }, pAv: { talon: 0.05, rot: 18 } },
  crochetArArme: { buste: { rot: 15, hanches: 18 }, gAr: { x: 0.26, y: 1.46, z: 0.36 }, cAr: { x: -0.2, y: 0.1, z: 1 } },
  crochetArMi: { buste: { rot: 45, hanches: 35 }, gAr: { x: 0.6, y: 1.48, z: 0.16 }, cAr: { x: -0.3, y: 0.25, z: 1 } },
  crochetAr: { buste: { rot: 72, hanches: 50, x: 0.09 }, gAr: { x: 0.5, y: 1.48, z: -0.14 }, gAv: { x: 0.26, y: 1.48, z: -0.16 }, cAr: { x: -0.4, y: 0.3, z: 1 }, pAr: { talon: 0.05, rot: 10 } },
  uppercutAvArme: { bassin: { y: 0.83 }, buste: { rot: 52, z: -0.07 }, gAv: { x: 0.33, y: 1.17, z: -0.07 }, cAv: { x: -0.3, y: -1, z: -0.2 } },
  uppercutAv: { bassin: { y: 0.91 }, buste: { rot: 5, hanches: 12, x: 0.08 }, gAv: { x: 0.5, y: 1.56, z: -0.01 }, cAv: { x: 0.1, y: -1, z: -0.2 } },
  uppercutArArme: { bassin: { y: 0.83 }, buste: { rot: 20, z: 0.08 }, gAr: { x: 0.24, y: 1.17, z: 0.08 }, cAr: { x: -0.3, y: -1, z: 0.2 } },
  uppercutAr: { bassin: { y: 0.91 }, buste: { rot: 66, hanches: 46, x: 0.09 }, gAr: { x: 0.5, y: 1.56, z: -0.04 }, cAr: { x: 0.1, y: -1, z: 0.2 }, pAr: { talon: 0.05, rot: 14 } },
  // Overhand (5.22) : coude levé, le poing passe par-dessus et redescend sur la cible, buste qui plonge.
  overhandArme: { buste: { rot: 20, hanches: 18, x: 0.06 }, gAr: { x: 0.3, y: 1.66, z: 0.22 }, cAr: { x: -0.2, y: 0.6, z: 1 } },
  overhand: { bassin: { y: 0.84, x: 0.06 }, buste: { rot: -14, hanches: 6, x: 0.2, z: -0.08 }, gAr: { x: 0.86, y: 1.4, z: -0.06 }, gAv: { x: 0.24, y: 1.36, z: -0.14 }, cAr: { x: 0, y: 0.2, z: 1 }, pAr: { talon: 0.06, rot: 6 } },
  jabCorps: { bassin: { y: 0.72, x: 0.06 }, buste: { rot: 58, x: 0.12 }, gAv: { x: 0.75, y: 1.26, z: -0.05 }, cAv: { x: 0, y: -1, z: -0.15 } },
  directCorps: { bassin: { y: 0.72, x: 0.08 }, buste: { rot: -6, hanches: 4, x: 0.14 }, gAr: { x: 0.75, y: 1.26, z: 0 }, gAv: { x: 0.2, y: 1.48, z: -0.1 }, cAr: { x: 0, y: -1, z: 0.1 }, pAr: { talon: 0.05, rot: 10 } },
  blocage: { buste: { rot: 26 }, gAv: { x: 0.25, y: 1.63, z: -0.09 }, gAr: { x: 0.21, y: 1.63, z: 0.08 }, cAv: { x: 0.7, y: -1, z: -0.1 }, cAr: { x: 0.7, y: -1, z: 0.1 } },
  parade: { gAr: { x: 0.42, y: 1.48, z: -0.12 }, cAr: { x: 0.2, y: -1, z: 0.3 } },
  retrait: { bassin: { x: -0.05 }, buste: { x: -0.1, rot: 46 } },
  esquive: { bassin: { y: 0.85, z: 0.04 }, buste: { rot: 54, x: 0.08, z: 0.15 } },
  rouleBas: { bassin: { y: 0.74 }, buste: { x: 0.1, z: -0.12, rot: 46 } },
  rouleSortie: { bassin: { y: 0.76 }, buste: { x: 0.1, z: 0.13, rot: 34 } },
  avanceAv: { pas: { x: 0.08 }, pAv: { x: 0.48 }, bassin: { y: 0.92 } },
  avance: { pas: { x: 0.2 } },
  reculeAr: { pas: { x: -0.08 }, pAr: { x: -0.5 }, bassin: { y: 0.92 } },
  recule: { pas: { x: -0.2 } },
  lateralD1: { pas: { z: 0.1 }, pAr: { z: 0.37 }, bassin: { y: 0.92 } },
  lateralD: { pas: { z: 0.24 } },
  lateralG1: { pas: { z: -0.1 }, pAv: { z: -0.33 }, bassin: { y: 0.92 } },
  lateralG: { pas: { z: -0.24 } },
  pivot: { pas: { rot: -65 }, pAr: { talon: 0.05 }, pAv: { talon: 0.03 } },
  rebond: { bassin: { y: 0.94 }, pAv: { talon: 0.03 }, pAr: { talon: 0.05 } },
};

const fusion = (base, delta) => {
  const r = structuredClone(base);
  for (const [k, v] of Object.entries(delta ?? {})) r[k] = { ...r[k], ...v };
  return r;
};
export const pose = (nom) => fusion(GARDE, P[nom]);

// Un mouvement = étapes [poseClé, durée en ms pour l'atteindre, frappe ?], puis retour en garde.
const MOUVEMENTS = {
  "1": [["jab", 170, true], ["jab", 90]],
  "2": [["direct", 210, true], ["direct", 100]],
  "3": [["crochetAvArme", 170], ["crochetAvMi", 90], ["crochetAv", 100, true], ["crochetAv", 90]],
  "4": [["crochetArArme", 180], ["crochetArMi", 100], ["crochetAr", 110, true], ["crochetAr", 90]],
  "5": [["uppercutAvArme", 220], ["uppercutAv", 170, true], ["uppercutAv", 90]],
  "6": [["uppercutArArme", 230], ["uppercutAr", 180, true], ["uppercutAr", 90]],
  overhand: [["overhandArme", 220], ["overhand", 200, true], ["overhand", 120]],
  "1c": [["jabCorps", 240, true], ["jabCorps", 100]],
  "2c": [["directCorps", 250, true], ["directCorps", 100]],
  blocage: [["blocage", 180], ["blocage", 550]],
  parade: [["parade", 140], ["parade", 120]],
  retrait: [["retrait", 230], ["retrait", 300]],
  esquive: [["esquive", 230], ["esquive", 300]],
  rotation: [["rouleBas", 280], ["rouleSortie", 420], ["rouleSortie", 150]],
  avance: [["avanceAv", 260], ["avance", 220], ["avance", 200]],
  recule: [["reculeAr", 260], ["recule", 220], ["recule", 200]],
  "lateral-d": [["lateralD1", 280], ["lateralD", 220], ["lateralD", 200]],
  "lateral-g": [["lateralG1", 280], ["lateralG", 220], ["lateralG", 200]],
  pivot: [["pivot", 480], ["pivot", 300]],
  garde: [["rebond", 420], ["garde", 420]],
};
const RETOUR_MS = 240;
const RETOUR_PAS_MS = 420; // revenir au centre après un pas, sans à-coup

/** Ce que montre l'animation de chaque fiche de la bibliothèque. */
export const JETONS_TECHNIQUE = {
  "garde-de-base": ["garde", "garde"],
  "pas-avant-arriere": ["avance", "recule"],
  "pas-lateraux": ["lateral-d", "lateral-g"],
  pivot: ["pivot"],
  jab: ["1"], direct: ["2"], overhand: ["overhand"], "combo-1-overhand": ["1", "overhand"], "crochet-avant": ["3"], "crochet-arriere": ["4"],
  "uppercut-avant": ["5"], "uppercut-arriere": ["6"], "coups-au-corps": ["1c", "2c"],
  "blocage-couvert": ["blocage"], parade: ["parade"], retrait: ["retrait"],
  "esquive-laterale": ["esquive"], "esquive-rotative": ["rotation"],
  "combo-1-1": ["1", "1"], "combo-1-2": ["1", "2"], "combo-1-1-2": ["1", "1", "2"], "combo-1-2-3": ["1", "2", "3"],
  "combo-1-2-3-2": ["1", "2", "3", "2"], "combo-2-3-2": ["2", "3", "2"], "combo-1-corps-1": ["1c", "1"],
  "combo-1-2-esquive-2": ["1", "2", "esquive", "2"], "combo-1-2-pivot": ["1", "2", "pivot"],
  // Fiches V5 : un exemple de ce qu'on y travaille.
  "shadow-boxing": ["1", "2", "esquive", "2", "lateral-g"],
  "sac-de-frappe": ["avance", "1", "2", "3", "recule"],
  "echelle-de-rythme": ["avance", "avance", "recule"],
  "carre-boxe": ["avance", "lateral-d", "recule", "lateral-g"],
  "contre-attaque": ["blocage", "2", "3"],
  "gaucher-contre-droitier": ["lateral-g", "2"],
};

export const animable = (jeton) => jeton in MOUVEMENTS;

/**
 * Suite d'images clés pour des jetons : [{ t (ms depuis le début), pose, jeton, frappe }],
 * qui commence et finit en garde. `pause` = temps en garde avant de recommencer.
 */
export function sequence(jetons, { pause = 900 } = {}) {
  const cles = [{ t: 0, pose: structuredClone(GARDE), jeton: null }];
  let t = 0;
  for (const j of jetons) {
    const etapes = MOUVEMENTS[j];
    if (!etapes) continue;
    for (const [nom, ms, frappe] of etapes) { t += ms; cles.push({ t, pose: pose(nom), jeton: j, ...(frappe ? { frappe: true } : {}) }); }
    if (j !== "garde") { t += P[etapes[0][0]]?.pas ? RETOUR_PAS_MS : RETOUR_MS; cles.push({ t, pose: structuredClone(GARDE), jeton: j }); }
  }
  t += pause;
  cles.push({ t, pose: structuredClone(GARDE), jeton: null });
  return { cles, duree: t, jetons: jetons.filter(animable) };
}

const lisse = (u) => u * u * (3 - 2 * u); // départ et arrivée en douceur
const borne = (u) => Math.min(1, Math.max(0, u));
const sec = (u) => 1 - (1 - u) ** 3; // part vite, freine à l'arrivée : un coup sec
const mix = (a, b, u) => {
  if (typeof a === "number") return a + (b - a) * u;
  const r = {};
  for (const k of Object.keys(a)) r[k] = mix(a[k], b[k], u);
  return r;
};
/**
 * Chaîne du mouvement, comme un vrai boxeur : les jambes et les hanches partent en premier,
 * les épaules suivent, le gant arrive en dernier (et sec quand c'est un coup).
 */
function enchainer(a, b, u, frappe) {
  const hanches = lisse(borne(u * 1.4));
  const epaules = lisse(u);
  const gants = frappe ? sec(borne((u - 0.28) / 0.72)) : lisse(borne((u - 0.08) / 0.92));
  const r = {};
  for (const k of Object.keys(a)) {
    const v = k === "bassin" || k === "pas" || k === "pAv" || k === "pAr" ? hanches : k === "buste" ? epaules : gants;
    r[k] = mix(a[k], b[k], v);
  }
  r.buste.hanches = mix(a.buste.hanches, b.buste.hanches, hanches);
  return r;
}

/** Un boxeur n'est jamais figé : léger rebond sur les appuis, respiration, garde qui vit. */
export function vivant(p, t, force = 1) {
  const r = structuredClone(p);
  const w = (t / 640) * Math.PI * 2;
  const rebond = Math.sin(w) * 0.011 * force;
  r.bassin.y += rebond;
  for (const g of ["gAv", "gAr"]) r[g].y += rebond * 0.5 + Math.sin(w * 0.5 + (g === "gAv" ? 0 : 1.7)) * 0.008 * force;
  r.gAv.x += Math.sin(w * 0.5) * 0.012 * force;
  r.buste.rot += Math.sin(w * 0.25) * 2.5 * force;
  r.buste.z += Math.sin(w * 0.25 + 1) * 0.012 * force;
  r.pAv.talon += Math.max(0, -Math.sin(w)) * 0.012 * force;
  r.pAr.talon += Math.max(0, -Math.sin(w)) * 0.02 * force;
  return r;
}

/**
 * Pose à l'instant t (bouclé sur la durée), le jeton en cours, son rang dans la suite,
 * et `impact` : millisecondes depuis le dernier coup arrivé au bout (null s'il n'y en a pas de récent).
 */
export function poseA(seq, t) {
  const tt = ((t % seq.duree) + seq.duree) % seq.duree;
  const { cles } = seq;
  let i = 1;
  while (i < cles.length - 1 && cles[i].t < tt) i++;
  const a = cles[i - 1], b = cles[i];
  const u = b.t === a.t ? 1 : Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t)));
  let impact = null, rang = -1, dernier = null;
  for (let k = 1; k < cles.length && cles[k - 1].t < tt + 1e-9; k++) {
    const c = cles[k];
    if (c.jeton !== dernier && c.jeton !== null) { rang++; dernier = c.jeton; }
    if (c.jeton === null) dernier = null;
    if (c.frappe && c.t <= tt && tt - c.t < 260) impact = { ms: tt - c.t, gant: null };
  }
  return { pose: enchainer(a.pose, b.pose, u, !!b.frappe), jeton: b.jeton, rang: b.jeton === null ? -1 : rang, impact };
}

/** Cinématique inverse à deux segments : où placer le coude (ou le genou). */
export function ik(racine, cible, l1, l2, pole) {
  let d = moins(cible, racine);
  let L = norme(d);
  const max = l1 + l2 - 1e-6, min = Math.abs(l1 - l2) + 1e-6;
  if (L > max) { d = fois(unit(d), max); L = max; }
  if (L < min) { d = fois(unit(d), min); L = min; }
  const bout = plus(racine, d);
  const dir = unit(d);
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // Composante du pôle perpendiculaire au segment racine → bout.
  let p = moins(pole, fois(dir, scal(pole, dir)));
  if (norme(p) < 1e-6) p = Math.abs(dir.y) < 0.9 ? v3(0, -1, 0) : v3(1, 0, 0);
  return { milieu: plus(plus(racine, fois(dir, a)), fois(unit(p), h)), bout };
}

/** Pose → articulations en 3D (repère orthodoxe). */
export function articulations(p) {
  const { pas, bassin, buste } = p;
  const C = CORPS;
  // Côté avant pour une rotation donnée : épaule avant tournée vers l'adversaire de `deg` degrés.
  const cote = (deg) => v3(Math.sin(rad(deg)), 0, -Math.cos(rad(deg)));
  const pelvis = v3(bassin.x, bassin.y, bassin.z);
  const ch = cote(buste.hanches), ce = cote(buste.rot);
  const hAv = plus(pelvis, fois(ch, C.hanches)), hAr = plus(pelvis, fois(ch, -C.hanches));
  const cou = plus(pelvis, v3(buste.x, C.cou + buste.y, buste.z));
  const eAv = plus(cou, fois(ce, C.epaules)), eAr = plus(cou, fois(ce, -C.epaules));
  const tete = plus(cou, v3(0.025 + buste.x * 0.25, 0.17, buste.z * 0.3));
  // Les gants suivent le haut du corps (une esquive emmène la garde avec la tête).
  const suit = moins(cou, v3(GARDE.bassin.x + GARDE.buste.x, GARDE.bassin.y + C.cou + GARDE.buste.y, GARDE.bassin.z + GARDE.buste.z));
  const gAv = plus(v3(p.gAv.x, p.gAv.y, p.gAv.z), suit), gAr = plus(v3(p.gAr.x, p.gAr.y, p.gAr.z), suit);
  const brasAv = ik(eAv, gAv, C.bras, C.avantBras, p.cAv);
  const brasAr = ik(eAr, gAr, C.bras, C.avantBras, p.cAr);
  const cheville = (f) => v3(f.x, C.cheville + f.talon, f.z);
  const kAv = cheville(p.pAv), kAr = cheville(p.pAr);
  const jambeAv = ik(hAv, kAv, C.cuisse, C.tibia, v3(1, 0.1, -0.25));
  const jambeAr = ik(hAr, kAr, C.cuisse, C.tibia, v3(1, 0.1, 0.25));
  const orteil = (k, f, sens) => v3(k.x + 0.15 * Math.cos(rad(sens)), Math.max(0.02, k.y - 0.07 - f.talon * 0.8), k.z + 0.15 * Math.sin(rad(sens)));
  const j = {
    tete, cou, bassin: pelvis, hAv, hAr, eAv, eAr,
    coudeAv: brasAv.milieu, gantAv: brasAv.bout, coudeAr: brasAr.milieu, gantAr: brasAr.bout,
    genouAv: jambeAv.milieu, chevilleAv: jambeAv.bout, genouAr: jambeAr.milieu, chevilleAr: jambeAr.bout,
    orteilAv: orteil(jambeAv.bout, p.pAv, p.pAv.rot), orteilAr: orteil(jambeAr.bout, p.pAr, p.pAr.rot),
  };
  // Déplacement global, puis pivot autour du pied avant.
  const pivotC = v3(p.pAv.x + pas.x, 0, p.pAv.z + pas.z);
  const cr = Math.cos(rad(pas.rot)), sr = Math.sin(rad(pas.rot));
  for (const k of Object.keys(j)) {
    const q = plus(j[k], v3(pas.x, 0, pas.z));
    const dx = q.x - pivotC.x, dz = q.z - pivotC.z;
    j[k] = v3(pivotC.x + dx * cr - dz * sr, q.y, pivotC.z + dx * sr + dz * cr);
  }
  return j;
}

/** Angles de vue proposés : de combien la caméra tourne de côté vers la face du boxeur. */
export const VUES = { "trois-quarts": { nom: "3/4", angle: 38 }, profil: { nom: "profil", angle: 6 }, face: { nom: "face", angle: 78 } };
export const ORDRE_VUES = ["trois-quarts", "profil", "face"];

/** Taille du dessin (repère SVG) et position du sol. */
export const CADRE = { l: 240, h: 240, sol: 222, echelle: 112, centre: 0.22 };

/**
 * Articulations 3D → points à l'écran : { x, y, p (profondeur, plus grand = plus près), k (échelle de perspective) }.
 * La caméra regarde depuis le côté de la main arrière, un peu en hauteur ; la fausse garde est le reflet à l'écran.
 */
export function projeter(j, { vue = "trois-quarts", fausseGarde = false } = {}) {
  const a = rad((VUES[vue] ?? VUES["trois-quarts"]).angle);
  const cam = v3(Math.sin(a), 0, Math.cos(a)); // de la scène vers la caméra
  const droite = v3(Math.cos(a), 0, -Math.sin(a));
  const inc = rad(9), F = 5;
  const sens = fausseGarde ? -1 : 1;
  const r = {};
  for (const [k, q] of Object.entries(j)) {
    const d = scal(q, cam);
    const kp = F / (F - d);
    const u = scal(q, droite) - CADRE.centre;
    const v = q.y * Math.cos(inc) - d * Math.sin(inc);
    r[k] = { x: CADRE.l / 2 + sens * u * kp * CADRE.echelle, y: CADRE.sol - v * kp * CADRE.echelle, p: d, k: kp };
  }
  return r;
}

/** Reflet à l'écran (ce qui change entre garde orthodoxe et fausse garde). */
export function miroir(points) {
  const r = {};
  for (const [k, q] of Object.entries(points)) r[k] = { ...q, x: CADRE.l - q.x };
  return r;
}

/** Raccourci : pose → points écran. */
export const dessin = (p, o) => projeter(articulations(p), o);
