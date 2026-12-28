// Mise en scène des animations (5.21), d'après la vidéo de démonstration envoyée par l'utilisateur :
// sac de frappe rouge qui encaisse les coups, ralenti au moment de l'impact, nom du coup en grand.
// Module pur (pas de three.js, pas de DOM) : testé dans tests/mise-en-scene.test.mjs.

/** Jetons qui sont des coups (ceux-là frappent le sac). */
export const COUPS = new Set(["1", "2", "3", "4", "5", "6", "1c", "2c", "overhand"]);

/** Le sac n'apparaît que si la fiche contient au moins un coup (pas pour une esquive seule ou un pas). */
export const avecSac = (jetons) => jetons.some((j) => COUPS.has(j));

/** Ralenti : vitesse la plus basse, et la fenêtre (ms) avant et après l'arrivée du coup. */
export const RALENTI = { min: 0.28, avant: 160, apres: 240 };

/**
 * Vitesse du temps à l'instant tt (ms, dans la boucle de durée `duree`) : 1 en temps normal,
 * descend en douceur jusqu'à RALENTI.min autour de chaque arrivée de coup (`frappes`, ms), puis repart.
 */
export function vitesseRalenti(frappes, tt, duree) {
  let v = 1;
  for (const f of frappes) {
    // distance signée la plus courte (la boucle recommence : un coup en fin de boucle compte aussi au début)
    let d = tt - f;
    if (duree > 0) d = ((((d + duree / 2) % duree) + duree) % duree) - duree / 2;
    const fen = d < 0 ? RALENTI.avant : RALENTI.apres;
    const u = Math.min(1, Math.abs(d) / fen);
    // cloche douce : 0 au centre (coup), 1 au bord de la fenêtre
    const k = u * u * (3 - 2 * u);
    v = Math.min(v, RALENTI.min + (1 - RALENTI.min) * k);
  }
  return v;
}

/**
 * Avance le temps de l'animation de `dt` ms d'horloge en tenant compte du ralenti.
 * Découpé en petits pas pour ne pas sauter par-dessus la fenêtre d'un coup.
 */
export function avancer(t, dt, frappes, duree) {
  let reste = dt;
  while (reste > 0) {
    const pas = Math.min(8, reste);
    t += pas * vitesseRalenti(frappes, t, duree);
    reste -= pas;
  }
  return t;
}

/**
 * Sac de frappe suspendu : pendule amorti dans deux directions (vers l'avant x, sur le côté z).
 * Les angles sont en radians ; `frapper` donne une vitesse dans la direction du coup.
 */
export class Sac {
  constructor({ raideur = 9, amorti = 1.6, max = 0.22 } = {}) {
    Object.assign(this, { raideur, amorti, max, ax: 0, az: 0, vx: 0, vz: 0 });
  }
  /** @param dx @param dz direction horizontale du coup (normalisée ici) @param force rad/s */
  frapper(dx, dz, force = 0.9) {
    const n = Math.hypot(dx, dz) || 1;
    this.vx += (dx / n) * force; this.vz += (dz / n) * force;
  }
  /** Avance de dt secondes (petits pas : stable même si l'image saute). */
  avancer(dt) {
    let reste = Math.min(dt, 0.25);
    while (reste > 1e-6) {
      const h = Math.min(1 / 120, reste);
      this.vx += (-this.raideur * this.ax - this.amorti * this.vx) * h;
      this.vz += (-this.raideur * this.az - this.amorti * this.vz) * h;
      this.ax = Math.max(-this.max, Math.min(this.max, this.ax + this.vx * h));
      this.az = Math.max(-this.max, Math.min(this.max, this.az + this.vz * h));
      reste -= h;
    }
  }
  get calme() { return Math.abs(this.ax) + Math.abs(this.az) + Math.abs(this.vx) + Math.abs(this.vz) < 1e-3; }
}

/** Titre d'un enchaînement, comme en haut de la vidéo : « JAB + DIRECT + CROCHET AVANT ». */
export function titreEnchainement(jetons, noms) {
  return jetons.map((j) => (noms[j] ?? j).toUpperCase());
}

/** Pas d'appui vers le sac (m) : le boxeur avance un peu pour un coup court, recule pour un coup long. */
export const APPUI = { max: 0.12, avant: 260, apres: 180, passage: 60 };

/**
 * Images clés du pas d'appui : 0 au début et à la fin de la boucle, `decalages[i]` tenu autour de chaque coup.
 * @param frappes instants des coups (ms) @param decalages décalage voulu pour chaque coup (m) @param duree boucle (ms)
 */
export function clesAppui(frappes, decalages, duree) {
  const cles = [{ t: 0, d: 0 }];
  frappes.forEach((f, i) => {
    const d = Math.max(-APPUI.max, Math.min(APPUI.max, decalages[i] ?? 0));
    cles.push({ t: f - APPUI.avant, d }, { t: f + APPUI.apres, d });
  });
  cles.push({ t: duree, d: 0 });
  // si deux coups se suivent de près, leurs fenêtres se chevauchent : on coupe au milieu, avec un court
  // passage de l'un à l'autre (temps toujours croissants, pas de saut)
  for (let i = 1; i < cles.length; i++) {
    if (cles[i].t < cles[i - 1].t + 2 * APPUI.passage) {
      const m = (cles[i].t + cles[i - 1].t) / 2;
      cles[i - 1].t = Math.max(cles[i - 2]?.t ?? 0, m - APPUI.passage);
      cles[i].t = Math.max(cles[i - 1].t, m + APPUI.passage);
    }
  }
  for (const c of cles) c.t = Math.max(0, Math.min(duree, c.t));
  return cles;
}

/** Décalage (m) à l'instant tt, passage en douceur d'une clé à l'autre. */
export function appui(cles, tt) {
  if (!cles?.length) return 0;
  for (let i = 1; i < cles.length; i++) {
    const a = cles[i - 1], b = cles[i];
    if (tt <= b.t) {
      const u = b.t > a.t ? Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t))) : 1;
      return a.d + (b.d - a.d) * u * u * (3 - 2 * u);
    }
  }
  return cles[cles.length - 1].d;
}

/**
 * Plans du mode clip (plein écran, comme la vidéo) : décor et caméra. Un plan par passage de l'enchaînement.
 * angle : degrés autour du boxeur (0 = de profil côté droit, 90 = de face, négatif = de dos) ;
 * distance (m), hauteur de la caméra (m), champ (degrés, vertical), largeur (m) à faire tenir dans l'image.
 */
export const PLANS = {
  sac: { decor: "sac", angle: 36, distance: 4.6, hauteur: 1.3, champ: 34, largeur: 2.1 },
  ring: { decor: "ring", angle: 14, distance: 4.6, hauteur: 1.55, champ: 34, largeur: 2.5 },
  balle: { decor: "balle", angle: 62, distance: 4.0, hauteur: 1.25, champ: 34, largeur: 1.9 },
  sacDos: { decor: "sac", angle: -36, distance: 3.4, hauteur: 1.4, champ: 34, largeur: 1.7 },
  face: { decor: "vide", angle: 70, distance: 4.0, hauteur: 1.3, champ: 34, largeur: 1.6 },
  profil: { decor: "vide", angle: 8, distance: 4.0, hauteur: 1.3, champ: 34, largeur: 1.6 },
  troisQuarts: { decor: "vide", angle: 38, distance: 4.0, hauteur: 1.3, champ: 34, largeur: 1.6 },
};

/** Suite des plans d'un clip : avec des coups, sac → ring → balle → sac de dos ; sans coup, trois angles. */
export function plansDuClip(jetons) {
  return avecSac(jetons) ? ["sac", "ring", "balle", "sacDos"] : ["troisQuarts", "face", "profil"];
}

/** Plan à jouer pour un instant t (ms depuis le début) : un plan par boucle, et on recommence. */
export function planA(plans, t, duree) {
  const boucle = Math.max(0, Math.floor(t / duree));
  return { boucle, plan: plans[boucle % plans.length] };
}

/** Balle-cible : où elle attend le prochain coup (index de la frappe), ou null si elle vole. */
export function cibleEnAttente(frappes, tt, duree, avance = 650) {
  for (let i = 0; i < frappes.length; i++) {
    let d = frappes[i] - tt;
    if (d < 0) d += duree; // la frappe de la boucle suivante
    if (d <= avance && !(d > duree - 60)) return i;
  }
  return null;
}

/** Distance de caméra pour que `largeur` tienne dans un écran de rapport `aspect` (largeur / hauteur). */
export function distancePlan(plan, aspect) {
  const demi = Math.tan((plan.champ * Math.PI) / 360) * aspect;
  return Math.max(plan.distance, plan.largeur / 2 / demi);
}
