// Widget de l'app Claude (5.25, demande du 28 déc.) : le widget ne peut lire que des pages publiques.
// L'app envoie donc son planning dans un dépôt GitHub public séparé, avec une clé limitée à ce dépôt.
// Envoyé : la semaine type, les séances et cours faits ces 14 derniers jours (dates et codes), la séance
// décalée du jour, la durée des séances. Jamais : notes, fatigue, prénom, mesures, combat.
import { donneesWidget } from "./widget.js";

export const DEPOT_PLANNING = "chokapic21/boxe-planning";
export const FICHIER_PLANNING = "planning.json";
const NOM_DEPOT = DEPOT_PLANNING.split("/")[1];
const API = `https://api.github.com/repos/${DEPOT_PLANNING}/contents/${FICHIER_PLANNING}`;

/** Pages GitHub déjà remplies : dépôt public, puis clé limitée au contenu (1 an). */
export const LIEN_DEPOT = `https://github.com/new?name=${NOM_DEPOT}&visibility=public&description=${encodeURIComponent("Planning lu par mon widget Boxe Coach")}`;
export const LIEN_CLE = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent("Boxe Coach widget")}&description=${encodeURIComponent("Envoie mon planning au widget")}&expires_in=365&contents=write`;

/** Le planning envoyé, à partir du profil, du programme et de ce qui est fait. */
export function planningPublic({ codes, logs, carnet, reportee = null, seances = [], maintenant = new Date() }) {
  const { v, maj, plan, faits } = donneesWidget({ codes, logs, carnet, maintenant });
  const min = {};
  for (const s of seances) if (["A", "B", "C"].includes(s.code) && s.duree_estimee_min > 0) min[s.code] = Math.round(s.duree_estimee_min);
  return { v, maj, plan, faits, reportee: /^\d{4}-\d{2}-\d{2}$/.test(reportee ?? "") ? reportee : null, min };
}

/** Même contenu, sans l'heure d'envoi (l'ordre des dates faites ne compte pas). */
export const empreinte = (p) => JSON.stringify([p.plan, Object.entries(p.faits ?? {}).map(([d, c]) => [d, [...c].sort()]).sort(), p.reportee, p.min]);

/** Une clé GitHub limitée à un dépôt : on refuse les anciennes clés, qui ouvrent tous les dépôts. */
export function lireCle(texte) {
  const cle = String(texte ?? "").trim();
  if (/^github_pat_[A-Za-z0-9_]{20,}$/.test(cle)) return { ok: true, cle };
  if (/^gh[a-z]_/.test(cle)) return { ok: false, erreur: "Cette clé ouvre tous tes dépôts. Crée plutôt celle du lien, qui commence par « github_pat_ »." };
  return { ok: false, erreur: "Ce n'est pas la bonne clé : elle commence par « github_pat_ »." };
}

const enBase64 = (texte) => btoa(Array.from(new TextEncoder().encode(texte), (o) => String.fromCharCode(o)).join(""));

export function messageErreur(statut) {
  if (statut === 401) return "GitHub refuse la clé : elle a expiré ou elle est mal copiée. Crée-en une nouvelle.";
  if (statut === 403 || statut === 404) return `GitHub ne trouve pas le dépôt ${NOM_DEPOT}, ou la clé n'a pas le droit d'y écrire.`;
  if (statut === 0) return "Pas de connexion. L'envoi repartira tout seul.";
  return `GitHub ne répond pas comme prévu (${statut}). L'envoi repartira tout seul.`;
}

/**
 * Écrit le planning dans le dépôt. Si un autre envoi est passé entre-temps (409), on relit et on recommence une fois.
 * @returns {Promise<{ok: true} | {ok: false, statut: number, erreur: string}>}
 */
export async function envoyerPlanning(planning, cle, { fetch = globalThis.fetch } = {}) {
  const entetes = { Authorization: `Bearer ${cle}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  const echec = (statut) => ({ ok: false, statut, erreur: messageErreur(statut) });
  try {
    for (let essai = 0; ; essai++) {
      const lu = await fetch(API, { headers: entetes, cache: "no-store" });
      // 404 : premier envoi, le fichier n'existe pas encore (si c'est le dépôt qui manque, l'écriture le dira).
      if (!lu.ok && lu.status !== 404) return echec(lu.status);
      const sha = lu.ok ? (await lu.json()).sha : undefined;
      const ecrit = await fetch(API, { method: "PUT", headers: { ...entetes, "Content-Type": "application/json" }, body: JSON.stringify({ message: "Planning à jour", content: enBase64(JSON.stringify(planning)), ...(sha ? { sha } : {}) }) });
      if (ecrit.ok) return { ok: true };
      if (essai === 0 && (ecrit.status === 409 || ecrit.status === 422)) continue;
      return echec(ecrit.status);
    }
  } catch { return echec(0); }
}
