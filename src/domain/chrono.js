// Chronomètre de rounds : machine à états PURE, calculée à partir du temps écoulé.
// Comme l'état ne dépend que du temps écoulé, l'affichage reste juste même si
// l'iPhone met l'app en pause quelques secondes (écran verrouillé, autre app).

export const CHRONO_DEFAUT = { prep_s: 10, round_s: 180, repos_s: 60, rounds: 3, alerte_s: 10 };

export function normaliser(c = {}) {
  const n = { ...CHRONO_DEFAUT, ...c };
  const ent = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
  return {
    prep_s: ent(n.prep_s, 0, 120),
    round_s: ent(n.round_s, 5, 3600),
    repos_s: ent(n.repos_s, 0, 600),
    rounds: ent(n.rounds, 1, 30),
    alerte_s: ent(n.alerte_s, 0, 60),
  };
}

export const dureeTotale = (c) => c.prep_s + c.rounds * c.round_s + (c.rounds - 1) * c.repos_s;

/**
 * État à un instant donné.
 * @returns {{phase:"prep"|"round"|"repos"|"fini", round:number, restant:number, duree:number, totalRestant:number}}
 * restant / totalRestant en secondes (décimales possibles).
 */
export function etatA(c, ecouleS) {
  const total = dureeTotale(c);
  const t = Math.max(0, ecouleS);
  if (t >= total) return { phase: "fini", round: c.rounds, restant: 0, duree: 0, totalRestant: 0 };
  const totalRestant = total - t;
  if (t < c.prep_s) return { phase: "prep", round: 1, restant: c.prep_s - t, duree: c.prep_s, totalRestant };
  let x = t - c.prep_s;
  const cycle = c.round_s + c.repos_s;
  const i = Math.min(Math.floor(x / cycle), c.rounds - 1);
  x -= i * cycle;
  if (x < c.round_s) return { phase: "round", round: i + 1, restant: c.round_s - x, duree: c.round_s, totalRestant };
  return { phase: "repos", round: i + 1, restant: cycle - x, duree: c.repos_s, totalRestant };
}

/**
 * Événements sonores entre deux états successifs (pour les bips).
 * "debut-round", "fin-round" (début du repos), "alerte" (X s avant la fin d'un round), "fini", "decompte" (3-2-1).
 */
export function evenements(avant, apres, c) {
  const ev = [];
  if (!avant) return ev;
  const change = avant.phase !== apres.phase || avant.round !== apres.round;
  if (change) {
    if (apres.phase === "round") ev.push("debut-round");
    else if (apres.phase === "repos") ev.push("fin-round");
    else if (apres.phase === "fini") ev.push("fini");
    return ev;
  }
  if (apres.phase === "round" && c.alerte_s > 0 && c.alerte_s < c.round_s && avant.restant > c.alerte_s && apres.restant <= c.alerte_s) ev.push("alerte");
  if (apres.phase === "prep" || apres.phase === "repos") {
    if (Math.ceil(avant.restant) !== Math.ceil(apres.restant) && Math.ceil(apres.restant) <= 3) ev.push("decompte");
  }
  return ev;
}

/** Horloge avec pause, injectable pour les tests (maintenant() en ms). */
export class Horloge {
  constructor(maintenant = () => performance.now()) {
    this.maintenant = maintenant;
    this.reset();
  }
  reset() { this.cumul = 0; this.depuis = null; }
  get enMarche() { return this.depuis !== null; }
  demarrer() { if (this.depuis === null) this.depuis = this.maintenant(); }
  pause() { if (this.depuis !== null) { this.cumul += this.maintenant() - this.depuis; this.depuis = null; } }
  ecouleS() { return (this.cumul + (this.depuis !== null ? this.maintenant() - this.depuis : 0)) / 1000; }
  /** Avance/recule (en s), ex. pour passer un round. */
  decaler(s) { this.cumul = Math.max(0, this.cumul + s * 1000); }
}

/** Temps (s) écoulé au début de la phase suivante : sert au bouton « Passer ». */
export function debutPhaseSuivante(c, ecouleS) {
  const e = etatA(c, ecouleS);
  if (e.phase === "fini") return dureeTotale(c);
  return ecouleS + e.restant;
}

/** Format m:ss (arrondi à la seconde supérieure, comme un vrai chrono de boxe). */
export function mmss(s) {
  const t = Math.max(0, Math.ceil(s - 1e-9));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

const enS = (n, u) => (u === "min" ? Number(n) * 60 : Number(n));

/**
 * Déduit un réglage de chrono à partir d'un bloc du programme, ou null si le bloc n'est pas chronométrable.
 * Gère « 3 rounds de 2 min 30 s, repos 1 min », « 4 × 1 min, repos 45 s » et « 20 min ».
 */
export function chronoPourBloc(bloc) {
  if (bloc.rounds && bloc.duree_round_s) {
    return normaliser({ prep_s: 10, round_s: bloc.duree_round_s, repos_s: bloc.repos_s ?? 60, rounds: bloc.rounds, alerte_s: bloc.duree_round_s >= 60 ? 10 : 0 });
  }
  const f = bloc.format ?? "";
  const duree = String.raw`(\d+)\s*(min|s)(?:\s*(\d+)\s*s)?`;
  const re = new RegExp(String.raw`^(\d+)\s*(?:×|x|rounds? de)\s*${duree},\s*repos\s*${duree}`, "i");
  const m = f.match(re);
  if (m) {
    const round = enS(m[2], m[3]) + Number(m[4] ?? 0);
    const repos = enS(m[5], m[6]) + Number(m[7] ?? 0);
    return normaliser({ prep_s: 10, round_s: round, repos_s: repos, rounds: Number(m[1]), alerte_s: round >= 60 ? 10 : 0 });
  }
  const seul = f.match(/^(\d+)\s*(min|s)$/);
  if (seul) return normaliser({ prep_s: 5, round_s: enS(seul[1], seul[2]), repos_s: 0, rounds: 1, alerte_s: 0 });
  const unRound = f.match(/^1 round de (\d+) min/);
  if (unRound) return normaliser({ prep_s: 10, round_s: Number(unRound[1]) * 60, repos_s: 0, rounds: 1, alerte_s: 0 });
  return null;
}
