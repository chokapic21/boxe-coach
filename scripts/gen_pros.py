# -*- coding: utf-8 -*-
"""Exercices tirés des entraînements des pros, transcrits du document sourcé
« Entraînements pros » (https://claude.ai/artifact/PKEtSLE6dBq2VusLHm32QD, rév. 3, 10 déc. 2026).

Écrit src/data/pros.json. Règles de transcription :
- les consignes reprennent le document ; les marqueurs {av_m}/{av_f}/{ar_m}/{ar_f} adaptent les côtés à la garde ;
- « chrono » n'est rempli que quand le document donne des rounds ; le repos entre rounds n'est pas précisé
  par la source : 1 min par défaut (repos_suppose = True) ;
- « sans » donne la version sans le matériel manquant (sac → shadow, corde → corde simulée).
Usage : python3 -I scripts/gen_pros.py
"""
import json
from pathlib import Path

S, M = "solide", "moyen"
src = lambda titre, url: {"titre": titre, "url": url}

BOXEURS = {
    "mayweather": {"nom": "Floyd Mayweather", "fiabilite": M, "sources": [
        src("Boxing News, « A Floyd Mayweather training day » (2016)", "https://boxingnewsonline.net/features/from-the-archive-a-floyd-mayweather-training-day/"),
        src("Sports Illustrated, interview Muscle & Fitness (mai 2025)", "https://www.si.com/fannation/boxing/floyd-mayweather-reveals-his-champion-boxing-training-routine-during-retirement"),
        src("Boxing News, Boxing Science (mai 2015)", "https://boxingnewsonline.net/boxing-science-analyse-floyd-mayweathers-training-camp/")]},
    "davis": {"nom": "Gervonta Davis (coach Calvin Ford)", "fiabilite": S, "sources": [
        src("Premier Boxing Champions, « The Fundamentals... With Calvin Ford » (oct. 2020)", "https://www.premierboxingchampions.com/node/31144")]},
    "garcia": {"nom": "Ryan Garcia", "fiabilite": S, "sources": [
        src("Men's Health, relayé par AOL (vers avril 2020)", "https://www.aol.com/boxer-ryan-garcia-stays-fighting-174400802.html"),
        src("InsideHook, « A Day in the Life of Ryan Garcia » (mars 2022)", "https://www.insidehook.com/style/ryan-garcia-boxing-day-life/amp")]},
    "james": {"nom": "Derrick James (coach de Ryan Garcia)", "fiabilite": S, "sources": [
        src("BoxingScene (avril 2024)", "https://www.boxingscene.com/articles/trainer-derrick-james-insists-ryan-garcia-zones-works-hard-gym")]},
    "lomachenko": {"nom": "Vasiliy Lomachenko", "fiabilite": S, "sources": [
        src("Sports Illustrated, Greg Bishop (mai 2018)", "https://www.si.com/boxing/2018/05/09/vasiliy-lomachenko-boxing-footwork-dancing-jorge-linares"),
        src("ESPN, Mark Kriegel (déc. 2017)", "https://africa.espn.com/boxing/story/_/id/21681715/training-just-piece-puzzle-vasiliy-lomachenko-lomachenko-vs-rigondeaux-espn")]},
    "canelo": {"nom": "Canelo Álvarez", "fiabilite": S, "sources": [
        src("Men's Health UK (nov. 2021)", "https://uk.style.yahoo.com/canelo-lvarez-shares-workout-uses-102700836.html")]},
    "crawford": {"nom": "Terence Crawford", "fiabilite": S, "sources": [
        src("Boxing News, « Inside Terence Crawford's training camp » (juin 2016)", "https://boxingnewsonline.net/inside-terence-crawfords-training-camp/")]},
    "usyk": {"nom": "Oleksandr Usyk", "fiabilite": S, "sources": [
        src("ESPN, James Regan (juillet 2025)", "https://africa.espn.com/boxing/story/_/id/45737495/in-camp-oleksandr-usyk-scenes-boxing-heavyweight-champion")]},
    "tyson": {"nom": "Mike Tyson (Cus D'Amato, Teddy Atlas)", "fiabilite": M, "sources": [
        src("Boxing News, « Forging Iron Mike Tyson » (déc. 2019)", "https://boxingnewsonline.net/forging-iron-mike-tyson/")]},
    "inoue": {"nom": "Naoya Inoue", "fiabilite": S, "sources": [
        src("Nippon.com (sept. 2019)", "https://www.nippon.com/en/japan-topics/g00734/the-monster-shaking-up-the-world-of-boxing.html")]},
    "pacquiao": {"nom": "Manny Pacquiao", "gaucher": True, "fiabilite": S, "sources": [
        src("Premier Boxing Champions (juillet 2019)", "https://www.premierboxingchampions.com/node/29594"),
        src("Sports Illustrated (avril 2015)", "https://www.si.com/boxing/2015/04/08/freddie-roach-training-techniques-manny-pacquaio-floyd-mayweather")]},
    "whitaker": {"nom": "Pernell Whitaker", "gaucher": True, "fiabilite": M, "sources": [
        src("Boxing News, « Pernell Whitaker – The Escape Artist » (juillet 2021)", "https://boxingnewsonline.net/pernell-whitaker-the-escape-artist/")]},
    "hopkins": {"nom": "Bernard Hopkins", "fiabilite": S, "sources": [
        src("Sports Illustrated (avril 2014)", "https://www.si.com/edge/2014/04/21/bernard-hopkins-boxings-ageless-wonder"),
        src("Philadelphia Inquirer (mai 2011)", "https://www.inquirer.com/philly/sports/boxing/20110519_A_fitness_Q___A_with_Bernard_Hopkins.html")]},
    "jones": {"nom": "Roy Jones Jr.", "fiabilite": M, "sources": [
        src("Andscape (janv. 2018)", "https://andscape.com/features/boxer-roy-jones-jr-next-chapter-sharing-his-boxing-skills-his-final-fight-and-passion-for-life/")]},
    "leonard": {"nom": "Sugar Ray Leonard", "fiabilite": S, "sources": [
        src("InsideHook (juillet 2021)", "https://www.insidehook.com/article/sports/boxer-sugar-ray-leonard-fighting-shape-age-65")]},
}

def ch(rounds, round_s, repos_s=60, suppose=True):
    return {"rounds": rounds, "round_s": round_s, "repos_s": repos_s, "repos_suppose": suppose}

def niv(consigne, chrono=None, materiel=None, sans=None, cible=None):
    n = {"consigne": consigne}
    if chrono: n["chrono"] = chrono
    if materiel: n["materiel"] = materiel
    if sans: n["sans"] = sans
    if cible: n["cible"] = cible
    return n

EXERCICES = [
    {"id": "cardio-matin", "numero": 1, "nom": "Cardio du matin", "categorie": "cardio", "boxeurs": ["mayweather", "garcia", "davis"], "fiabilite": M,
     "origine": "Inspiré des trois : du cardio le matin, séparé de la boxe.",
     "niveaux": [
        niv("20 min de marche rapide et footing lent en alternance (2 min / 1 min).", ch(1, 1200, 0, False), cible=[4, 5]),
        niv("25 à 30 min de footing continu, à allure de conversation.", ch(1, 1500, 0, False)),
        niv("10 min de footing, puis 6 × 200 m vifs avec 1 min de récupération. Version simplifiée du fractionné des coachs d'athlétisme.")]},
    {"id": "jab-trois-vitesses", "numero": 2, "nom": "Le jab à trois vitesses", "categorie": "technique", "boxeurs": ["davis"], "fiabilite": S,
     "origine": "Calvin Ford, coach de Davis : jab normal, jab dur et appuyé, jab très rapide pour préparer un coup puissant.",
     "niveaux": [
        niv("En shadow face au miroir. Un round par vitesse : normal, puis appuyé, puis rapide. Garde haute, la main {av_f} revient au menton.", ch(3, 120)),
        niv("Au sac, en alternant les 3 vitesses à ton signal.", ch(3, 120), ["sac", "gants", "bandes"],
            {"sac": "Sans sac : en shadow, en alternant les 3 vitesses à ton signal, toujours avec le retour de la main au menton."}),
        niv("Jab rapide, jab au corps, direct (1, 1 au corps, 2), avec un pas de côté après chaque enchaînement.", ch(4, 120))]},
    {"id": "pas-de-cote-pivots", "numero": 3, "nom": "Pas de côté et pivots", "categorie": "deplacements", "boxeurs": ["davis"], "fiabilite": S,
     "origine": "Calvin Ford : pas de côté et pivots pour sortir de l'axe.",
     "niveaux": [
        niv("Au sol, sans frapper : pas avant, arrière, côté, en gardant la distance entre les pieds.", ch(3, 90)),
        niv("Jab, pas de côté, puis pivot sur le pied avant ({av_m}), en shadow.", ch(3, 120)),
        niv("Même chose au sac, en finissant chaque enchaînement hors de l'axe.", ch(3, 120), ["sac", "gants", "bandes"],
            {"sac": "Sans sac : en shadow face à un repère au sol, en finissant chaque enchaînement hors de l'axe du repère."})]},
    {"id": "circuit-mayweather", "numero": 4, "nom": "Circuit technique façon Mayweather", "categorie": "circuit", "boxeurs": ["mayweather"], "fiabilite": M,
     "origine": "La séance technique de Mayweather enchaîne pattes, sac, poire, corde avec très peu de pause. Ici sans pattes d'ours.",
     "niveaux": [
        niv("Corde 2 min, sac 2 min, shadow 2 min, 1 min de repos entre chaque. 1 tour.", ch(3, 120, 60, False), ["corde", "sac"],
            {"sac": "Sans sac : corde 2 min, shadow appuyé 2 min, shadow technique 2 min.", "corde": "Sans corde : la corde est simulée (petits sauts sur l'avant des pieds)."}),
        niv("Même circuit, 45 s de repos, 2 tours.", ch(6, 120, 45, False), ["corde", "sac"],
            {"sac": "Sans sac : le sac est remplacé par du shadow appuyé.", "corde": "Sans corde : corde simulée."}),
        niv("Ajoute la poire de vitesse ou le ballon double élastique si ton club en a, 30 s de repos, 2 à 3 tours. Les 10 à 20 s de pause de Mayweather ne sont pas un objectif pour un débutant.", ch(6, 120, 30, False), ["corde", "sac"],
            {"sac": "Sans sac : shadow appuyé à la place du sac ; poire et ballon double élastique seulement au club.", "corde": "Sans corde : corde simulée."})]},
    {"id": "prepa-garcia", "numero": 5, "nom": "Préparation physique à la maison", "categorie": "renforcement", "boxeurs": ["garcia"], "fiabilite": S,
     "origine": "Le circuit maison présenté par Garcia pour Men's Health.",
     "niveaux": [
        niv("Squat au poids du corps 3 × 10, planche 3 × 20 s, montées de genoux 4 × 10 s. Ni élastique ni Bosu."),
        niv("Squat + développé avec élastique léger 3 × 12, planche avec levée de jambe 3 × 6 par côté, pas chassés latéraux 4 × 10 s.", materiel=["elastique"]),
        niv("Le circuit complet de Garcia avec élastique (4 × 15). Sans Bosu : montées sur une marche à la place.", materiel=["elastique"])]},
    {"id": "gainage-cou", "numero": 6, "nom": "Gainage et cou", "categorie": "renforcement", "boxeurs": ["mayweather"], "fiabilite": M,
     "origine": "Mayweather : pas de charges lourdes, beaucoup de gainage et de travail du cou.",
     "niveaux": [
        niv("Planche 3 × 20 s, planche latérale 2 × 15 s par côté."),
        niv("Planche 3 × 40 s, plus la planche « d'un côté à l'autre »."),
     ],
     "complement": "Cou, à tous les niveaux : seulement en isométrique. La main oppose une légère résistance à la tête (avant, arrière, côtés), 3 × 10 s par direction. Pas de charge ni de harnais sans l'avis de ton coach de club."},
    {"id": "regle-derrick-james", "numero": 7, "nom": "Un geste par semaine (règle Derrick James)", "categorie": "technique", "boxeurs": ["james"], "fiabilite": S,
     "origine": "Derrick James répète un geste « pas jusqu'à ce qu'il le fasse bien, mais jusqu'à ce qu'il ne puisse plus le faire mal ».",
     "niveaux": [niv("Choisis un seul geste pour la semaine (par exemple le jab, ou le retour en garde). Fais-en 50 répétitions lentes et propres à chaque séance avant de l'accélérer.")]},
    {"id": "appuis-danses", "numero": 8, "nom": "Appuis dansés", "categorie": "deplacements", "boxeurs": ["lomachenko"], "fiabilite": S,
     "origine": "Lomachenko a pris des cours de danse traditionnelle pendant 4 ans pour ses appuis.",
     "niveaux": [
        niv("Corde à sauter en variant : pieds joints, pas alternés, petits sauts sur le côté.", ch(3, 60), ["corde"], {"corde": "Sans corde : corde simulée, avec les mêmes variations de pieds."}),
        niv("Shadow sans frapper, uniquement des déplacements : avant, arrière, pas de côté, pivots. Reste sur l'avant des pieds.", ch(3, 120)),
        niv("Avec un partenaire ou un repère au sol : à chaque signal, tu changes d'angle en 2 pas maximum.", ch(3, 120))]},
    {"id": "coordination-loma", "numero": 9, "nom": "Coordination", "categorie": "coordination", "boxeurs": ["lomachenko"], "fiabilite": S,
     "origine": "Jonglage, tennis seul, hacky sack : Lomachenko travaille la coordination hors du ring.",
     "niveaux": [
        niv("Jongler avec 2 balles de tennis.", ch(3, 60), ["balles"]),
        niv("Jongler avec 3 balles, ou lancer une balle de tennis contre un mur et la rattraper main gauche puis main droite.", materiel=["balles"]),
        niv("Balle de tennis attachée à une casquette (balle réflexe). Jamais d'apnée.", ch(3, 60))]},
    {"id": "circuit-canelo", "numero": 10, "nom": "Circuit de puissance", "categorie": "renforcement", "boxeurs": ["canelo"], "fiabilite": S,
     "origine": "Le circuit montré par Canelo et son préparateur Munir Somoya.",
     "niveaux": [
        niv("Montées sur une marche 1 min, mountain climbers mains sur un banc 3 × 20 s, crunch 3 × 10."),
        niv("Ajoute les enjambées sur une jambe (30 s par jambe) et la planche creuse (hollow) 3 × 15 s."),
        niv("Avec élastique : montées de genoux retenues, poussée rotative en position de garde 2 × 8 par côté.", materiel=["elastique"])]},
    {"id": "circuit-usyk", "numero": 12, "nom": "Circuit d'Usyk simplifié", "categorie": "renforcement", "boxeurs": ["usyk"], "fiabilite": S,
     "origine": "Séance de force observée au camp d'Usyk : corde, circuits au poids du corps, abdos au médecine-ball.",
     "niveaux": [
        niv("Corde 1 min, 10 squats, 10 abdos, 30 s de repos. 3 tours.", materiel=["corde"], sans={"corde": "Sans corde : corde simulée 1 min."}),
        niv("Corde 2 min, 15 squats, 8 pompes, 15 abdos. 4 tours.", materiel=["corde"], sans={"corde": "Sans corde : corde simulée 2 min."}),
        niv("Ajoute un médecine-ball léger (3 kg) lancé contre un mur pendant les abdos.", materiel=["corde", "medecine-ball"], sans={"corde": "Sans corde : corde simulée."})]},
    {"id": "numero-defense", "numero": 13, "nom": "Le numéro et la défense", "categorie": "technique", "boxeurs": ["tyson"], "fiabilite": M,
     "origine": "Cus D'Amato et Teddy Atlas faisaient annoncer des numéros à Tyson par un enregistrement ; chaque enchaînement finissait par un mouvement défensif.",
     "vocal": True,
     "niveaux": [
        niv("En shadow, le coach vocal annonce un numéro (1 = jab, 2 = direct). Tu frappes, puis toujours un mouvement défensif : retour en garde haute, rotation du buste ou petit pas en arrière.", ch(3, 120)),
        niv("Les crochets (3, 4) arrivent, et une esquive termine chaque enchaînement.", ch(3, 120)),
        niv("Annonces plus rapides, 2 ou 3 coups par enchaînement.", ch(4, 120))],
     "annonces": [
        {"rythme": "lent", "appels": [["1"], ["2"], ["1", "2"], ["1", "1"]]},
        {"rythme": "moyen", "appels": [["1", "2", "esquive"], ["1", "3", "esquive"], ["2", "3", "esquive"], ["3", "4", "esquive"], ["1", "2", "3", "esquive"]]},
        {"rythme": "rapide", "appels": [["1", "2"], ["1", "1", "2"], ["1", "2", "3"], ["2", "3", "2"], ["3", "4"], ["1", "4"], ["2", "3"]]}]},
    {"id": "retour-main-inoue", "numero": 14, "nom": "Le retour de main d'Inoue", "categorie": "technique", "boxeurs": ["inoue"], "fiabilite": S,
     "origine": "Le père d'Inoue lui fait ramener la main immédiatement après chaque coup, puis changer de position en se préparant au contre.",
     "niveaux": [
        niv("Devant le miroir, jabs lents (main {av_f}) : vérifie que la main revient au visage avant le coup suivant.", ch(3, 90)),
        niv("Jab-direct (main {av_f} puis main {ar_f}), avec le même contrôle du retour.", ch(3, 90)),
        niv("Enchaînement de 3 coups, puis 2 pas pour changer d'angle, garde haute.", ch(3, 120))]},
    {"id": "angle-gaucher", "numero": 15, "nom": "L'angle du gaucher", "categorie": "deplacements", "boxeurs": ["pacquiao", "whitaker"], "fiabilite": S,
     "origine": "Contre un droitier, le gaucher garde son pied avant à l'extérieur du pied avant adverse (Pacquiao) ; Whitaker ressortait par des rotations du buste.",
     "pour_garde": "fausse-garde",
     "reserve": "La rotation du buste du niveau 3 vient de Whitaker, dont la source est seulement moyenne. Le reste de l'exercice repose sur la source solide de Pacquiao.",
     "niveaux": [
        niv("Place un repère au sol (l'« adversaire »). En shadow : jab, puis petit pas vers ta {av_f} pour sortir de l'axe.", ch(3, 90)),
        niv("Jab, direct de la main {ar_f}, puis pivot sur le pied {av_m} vers la {av_f}.", ch(3, 90)),
        niv("Comme le niveau 2, plus une rotation du buste (façon Whitaker) avant de ressortir.", ch(3, 90))]},
    {"id": "coordination-hopkins", "numero": 16, "nom": "Coordination à la Hopkins", "categorie": "coordination", "boxeurs": ["hopkins"], "fiabilite": S,
     "origine": "Hopkins dribblait une balle de tennis en bougeant les pieds.",
     "niveaux": [
        niv("Faire rebondir une balle de tennis au sol en marchant, main droite puis main gauche.", ch(3, 60), ["balles"]),
        niv("Même chose en pas chassés, en garde.", ch(3, 60), ["balles"]),
        niv("Dribble d'une main (la main {ar_f}) et jab de l'autre en shadow léger.", ch(3, 60), ["balles"])]},
    {"id": "miroir-musique", "numero": 17, "nom": "Le miroir en musique", "categorie": "technique", "boxeurs": ["jones"], "fiabilite": M,
     "origine": "Roy Jones Jr. travaillait ses déplacements seul, devant le miroir, le soir, en musique.",
     "niveaux": [niv("1 à 3 morceaux de musique, shadow libre devant le miroir. Priorité au jeu de jambes et au relâchement. Pour finir une séance ou un jour sans club.", cible=[3, 5])]},
]

REGLES = [
    {"id": "crawford", "numero": 11, "nom": "La semaine à la Crawford", "boxeurs": ["crawford"], "fiabilite": S,
     "texte": "Pas de renforcement lourd le jour du club (sparring ou séance dure), et footing facile si les jambes sont lourdes.",
     "dans_app": "Le coach te le rappelle les jours de club et quand tu notes du sparring dans le carnet."},
    {"id": "repos", "numero": 18, "nom": "Récupération", "boxeurs": ["leonard", "pacquiao", "hopkins"], "fiabilite": S,
     "texte": "Un jour de repos complet par semaine (Leonard, le dimanche). Alléger quand la fatigue est haute (l'équipe de Pacquiao réduisait la charge). Renforcement au poids du corps et à l'élastique plutôt qu'avec des charges lourdes (Hopkins, Mayweather, Leonard).",
     "dans_app": "Le planning garde des jours de repos, la séance est allégée après un cours dur ou une fatigue notée à 7 ou plus, et les circuits restent au poids du corps."},
]

MATERIEL_EXTRA = [
    {"id": "elastique", "nom": "Élastique de résistance"},
    {"id": "balles", "nom": "Balles de tennis"},
    {"id": "medecine-ball", "nom": "Médecine-ball léger"},
]

# Demande de l'utilisateur (10 déc. 2026) : ne garder que les exercices à source solide.
RETIRES = [{"numero": e["numero"], "nom": e["nom"], "boxeurs": e["boxeurs"]} for e in EXERCICES if e["fiabilite"] != S]
EXERCICES = [e for e in EXERCICES if e["fiabilite"] == S]
BOXEURS = {k: v for k, v in BOXEURS.items() if any(k in e["boxeurs"] for e in EXERCICES + REGLES)}

out = {
    "source": {"titre": "Entraînements pros (document sourcé du projet)", "url": "https://claude.ai/artifact/PKEtSLE6dBq2VusLHm32QD", "date": "2026-12-10"},
    "fiabilites": {S: "Solide : citation directe du boxeur ou de son coach, média identifié et daté.",
                   M: "Moyen : propos rapportés par un tiers, ou source ancienne sans date précise."},
    "regle_progression": "Tu montes d'un niveau après deux séances de suite notées 6/10 ou moins, avec une technique propre. À 9 ou 10/10, tu redescends d'un niveau.",
    "boxeurs": BOXEURS, "exercices": EXERCICES, "regles": REGLES, "retires": RETIRES, "materiel_extra": MATERIEL_EXTRA,
}
Path(__file__).resolve().parent.parent.joinpath("src/data/pros.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(EXERCICES), "exercices,", len(REGLES), "règles,", len(RETIRES), "retirés :", [r["nom"] for r in RETIRES])
