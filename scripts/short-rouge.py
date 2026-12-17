"""Couleurs de la vidéo de démonstration sur la texture du boxeur (src/assets/boxeur.glb) :
short peint en rouge (5.21) et peau gris clair, lisse (5.23).

Usage : python3 -I scripts/short-rouge.py <entrée.glb> <sortie.glb>   (entrée = le corps d'origine, gris foncé et short or)
Les zones colorées de la texture (le short) passent au rouge en gardant leurs ombres ; le gris du corps s'éclaircit.
"""
import io, json, struct, sys
import colorsys
from PIL import Image

ROUGE = 0.985  # teinte (0-1) : rouge à peine froid


def recolorer(jpeg):
    im = Image.open(io.BytesIO(jpeg)).convert("RGB")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b = (c / 255 for c in px[x, y])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            if s < 0.25:
                # peau : gris clair et un peu plus uni (les muscles restent dessinés par la carte de relief)
                g2 = min(1, 0.5 + (v - 0.5) * 0.85 + 0.03)
                px[x, y] = (round(g2 * 255),) * 3
                continue
            # Le short (or) devient rouge vif ; la luminosité garde les plis.
            nr, ng, nb = colorsys.hsv_to_rgb(ROUGE, min(1, 0.82 + (s - 0.25) * 0.3), min(1, v * 0.92))
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255))
    sortie = io.BytesIO()
    im.save(sortie, "JPEG", quality=88)
    return sortie.getvalue()


def main(entree, sortie):
    d = open(entree, "rb").read()
    lj = struct.unpack("<I", d[12:16])[0]
    g = json.loads(d[20:20 + lj])
    debut = 20 + lj + 8
    image = next(im for im in g["images"] if im["name"] == "couleur.jpg")
    vues = g["bufferViews"]
    nouveau = bytearray()
    for i, bv in enumerate(vues):
        o = debut + bv.get("byteOffset", 0)
        morceau = d[o:o + bv["byteLength"]]
        if i == image["bufferView"]:
            morceau = recolorer(morceau)
        while len(nouveau) % 4: nouveau.append(0)
        bv["byteOffset"] = len(nouveau); bv["byteLength"] = len(morceau)
        nouveau += morceau
    while len(nouveau) % 4: nouveau.append(0)
    g["buffers"] = [{"byteLength": len(nouveau)}]
    js = json.dumps(g, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    with open(sortie, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(nouveau)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(nouveau), 0x004E4942)); f.write(nouveau)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
