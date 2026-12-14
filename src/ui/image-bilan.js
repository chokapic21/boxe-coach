// Dessin de l'image « bilan du mois » (1080 × 1350, format portrait des réseaux et des messageries).
// Le contenu vient de domain/image-bilan.js ; ici on ne fait que placer le texte.

const C = { bg: "#0d0b08", carte: "#17140f", trait: "#352d1f", ink: "#f6efe1", doux: "#a89d88", or: "#d6ad4c", alerte: "#e0574f" };
const L = 1080, H = 1350, M = 72;

/** Coupe un texte en lignes qui tiennent dans « largeur ». */
function couper(ctx, texte, largeur) {
  const mots = texte.split(" "), lignes = [];
  let l = "";
  for (const m of mots) {
    const essai = l ? `${l} ${m}` : m;
    if (ctx.measureText(essai).width > largeur && l) { lignes.push(l); l = m; } else l = essai;
  }
  if (l) lignes.push(l);
  return lignes;
}

/** Dessine l'image et renvoie un Blob PNG (null si le navigateur ne sait pas). */
export async function dessinerImageMois(c) {
  try { await Promise.all([document.fonts?.load("700 80px Oswald"), document.fonts?.load("400 34px 'DM Sans'"), document.fonts?.load("700 34px 'DM Sans'")]); } catch { /* polices de secours */ }
  const cv = document.createElement("canvas");
  cv.width = L; cv.height = H;
  const x = cv.getContext("2d");
  if (!x) return null;
  x.fillStyle = C.bg; x.fillRect(0, 0, L, H);
  // Bande or en haut, comme une ceinture.
  x.fillStyle = C.or; x.fillRect(0, 0, L, 14);
  let y = M + 40;
  x.fillStyle = C.or; x.font = "600 30px Oswald, 'Arial Narrow', sans-serif";
  x.fillText("BOXE COACH", M, y);
  y += 84;
  x.fillStyle = C.ink; x.font = "700 76px Oswald, 'Arial Narrow', sans-serif";
  for (const l of couper(x, c.titre.toUpperCase(), L - 2 * M)) { x.fillText(l, M, y); y += 84; }
  x.fillStyle = C.doux; x.font = "400 32px 'DM Sans', system-ui, sans-serif";
  for (const l of couper(x, c.sousTitre, L - 2 * M)) { x.fillText(l, M, y); y += 42; }
  // Avancée dans le programme : 8 cases, celles passées en or.
  y += 6;
  const n = c.programme?.total ?? 8, lcase = (L - 2 * M - (n - 1) * 10) / n;
  for (let i = 0; i < n; i++) {
    x.fillStyle = i < (c.programme?.semaine ?? 1) ? C.or : C.trait;
    x.fillRect(M + i * (lcase + 10), y, lcase, 12);
  }
  y += 64;
  // Chiffres : grille de 2 colonnes.
  const lc = (L - 2 * M - 24) / 2, hc = 210;
  c.chiffres.forEach((ch, i) => {
    const cx = M + (i % 2) * (lc + 24), cy = y + Math.floor(i / 2) * (hc + 24);
    x.fillStyle = C.carte; x.fillRect(cx, cy, lc, hc);
    x.strokeStyle = C.trait; x.lineWidth = 2; x.strokeRect(cx + 1, cy + 1, lc - 2, hc - 2);
    x.fillStyle = C.or; x.font = "700 96px Oswald, 'Arial Narrow', sans-serif";
    x.fillText(ch.valeur, cx + 32, cy + 108);
    x.fillStyle = C.ink; x.font = "700 30px 'DM Sans', system-ui, sans-serif";
    x.fillText(ch.libelle, cx + 32, cy + 152);
    if (ch.detail) { x.fillStyle = C.doux; x.font = "400 24px 'DM Sans', system-ui, sans-serif"; x.fillText(ch.detail, cx + 32, cy + 186); }
  });
  y += Math.ceil(c.chiffres.length / 2) * (hc + 24) + 26;
  const section = (titre, lignes, couleur = C.ink) => {
    if (!lignes.length || y > H - 200) return;
    x.fillStyle = C.or; x.font = "600 30px Oswald, 'Arial Narrow', sans-serif";
    x.fillText(titre.toUpperCase(), M, y); y += 46;
    x.font = "400 30px 'DM Sans', system-ui, sans-serif";
    for (const t of lignes) for (const [k, l] of couper(x, t, L - 2 * M - 30).entries()) {
      if (y > H - 110) return;
      x.fillStyle = couleur;
      if (k === 0) { x.fillStyle = C.or; x.fillRect(M, y - 12, 10, 10); x.fillStyle = couleur; }
      x.fillText(l, M + 30, y); y += 40;
    }
    y += 24;
  };
  section("Ressenti", c.ressenti);
  section("Travaillé ce mois", c.travaille.length ? [c.travaille.join(", ")] : []);
  section("À travailler", c.points);
  if (c.vide) section("Ce mois-ci", ["Rien de noté pour l'instant. Le prochain bilan sera plus parlant."]);
  x.fillStyle = C.trait; x.fillRect(M, H - 92, L - 2 * M, 2);
  x.fillStyle = C.doux; x.font = "400 24px 'DM Sans', system-ui, sans-serif";
  x.fillText("Chiffres notés dans l'app. Le ressenti est mon avis, pas une mesure.", M, H - 50);
  return await new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
}

/** Partage l'image (feuille de partage iPhone) ou la télécharge. */
export async function partagerImage(blob, nom, toast) {
  const fichier = typeof File === "function" ? new File([blob], nom, { type: "image/png" }) : null;
  if (fichier && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: nom }); return true; }
    catch (err) { if (err?.name === "AbortError") return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast?.("Image enregistrée.");
  return true;
}
