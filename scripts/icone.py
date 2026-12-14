# Dessine l'icône de l'app (choix n°4 du 14 déc.) : gant de boxe en trait fin or sur fond noir chaud (thème Ceinture d'or).
# Le dessin suit une grille de 512 ; on dessine 4 fois plus grand puis on réduit pour lisser les bords.
import sys
from PIL import Image, ImageDraw

NOIR = (13, 11, 8)
OR = (214, 173, 76)


def icone(taille, chemin):
    k = 4 * taille / 512          # échelle grille 512 -> image de travail
    S = 4 * taille
    im = Image.new("RGB", (S, S), NOIR)
    d = ImageDraw.Draw(im)

    # Gant dessiné dans une boîte 200x240, posée en (136, 108) et agrandie x1,2 sur la grille 512.
    def p(x, y):
        return (136 + x * 1.2) * k, (108 + y * 1.2) * k

    def formes(retrait, couleur):
        r = retrait * k
        x0, y0 = p(42, 8); x1, y1 = p(174, 154)
        d.rounded_rectangle([x0 + r, y0 + r, x1 - r, y1 - r], radius=max(62 * 1.2 * k - r, 1), fill=couleur)
        cx, cy = p(50, 112)
        rx, ry = 34 * 1.2 * k - r, 44 * 1.2 * k - r
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=couleur)
        x0, y0 = p(60, 146); x1, y1 = p(164, 226)
        d.rounded_rectangle([x0 + r, y0 + r, x1 - r, y1 - r], radius=max(12 * 1.2 * k - r, 1), fill=couleur)

    # Contour : la silhouette en or, puis la même silhouette rentrée de 9 en noir.
    formes(0, OR)
    formes(9, NOIR)

    # Détails : pli du pouce (courbe) et bord de la manchette.
    trait = round(9 * 1.2 * k)
    pts = []
    for i in range(401):
        t = i / 400
        x = (1 - t) ** 2 * 58 + 2 * (1 - t) * t * 86 + t * t * 92
        y = (1 - t) ** 2 * 92 + 2 * (1 - t) * t * 100 + t * t * 136
        pts.append(p(x, y))
    for x, y in pts:  # une suite de points ronds donne un trait lisse aux bouts arrondis
        d.ellipse([x - trait / 2, y - trait / 2, x + trait / 2, y + trait / 2], fill=OR)
    x0, y0 = p(60, 170); x1, _ = p(164, 170)
    e = 8 * 1.2 * k / 2
    d.rectangle([x0, y0 - e, x1, y0 + e], fill=OR)

    im.resize((taille, taille), Image.LANCZOS).save(chemin)


for t in (180, 192, 512):
    icone(t, f"{sys.argv[1]}/icone-{t}.png")
