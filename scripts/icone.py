# Dessine l'icône de l'app : anneau de round or sur fond noir chaud (thème Ceinture d'or), gant stylisé au centre.
import sys
from PIL import Image, ImageDraw
def icone(taille, chemin):
    S = 4 * taille
    im = Image.new("RGB", (S, S), (13, 11, 8))
    d = ImageDraw.Draw(im)
    m = S * 0.14; e = S * 0.055
    d.ellipse([m, m, S - m, S - m], outline=(53, 45, 31), width=int(e))
    d.arc([m, m, S - m, S - m], start=-90, end=200, fill=(214, 173, 76), width=int(e))
    # Gant : poing arrondi + pouce + manchette.
    cx, cy, r = S / 2, S * 0.47, S * 0.17
    rouge = (200, 55, 58)
    d.rounded_rectangle([cx - r, cy - r * 1.05, cx + r * 1.02, cy + r * 0.95], radius=r * 0.75, fill=rouge)
    d.ellipse([cx - r * 1.35, cy - r * 0.15, cx - r * 0.45, cy + r * 0.75], fill=rouge)
    d.line([cx - r * 0.55, cy + r * 0.05, cx + r * 0.55, cy + r * 0.05], fill=(158, 28, 34), width=int(S * 0.012))
    d.rounded_rectangle([cx - r * 0.78, cy + r * 0.95, cx + r * 0.8, cy + r * 1.6], radius=r * 0.15, fill=(214, 173, 76))
    im.resize((taille, taille), Image.LANCZOS).save(chemin)
for t in (180, 192, 512):
    icone(t, f"{sys.argv[1]}/icone-{t}.png")
