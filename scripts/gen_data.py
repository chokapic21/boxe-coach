# -*- coding: utf-8 -*-
"""Génère les données de l'app depuis le contenu pédagogique (boxe-contenu/source).

- src/data/programme.json : programme BRUT (tout le matériel coché), l'app l'adapte au profil.
- src/data/techniques.json : bibliothèque (copie).
- tests/fixtures/parite.json : sorties Python de référence pour vérifier que le portage JS est identique.
Usage : python3 -I scripts/gen_data.py <dossier boxe-contenu>
"""
import json, sys, shutil
from pathlib import Path

contenu = Path(sys.argv[1]).resolve()
racine = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(contenu / "source"))
from programme import construire_programme, planifier, MATERIEL, JOURS  # noqa: E402
from techniques import TECHNIQUES, rendre_technique  # noqa: E402

tout = [m["id"] for m in MATERIEL]
brut = construire_programme({"materiel": tout})
(racine / "src/data/programme.json").write_text(json.dumps(brut, ensure_ascii=False), encoding="utf-8")
shutil.copy(contenu / "techniques.json", racine / "src/data/techniques.json")

profils = [
    {"jours_club": [], "materiel": ["bandes", "gants", "corde", "telephone"]},
    {"jours_club": ["mardi", "jeudi"], "materiel": ["bandes", "gants", "corde", "telephone"]},
    {"jours_club": ["lundi", "mercredi", "vendredi"], "materiel": []},
    {"jours_club": ["samedi"], "materiel": tout},
    {"jours_club": ["lundi", "mardi", "mercredi", "jeudi", "vendredi"], "materiel": ["corde"]},
    {"jours_club": ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"], "materiel": ["sac", "gants"]},
    {"jours_club": ["mardi", "vendredi"], "jours_disponibles": ["lundi", "mercredi", "samedi"], "materiel": ["telephone"]},
]
cas = []
for p in profils:
    prog = construire_programme(p)
    cas.append({"profil": prog["profil"], "semaine_type": prog["semaine_type"], "semaines": prog["semaines"]})
rendus = {g: {t["id"]: rendre_technique(t, g) for t in TECHNIQUES[:6]} for g in ("orthodoxe", "fausse-garde")}
(racine / "tests/fixtures/parite.json").write_text(json.dumps({"cas": cas, "rendus": rendus}, ensure_ascii=False), encoding="utf-8")
print("ok")
