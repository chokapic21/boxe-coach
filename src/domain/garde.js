// Adapte les textes de la bibliothèque à la garde du profil.
// Les textes contiennent {av_m}, {av_f}, {ar_m}, {ar_f} (avant/arrière, masculin/féminin).

export function rendre(valeur, variables) {
  if (typeof valeur === "string") {
    return valeur.replace(/\{(\w+)\}/g, (tout, cle) => (cle in variables ? variables[cle] : tout));
  }
  if (Array.isArray(valeur)) return valeur.map((v) => rendre(v, variables));
  if (valeur && typeof valeur === "object") {
    return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, rendre(v, variables)]));
  }
  return valeur;
}

export function rendreTechnique(technique, garde, gardes) {
  const g = gardes[garde] ?? gardes["orthodoxe"];
  return rendre(technique, g.variables);
}
