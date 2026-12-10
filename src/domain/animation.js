// Animations des techniques, faites maison : un boxeur vu de face (comme par son adversaire),
// décrit par quelques points. Chaque mouvement est une suite de poses ; on interpole entre elles.
// Les poses sont écrites pour un orthodoxe (gauche devant) et retournées en miroir pour la fausse garde.

/** Pose de garde orthodoxe, repère SVG 200 × 240. Gants : x, y, s (taille : plus gros = plus près de toi). */
export const GARDE = {
  pas: { dx: 0, s: 1 },            // déplacement de tout le boxeur, pieds compris
  corps: { dx: 0, dy: 0, s: 1, sx: 1 }, // haut du corps seul (esquives, rotation du buste)
  tete: { x: 100, y: 50 },
  gAv: { x: 120, y: 74, s: 1.1 }, // gant avant (bras gauche de l'orthodoxe, à droite à l'écran)
  gAr: { x: 86, y: 66, s: 1 },    // gant arrière, collé au menton
  pAv: { x: 128 }, pAr: { x: 74 },
};

// Poses clés (seuls les champs qui changent par rapport à la garde).
const P = {
  jab: { tete: { x: 96, y: 50 }, gAv: { x: 104, y: 56, s: 2 } },
  direct: { corps: { sx: 0.92 }, tete: { x: 106, y: 50 }, gAv: { x: 124, y: 80, s: 1 }, gAr: { x: 98, y: 56, s: 2 } },
  crochetAvArme: { gAv: { x: 152, y: 62, s: 1.3 }, tete: { x: 94, y: 51 } },
  crochetAv: { corps: { sx: 0.9 }, gAv: { x: 100, y: 56, s: 1.5 }, tete: { x: 92, y: 52 } },
  crochetArArme: { gAr: { x: 48, y: 62, s: 1.3 }, tete: { x: 106, y: 51 } },
  crochetAr: { corps: { sx: 0.9 }, gAr: { x: 100, y: 56, s: 1.5 }, tete: { x: 108, y: 52 }, gAv: { x: 122, y: 70, s: 1.1 } },
  uppercutAvArme: { corps: { dy: 8 }, gAv: { x: 122, y: 104, s: 1.1 }, tete: { x: 104, y: 54 } },
  uppercutAv: { corps: { dy: -2 }, gAv: { x: 104, y: 52, s: 1.6 }, tete: { x: 96, y: 50 } },
  uppercutArArme: { corps: { dy: 8 }, gAr: { x: 80, y: 104, s: 1.1 }, tete: { x: 96, y: 54 } },
  uppercutAr: { corps: { dy: -2, sx: 0.92 }, gAr: { x: 98, y: 52, s: 1.6 }, tete: { x: 106, y: 50 } },
  jabCorps: { corps: { dy: 16 }, tete: { x: 94, y: 52 }, gAv: { x: 104, y: 112, s: 1.9 } },
  blocage: { gAv: { x: 118, y: 49, s: 1.25 }, gAr: { x: 82, y: 49, s: 1.25 }, tete: { x: 100, y: 54 } },
  parade: { gAr: { x: 112, y: 60, s: 1.3 } },
  retrait: { corps: { dy: -4, s: 0.9 } },
  esquive: { corps: { dx: -18, dy: 6 }, tete: { x: 92, y: 52 } },
  rouleBas: { corps: { dx: -16, dy: 24 } },
  rouleSortie: { corps: { dx: 16, dy: 24 } },
  avance: { pas: { s: 1.1 } },
  recule: { pas: { s: 0.9 } },
  lateralD: { pas: { dx: 24 } },
  lateralG: { pas: { dx: -24 } },
  pivot: { pas: { dx: 22 }, corps: { sx: 0.78 }, pAr: { x: 96 } },
  rebond: { corps: { dy: 3 } },
};

const fusion = (base, delta) => {
  const r = structuredClone(base);
  for (const [k, v] of Object.entries(delta ?? {})) r[k] = { ...r[k], ...v };
  return r;
};
export const pose = (nom) => fusion(GARDE, P[nom]);

// Un mouvement = étapes [poseClé, durée en ms pour l'atteindre], puis retour en garde.
const MOUVEMENTS = {
  "1": [["jab", 160], ["jab", 70]],
  "2": [["direct", 190], ["direct", 80]],
  "3": [["crochetAvArme", 160], ["crochetAv", 170], ["crochetAv", 70]],
  "4": [["crochetArArme", 170], ["crochetAr", 180], ["crochetAr", 70]],
  "5": [["uppercutAvArme", 200], ["uppercutAv", 170], ["uppercutAv", 70]],
  "6": [["uppercutArArme", 200], ["uppercutAr", 180], ["uppercutAr", 70]],
  "1c": [["jabCorps", 220], ["jabCorps", 80]],
  "2c": [["jabCorps", 230], ["jabCorps", 80]],
  blocage: [["blocage", 180], ["blocage", 500]],
  parade: [["parade", 120], ["parade", 60]],
  retrait: [["retrait", 220], ["retrait", 250]],
  esquive: [["esquive", 220], ["esquive", 250]],
  rotation: [["rouleBas", 260], ["rouleSortie", 380], ["rouleSortie", 120]],
  avance: [["avance", 320], ["avance", 150]],
  recule: [["recule", 320], ["recule", 150]],
  "lateral-d": [["lateralD", 380], ["lateralD", 150]],
  "lateral-g": [["lateralG", 380], ["lateralG", 150]],
  pivot: [["pivot", 450], ["pivot", 250]],
  garde: [["rebond", 450], ["garde", 450]],
};
const RETOUR_MS = 220;

/** Ce que montre l'animation de chaque technique de la bibliothèque. */
export const JETONS_TECHNIQUE = {
  "garde-de-base": ["garde", "garde"],
  "pas-avant-arriere": ["avance", "recule"],
  "pas-lateraux": ["lateral-d", "lateral-g"],
  pivot: ["pivot"],
  jab: ["1"], direct: ["2"], "crochet-avant": ["3"], "crochet-arriere": ["4"],
  "uppercut-avant": ["5"], "uppercut-arriere": ["6"], "coups-au-corps": ["1c", "2c"],
  "blocage-couvert": ["blocage"], parade: ["parade"], retrait: ["retrait"],
  "esquive-laterale": ["esquive"], "esquive-rotative": ["rotation"],
  "combo-1-1": ["1", "1"], "combo-1-2": ["1", "2"], "combo-1-1-2": ["1", "1", "2"], "combo-1-2-3": ["1", "2", "3"],
  "combo-1-2-3-2": ["1", "2", "3", "2"], "combo-2-3-2": ["2", "3", "2"], "combo-1-corps-1": ["1c", "1"],
  "combo-1-2-esquive-2": ["1", "2", "esquive", "2"], "combo-1-2-pivot": ["1", "2", "pivot"],
};

export const animable = (jeton) => jeton in MOUVEMENTS;

/**
 * Suite d'images clés pour des jetons : [{ t (ms depuis le début), pose }], qui commence et finit en garde.
 * `pause` = temps en garde avant de recommencer.
 */
export function sequence(jetons, { pause = 900 } = {}) {
  const cles = [{ t: 0, pose: structuredClone(GARDE), jeton: null }];
  let t = 0;
  for (const j of jetons) {
    const etapes = MOUVEMENTS[j];
    if (!etapes) continue;
    for (const [nom, ms] of etapes) { t += ms; cles.push({ t, pose: pose(nom), jeton: j }); }
    if (j !== "garde") { t += RETOUR_MS; cles.push({ t, pose: structuredClone(GARDE), jeton: j }); }
  }
  t += pause;
  cles.push({ t, pose: structuredClone(GARDE), jeton: null });
  return { cles, duree: t };
}

const lisse = (u) => u * u * (3 - 2 * u); // départ et arrivée en douceur
const mix = (a, b, u) => {
  if (typeof a === "number") return a + (b - a) * u;
  const r = {};
  for (const k of Object.keys(a)) r[k] = mix(a[k], b[k], u);
  return r;
};

/** Pose à l'instant t (bouclé sur la durée), plus le jeton en cours (pour l'afficher). */
export function poseA(seq, t) {
  const tt = ((t % seq.duree) + seq.duree) % seq.duree;
  const { cles } = seq;
  let i = 1;
  while (i < cles.length - 1 && cles[i].t < tt) i++;
  const a = cles[i - 1], b = cles[i];
  const u = b.t === a.t ? 1 : Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t)));
  return { pose: mix(a.pose, b.pose, lisse(u)), jeton: b.jeton };
}

/** Fausse garde : tout est retourné autour de l'axe vertical (x → 200 − x, décalages inversés). */
export function miroir(p) {
  const r = structuredClone(p);
  for (const k of ["tete", "gAv", "gAr", "pAv", "pAr"]) r[k].x = 200 - r[k].x;
  r.corps.dx = -r.corps.dx;
  r.pas.dx = -r.pas.dx;
  return r;
}

/** Pose → coordonnées à dessiner (points du squelette, rayons des gants). */
export function squelette(p) {
  const { pas, corps } = p;
  const sol = 228;
  const X = (x) => 100 + ((x - 100) * corps.sx * corps.s) * pas.s + corps.dx + pas.dx;
  const Y = (y) => sol + (y - sol) * corps.s * pas.s + corps.dy;
  const pied = (x) => ({ x: 100 + (x - 100) * pas.s + pas.dx, y: sol });
  const hanches = [86, 114].map((x) => ({ x: 100 + ((x - 100) * pas.s) + pas.dx + corps.dx * 0.5, y: sol - 80 * pas.s + corps.dy * 0.6 }));
  const epaules = [74, 126].map((x) => ({ x: X(x), y: Y(88) }));
  const pAr = pied(p.pAr.x), pAv = pied(p.pAv.x);
  const genou = (h, f, sens) => ({ x: (h.x + f.x) / 2 + sens * (6 + corps.dy * 0.4), y: (h.y + f.y) / 2 });
  const gant = (g) => ({ x: X(g.x), y: Y(g.y), r: 11 * g.s * corps.s * pas.s });
  return {
    tete: { x: X(p.tete.x), y: Y(p.tete.y), r: 17 * corps.s * pas.s },
    epaules, hanches,
    // chaque hanche va au pied de son côté de l'écran (vrai en garde normale comme en miroir)
    jambes: (([pg, pd]) => [[hanches[0], genou(hanches[0], pg, -1), pg], [hanches[1], genou(hanches[1], pd, 1), pd]])([pAr, pAv].sort((a, b) => a.x - b.x)),
    // épaule arrière à gauche de l'écran pour l'orthodoxe : gant arrière ← épaule 0, gant avant ← épaule 1
    gAr: gant(p.gAr), gAv: gant(p.gAv),
  };
}
