import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planifier, adapterAuMateriel, programmePourProfil, pyRound } from "../src/domain/programme.js";
import { rendreTechnique } from "../src/domain/garde.js";

const lire = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const brut = lire("../src/data/programme.json");
const tech = lire("../src/data/techniques.json");
const parite = lire("./fixtures/parite.json");

test("pyRound reproduit l'arrondi de Python", () => {
  assert.deepEqual([0.5, 1.5, 2.5, 36.5, 37.4, 37.6, 46].map(pyRound), [0, 2, 2, 36, 37, 38, 46]);
});

for (const [i, cas] of parite.cas.entries()) {
  test(`parité Python : planning du profil ${i + 1} (club : ${cas.profil.jours_club.join(", ") || "aucun"})`, () => {
    const r = planifier(cas.profil.jours_club, cas.profil.jours_disponibles);
    assert.deepEqual(r.planning, cas.semaine_type.planning);
    assert.deepEqual(r.alertes, cas.semaine_type.alertes);
  });
  test(`parité Python : séances adaptées au matériel du profil ${i + 1} (${cas.profil.materiel.join(", ") || "rien"})`, () => {
    const prog = programmePourProfil(brut, cas.profil);
    prog.semaines.forEach((s, k) => assert.deepEqual(s.seances, cas.semaines[k].seances));
  });
}

test("jamais de séance un jour de club, B jamais la veille du club quand c'est possible", () => {
  const r = planifier(["mardi", "jeudi"]);
  assert.equal(r.codes.mardi, "club");
  assert.equal(r.codes.jeudi, "club");
  const jourB = Object.keys(r.codes).find((j) => r.codes[j] === "B");
  assert.ok(!["lundi", "mercredi"].includes(jourB), `B tombe ${jourB}`);
});

test("sans sac : les rounds de sac deviennent du shadow, avec une note", () => {
  const prog = programmePourProfil(brut, { jours_club: [], jours_disponibles: [], materiel: ["gants", "bandes", "corde"] });
  const blocs = prog.semaines.flatMap((s) => s.seances.flatMap((se) => se.blocs));
  assert.ok(!blocs.some((b) => b.exercice_id === "sac"));
  const remplaces = blocs.filter((b) => b.remplace === "sac");
  assert.ok(remplaces.length >= 8);
  assert.ok(remplaces.every((b) => b.exercice_id === "shadow" && b.consigne.startsWith("Remplace « Sac de frappe »")));
});

test("sans corde : corde simulée, et le test corde devient burpees", () => {
  const prog = programmePourProfil(brut, { jours_club: [], materiel: ["telephone"] });
  const s1b = prog.semaines[0].seances[1];
  assert.ok(!s1b.blocs.some((b) => b.exercice_id === "corde"));
  assert.deepEqual(s1b.blocs.find((b) => b.type === "test").test_ids, ["test-pompes", "test-gainage", "test-burpees"]);
});

test("sans téléphone : le test shadow filmé disparaît de la séance A", () => {
  const prog = programmePourProfil(brut, { jours_club: [], materiel: [] });
  assert.ok(!prog.semaines[0].seances[0].blocs.some((b) => b.type === "test"));
});

test("le programme brut n'est pas modifié par l'adaptation", () => {
  const avant = JSON.stringify(brut);
  programmePourProfil(brut, { jours_club: ["lundi"], materiel: [] });
  assert.equal(JSON.stringify(brut), avant);
});

test("garde : textes identiques à la version Python, pour les deux gardes", () => {
  for (const garde of ["orthodoxe", "fausse-garde"]) {
    for (const [id, attendu] of Object.entries(parite.rendus[garde])) {
      const t = tech.techniques.find((x) => x.id === id);
      assert.deepEqual(rendreTechnique(t, garde, tech.gardes), attendu);
    }
  }
});

test("garde : plus aucun marqueur {av_m}… après rendu, dans toute la bibliothèque", () => {
  for (const t of tech.techniques) {
    const txt = JSON.stringify(rendreTechnique(t, "fausse-garde", tech.gardes));
    assert.ok(!/\{(av|ar)_[mf]\}/.test(txt), t.id);
  }
});

test("fausse garde : le jab part de la main droite", () => {
  const jab = rendreTechnique(tech.techniques.find((t) => t.id === "jab"), "fausse-garde", tech.gardes);
  assert.match(JSON.stringify(jab), /droit/);
});
