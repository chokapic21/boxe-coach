// Partager le son avec la musique de l'utilisateur (Spotify, Apple Music…).
// Deux leviers, aucun ne demande de fichier ni de réseau :
//  1. la « session audio » de la page passe en mode « ambient » : sur iPhone (iOS 16.4 et plus),
//     les bips et la voix se mélangent à la musique au lieu de la mettre en pause ;
//  2. le son de l'app est mis en veille entre deux annonces (voir son.js) : une page qui garde
//     son audio ouvert en continu peut empêcher la musique de reprendre.
// Réglages lus dans profil.audio : { musique: bool, volume: 20..100 }.

import { AUDIO_DEFAUT, lireAudio } from "../domain/audio.js";

let reglages = { ...AUDIO_DEFAUT };

/** Applique les réglages du profil (au lancement et à chaque changement). */
export function reglerAudio(a, nav = globalThis.navigator) {
  reglages = lireAudio(a);
  return appliquerSession(nav);
}

/** Volume du coach (voix et cloche), entre 0,2 et 1. */
export const volumeCoach = () => reglages.volume / 100;
export const garderMusique = () => reglages.musique;

/**
 * Règle le type de session audio de la page, quand le navigateur le permet.
 * « ambient » = se mélange aux autres sons ; « auto » = comportement normal du navigateur.
 * Renvoie true si le réglage a été posé.
 */
export function appliquerSession(nav = globalThis.navigator) {
  const s = nav?.audioSession;
  if (!s) return false;
  try { s.type = reglages.musique ? "ambient" : "auto"; return true; } catch { return false; }
}
