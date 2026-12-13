// Cardio et mobilité propres à la boxe (5.10, demande du 13 déc.) : la séance C n'était qu'un footing
// et des étirements doux. Elle devient « Course et mobilité » : gammes de course, footing de base,
// puis accélérations, course par rounds et sprints courts, et une routine de mobilité de boxeur.
// Sources : Boxing Science (Dr Alan Ruddock, Danny Wilson, préparateurs de boxeurs professionnels) et
// Joel Jamieson dans Boxing News. Les volumes sont ADAPTÉS à un débutant (moins de répétitions, effort
// 8/10 au lieu de « à fond ») : c'est indiqué dans chaque consigne et dans les fiches.
// Couche appliquée après l'adaptation au matériel : le programme brut et sa parité avec le Python ne changent pas.
import { pyRound } from "./programme.js";
import { ajusterBloc, estAjustable } from "./progression.js";

export const EXERCICES_PHYSIQUE = [
  { id: "gammes-course", nom: "Gammes de course",
    consigne: "Sur 10 à 15 m, aller-retour en marchant : montées de genoux, talons-fesses, pas chassés de chaque côté, puis A-skip (sautiller en montant un genou à la fois). Pas de place dehors : sur place, 20 s chacun." },
  { id: "footing-boxeur", nom: "Footing de base",
    consigne: "Allure où tu peux parler en phrases complètes (4 à 5/10). C'est la base d'endurance du boxeur : elle aide à récupérer entre les rounds." },
  { id: "accelerations", nom: "Accélérations progressives",
    consigne: "Après le footing : 10 s en accélérant jusqu'à 7-8/10, puis marche jusqu'au départ. Relâché, buste un peu penché vers l'avant, bras actifs comme en garde basse." },
  { id: "course-rounds", nom: "Course par rounds",
    consigne: "Des « rounds » de course à 7/10 (tu ne peux plus dire que quelques mots), séparés de 1 min 30 de marche : comme un combat, effort puis récupération. Ne pars pas trop vite au premier." },
  { id: "sprints-boxeur", nom: "Sprints courts",
    consigne: "Après 10 min de footing et 3 accélérations : sprints de 20 s à 8/10 (vite, mais en gardant une belle foulée), 2 min de marche entre chaque. Version débutant de la séance de sprints de Boxing Science (30 s à fond). En côte, c'est encore mieux pour les genoux." },
  { id: "mobilite-boxeur", nom: "Mobilité du boxeur",
    consigne: "1. Moulins de bras : 10 vers l'avant, 10 vers l'arrière. 2. Glissés au mur : dos et bras contre le mur, monter et descendre les bras 8 fois. 3. Livre ouvert : couché sur le côté, genoux pliés, ouvrir le bras du dessus vers l'arrière en suivant la main des yeux, 8 fois par côté. 4. Fente de Spider-Man avec rotation : grande fente, main au sol, l'autre bras monte vers le plafond, 5 par côté. 5. Étirement des fessiers : couché sur le dos, cheville sur le genou opposé, 30 s par côté." },
  { id: "mobilite-echauffement", nom: "Mobilité d'échauffement du boxeur",
    consigne: "Rotations des articulations (cou doucement, poignets, hanches, chevilles), puis moulins de bras 10 + 10 et fente de Spider-Man avec rotation, 5 par côté. Le haut du dos doit tourner : c'est lui qui transmet la force des pieds au poing." },
];

/** Séance C de chaque semaine (1 à 8) : ce qui remplace « footing + étirements ». */
const PLAN_C = {
  1: [["footing-boxeur", "cardio", "15 min", 15, 4]],
  2: [["footing-boxeur", "cardio", "20 min", 20, 4]],
  3: [["footing-boxeur", "cardio", "20 min", 20, 4], ["accelerations", "cardio", "4 × 10 s, repos 50 s", 4, 6]],
  // Semaine 4 = semaine allégée du programme : la course s'allège aussi.
  4: [["footing-boxeur", "cardio", "15 min", 15, 4], ["accelerations", "cardio", "3 × 10 s, repos 50 s", 3, 6]],
  5: [["footing-boxeur", "cardio", "10 min", 10, 4], ["course-rounds", "cardio", "3 × 3 min, repos 1 min 30 s", 13, 7]],
  6: [["footing-boxeur", "cardio", "10 min", 10, 4], ["course-rounds", "cardio", "4 × 3 min, repos 1 min 30 s", 18, 7]],
  7: [["footing-boxeur", "cardio", "10 min", 10, 4], ["sprints-boxeur", "cardio", "4 × 20 s, repos 2 min", 9, 8]],
  // Semaine 8 = semaine des tests : on garde les sprints de la semaine 7, sans en ajouter.
  8: [["footing-boxeur", "cardio", "10 min", 10, 4], ["sprints-boxeur", "cardio", "4 × 20 s, repos 2 min", 9, 8]],
};

const FICHES = { "gammes-course": ["course-du-boxeur"], "footing-boxeur": ["course-du-boxeur"], accelerations: ["sprints-du-boxeur"], "course-rounds": ["course-du-boxeur"], "sprints-boxeur": ["sprints-du-boxeur"], "mobilite-boxeur": ["mobilite-du-boxeur"], "mobilite-echauffement": ["mobilite-du-boxeur"] };
const bloc = ([exercice_id, type, format, duree_min, difficulte_cible]) => ({ type, exercice_id, format, duree_min, difficulte_cible, technique_ids: FICHES[exercice_id] });

/** Séance C d'une semaine, version boxeur. */
export function seanceCBoxeur(se, numero) {
  const plan = PLAN_C[numero];
  if (!plan || se.code !== "C") return se;
  const blocs = [bloc(["gammes-course", "echauffement", "5 min", 5, 3]), ...plan.map(bloc), bloc(["mobilite-boxeur", "retour_calme", "10 min", 10, 2])];
  return { ...se, titre: "Course et mobilité (facultatif)", blocs, duree_estimee_min: pyRound(blocs.reduce((s, b) => s + b.duree_min, 0)) };
}

/** L'échauffement de mobilité des autres séances devient celui du boxeur (épaules, haut du dos, hanches). */
const echauffementBoxeur = (b) => (b.exercice_id === "mobilite-articulaire" && b.type === "echauffement" ? { ...b, exercice_id: "mobilite-echauffement", technique_ids: FICHES["mobilite-echauffement"] } : b);

/** Programme (adapté au profil) avec le cardio et la mobilité du boxeur. */
export function enrichirPhysique(prog) {
  const exercicesParId = { ...prog.exercicesParId, ...Object.fromEntries(EXERCICES_PHYSIQUE.map((e) => [e.id, e])) };
  return {
    ...prog,
    exercicesParId,
    semaines: prog.semaines.map((s) => ({ ...s, seances: s.seances.map((se) => {
      const c = seanceCBoxeur(se, s.numero);
      return c === se ? { ...se, blocs: se.blocs.map(echauffementBoxeur) } : c;
    }) })),
  };
}

/** Jour de grande fatigue : seulement la mobilité du boxeur (la séance C a maintenant des rounds de course et des sprints). */
export function seanceMobiliteSeule(numero) {
  const blocs = [bloc(["mobilite-boxeur", "retour_calme", "10 min", 10, 2])];
  return { id: `s${numero}-mobilite`, code: "C", titre: "Mobilité seulement (jour de fatigue)", obligatoire: false, blocs, duree_estimee_min: 10 };
}

/**
 * Séance express (idée 16) : quand on n'a que 15 minutes. L'échauffement le plus court, puis le cœur de la séance
 * (technique et shadow pour A, circuit et corde pour B), raccourci d'un ou plusieurs rounds s'il le faut,
 * et 3 minutes de retour au calme. Mieux vaut une petite séance que rien : elle compte comme faite dans la semaine.
 * La séance C (facultative) n'a pas de version express.
 */
export const EXPRESS_MIN = 15;
const PRIORITE_EXPRESS = { A: ["technique", "combinaisons", "shadow", "physique"], B: ["circuit", "cardio", "shadow", "physique"] };
export function seanceExpress(se, minutes = EXPRESS_MIN) {
  const ordre = PRIORITE_EXPRESS[se.code];
  if (!ordre) return null;
  const echauffement = [...se.blocs.filter((b) => b.type === "echauffement")].sort((a, b) => (a.duree_min ?? 0) - (b.duree_min ?? 0))[0];
  const calme = se.blocs.find((b) => b.type === "retour_calme");
  let total = (echauffement?.duree_min ?? 0) + (calme ? 3 : 0);
  const garde = new Map(); // bloc d'origine → version express
  for (const type of ordre) for (const b of se.blocs) {
    if (b.type !== type || garde.has(b)) continue;
    // Trop long : on enlève des rounds (ou des tours) jusqu'à ce que ça tienne, jamais en dessous d'un.
    let r = b;
    for (let k = 1; total + (r.duree_min ?? 0) > minutes && estAjustable(b); k++) {
      const plus = ajusterBloc(b, -k);
      if (plus === r || plus.duree_min === r.duree_min) break;
      r = plus;
    }
    if (total + (r.duree_min ?? 0) > minutes) continue;
    const { ajuste, format_programme, ...propre } = r;
    garde.set(b, r === b ? b : { ...propre, express: true });
    total += r.duree_min ?? 0;
  }
  const corps = se.blocs.filter((b) => garde.has(b)).map((b) => garde.get(b));
  const blocs = [echauffement, ...corps, calme && { ...calme, format: "3 min", duree_min: 3 }].filter(Boolean);
  return { ...se, id: se.id, blocs, express: true, titre: `${se.titre} (express)`, duree_estimee_min: pyRound(blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0)) };
}
