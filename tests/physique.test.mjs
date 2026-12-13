// Cardio et mobilité du boxeur (13 déc.) : séance C enrichie, échauffement de mobilité, fiches sourcées.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { programmePourProfil } from "../src/domain/programme.js";
import { enrichirPhysique, EXERCICES_PHYSIQUE } from "../src/domain/physique.js";
import { chronoPourBloc } from "../src/domain/chrono.js";
import { etatVide } from "../src/domain/etat.js";

const brut = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url)));
const fiches = JSON.parse(readFileSync(new URL("../src/data/fiches-physique.json", import.meta.url)));
const prog = enrichirPhysique(programmePourProfil(brut, etatVide().profil));
const C = (n) => prog.semaines[n - 1].seances.find((s) => s.code === "C");

test("séance C : gammes de course, cardio qui progresse, mobilité du boxeur", () => {
  for (let n = 1; n <= 8; n++) {
    const ids = C(n).blocs.map((b) => b.exercice_id);
    assert.equal(ids[0], "gammes-course"); assert.equal(ids.at(-1), "mobilite-boxeur");
    assert.equal(C(n).duree_estimee_min, C(n).blocs.reduce((s, b) => s + b.duree_min, 0));
  }
  assert.ok(C(3).blocs.some((b) => b.exercice_id === "accelerations"));
  assert.ok(C(5).blocs.some((b) => b.exercice_id === "course-rounds"));
  assert.ok(C(7).blocs.some((b) => b.exercice_id === "sprints-boxeur"));
  assert.ok(!C(1).blocs.some((b) => b.exercice_id === "sprints-boxeur"), "pas de sprint la 1re semaine");
});

test("chaque bloc de course se lance au chrono", () => {
  for (let n = 1; n <= 8; n++) for (const b of C(n).blocs) assert.ok(chronoPourBloc(b), `S${n} ${b.exercice_id} « ${b.format} »`);
  const r = chronoPourBloc(C(5).blocs.find((b) => b.exercice_id === "course-rounds"));
  assert.deepEqual([r.rounds, r.round_s, r.repos_s], [3, 180, 90]);
});

test("échauffement des séances A et B : mobilité du boxeur ; exercices et fiches reliés", () => {
  const b = prog.semaines[0].seances.find((s) => s.code === "B");
  assert.ok(b.blocs.some((x) => x.exercice_id === "mobilite-echauffement"));
  for (const e of EXERCICES_PHYSIQUE) assert.ok(prog.exercicesParId[e.id]?.consigne);
  const ids = new Set(fiches.fiches.map((f) => f.id));
  for (let n = 1; n <= 8; n++) for (const x of C(n).blocs) for (const t of x.technique_ids ?? []) assert.ok(ids.has(t), t);
});

test("fiches : sources solides et complètes", () => {
  for (const f of fiches.fiches) {
    assert.equal(f.categorie, "physique");
    assert.ok(f.sources.length >= 2 && f.sources.every((s) => fiches.sources[s]?.url.startsWith("https://")), f.id);
    assert.ok(f.execution.length >= 3 && f.points_cles.length >= 3 && f.erreurs_frequentes.length >= 2, f.id);
  }
});

test("le programme brut ne change pas (parité avec le Python préservée)", () => {
  const base = programmePourProfil(brut, etatVide().profil);
  assert.equal(base.semaines[0].seances.find((s) => s.code === "C").blocs[0].exercice_id, "footing");
});

test("séance express : 15 minutes au plus, échauffement, cœur de séance, retour au calme ; pas pour C", async () => {
  const { seanceExpress } = await import("../src/domain/physique.js");
  for (let n = 1; n <= 8; n++) for (const se of prog.semaines[n - 1].seances) {
    const x = seanceExpress(se);
    if (se.code === "C") { assert.equal(x, null); continue; }
    assert.ok(x.duree_estimee_min <= 15 && x.duree_estimee_min >= 10, `S${n}${se.code} : ${x.duree_estimee_min} min`);
    assert.equal(x.blocs[0].type, "echauffement"); assert.equal(x.blocs.at(-1).type, "retour_calme");
    assert.ok(x.blocs.length >= 3 && x.express && x.id === se.id);
    assert.ok(!x.blocs.some((b) => b.type === "test"));
  }
});

test("course cohérente avec le programme : semaine 4 allégée, semaine 8 (tests) sans surcharge", async () => {
  const { readFileSync } = await import("node:fs");
  const { programmePourProfil } = await import("../src/domain/programme.js");
  const { enrichirPhysique: enrichir } = await import("../src/domain/physique.js");
  const brut = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url)));
  const prog = enrichir(programmePourProfil(brut, { garde: "fausse-garde", jours_club: [], jours_disponibles: ["lundi", "mercredi", "vendredi"], materiel: [] }));
  const c = (n) => prog.semaines[n - 1].seances.find((s) => s.code === "C");
  assert.ok(c(4).duree_estimee_min < c(3).duree_estimee_min, "semaine allégée plus courte");
  assert.ok(c(8).duree_estimee_min <= c(7).duree_estimee_min, "semaine des tests pas plus lourde");
});
