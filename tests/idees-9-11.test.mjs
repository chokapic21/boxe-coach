// 5.17 (15 déc.) : idées tirées de Shadow Boxing. Revoir les coups en pause, « J'ai X minutes », leçon avant un coup nouveau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reserveAppels, fichesDeAppel, ajouterAuxDerniers, FICHE_DU_JETON, Annonceur } from "../src/domain/annonces.js";
import { lireCombo } from "../src/domain/carnet.js";
import { programmePourProfil } from "../src/domain/programme.js";
import { enrichirPhysique, seanceExpress, tempsProposes, TEMPS_DISPONIBLES } from "../src/domain/physique.js";
import { premiereSemaine, leconsAFaire, marquerVue } from "../src/domain/lecons.js";
import { etatVide, reparer } from "../src/domain/etat.js";
import { JETONS_TECHNIQUE } from "../src/domain/animation.js";

const lire = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const brut = lire("../src/data/programme.json");
const tech = lire("../src/data/techniques.json");
const ids = new Set(tech.techniques.map((t) => t.id));
const prog = enrichirPhysique(programmePourProfil(brut, etatVide().profil));

// ---------- Idée 9 : revoir les derniers coups en pause ----------
test("pause : chaque appel du programme mène à une fiche qui existe et qui a une animation", () => {
  for (let s = 1; s <= 8; s++) for (const a of reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: s })) {
    const f = fichesDeAppel(a);
    assert.ok(f.length, `semaine ${s} : ${a.jetons}`);
    for (const id of f) { assert.ok(ids.has(id), id); assert.ok(JETONS_TECHNIQUE[id], `animation ${id}`); }
  }
});

test("pause : une combinaison renvoie à sa fiche, un combo du club à la fiche de chaque coup", () => {
  const r = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 3, combosClub: [["1", "2"], lireCombo("1-2 rouler crochet")].filter(Boolean) });
  const de = (j) => r.find((a) => a.jetons.join("-") === j);
  assert.deepEqual(fichesDeAppel(de("1-2-3")), ["combo-1-2-3"]);
  assert.deepEqual(fichesDeAppel(de("1-2")), ["combo-1-2"], "noté au club mais connu du programme : la fiche du combo reste");
  assert.equal(de("1-2").source, "club");
  assert.deepEqual(fichesDeAppel({ jetons: ["1", "2", "rotation", "3"] }), ["jab", "direct", "esquive-rotative", "crochet-avant"]);
  assert.deepEqual(fichesDeAppel({ jetons: ["1c", "2c"] }), ["coups-au-corps"], "pas de doublon");
  assert.deepEqual(fichesDeAppel({ jetons: ["~sors du coin"] }), [], "texte libre : pas de fiche");
  assert.equal(FICHE_DU_JETON["5"], "uppercut-avant");
});

test("pause : les 3 derniers appels, le plus récent d'abord, sans doublon", () => {
  let l = [];
  for (const j of [["1"], ["1", "2"], ["2"], ["1", "2"], ["3"]]) l = ajouterAuxDerniers(l, { jetons: j });
  assert.deepEqual(l.map((a) => a.jetons.join("-")), ["3", "1-2", "2"]);
});

test("pause : l'Annonceur rend l'appel avec sa fiche", () => {
  const reserve = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 2, focus: ["combo-1-2"] }).filter((a) => a.technique_id);
  const b = new Annonceur({ reserve, rng: () => 0 });
  b.tick({ phase: "round", round: 1, restant: 100 }, 0);
  const x = b.tick({ phase: "round", round: 1, restant: 100 }, 2);
  assert.ok(x && x.technique_id, "l'appel garde l'id de sa fiche");
});

// ---------- Idée 10 : « J'ai X minutes » ----------
test("J'ai X minutes : la séance tient dans le temps choisi, commence par s'échauffer et finit au calme", () => {
  for (let n = 1; n <= 8; n++) for (const se of prog.semaines[n - 1].seances) {
    const choix = tempsProposes(se);
    if (se.code === "C") { assert.deepEqual(choix, []); continue; }
    assert.ok(choix.length >= 2, `S${n}${se.code} : au moins deux choix`);
    for (const m of choix) {
      assert.ok(TEMPS_DISPONIBLES.includes(m) && m <= se.duree_estimee_min - 5);
      const x = seanceExpress(se, m);
      const somme = x.blocs.reduce((s, b) => s + (b.duree_min ?? 0), 0);
      assert.ok(somme <= m + 0.01, `S${n}${se.code} ${m} min : ${somme}`);
      assert.ok(somme >= m - 7, `S${n}${se.code} ${m} min : bien rempli (${somme})`);
      assert.equal(x.blocs[0].type, "echauffement");
      assert.equal(x.blocs.at(-1).type, "retour_calme");
      assert.ok(x.blocs.some((b) => !["echauffement", "retour_calme"].includes(b.type)), "il reste un vrai exercice");
      assert.ok(!x.blocs.some((b) => b.type === "test"), "pas de test physique");
      assert.equal(x.id, se.id); assert.equal(x.minutes, m);
      assert.ok(x.titre.endsWith(`(${m} min)`));
    }
  }
});

test("J'ai 10 minutes en séance A : au moins un round de shadow", () => {
  for (let n = 1; n <= 8; n++) {
    const a = prog.semaines[n - 1].seances.find((s) => s.code === "A");
    const x = seanceExpress(a, 10);
    assert.ok(x.blocs.some((b) => b.exercice_id === "shadow"), `semaine ${n}`);
    assert.equal(x.blocs[0].duree_min, 3, "échauffement court");
  }
});

test("J'ai 30 minutes : plus de travail qu'à 20, l'échauffement complet revient quand il y a la place", () => {
  const a = prog.semaines[1].seances.find((s) => s.code === "A");
  const [x20, x30] = [seanceExpress(a, 20), seanceExpress(a, 30)];
  assert.ok(x30.duree_estimee_min > x20.duree_estimee_min);
  const b = prog.semaines[0].seances.find((s) => s.code === "B");
  const x45 = seanceExpress(b, 45);
  assert.equal(x45.blocs.filter((y) => y.type === "echauffement").length, 2, "les deux parties de l'échauffement");
});

test("express de 15 minutes inchangé (titre « express »)", () => {
  const a = prog.semaines[0].seances.find((s) => s.code === "A");
  assert.ok(seanceExpress(a).titre.endsWith("(express)"));
});

// ---------- Idée 11 : leçon avant un coup nouveau ----------
test("leçon : seulement la semaine où la technique arrive dans le programme", () => {
  assert.equal(premiereSemaine(brut.semaines, "crochet-avant"), 3);
  assert.equal(premiereSemaine(brut.semaines, "jab"), 1);
  assert.equal(premiereSemaine(brut.semaines, "mobilite-du-boxeur"), null);
  const bloc3 = ["crochet-avant", "blocage-couvert", "parade"];
  assert.deepEqual(leconsAFaire({ semaines: brut.semaines, semaine: 3, ids: bloc3 }), bloc3);
  // Semaine 4 (révision) : jab, direct, crochet déjà vus, seul le retrait est nouveau.
  assert.deepEqual(leconsAFaire({ semaines: brut.semaines, semaine: 4, ids: ["garde-de-base", "jab", "direct", "crochet-avant", "retrait"] }), ["retrait"]);
  assert.deepEqual(leconsAFaire({ semaines: brut.semaines, semaine: 1, ids: ["mobilite-du-boxeur"] }), []);
});

test("leçon : vue, passée ou déjà évaluée dans la fiche, elle ne revient pas", () => {
  const ids = ["crochet-avant", "blocage-couvert", "parade"];
  assert.deepEqual(leconsAFaire({ semaines: brut.semaines, semaine: 3, ids, vues: ["crochet-avant"] }), ["blocage-couvert", "parade"]);
  assert.deepEqual(leconsAFaire({ semaines: brut.semaines, semaine: 3, ids, maitrise: { "m-parade": { niveau: 2 }, "m-blocage-couvert": { niveau: 1, supprime: true } } }), ["crochet-avant", "blocage-couvert"]);
  assert.deepEqual(marquerVue(marquerVue([], "jab"), "jab"), ["jab"]);
});

test("leçon : chaque technique qui peut en avoir une a une fiche et une animation", () => {
  for (const s of brut.semaines) for (const id of [...s.techniques_ids, ...s.combinaisons_ids]) {
    assert.ok(ids.has(id), id);
    assert.ok(JETONS_TECHNIQUE[id], `animation ${id}`);
  }
});

test("profil : lecons_vues réparé (ancien état sans le champ, valeur abîmée)", () => {
  assert.deepEqual(reparer({ profil: {} }).profil.lecons_vues, []);
  assert.deepEqual(reparer({ profil: { lecons_vues: ["jab", 3, null] } }).profil.lecons_vues, ["jab"]);
  assert.deepEqual(reparer({ profil: { lecons_vues: "jab" } }).profil.lecons_vues, []);
});
