// Réglages du son partagé avec la musique (profil.audio).
// musique : laisser la musique de l'utilisateur jouer sous la voix et la cloche.
// volume : volume du coach (voix et cloche), en %, de VOLUME_MIN à 100.
export const AUDIO_DEFAUT = Object.freeze({ musique: true, volume: 100 });
export const VOLUME_MIN = 20;

/** Nettoie des réglages lus (anciens, partiels ou abîmés). Ne jette jamais. */
export function lireAudio(a) {
  const r = a && typeof a === "object" ? a : {};
  const v = Number(r.volume);
  return {
    musique: r.musique === undefined ? AUDIO_DEFAUT.musique : r.musique === true,
    volume: r.volume !== null && r.volume !== "" && Number.isFinite(v) ? Math.round(Math.min(100, Math.max(VOLUME_MIN, v))) : AUDIO_DEFAUT.volume,
  };
}
