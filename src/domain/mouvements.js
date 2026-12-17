// Mouvements filmés (5.18) : de vrais boxeurs enregistrés en capture de mouvement (bibliothèque Mixamo d'Adobe),
// transposés sur notre boxeur par scripts/mouvements-mixamo.mjs. Ce module est pur (pas de three.js) :
// il décode les poses, les échantillonne et enchaîne les mouvements d'une fiche, avec des fondus courts.
//
// Format du fichier (src/assets/mouvements.json) :
//   { fps, os: [noms des os], clips: { nom: { n (images), q (base64 Int16 x,y,z,w par os et par image), h (base64 Int16 bassin x,y,z en 1/10 000 m) } } }
//   Le bassin (os 0) est donné dans le repère du modèle (y en haut, face vers +z) ; les autres os, par rapport à leur parent.

/**
 * Quel mouvement filmé pour chaque jeton, et quelle partie garder (secondes dans le clip).
 * frappe = instant où le coup arrive ; inverse = joué à l'envers ; allerRetour = aller, tenir, puis revenir.
 */
export const MOUVEMENTS_FILMES = {
  garde: { clip: "bouncing-boxing-idle", debut: 0, fin: null },
  "1": { clip: "short-head-jab", debut: 0, fin: null, frappe: 0.4 },
  "2": { clip: "cross-punch", debut: 0, fin: null, frappe: 0.4 },
  "3": { clip: "short-hook-punch-to-the-head", debut: 0, fin: null, frappe: 0.45 },
  "4": { clip: "hook-punch-with-the-rear-hand", debut: 0, fin: null, frappe: 0.42 },
  "5": { clip: "boxing-lead-hand-uppercut", debut: 0.2, fin: null, frappe: 0.9 },
  "6": { clip: "boxing-back-hand-uppercut", debut: 0, fin: null, frappe: 0.7 },
  // fabriqué depuis le direct filmé par scripts/overhand.mjs (impact à 0,4 s × 1,3)
  overhand: { clip: "overhand", debut: 0, fin: null, frappe: 0.52 },
  "1c": { clip: "short-body-jab", debut: 0, fin: null, frappe: 0.5 },
  "2c": { clip: "boxing-body-jab-cross-short", debut: 0.38, fin: null, frappe: 0.7 },
  blocage: { clip: "high-center-block", debut: 0, fin: 0.22, allerRetour: true, tenir: 0.5 },
  parade: { clip: "high-right-block", debut: 0, fin: 0.3, allerRetour: true, tenir: 0.15 },
  retrait: { clip: "boxing-dodge-retreat", debut: 0.45, fin: 0.9, allerRetour: true, tenir: 0.2 },
  esquive: { clip: "low-left-block", debut: 0.1, fin: 0.45, allerRetour: true, tenir: 0.15 },
  rotation: { clip: "boxing-dodge-advance", debut: 0, fin: 1.4 },
  avance: { clip: "short-boxing-step-forward", debut: 0, fin: null },
  recule: { clip: "short-boxing-step-backward", debut: 0, fin: null },
  "lateral-g": { clip: "short-left-boxing-side-step", debut: 0, fin: null },
  "lateral-d": { clip: "short-left-boxing-side-step", debut: 0, fin: null, inverse: true },
  pivot: { clip: "high-right-boxing-pivot", debut: 0, fin: null },
};
/** Garde entre deux enchaînements. */
export const ATTENTE = "bouncing-boxing-idle";
const FONDU = 0.14; // secondes de fondu entre deux mouvements

const deB64 = (s) => {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Int16Array(u.buffer);
};

/** Décode le fichier : quaternions et bassin en Float32Array. */
export function decoder(donnees) {
  const clips = {};
  for (const [nom, c] of Object.entries(donnees.clips)) {
    const q = deB64(c.q), h = deB64(c.h);
    clips[nom] = { n: c.n, duree: (c.n - 1) / donnees.fps, q: Float32Array.from(q, (v) => v / 32767), h: Float32Array.from(h, (v) => v / 10000) };
  }
  return { fps: donnees.fps, os: donnees.os, clips };
}

/**
 * Pose d'un clip à l'instant t (s) : { q: Float32Array(4 × os), h: [x,y,z] }.
 * Interpolation en courbe (Catmull-Rom) sur quatre images, pas en ligne droite entre deux :
 * le mouvement reste souple entre les images enregistrées, même au ralenti (5.23).
 */
export function echantillon(lib, nom, t) {
  const c = lib.clips[nom], B = lib.os.length;
  const f = Math.min(c.n - 1, Math.max(0, t * lib.fps));
  const i = Math.min(c.n - 2, Math.floor(f)), u = f - i;
  const i0 = Math.max(0, i - 1), i3 = Math.min(c.n - 1, i + 2);
  const q = new Float32Array(B * 4);
  for (let b = 0; b < B; b++) courbeQ(c.q, (i0 * B + b) * 4, (i * B + b) * 4, ((i + 1) * B + b) * 4, (i3 * B + b) * 4, u, q, b * 4);
  const h = [0, 1, 2].map((k) => cr(c.h[i0 * 3 + k], c.h[i * 3 + k], c.h[(i + 1) * 3 + k], c.h[i3 * 3 + k], u));
  return { q, h };
}

/** Catmull-Rom : courbe qui passe par p1 (u = 0) et p2 (u = 1). */
export const cr = (p0, p1, p2, p3, u) => {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
};

/** Quaternion en courbe : les quatre images sont mises du même côté que la deuxième, puis renormalisées. */
function courbeQ(Q, a, b, c, d, u, out, o) {
  const signe = (x) => (Q[b] * Q[x] + Q[b + 1] * Q[x + 1] + Q[b + 2] * Q[x + 2] + Q[b + 3] * Q[x + 3] < 0 ? -1 : 1);
  const sa = signe(a), sc = signe(c), sd = signe(d);
  let n = 0;
  for (let k = 0; k < 4; k++) { out[o + k] = cr(Q[a + k] * sa, Q[b + k], Q[c + k] * sc, Q[d + k] * sd, u); n += out[o + k] * out[o + k]; }
  n = Math.sqrt(n) || 1;
  for (let k = 0; k < 4; k++) out[o + k] /= n;
}

/** Mélange de deux poses (fondu). */
export function melanger(a, b, u) {
  const q = new Float32Array(a.q.length);
  for (let o = 0; o < q.length; o += 4) slerp(a.q, o, b.q, o, u, q, o);
  return { q, h: a.h.map((v, k) => v + (b.h[k] - v) * u) };
}

function slerp(A, ia, Bq, ib, u, out, io) {
  let x = Bq[ib], y = Bq[ib + 1], z = Bq[ib + 2], w = Bq[ib + 3];
  const ax = A[ia], ay = A[ia + 1], az = A[ia + 2], aw = A[ia + 3];
  let d = ax * x + ay * y + az * z + aw * w;
  if (d < 0) { x = -x; y = -y; z = -z; w = -w; d = -d; }
  // nlerp : assez précis entre deux images ou pour un fondu court, et bien moins coûteux
  const rx = ax + (x - ax) * u, ry = ay + (y - ay) * u, rz = az + (z - az) * u, rw = aw + (w - aw) * u;
  const n = Math.hypot(rx, ry, rz, rw) || 1;
  out[io] = rx / n; out[io + 1] = ry / n; out[io + 2] = rz / n; out[io + 3] = rw / n;
}

// Repère du sol : position (x, z) du bassin et lacet (rotation autour de la verticale) d'une pose.
const racine = (lib, nom, t) => { const p = echantillon(lib, nom, t); return { x: p.h[0], z: p.h[2], lacet: lacetDe(p.q) }; };
function lacetDe(q) {
  // le bassin est l'os 0 ; on regarde où va son axe avant (0, 0, 1)
  const [x, y, z, w] = q;
  const fx = 2 * (x * z + w * y), fz = 1 - 2 * (x * x + y * y);
  return Math.atan2(fx, fz);
}
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Temps dans le clip pour un temps u (s) depuis le début du segment, à vitesse 1. */
export function tempsClip(seg, u) {
  const L = seg.fin - seg.debut;
  if (seg.allerRetour) {
    const r = u < L ? u : u < L + seg.tenir ? L : Math.max(0, 2 * L + seg.tenir - u);
    return seg.debut + r;
  }
  const r = Math.min(L, Math.max(0, u));
  return seg.inverse ? seg.fin - r : seg.debut + r;
}

/**
 * Programme d'une fiche : la garde, puis chaque mouvement à la suite, puis la garde le temps de `pause`.
 * Les pas et pivots déplacent vraiment le boxeur ; la garde finale le ramène doucement au centre pour boucler.
 * Renvoie { segments: [{ jeton, rang, clip, debut, fin, t0, duree, frappe, ancre }], duree, jetons }.
 */
export function programme(lib, jetons, { pause = 1.0, vitesse = 1 } = {}) {
  const segments = [];
  let t = 0, rang = -1, pos = null, lacet = 0;
  const ajoute = (jeton, m, retour = false) => {
    const c = lib.clips[m.clip];
    if (!c) return;
    const fin = Math.min(m.fin ?? c.duree, c.duree), debut = Math.min(m.debut ?? 0, fin);
    const seg = { jeton, rang: -1, clip: m.clip, debut, fin, inverse: !!m.inverse, allerRetour: !!m.allerRetour, tenir: m.tenir ?? 0 };
    const L = fin - debut;
    seg.duree = (seg.allerRetour ? 2 * L + seg.tenir : L) / vitesse;
    seg.t0 = t;
    if (jeton) seg.rang = ++rang;
    seg.frappe = m.frappe != null ? t + (m.frappe - debut) / vitesse : null;
    // Ancrage au sol : le début du segment part de là où le précédent s'est arrêté.
    const r0 = racine(lib, m.clip, tempsClip(seg, 0)), r1 = racine(lib, m.clip, tempsClip(seg, L * 2 + seg.tenir));
    if (!pos) pos = { x: r0.x, z: r0.z };
    seg.ancre = { ref: r0, pos: { ...pos }, lacet, retour };
    // Où il finit (dans le repère du sol).
    const dx = r1.x - r0.x, dz = r1.z - r0.z, cs = Math.cos(lacet), sn = Math.sin(lacet);
    pos = { x: pos.x + cs * dx + sn * dz, z: pos.z - sn * dx + cs * dz };
    lacet = angle(lacet + angle(r1.lacet - r0.lacet));
    segments.push(seg);
    t += seg.duree - FONDU;
  };
  ajoute(null, { clip: ATTENTE, debut: 0, fin: 0.2 });
  const valides = jetons.filter((j) => MOUVEMENTS_FILMES[j] && lib.clips[MOUVEMENTS_FILMES[j].clip]);
  for (const j of valides) ajoute(j, MOUVEMENTS_FILMES[j]);
  // La garde finale se termine à la fin du clip d'attente, qui est aussi son début : la boucle se referme.
  const dA = lib.clips[ATTENTE]?.duree ?? 2;
  ajoute(null, { clip: ATTENTE, debut: Math.max(0.2, dA - Math.max(pause, 0.8)), fin: dA }, true);
  return { segments, duree: t + FONDU, jetons: valides };
}

/** Pose d'un segment à l'instant tt (s, temps du programme), posée au bon endroit du sol. */
function poseSegment(lib, seg, tt, vitesse) {
  const u = Math.min(seg.duree, Math.max(0, tt - seg.t0)) * vitesse;
  const p = echantillon(lib, seg.clip, tempsClip(seg, u));
  const { ref, pos, lacet, retour } = seg.ancre;
  // La garde finale ramène doucement au centre (la boucle repart d'ici sans à-coup).
  const k = retour ? lisse(Math.min(1, u / Math.max(1e-6, seg.duree * vitesse))) : 0;
  const a = lacet * (1 - k), px = pos.x + (ref.x - pos.x) * k, pz = pos.z + (ref.z - pos.z) * k;
  if (Math.abs(a) < 1e-6 && Math.abs(px - ref.x) < 1e-6 && Math.abs(pz - ref.z) < 1e-6) return p;
  const cs = Math.cos(a), sn = Math.sin(a), dx = p.h[0] - ref.x, dz = p.h[2] - ref.z;
  p.h = [px + cs * dx + sn * dz, p.h[1], pz - sn * dx + cs * dz];
  // rotation autour de la verticale appliquée au bassin (os 0, noté dans le repère du modèle)
  const qy = [0, Math.sin(a / 2), 0, Math.cos(a / 2)], q = p.q.slice(0, 4);
  p.q[0] = qy[3] * q[0] + qy[0] * q[3] + qy[1] * q[2] - qy[2] * q[1];
  p.q[1] = qy[3] * q[1] - qy[0] * q[2] + qy[1] * q[3] + qy[2] * q[0];
  p.q[2] = qy[3] * q[2] + qy[0] * q[1] - qy[1] * q[0] + qy[2] * q[3];
  p.q[3] = qy[3] * q[3] - qy[0] * q[0] - qy[1] * q[1] - qy[2] * q[2];
  return p;
}
const lisse = (u) => u * u * (3 - 2 * u);

/** Ce que le corps fait à l'instant t (s, bouclé) : pose mélangée, jeton en cours, son rang, impact récent (ms). */
export function instant(lib, prog, t, vitesse = 1) {
  const tt = ((t % prog.duree) + prog.duree) % prog.duree;
  const S = prog.segments;
  let i = S.findIndex((s) => tt < s.t0 + s.duree);
  if (i < 0) i = S.length - 1;
  const s = S[i], n = S[i + 1];
  let pose = poseSegment(lib, s, tt, vitesse);
  if (n && tt > n.t0) pose = melanger(pose, poseSegment(lib, n, tt, vitesse), lisse(Math.min(1, (tt - n.t0) / FONDU)));
  // le jeton passe au suivant au milieu du fondu
  const cur = n && tt > n.t0 + FONDU / 2 ? n : s;
  let impact = null;
  for (const seg of S) if (seg.frappe != null && tt >= seg.frappe && tt - seg.frappe < 0.26) impact = { ms: (tt - seg.frappe) * 1000 };
  return { pose, jeton: cur.jeton, rang: cur.rang, impact };
}
