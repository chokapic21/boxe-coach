// Sauvegardes : fichier à garder (Fichiers, iCloud…) et lecture d'une sauvegarde à restaurer.
// Le fichier contient l'état tel quel, plus deux champs d'information (app, exporte_le) que
// reparer() ignore : une sauvegarde V5 reste lisible par une V4, et inversement.
import { reparer, COLLECTIONS } from "./etat.js";
import { dateISO } from "./jours.js";

export const APP = "boxe-coach";

/** Nombre d'éléments réels (non supprimés) de chaque sorte. */
export function resumeEtat(etat) {
  const n = (col) => Object.values(etat?.[col] ?? {}).filter((o) => o && !o.supprime).length;
  return { seances: Object.values(etat?.logs ?? {}).filter((l) => l && !l.supprime && l.termine).length, club: n("carnet"), pratiques: n("pratiques") };
}

/** Phrase lisible : « 3 séances, 2 cours de club, 1 exercice des pros ». */
export function texteResume(r) {
  const p = (k, un, plusieurs) => `${k} ${k > 1 ? plusieurs : un}`;
  return [p(r.seances, "séance", "séances"), p(r.club, "cours de club", "cours de club"), p(r.pratiques, "exercice des pros", "exercices des pros")].join(", ");
}

/** Fichier de sauvegarde : nom daté et contenu JSON. */
export function fichierSauvegarde(etat, maintenant = new Date()) {
  const contenu = { app: APP, exporte_le: maintenant.toISOString(), ...etat };
  return { nom: `boxe-coach-sauvegarde-${dateISO(maintenant)}.json`, type: "application/json", texte: JSON.stringify(contenu) };
}

/**
 * Lit un texte de sauvegarde (fichier ou copier-coller, ancien ou nouveau format).
 * @returns {{ok:true, etat:object, resume:object} | {ok:false, erreur:string}}
 */
export function lireSauvegarde(texte) {
  let brut;
  try { brut = JSON.parse(String(texte ?? "").trim()); } catch { return { ok: false, erreur: "Ce n'est pas une sauvegarde valide (texte illisible)." }; }
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return { ok: false, erreur: "Ce n'est pas une sauvegarde Boxe Coach." };
  const reconnu = (brut.app === APP) || (brut.profil && typeof brut.profil === "object") || COLLECTIONS.some((c) => brut[c] && typeof brut[c] === "object");
  if (!reconnu) return { ok: false, erreur: "Ce n'est pas une sauvegarde Boxe Coach." };
  const etat = reparer(brut);
  return { ok: true, etat, resume: resumeEtat(etat) };
}

/** Délai entre deux rappels de sauvegarde, et quantité de données à partir de laquelle on rappelle. */
export const RAPPEL_JOURS = 30;
export const RAPPEL_MIN_ELEMENTS = 3;

/**
 * Faut-il rappeler de faire une sauvegarde ? Oui dès qu'il y a quelques données à perdre
 * et qu'aucun fichier n'a été enregistré depuis RAPPEL_JOURS jours.
 * @returns {{jours: number|null} | null} jours depuis la dernière sauvegarde (null = jamais), ou null si pas de rappel.
 */
export function rappelSauvegarde(etat, maintenant = new Date()) {
  const r = resumeEtat(etat);
  if (r.seances + r.club + r.pratiques < RAPPEL_MIN_ELEMENTS) return null;
  const der = etat?.profil?.derniere_sauvegarde;
  const t = der ? Date.parse(der) : NaN;
  if (Number.isNaN(t)) return { jours: null };
  const jours = Math.floor((maintenant.getTime() - t) / 86400000);
  return jours >= RAPPEL_JOURS ? { jours } : null;
}
