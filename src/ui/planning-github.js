// Envoi automatique du planning vers GitHub, pour le widget de l'app Claude.
// La clé reste sur ce téléphone, hors des données de l'app : elle n'est ni dans les sauvegardes ni dans la copie du compte Claude.
import { planningPublic, empreinte, envoyerPlanning } from "../domain/planning-github.js";

const CLE_LOCALE = "boxe.widget.github";
const DELAI = 3000;

const lire = () => { try { return JSON.parse(localStorage.getItem(CLE_LOCALE)) ?? null; } catch { return null; } };
const ecrire = (o) => { try { if (o) localStorage.setItem(CLE_LOCALE, JSON.stringify(o)); else localStorage.removeItem(CLE_LOCALE); return true; } catch { return false; } };

/** Liaison en cours : { cle, envoye, le, erreur } ou null. */
export const liaison = () => { const l = lire(); return l && typeof l.cle === "string" ? l : null; };

function planningActuel(ctx) {
  const { profil, logs, carnet } = ctx.store;
  const prog = ctx.prog();
  return planningPublic({ codes: prog.semaine_type.codes, logs, carnet, reportee: profil.reportee_le, seances: prog.semaines[profil.semaine - 1]?.seances });
}

let enCours = null;
/** Envoie si quelque chose a changé (ou toujours avec force). Un seul envoi à la fois. */
export async function synchroniser(ctx, { force = false } = {}) {
  while (enCours) await enCours;
  const l = liaison();
  if (!l || !ctx.store.profil.onboarding_fait) return null;
  const planning = planningActuel(ctx), e = empreinte(planning);
  if (!force && l.envoye === e && !l.erreur) return { ok: true };
  enCours = envoyerPlanning(planning, l.cle);
  const r = await enCours;
  enCours = null;
  // Déliée ou clé changée pendant l'envoi : on ne réécrit pas l'ancienne.
  if (liaison()?.cle === l.cle) ecrire(r.ok ? { cle: l.cle, envoye: e, le: new Date().toISOString() } : { ...l, erreur: r.erreur });
  return r;
}

/** Enregistre la clé seulement si le premier envoi marche. */
export async function relier(ctx, cle) {
  const avant = liaison();
  if (!ecrire({ cle })) return { ok: false, erreur: "Ce téléphone refuse d'enregistrer la clé (mémoire pleine ?)." };
  const r = await synchroniser(ctx, { force: true });
  if (!r?.ok) ecrire(avant);
  return r ?? { ok: false, erreur: "Termine d'abord l'accueil de l'app." };
}
export const delier = () => ecrire(null);

/** À chaque changement, au retour dans l'app et au retour du réseau. */
export function surveillerPlanning(ctx) {
  let attente = null;
  const bientot = () => { if (!liaison()) return; clearTimeout(attente); attente = setTimeout(() => synchroniser(ctx).catch(() => {}), DELAI); };
  ctx.store.ecouter(bientot);
  addEventListener("online", bientot);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") return bientot();
    // App quittée juste après un changement : on envoie tout de suite, sans attendre.
    if (attente) { clearTimeout(attente); attente = null; synchroniser(ctx).catch(() => {}); }
  });
  bientot();
}
