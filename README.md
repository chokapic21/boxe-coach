# Boxe Coach (V1)

Application web installable (PWA) de coaching en boxe anglaise, pensée pour iPhone. Sans serveur : tout tourne dans le navigateur.

## Ce que fait la V1
- Premier lancement : garde (fausse garde par défaut), jours de club, jours disponibles, matériel coché.
- Accueil : séance du jour selon le planning, semaine en cours, conseils du coach, passage à la semaine suivante.
- Programme de 8 semaines (contenu de `boxe-contenu/`), recalculé selon les jours de club et le matériel.
- Séance guidée : fatigue avant, douleur, chaque exercice avec consigne, techniques liées, chrono intégré, note de difficulté /10, résultats des tests, critère de la semaine, notes.
- Chrono de rounds : round, repos, nombre de rounds, préparation, alerte de fin ; cloche et bips ; écran gardé allumé quand possible.
- Musique de l'utilisateur gardée sous la voix et la cloche : session audio « ambient » (iOS 16.4+) et son de l'app mis en veille entre deux annonces ; volume du coach réglable (src/domain/audio.js, src/ui/session-audio.js, src/ui/son.js).
- Bibliothèque de 25 techniques, textes adaptés à la garde, recherche et filtres.
- Suivi : statistiques, difficulté des dernières séances, tests physiques, historique détaillé.
- Sauvegarde : localStorage + copie dans le compte Claude (base de l'artifact, privée), export/import par copier-coller.

## V2 (déc. 2026)
- Coach vocal : pendant les rounds de shadow, la voix (synthèse du navigateur, en français) annonce des combinaisons tirées des techniques déjà vues (celles de la semaine et du bloc comptent triple) et des combos notés au club. 3 rythmes, noms ou numéros, option « bras selon la garde ». Annonce aussi affichée en grand.
- Carnet du club : intensité /10, durée, travail du jour, combos appris (texte libre compris : « 1-2 rouler crochet », « jab au corps, jab »), notes. Rappel sur l'accueil les jours de club.
- Cours noté ≥ 8/10 hier ou aujourd'hui → séance perso proposée en version allégée (un round/série/tour en moins, cible −1). Sparring noté → rappel « pas de renfo lourd ».
- Modules : src/domain/annonces.js, src/domain/carnet.js, src/ui/voix.js, src/ui/views/carnet.js.

## V3 (déc. 2026) : exercices des pros
- 11 exercices à source solide + 2 règles transcrits (5 exercices à source moyenne retirés à la demande de l'utilisateur) du document sourcé « Entraînements pros » par scripts/gen_pros.py → src/data/pros.json : boxeur d'origine, fiabilité (solide/moyenne), sources, 3 niveaux (2 pour le gainage, 1 pour les deux méthodes), consignes adaptées à la garde, versions sans sac/sans corde, matériel en plus (élastique, balles, médecine-ball).
- Progression (src/domain/pros.js) : niveau suivant après deux séances de suite au même niveau notées ≤ 6/10 ; niveau précédent à 9-10/10.
- Écrans : Biblio > Exercices des pros (#pros), fiche (#pro-<id>) avec chrono par niveau, note /10, historique, sources. « Le numéro et la défense » utilise le coach vocal (numéros, rythme selon le niveau).
- Hypothèse : repos entre rounds non précisé par la source → 1 min.

## Architecture
```
src/domain/   logique pure, testée (aucun accès au DOM)
  programme.js  planning autour du club + adaptation au matériel (portage exact de programme.py)
  garde.js      textes adaptés à la garde
  chrono.js     machine à états du chrono (calculée depuis le temps écoulé)
  coach.js      règles d'adaptation, progression par exercice, statistiques
  etat.js       modèle des données, réparation, fusion entre appareils
  jours.js      dates locales
src/store/    stockage local + adaptateur base Claude
src/ui/       écrans (vanilla JS, gabarits échappés), chrono, sons
src/data/     programme brut + techniques (générés par scripts/gen_data.py)
tests/        tests unitaires (node --test), dont parité avec le Python
scripts/      génération des données, build, test de bout en bout (Chrome)
```

## Commandes
- `npm run donnees` : régénère `src/data/` depuis `../boxe-contenu`.
- `npm test` : tests unitaires.
- `npm run build` : produit `dist/` (index.html autonome + manifeste, service worker, icônes).
- `node scripts/e2e.mjs <url> <dossier>` : parcours complet dans Chrome (playwright-core).

## V4 (décembre 2026) : plus simple, calendrier, stats, animations

- **Interface épurée** : l'accueil propose une seule action et un seul conseil ; la séance se fait pas à pas (un exercice par écran, Précédent / Suivant) ; les réglages du chrono et de la voix, les niveaux non conseillés des exercices pros, les erreurs fréquentes sont repliés. Une section ouverte reste ouverte quand on change un réglage.
- **Calendrier** (`src/domain/calendrier.js`, onglet Programme) : mois par mois, séances faites et prévues, cours de club faits et prévus, exercices des pros ; détail du jour touché.
- **Statistiques avancées** (`src/domain/stats.js`, onglet Suivi → Progrès) : séances et club par semaine sur 8 semaines, semaines actives d'affilée, tendance du ressenti, fatigue moyenne, temps par type d'exercice, tests physiques (première → dernière mesure), bilan du club.
- **Animations des techniques** (`src/domain/animation.js` + `src/ui/animation.js`) : boxeur dessiné en SVG, vu de face, animé par poses interpolées ; miroir automatique en fausse garde ; pause et ralenti. Les 25 techniques en ont une. Faites maison, aucune image reprise ailleurs.

## V5, étape 0 (décembre 2026) : filet de sécurité
- **Sauvegarde en fichier** (Profil → Sauvegarde) : « Enregistrer un fichier » (sur iPhone, feuille de partage → Enregistrer dans Fichiers ; ailleurs, téléchargement) et « Ouvrir un fichier ». Le copier-coller reste disponible (replié).
- Format : l'état tel quel + `app: "boxe-coach"` et `exporte_le`, ignorés par `reparer()` : un fichier V5 se lit en V4 et inversement (`src/domain/sauvegarde.js`).
- Restaurer **fusionne** séances, carnet et pratiques (rien n'est effacé) ; les réglages deviennent ceux de la sauvegarde (corrige la perte du profil quand on restaure sur un téléphone neuf après l'accueil).
- **Copies de sécurité** sur l'appareil (`boxe.copie.<nom>`) : avant chaque restauration, et une fois avant de lire des données d'une version plus ancienne (prépare la migration V5). Téléchargeables dans Profil.
- Tests : `tests/sauvegarde.test.mjs` ; parcours e2e : sauvegarde → téléphone vidé → restauration du fichier → données identiques, plus l'ancien copier-coller V4.

## V5, étape 1 : nouvelle bibliothèque
- `src/domain/bibliotheque.js` : 8 catégories (Coups de poing, Combinaisons, Défense et esquives, Déplacements, Shadow boxing, Travail au sac « au club », Préparation physique, Tactique et stratégie). Les données ne changent pas : « garde » est rangée dans Déplacements, une future fiche peut fixer `categorie_biblio`.
- Recherche sans accents, tous les mots doivent correspondre, le nom passe avant le reste ; mots anglais courants (hook, slip, roll, cross…) ; combinaisons par numéros (« 1-2 »).
- Écran Apprendre : raccourci « fiches de la semaine du programme », grille des 8 catégories (vides = « Bientôt »), liste par catégorie avec filtre de niveau (Débutant / Intermédiaire / Avancé).
- Tests : `tests/bibliotheque.test.mjs` ; parcours e2e mis à jour (catégories, recherche, semaine, filtre niveau).

## V5, étape 2 : vidéos (premier lot) — retirées en 5.18
- `src/data/videos.json` : catalogue tenu à la main. Pour chaque vidéo : id YouTube, titre exact, chaîne, coach, langue, garde filmée, niveau, fiches liées, résumé en français, date et méthode de vérification. Pour chaque coach : sa qualité et un lien qui la prouve.
- `src/domain/videos.js` : vidéos d'une fiche, adresses (lecteur `youtube-nocookie`, `playsinline`), rappel « inverse les côtés » en fausse garde, contrôle du catalogue (testé).
- Fiche : vignette d'abord (rien n'est chargé depuis YouTube avant le toucher), lecteur intégré avec `referrerpolicy="strict-origin-when-cross-origin"` (évite l'erreur 153 sur iPhone), lien « Ouvrir dans YouTube », « Pourquoi cette source ? ». Hors connexion : message, le reste de la fiche reste lisible. Dans la copie Claude : lien seulement.
- Bibliothèque : ▶ sur les fiches qui ont une vidéo, filtre « Avec vidéo ».
- Avant chaque publication : `node scripts/verifier-videos.mjs` (oEmbed, sans clé ; demande un accès à youtube.com).
- Passages (11 déc., retour de test) : `passages: [{debut, fin, titre}]` tirés des chapitres publiés par l'auteur ; la vidéo démarre et s'arrête sur le passage (`start`/`end` du lecteur), puces pour changer de passage, « Revoir le passage ». Le lien YouTube est rangé dans « Pourquoi cette source ? ». Vidéos sans chapitres publiés : lues en entier (rien n'est inventé).

## V5, étape 3 : vidéos défense et déplacements
- 4 vidéos de plus (Tony Jeffries) : les 5 défenses de base, rouler sous le coup, le pivot, un exercice de déplacement. Toute la défense, la garde, les pas et le pivot ont une vidéo.
- Un passage peut viser une fiche (`passages[].techniques`) : la vidéo sur les 5 défenses ouvre sur « Parer » dans la fiche Parade, sur « Se pencher en arrière » dans la fiche Retrait (`passagesPour`).
- 11 déc. (soir) : crochet arrière et toutes les combinaisons ont une vidéo Tony Jeffries (4 nouvelles vidéos). Les vidéos sans chapitres ont maintenant des passages calés sur leur transcription YouTube, lue dans le navigateur (méthode `transcription`) : plus aucune vidéo n'est lue en entier. Le passage d'une vidéo commune à plusieurs fiches est choisi par fiche (`passages[].techniques`).

## V5, étape 4 : nouvelles fiches
- `src/data/fiches-v5.json` : 6 fiches tirées des fiches officielles « Gants de couleur » de la FFBoxe (blanc = débutant, jaune = intermédiaire, rouge = avancé) : shadow boxing, travail au sac (au club), renforcement du boxeur, échelle de rythme, carré boxe, contre-attaque (au club). Chaque fiche : étapes, points clés, erreurs et corrections (déduites des critères de réussite), exercices, niveaux, sources.
- Fusionnées dans la bibliothèque seulement (`ctx.tech`) ; le coach vocal et le programme gardent les 25 fiches d'origine. Pas d'animation vide sur les fiches sans animation.
- Vidéos : sac (Tony Jeffries, 5 passages), shadow (vidéo entière), contre-attaque (passage « rouler puis contrer »).

## V5, étape 5 : tableau de bord Progrès
- `src/domain/analyse.js` : séries tirées des données enregistrées seulement (difficulté ressentie et visée par séance, fatigue, intensité du club, tests physiques), géométrie des courbes, historique unifié. Testé (`tests/analyse.test.mjs`).
- Onglet Progrès → « Tableau de bord » en deux familles bien séparées : **Tes mesures** (séances, cours de club, semaines d'affilée, volume par semaine, tests physiques) et **Ton ressenti** (difficulté ressentie contre visée, fatigue, intensité du club, exercices des pros).
- Une courbe n'apparaît qu'à partir de 2 points réels (« Encore N … et la courbe apparaîtra ») ; rien n'est estimé ni inventé. « Où va ton temps » est replié et précise que les durées sont prévues, pas chronométrées.
- Historique unique avec filtres : Tout / Séances / Club / Exercices des pros.

## V5, étape 6 : mensurations et nouvelles mesures
- **Migration des données v1 → v2** (`VERSION_ETAT = 2`) : purement additive. Deux collections en plus, `mesures` (pesées datées, tests du mois) et `maitrise` (auto-évaluation par technique), et `profil.mensurations`. Copie intacte `boxe.copie.avant-v2` gardée et téléchargeable dans Profil.
- `src/domain/mesures.js` (testé) : catégories de poids amateurs juniors/seniors de la FFBoxe (Code sportif 2025-2026, règle 7 ; hommes et femmes), saisies bornées, une pesée par jour, auto-évaluation 3 crans avec historique, test du mois (tests chiffrés du programme, corde → burpees sans corde, proposé tous les 28 jours).
- Profil et premier lancement : taille, poids, allonge (facultatif), homme/femme pour la catégorie. La catégorie s'affiche avec sa source. Elle ne modifie pas le programme : aucune source sérieuse trouvée pour adapter un programme débutant selon la catégorie.
- Fin de séance : durée réelle et rounds faits (facultatifs).
- Fiche : « Où tu en es » (À découvrir / En cours / Maîtrisé).
- Progrès : bilan de la semaine ou du mois comparé à la période d'avant (mesuré et ressenti séparés), points à surveiller (exercice noté nettement trop dur deux fois de suite, test en recul, douleur), trop facile, techniques de la semaine pas encore maîtrisées ; poids et courbe ; test du mois ; maîtrise technique ; historique filtrable « Mesures ».

## V5, étape 7 : coach de progression
- `src/domain/progression.js` (testé) : propositions tirées des notes saisies, règles du programme. Nettement trop dur (≥ cible + 2) deux fois de suite → un cran de moins. Nettement trop facile (≤ cible − 2) deux fois de suite et critère de la semaine validé → un cran de plus.
- Un cran = un round, une série ou un tour, jamais plus de ±2 par rapport au programme. Après un ajustement, le coach attend deux nouvelles notes.
- Récupération et club : aucune hausse si fatigue moyenne ≥ 7 sur les 3 dernières séances ou douleur à la dernière ; pas de physique en plus si la semaine au club est chargée (≥ 3 cours ou intensité ≥ 8). La proposition dit alors pourquoi elle attend.
- Progrès → « Coach de progression » : chaque proposition montre les notes qui la justifient et le changement exact (« 3 × 30 s → 2 × 30 s »). Appliquer, Pas maintenant (reproposé après 14 jours), Revenir au programme. L'accueil le signale quand aucun conseil plus important n'est affiché.
- Ajustements dans `profil.ajustements` (clé type:exercice), appliqués au programme après l'adaptation au matériel. Sans ajustement, le programme est strictement identique. Le chrono suit les rounds ajustés, et le programme et la séance affichent « ajusté ±N ».
- Techniques à revoir : celles des semaines passées notées « À découvrir » ou « En cours » peuvent être mises en révision (3 au plus). Le coach vocal les annonce alors pendant le shadow.

## Version 5.7 (12 déc.) : cas de la vraie vie
- Une séance commencée le soir et finie après minuit compte pour le jour où elle a commencé (`dateDeFin`, moins de 6 h).
- Fatigue notée 7/10 ou plus avant la séance : boutons « Faire la séance C (mobilité) à la place » et « Décaler à demain » (douleur : « Arrêter pour aujourd'hui »).
- Commencer une séance d'une semaine plus loin (onglet Les 8 semaines) demande de passer dans cette semaine ; sinon elle ne comptait nulle part.
- Se placer dans une semaine (programme ou profil) demande confirmation, et les séances déjà faites dans cette semaine passent dans l'historique : revenir en semaine 1 après une pause ne la montre plus aussitôt « terminée » (`seancesAArchiver`).
- Plus de conseil « monter d'un cran » sur l'échauffement, le retour au calme et les tests.
- Tests : `tests/vraie-vie.test.mjs`.

## Version 5.8 (12 déc.) : plus facile à comprendre
- Séances en mots : la semaine affiche Tech / Phys / Footing (avec une ligne d'explication), l'accueil met le nom de la séance en titre, le calendrier explique A, B, C.
- Note sur 10 : « Vise environ X/10 » et une échelle en couleur (facile, ça travaille, dur, à la limite) sous les chiffres (séance, exercices des pros, carnet du club).
- « Comment ça marche » : 3 écrans après les réglages du premier lancement (`src/ui/views/tuto.js`, route `#tuto`), à revoir depuis le profil.
- Pendant une séance, plus de barre d'onglets : Précédent / Suivant sont en bas de l'écran.
- Progrès : 3 chiffres et le bilan en haut, le détail rangé dans « Tes mesures » et « Ton ressenti » (repliés). Le test du mois reste visible quand il est à faire.
- Calendrier : l'exercice des pros a sa propre couleur (bleu). Accueil : plus de lignes décoratives derrière le bouton.
- Fiche technique : points clés juste sous la vidéo, puis l'animation, l'exécution pas à pas repliée.
- Polices Oswald et DM Sans intégrées (`src/fonts/`, licence OFL) : plus rien n'est demandé à Google, rendu identique hors ligne. Les titres d'exercice utilisaient une police absente (Barlow Condensed) : ils passent en Oswald.
- Tests automatiques sur GitHub (`.github/workflows/tests.yml`) : tests unitaires et construction à chaque PR.
- Analyse après les 10 améliorations : « Décaler à demain » ne repropose plus la séance le jour même (`profil.reportee_le`) ; cours du jour déjà noté → « Cours noté. Bravo. » ; flèche native des sections repliées masquée sur iPhone. Simulation de 10 semaines pilotée dans l'interface : programme de 8 semaines fini en 8 semaines, passage au cycle 2, aucune erreur. Accessibilité (axe-core) : 0 problème sur tous les écrans, iPhone SE et iPhone 13.

## Version 5.9 (12 déc.) : idées 11 à 15 et rappels
- « Je l'ai déjà faite sans l'app » sur la carte du jour : une seule note, répartie sur les exercices en gardant l'écart à la cible (`seanceSansApp`), séance marquée « sans l'app ».
- « Prochaine séance : dimanche · Phys (46 min) » sur les cartes repos, club et séance faite (`prochaineSeance`).
- Le mot du coach après « Terminer » (`motDuCoach`) : difficulté par rapport à la cible, un exercice qui peut monter ou doit redescendre, objectif réussi, douleur.
- Historique : « Corriger » une séance passée (notes, durée réelle, objectif, commentaire).
- Cycle 2 progressif (`renfortBloc`) : un exercice sur deux prend un cran (le 1er, souvent le circuit, attend le cycle 3) ; cycle 3 : tous. Séance Phys semaine 5 : 49 → 52 min au cycle 2 (au lieu de 61), 61 au cycle 3.
- « Deux fois à l'aise » = deux séances (avant : deux blocs de la même séance suffisaient) ; conseil seulement sur les exercices réglables en rounds, tours ou séries.
- Rappels (Profil) : un fichier Calendrier (`src/domain/rappels.js`, .ics) avec chaque séance de la semaine type à l'heure choisie et une alerte, plus un rappel le soir des jours de club. Une app web sur iPhone ne peut pas programmer seule ses notifications : il faudrait un serveur d'envoi (Web Push).

## Version 5.10 (13 déc.) : cardio et mobilité du boxeur, idées 16 à 19

- Séance C refaite « Course et mobilité » (`src/domain/physique.js`) : gammes de course, footing, puis accélérations (S3-S4), course par rounds de 3 min (S5-S6) et sprints courts (S7-S8), mobilité du boxeur en retour au calme. Échauffement de mobilité du boxeur dans A et B. Fatigue ≥ 7 : « Seulement la mobilité (10 min) ». 3 fiches sourcées Boxing Science / Boxing News (`src/data/fiches-physique.json`).
- Idée 16 : séance express 15 min pour A et B (`seanceExpress`), dans « Autres choix » de l'accueil.
- Idée 17 : image du bilan du mois, 1080 × 1350 (`src/domain/image-bilan.js` pour le contenu, `src/ui/image-bilan.js` pour le dessin), bouton dans Progrès → Bilan → Mois.
- Idée 18 : objectif personnel dans le Profil (`src/domain/objectif.js`). Il ne change pas le programme, seulement le conseil mis en avant (critère technique, séance course) ; le premier combat renvoie vers l'entraîneur et le certificat médical FFBoxe.
- Idée 19 : fiche tactique « Fausse garde face à un droitier » (Boxing News / Lee Wylie, ExpertBoxing).
- Analyse : accueil « semaine terminée » précise que le critère affiché est celui de la semaine finie ; pas de champ « rounds » pour la course et la mobilité. 216 tests, e2e 147 vérifications, axe 0 problème, simulation 10 semaines sans erreur.

## Version 5.11 (13 déc.) : préparer un combat

- Profil → « Préparer un combat » : date du combat et format des rounds (3 × 2 min pour les 5 premiers combats seniors ou juniors, 3 × 3 min ensuite ; 1 min de repos ; FFBoxe, Code sportif boxe amateur 2026-2027, règle 9). Mettre une date choisit l'objectif « premier combat » s'il n'y en avait pas. « Retirer le combat » remet le programme normal.
- `src/domain/combat.js` (testé, `tests/combat.test.mjs`) adapte la **semaine en cours** selon les jours restants, par-dessus le cycle et les ajustements :
  - J-56 à J-29, construction : rounds de shadow et de sac au format du combat (même nombre de rounds) ;
  - J-28 à J-15, spécifique : rounds de boxe un cran plus intenses (8/10 au plus) et « Simulation de combat » (les rounds du combat en shadow, 8/10) dans la séance B ;
  - J-14 à J-8 puis J-7 à J-2, affûtage : volume −40 % puis −60 % (rounds, tours, séries, minutes de course), intensité et nombre de séances gardés, pas de tests (Bosquet et al. 2007 ; Boxing Science) ;
  - J-1 : « Activation de la veille » (13 min, 3/10 au plus) à la place de la séance ; jour J : pas de séance ; J+1 à J+7 : rappel du repos imposé par la FFBoxe après un arrêt (règle 10).
- Accueil : bandeau « Combat samedi 2/1 · J-20 · spécifique » (touché → réglage dans le Profil). Programme : badges « prépa combat » et « affûtage ». Séance : « format du combat », « affûtage », « un cran plus intense ».
- Choix de l'app, pas des sources : camp de 8 semaines (longueur du programme), simulation en shadow (le sparring reste au club), veille très légère. La simulation et l'activation ne comptent pas pour le coach de progression.
- 230 tests, e2e 154 vérifications.

## Version 5.12 (13 déc.) : widget iPhone avec Scriptable

- Une app web n'a pas de widget sur iOS. Profil → « Widget iPhone » → « Copier le script du widget » : un script pour l'app gratuite **Scriptable**, à coller dans un nouveau script puis à choisir dans un widget Scriptable (étapes dans l'app).
- Le script (`src/widget/widget-scriptable.txt`, chargé comme texte par esbuild) contient seulement la semaine type (jours A/B/C et club) et le combat (`src/domain/widget.js`). Il calcule chaque jour la prochaine séance prévue (le lendemain après 21 h) et le compte à rebours avec la phase (mêmes seuils que `combat.js`) ; veille du combat = « Activation », jour J = « Combat ». Il ne sait pas si une séance est faite et ne voit pas les notes.
- Tailles : petit, moyen (compte à rebours + 3 prochains jours), grand, et écran verrouillé.
- `tests/widget.test.mjs` exécute le vrai script avec une imitation de l'API Scriptable (toutes les tailles, phases identiques à l'app sur 60 jours). 235 tests, e2e 155 vérifications.

## Version 5.13 (13 déc.) : mettre à jour le widget en un toucher

- Une fois le script copié, Profil → « Mettre à jour le widget » (et un lien à la fin de chaque séance) ouvre `scriptable:///run/Boxe?donnees=…`. Le script les enregistre dans un fichier local de Scriptable (`boxe-coach-widget.json`) et affiche « Widget à jour ». Le widget prend les données les plus récentes (champ `maj`) entre le script et ce fichier.
- Nouvelles données envoyées : les jours des 14 derniers jours où une séance (A, B, C) ou un cours de club a été noté (ou « pas de club finalement »), sans aucune note. Une séance ou un cours fait laisse place au suivant sur le widget.
- Il faut recopier le script une fois (celui de la 5.12 ne sait pas recevoir les données). Pas de vraie synchronisation automatique : l'app web ne peut ni partager ses données ni tourner en arrière-plan sur iOS.
- Style « Ligne du temps » (n° 18 parmi 20 maquettes, choix de l'utilisateur) : la prochaine séance, les étapes du camp à venir (début du camp, spécifique, affûtage), puis le combat ; complétée par les séances suivantes. Sans combat : les 5 prochaines séances.
- Le widget montre aussi « Semaine 3/8 » (envoyée par l'app) et les séances faites cette semaine sur celles prévues.
- 240 tests, e2e 156 vérifications.

## Version 5.14 (13 déc.) : bilan après le combat

- Le lendemain du combat (et jusqu'à 14 jours après), l'app s'ouvre directement sur « Bilan du combat » (au lancement et au retour dans l'app, une fois par jour). Le jour J, un bouton « Combat fini ? Faire le bilan » sur l'accueil.
- 7 questions notées de 0 à 10, toutes facultatives, avec le sens de 0 et de 10 écrit dessous : fatigue pendant le combat, stress avant, stress pendant, « tu as boxé comme à l'entraînement ? », coups reçus, douleurs aujourd'hui, contentement. Plus le résultat, l'arrêt éventuel par l'arbitre (non / arrêt / KO) et une note libre.
- « Plus tard » : redemandé le lendemain (rappel sur le bandeau de l'accueil). « Ne pas faire ce bilan » : plus jamais pour ce combat.
- `src/domain/bilan-combat.js` (testé, `tests/bilan-combat.test.mjs`) : rangé dans la collection `mesures` (type `bilan-combat`), donc sauvegarde, fusion et historique sans migration. Conseils de reprise : repos imposé par la FFBoxe après un arrêt (10 jours) ou un KO (28 jours, avis médical) avec la date du prochain combat possible ; signes qui doivent faire consulter (coups reçus ≥ 7 ou KO) ; douleur ≥ 7 ; fatigue ≥ 7 → objectif « Tenir les rounds » en un toucher ; stress ≥ 7 → en parler à l'entraîneur ; technique ≤ 4 → bibliothèque.
- Semaine de reprise (J+1 à J+7) : séances avec environ 40 % de volume en moins, sans format du combat ni simulation (choix de l'app).
- Progrès : « Ton combat » (réponses, « mieux / moins bien qu'avant » à partir du 2e combat, conseils repliés) ; historique : « Bilan du combat ».
- 247 tests, e2e 166 vérifications.

## Version 5.15 (13 déc.) : analyse complète après la 5.14

- Simulation jour par jour dans l'interface (horloge simulée) d'un camp complet : combat à J-60 un vendredi puis un dimanche, club mar/jeu, toutes les séances faites. Phases, affûtage, veille (activation), jour J, bilan automatique et semaine de reprise vérifiés ; aucune erreur JavaScript.
- Corrigé : le lendemain d'un combat, l'accueil proposait de « rattraper » la séance manquée (33 min). Les 2 jours après le combat sont maintenant des jours de récupération (pas de séance proposée, bouton du bilan), la reprise légère commence à J+3. Le widget (script Scriptable, à recopier) fait de même.
- Profil : un combat passé le dit (« mets la date du prochain »).
- Accessibilité (axe-core, WCAG A/AA) : 0 problème sur accueil, profil, programme, bilan et récupération.
- 248 tests, e2e 167 vérifications.

## Version 5.17 (15 déc.) : trois idées tirées de Shadow Boxing
- **Revoir les coups en pause** : pendant un chrono avec coach vocal, mettre en pause affiche les 3 derniers appels (le plus récent d'abord). Chaque appel mène à sa fiche : celle de la combinaison quand elle existe (`technique_id` gardé dans la réserve), sinon celle de chaque coup ou défense (`fichesDeAppel`, `domain/annonces.js`). La fiche s'ouvre par-dessus le chrono (animation, 3 points clés) et « Retour au chrono » le retrouve exactement où il était.
- **« J'ai X minutes »** : dans « Autres choix » de la séance du jour, 10, 20, 30 ou 45 min (seulement les durées plus courtes que la séance, `tempsProposes`). `seanceExpress(se, minutes)` garde l'échauffement le plus court et le cœur de la séance (rounds en moins si besoin) ; à 10 min, échauffement 3 min et retour au calme 2 min pour garder un round de boxe ; s'il reste du temps, l'échauffement complet puis le retour au calme entier reviennent. Les exercices raccourcis sont marqués « raccourci ». Pas pour la séance C (course, facultative).
- **Leçon avant un coup nouveau** (`domain/lecons.js`) : la semaine où une technique arrive dans le programme, l'exercice l'annonce et « Leçon, puis le chrono » montre d'abord l'animation et 3 points à retenir. Vue ou passée, elle ne revient plus (`profil.lecons_vues`) ; une technique déjà évaluée dans sa fiche est considérée comme connue.
- Tests : `tests/idees-9-11.test.mjs` ; parcours e2e : leçons de la semaine 1, pause avec les derniers coups et fiche, séance de 20 min.

## Version 5.18 (15 déc.) : de belles animations à la place des vidéos
- Demande de l'utilisateur : les vidéos YouTube (pubs, chargement lent) sont **toutes retirées** (catalogue `videos.json`, `domain/videos.js`, lecteur, filtre « Avec vidéo », script de vérification). Les sources écrites des fiches restent.
- `domain/animation.js` refait : un boxeur articulé en 3D simple (bassin, buste qui tourne, épaules, coudes, genoux, pieds), poses clés interpolées, coudes et genoux calculés par cinématique inverse à deux segments (`ik`, longueurs des membres testées), gants qui suivent le haut du corps (esquives, rotation). Les coups ont leurs vrais gestes : rotation des épaules et talon arrière levé au direct, crochet en arc coude levé, uppercut armé jambes pliées, coups au corps en descendant sur les jambes, pas avec le pied qui part en premier, pivot autour du pied avant.
- `projeter` : vue de trois quarts (par défaut), profil ou face, légère perspective ; la fausse garde est le reflet exact à l'écran (le boxeur regarde vers la gauche).
- `ui/animation.js` : boxeur doré (thème Ceinture d'or), membres plus sombres quand ils sont loin, short noir à ceinture or, gants rouges (le gant avant cerclé d'or), traînée des gants et éclat à l'impact, ombre au sol. Sous l'animation : le nom du mouvement et, pour un enchaînement, les coups qui s'allument un par un. Toucher le boxeur = pause.
- Fiche : l'animation passe juste sous le résumé, avec Pause, Ralenti et « Vue 3/4 / profil / face » (l'angle est retenu, `localStorage boxe.anim.vue`). Même animation dans la leçon avant les rounds et dans la fiche rapide en pause.
- 6 fiches V5 animées en plus (shadow, sac, échelle de rythme, carré boxe, contre-attaque, garde inverse) ; pas le renforcement.
- Base : 5.17 + 5.16 (musique) fusionnées.
- Retour de l'utilisateur (« comme un vrai humain ») : **boxeur en 3D** (`ui/animation-3d.js`, three.js 0.171 intégré au fichier unique). Corps modelé à partir des mêmes articulations : torse en anneaux qui se tord entre hanches et épaules, bras et jambes musclés (profils tournés), deltoïdes, tête (mâchoire, nez, oreilles, cheveux, protège-dents), gants de cuir avec pouce et manchette (poignet doré = gant avant), short à ceinture or, chaussures montantes qui pivotent sur la pointe. Lumière de ring (face chaude, contre-jour doré), ombres douces au sol. Fausse garde = image en reflet (CSS `scaleX(-1)`).
- Mouvements plus naturels (`domain/animation.js`) : chaîne hanches → épaules → gant (`enchainer`), coups secs, petit rebond permanent sur les appuis et garde qui vit (`vivant`), pointe des pieds qui tourne (`pAv.rot`, `pAr.rot`).
- Sans WebGL : le dessin plat (SVG) prend le relais (`AnimationPlate`).
- Le fichier dist/index.html passe à environ 1 Mo (three.js).
- « Encore plus réaliste » : reflets d'une pièce éclairée (RoomEnvironment), peau satinée, short en satin à ourlets or, muscles posés sur les membres (biceps, triceps, avant-bras, quadriceps, mollets, pectoraux, abdos) orientés selon le pli du coude et du genou, articulations sans boules, yeux, sourcils, lèvres, chaussettes, gants plus gros.
- **Corps humain réaliste** (`src/assets/boxeur.glb`, 1,3 Mo, `ui/humain.js`) : personnage fabriqué avec l'outil [ara3d](https://www.npmjs.com/package/ara3d) (code MIT) à partir des données MakeHuman (CC0, domaine public ; paquet npm `ara3d-data` 1.3.0), réglages dans `src/assets/boxeur-ara3d.json` (homme, muscle 1, short noir, chaussures noires, squelette `game_lite`, sans animations), textures réduites à 512 px. Pour le refaire : `ARA3D_DATA=<ara3d-data>/assets npx ara3d export --params src/assets/boxeur-ara3d.json --no-animations`, puis réduire les textures.
- Nos poses pilotent ses os : bassin placé et tourné, colonne qui se tord en 3 vertèbres, tête qui regarde l'adversaire, bras et jambes par cinématique inverse aux longueurs du modèle, pieds orientés selon la pointe. Nos gants 3D suivent ses mains.
- Le fichier est à côté de la page (copié dans `dist/` par le build, gardé hors ligne par le service worker). En attendant qu'il charge, ou dans la copie artifact, c'est le corps modelé qui s'affiche.
- 261 tests, e2e 171 vérifications.

### Boxeur 3D (version finale de la 5.18)
Corps athlétique MakeHuman (ara3d, réglages `src/assets/boxeur-ara3d.json` : détail moyen, carrure d'athlète,
short, pieds nus) sans textures (1,2 Mo). `ui/humain.js` en fait un mannequin gris mat, short et gants dorés,
cache yeux, bouche et détails, et lisse la tête au chargement (pas de visage). Gants faits dans `animation-3d.js` :
avant or, arrière bronze, liseré or. Halo doux à l'impact. Pour le refaire : commande ara3d ci-dessus puis
`python3 scripts/glb-sans-textures.py boxeur.glb src/assets/boxeur.glb`.
## Version 5.25 (28 déc.) : le widget de l'app Claude suit l'app
- Le widget de l'app Claude ne peut lire que des pages publiques. L'app envoie donc un fichier `planning.json` dans un dépôt GitHub **public et séparé** (`chokapic21/boxe-planning`), choix de l'utilisateur le 28 déc.
- Profil → « Widget iPhone » : créer le dépôt, créer une clé limitée à ce dépôt (liens déjà remplis), la coller. La clé reste sur le téléphone (`boxe.widget.github`), hors des sauvegardes et de la copie du compte Claude. Les clés qui ouvrent tous les dépôts sont refusées.
- Envoyé (`domain/planning-github.js`) : semaine type, dates et codes des séances et cours faits sur 14 jours, séance décalée du jour, durées. Jamais : notes, fatigue, prénom, mesures, combat.
- Envoi (`ui/planning-github.js`) : 3 s après un changement, à l'ouverture, au retour du réseau et en quittant l'app, seulement si le planning a changé.
- L'ancien widget Scriptable reste disponible, replié.
- Tests : `tests/planning-github.test.mjs` ; parcours e2e avec un GitHub simulé.

## Version 5.24 (28 déc.) : défi de la semaine
- Carte « Défi de la semaine » sur l'accueil (`ui/defi.js`) : un conseil de champion ou de coach, transformé en petit exercice à cocher (1 à 3 fois dans la semaine). Cachée le jour du combat et pendant la récupération.
- 24 défis dans `data/defis.json`. `conseil` résume la source (média identifié et daté), `defi` est l'exercice proposé par l'app.
- `domain/defis.js` (pur) : le défi change le lundi, seulement si le précédent a été coché au moins une fois. Après les 24, ils reviennent. Enregistré dans `profil.defis`.

## Version 5.23 (17 déc.) : personnage comme la vidéo, mouvement plus fluide
- Mouvements filmés lus **en courbe** (Catmull-Rom sur quatre images, `echantillon` / `cr` dans `domain/mouvements.js`)
  au lieu de lignes droites entre deux images : plus d'à-coups, même au ralenti (pic d'accélération des mains
  95e centile : 62 → 43 m/s² mesuré à 120 images/s).
- Personnage : peau gris clair (`scripts/short-rouge.py` éclaircit le gris, à lancer sur le corps d'origine),
  **bandes de boxe** rouges au lieu des gants (`fabriquerBande`), **short de boxe ample** en satin rouge avec ceinture
  (`ShortBoxe`, recalé sur les os à chaque image ; bleu pour l'adversaire, qui garde ses gants et son casque).
- Overhand plus plongé (buste 46°).
- Fluidité sur téléphone : si l'image tombe sous ~45 i/s, elle est dessinée moins fine (`surveillerFluidite`).

## Version 5.22 (17 déc.) : « exactement comme la vidéo » (overhand, mode clip plein écran)
- **Overhand** : nouveau coup (jeton `overhand`), fiche « L'overhand » et combinaison « Jab + overhand » dans la bibliothèque
  (`src/data/techniques.json`), annoncé par le coach vocal. Mouvement filmé fabriqué depuis le direct Mixamo par
  `node scripts/overhand.mjs` (coude qui monte, poing qui passe par-dessus, buste qui plonge, geste 1,3 fois plus lent) ;
  poses calculées en secours (`overhandArme`, `overhand` dans `domain/animation.js`).
- **Mode clip** : « ▶ Voir comme une vidéo » sous l'animation d'une fiche ouvre l'enchaînement en plein écran vertical.
  Un plan par passage (`PLANS`, `plansDuClip`, `planA`, `distancePlan` dans `domain/mise-en-scene.js`) :
  sac de frappe → ring (cordes, plancher clair, adversaire au short et gants bleus avec casque, qui encaisse et recule)
  → balle-cible rouge qui s'envole et retombe (`cibleEnAttente`) → sac vu de dos ; coupe au noir entre deux plans.
  Titre « JAB + OVERHAND = 💀 », nom du coup en grand. Sans coup dans la fiche : trois angles sans décor.
- `ui/humain.js` : option `teinte` (short recoloré pour l'adversaire), `tournerOs`, `hautTete`.

## Version 5.21 (17 déc.) : animations mises en scène comme la vidéo de démonstration
Demande de l'utilisateur : reprendre le rendu d'une vidéo de démonstration (mannequin 3D gris, short et gants rouges,
sac de frappe rouge sur fond noir, ralenti à l'impact, nom du coup en grand).
- `src/domain/mise-en-scene.js` (pur, `tests/mise-en-scene.test.mjs`) : `avecSac` (sac seulement si la fiche a un coup),
  `vitesseRalenti` / `avancer` (le temps descend à 0,28 autour de chaque arrivée de coup, puis repart), `Sac` (pendule
  amorti dans deux directions), `clesAppui` / `appui` (petit pas de ±12 cm au plus pour qu'un coup court touche le sac).
- `ui/animation-3d.js` : studio noir (projecteur blanc, flaque de lumière au sol, contre-jours froids), sac rouge verni
  suspendu à une chaîne, placé à la portée médiane des coups de la fiche (mesurée sur le poing qui va le plus loin),
  balancé dans la direction du coup et qui frémit ; petit zoom pendant le ralenti ; caché en vue de face.
  Gants rouges (manchette dorée = gant avant). Par-dessus l'image : titre de l'enchaînement (dernier coup en rouge)
  et nom du coup en cours, en grand, qui apparaît d'un coup.
- Short repeint en rouge dans `src/assets/boxeur.glb` : `python3 -I scripts/short-rouge.py <entrée.glb> <sortie.glb>`.

## Version 5.20 (16 déc.) : médaillons de progression sur le profil

Idée de l'utilisateur : gagner des médaillons en progressant, visibles sur le profil. Style choisi parmi 8 propositions : **écusson ailé**, en 5 raretés de couleur.

- `src/domain/medailles.js` (pur, `tests/medailles.test.mjs`) : 7 familles × 5 raretés (commun, rare, épique, légendaire, mythique) = 35 médaillons, calculés depuis les données déjà enregistrées, avec la date de gain. Un médaillon ne se perd pas (la régularité compte la meilleure série).
  - Séances terminées 1/5/15/40/100 · heures d'entraînement 1/5/15/30/60 · semaines d'affilée 2/4/8/12/26 · cours de club notés 1/5/15/40/80 · techniques « Maîtrisé » 1/3/6/12/20 · exercices des pros 1/5/15/30/60 · programme (rang = semaine + 8 par cycle) 2/4/8/12/16.
- `src/ui/medailles.js` : écusson SVG (ailes dès épique, couronne et rayons dès légendaire, étincelles en mythique, gemme dès rare), bloc « Tes médaillons » en haut du profil (une rangée de 7, détail de la famille touchée, prochain objectif).
- Annonce : un message quand un nouveau médaillon est gagné (hors séance et chrono). `profil.medailles_vues` ; à la première ouverture après la mise à jour, l'historique est marqué vu sans annonce.
- **Octogone des capacités** (même version, demande du 16 déc., pack « Boxeur complet » choisi parmi 4) : `src/domain/capacites.js` (pur, `tests/capacites.test.mjs`) note sur 100 Attaque, Défense, Enchaînements, Jeu de jambes, Cardio, Force, Ring, Régularité, à partir de la maîtrise des fiches (à la date, via l'historique), des minutes par type de bloc, des tests chiffrés (pompes 40 = 100, gainage 180 s, corde 0 faute, burpees 50) et des travaux du carnet. `ficheBoxeur` : notes d'aujourd'hui et d'il y a 30 jours, note globale, point faible + conseil. `src/ui/capacites.js` : radar SVG en haut du profil, au-dessus des médaillons.

## Version 5.19 (15 déc.) : trois petites idées tirées des apps concurrentes
- **« Ensuite : … »** : pendant un exercice de la séance, une ligne au-dessus des boutons dit ce qui vient après (nom et format de l'exercice suivant, ou « fin de la séance ») ; la même ligne s'affiche sous le chrono de l'exercice (`texteEnsuite`, `ui/views/seance.js` ; option `ensuite` de `ChronoUI`).
- **Combo encadré** : le combo annoncé par le coach vocal s'affiche dans un cadre or sous le chrono. Le cadre reste invisible tant qu'il n'y a rien à lire, pour que rien ne bouge.
- **Difficulté en petits gants** (`domain/difficulte.js`) : moyenne des difficultés visées des exercices, pondérée par leur durée (sans le retour au calme), puis 1 à 5 gants (moins de 3,5 → 1, 4,5 → 2, 5,5 → 3, 6,5 → 4, au-delà → 5) et un mot (très douce à dure). Affichée sur la séance du jour (version allégée comprise), dans Programme et avant de commencer.
- Tests : `tests/difficulte.test.mjs` ; parcours e2e : gants dans Programme et avant la séance, « Ensuite » sur l'exercice et sous le chrono, cadre du combo.

### Mouvements filmés (Mixamo)

Depuis le 15 déc., le boxeur 3D rejoue de vrais mouvements de boxeurs (capture de mouvement de la bibliothèque Mixamo d'Adobe, utilisable gratuitement dans une app) au lieu des poses calculées.
- `src/domain/mouvements.js` : quel clip pour chaque jeton (`MOUVEMENTS_FILMES`), décodage, enchaînement avec fondus de 0,14 s, pas et pivots qui déplacent vraiment le boxeur puis retour doux au centre pour boucler.
- `src/assets/mouvements.json` (≈ 200 Ko, copié dans `dist/` et gardé hors ligne par le service worker) : rotations des os par image, 30 i/s.
- Refaire le fichier : `node scripts/mouvements-mixamo.mjs <dossier des .fbx>` (FBX exportés de Mixamo sans peau, 30 i/s ; copie des 57 FBX dans `/mnt/project-files/mixamo-fbx/`).
- Sans ce fichier (ou si un jeton n'a pas de clip), l'animation garde les poses calculées de `domain/animation.js`.

### Corps du boxeur (16 déc.)

`src/assets/boxeur.glb` vient désormais du kit « Universal Base Characters » de Quaternius (corps « Superhero Male », licence CC0), refait par `scripts/corps-quaternius.py` : os renommés comme Mixamo, yeux et sourcils retirés, texture repeinte (gris mat, short or, visage effacé, relief des muscles gardé dans la carte de normales), 0,9 Mo. Pour refaire les mouvements sur ce corps, il faut la version sans images (`--sans-images`) : `CORPS=<squelette.glb> node scripts/mouvements-mixamo.mjs <dossier des .fbx>`. Les prises gratuites Rokoko (shadow boxing, boxe, garde) ont été essayées puis écartées : gestes libres, mains basses, changements de garde.
