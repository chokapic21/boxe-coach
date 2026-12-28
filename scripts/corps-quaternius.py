"""Fabrique src/assets/boxeur.glb depuis le corps « Superhero Male » de Quaternius (Universal Base Characters, CC0).

Usage : python3 -I scripts/corps-quaternius.py <dossier « Godot - UE » du kit> <couleur.jpg> <normales.jpg> <sortie.glb> [--sans-images]
- os renommés comme Mixamo (Hips, Spine, LeftArm…) : le reste du code et les mouvements s'appliquent tels quels ;
- yeux et sourcils retirés ; une seule matière, avec nos textures (gris mat, short or, visage effacé) ;
- --sans-images : même corps sans textures (pour le script de transfert des mouvements, qui tourne sous Node).
"""
import json, struct, sys, os

NOMS = {
    "pelvis": "Hips", "spine_01": "Spine", "spine_02": "Spine1", "spine_03": "Spine2", "neck_01": "Neck", "Head": "Head",
    "clavicle_l": "LeftShoulder", "upperarm_l": "LeftArm", "lowerarm_l": "LeftForeArm", "hand_l": "LeftHand",
    "clavicle_r": "RightShoulder", "upperarm_r": "RightArm", "lowerarm_r": "RightForeArm", "hand_r": "RightHand",
    "thigh_l": "LeftUpLeg", "calf_l": "LeftLeg", "foot_l": "LeftFoot", "ball_l": "LeftToeBase", "ball_leaf_l": "LeftToe_End",
    "thigh_r": "RightUpLeg", "calf_r": "RightLeg", "foot_r": "RightFoot", "ball_r": "RightToeBase", "ball_leaf_r": "RightToe_End",
}

def main(dossier, couleur, normales, sortie, sans_images=False):
    g = json.load(open(os.path.join(dossier, "Superhero_Male_FullBody.gltf")))
    binaire = open(os.path.join(dossier, g["buffers"][0]["uri"]), "rb").read()
    for n in g["nodes"]:
        n["name"] = NOMS.get(n["name"], n["name"])
        if n["name"] in ("Eyebrows", "Eyes"):
            n.pop("mesh", None); n.pop("skin", None)
    corps = next(m for m in g["materials"] if m["name"] == "MI_Superhero_Male")
    corps["name"] = "Skin"
    g["materials"] = [corps]
    for m in g["meshes"]:
        for p in m["primitives"]:
            p["material"] = 0
    pbr = corps["pbrMetallicRoughness"]
    pbr.pop("metallicRoughnessTexture", None)
    pbr["metallicFactor"] = 0; pbr["roughnessFactor"] = 0.6
    donnees = bytearray(binaire)
    while len(donnees) % 4: donnees.append(0)
    g["images"], g["textures"] = [], []
    g.pop("samplers", None)
    if sans_images:
        pbr.pop("baseColorTexture", None); corps.pop("normalTexture", None)
    else:
        for i, f in enumerate([couleur, normales]):
            b = open(f, "rb").read()
            g["bufferViews"].append({"buffer": 0, "byteOffset": len(donnees), "byteLength": len(b)})
            donnees += b
            while len(donnees) % 4: donnees.append(0)
            g["images"].append({"mimeType": "image/jpeg", "bufferView": len(g["bufferViews"]) - 1, "name": os.path.basename(f)})
            g["textures"].append({"source": i})
        pbr["baseColorTexture"] = {"index": 0}
        corps["normalTexture"] = {"index": 1}
    for k in ("images", "textures"):
        if not g[k]: g.pop(k)
    g["buffers"] = [{"byteLength": len(donnees)}]
    js = json.dumps(g, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    with open(sortie, "wb") as o:
        o.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(donnees)))
        o.write(struct.pack("<II", len(js), 0x4E4F534A)); o.write(js)
        o.write(struct.pack("<II", len(donnees), 0x004E4942)); o.write(donnees)

if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    main(*a[:4], sans_images="--sans-images" in sys.argv)
