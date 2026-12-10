import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { niveauConseille, niveauPour, annoncesPour, pratiquesDe } from "../src/domain/pros.js";
import { nouvellePratique, fusionner, etatVide, reparer } from "../src/domain/etat.js";
import { Store, stockageLocal } from "../src/store/store.js";
import { enMots } from "../src/domain/annonces.js";

const lire = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const pros = lire("../src/data/pros.json");
const tech = lire("../src/data/techniques.json");
const FG = tech.gardes["fausse-garde"].variables, OR = tech.gardes.orthodoxe.variables;
const ex = (id) => pros.exercices.find((e) => e.id === id);
const MON_MATERIEL = ["bandes", "gants", "corde", "telephone"];

let n = 0;
const p = (exercice_id, niveau, note) => { n++; return { id: `p${n}`, exercice_id, niveau, note, date: `2026-12-${String(n).padStart(2, "0")}`, cree: n }; };
const parId = (...ps) => Object.fromEntries(ps.map((x) => [x.id, x]));

test("18 éléments du document : 11 exercices et 2 règles gardés, 5 retirés", () => {
  assert.equal(pros.exercices.length + pros.regles.length + pros.retires.length, 18);
  const numeros = [...pros.exercices, ...pros.regles, ...pros.retires].map((x) => x.numero).sort((a, b) => a - b);
  assert.deepEqual(numeros, Array.from({ length: 18 }, (_, i) => i + 1));
  assert.equal(pros.exercices.length, 11);
});

test("seuls les exercices à source solide sont gardés, tous sourcés", () => {
  for (const e of [...pros.exercices, ...pros.regles]) {
    assert.equal(e.fiabilite, "solide", e.id);
    for (const b of e.boxeurs) {
      assert.ok(pros.boxeurs[b], `${e.id} : boxeur ${b}`);
      assert.ok(pros.boxeurs[b].sources.every((s) => s.url.startsWith("https://")), b);
    }
  }
});

test("10 exercices sur 11 ont 3 niveaux (la règle Derrick James en a 1)", () => {
  assert.deepEqual(pros.exercices.filter((e) => e.niveaux.length !== 3).map((e) => `${e.numero}:${e.niveaux.length}`), ["7:1"]);
});

test("aucun niveau ne garde de marqueur de garde après adaptation", () => {
  for (const e of pros.exercices) for (let k = 1; k <= e.niveaux.length; k++) {
    for (const v of [FG, OR]) {
      const r = niveauPour(e, k, { materiel: [], variables: v });
      assert.ok(!/\{(av|ar)_[mf]\}/.test(JSON.stringify(r)), `${e.id} niveau ${k}`);
    }
  }
});

test("fausse garde : le jab part de la main droite, le direct de la gauche", () => {
  assert.match(niveauPour(ex("retour-main-inoue"), 2, { variables: FG }).consigne, /main droite puis main gauche/);
  assert.match(niveauPour(ex("retour-main-inoue"), 2, { variables: OR }).consigne, /main gauche puis main droite/);
  assert.match(niveauPour(ex("angle-gaucher"), 2, { variables: FG }).consigne, /pied droit vers la droite/);
});

test("sans sac : le niveau au sac devient du shadow, gants et bandes ne manquent pas", () => {
  const r = niveauPour(ex("jab-trois-vitesses"), 2, { materiel: MON_MATERIEL, variables: FG });
  assert.equal(r.adaptations.length, 1);
  assert.match(r.adaptations[0], /^Sans sac : en shadow/);
  assert.deepEqual(r.manque, []);
  const rien = niveauPour(ex("jab-trois-vitesses"), 2, { materiel: [], variables: FG });
  assert.deepEqual(rien.manque, []);
});

test("matériel sans alternative : signalé comme manquant", () => {
  assert.deepEqual(niveauPour(ex("prepa-garcia"), 2, { materiel: MON_MATERIEL, variables: FG }).manque, ["elastique"]);
  assert.deepEqual(niveauPour(ex("prepa-garcia"), 2, { materiel: [...MON_MATERIEL, "elastique"], variables: FG }).manque, []);
  assert.deepEqual(niveauPour(ex("circuit-usyk"), 3, { materiel: [], variables: FG }).manque, ["medecine-ball"]);
});

test("progression : départ au niveau 1", () => {
  assert.deepEqual(niveauConseille({}, ex("appuis-danses")).niveau, 1);
});

test("progression : deux séances de suite à 6/10 ou moins → niveau suivant", () => {
  const r = niveauConseille(parId(p("appuis-danses", 1, 6), p("appuis-danses", 1, 5)), ex("appuis-danses"));
  assert.deepEqual([r.niveau, r.sens], [2, "monter"]);
});

test("progression : une seule séance facile ne suffit pas", () => {
  const r = niveauConseille(parId(p("appuis-danses", 1, 7), p("appuis-danses", 1, 5)), ex("appuis-danses"));
  assert.deepEqual([r.niveau, r.sens], [1, "garder"]);
});

test("progression : les deux séances faciles doivent être au même niveau", () => {
  const r = niveauConseille(parId(p("appuis-danses", 1, 4), p("appuis-danses", 2, 5)), ex("appuis-danses"));
  assert.deepEqual([r.niveau, r.sens], [2, "garder"]);
});

test("progression : 9 ou 10/10 → niveau précédent, jamais sous 1", () => {
  assert.equal(niveauConseille(parId(p("appuis-danses", 3, 9)), ex("appuis-danses")).niveau, 2);
  assert.equal(niveauConseille(parId(p("appuis-danses", 2, 10)), ex("appuis-danses")).niveau, 1);
  assert.equal(niveauConseille(parId(p("appuis-danses", 1, 10)), ex("appuis-danses")).niveau, 1);
});

test("progression : jamais au-dessus du dernier niveau", () => {
  const r = niveauConseille(parId(p("appuis-danses", 3, 4), p("appuis-danses", 3, 4)), ex("appuis-danses"));
  assert.equal(r.niveau, 3);
  const un = niveauConseille(parId(p("regle-derrick-james", 1, 3), p("regle-derrick-james", 1, 3)), ex("regle-derrick-james"));
  assert.equal(un.niveau, 1);
});

test("progression : chaque exercice a son propre historique, les suppressions sont ignorées", () => {
  const ps = parId(p("appuis-danses", 1, 5), p("coordination-loma", 1, 9), { ...p("appuis-danses", 1, 9), supprime: true }, p("appuis-danses", 1, 5));
  assert.equal(pratiquesDe(ps, "appuis-danses").length, 2);
  assert.equal(niveauConseille(ps, ex("appuis-danses")).niveau, 2);
});

test("annonces par niveau : le coach vocal peut annoncer des numéros propres à un exercice", () => {
  const e = { id: "x", niveaux: [{}, {}, {}], annonces: [
    { rythme: "lent", appels: [["1"], ["2"], ["1", "2"]] },
    { rythme: "moyen", appels: [["1", "2", "esquive"], ["3", "4", "esquive"]] },
    { rythme: "rapide", appels: [["1", "2"], ["1", "2", "3"]] }] };
  const a1 = annoncesPour(e, 1), a2 = annoncesPour(e, 2), a3 = annoncesPour(e, 3);
  assert.equal(a1.rythme, "lent");
  assert.ok(a1.reserve.every((a) => a.jetons.every((j) => ["1", "2"].includes(j))), "niveau 1 : jab et direct seulement");
  assert.ok(a2.reserve.every((a) => a.jetons.at(-1) === "esquive"), "niveau 2 : esquive à la fin");
  assert.ok(a2.reserve.some((a) => a.jetons.includes("3")) && a2.reserve.some((a) => a.jetons.includes("4")));
  assert.equal(a3.rythme, "rapide");
  assert.ok(a3.reserve.every((a) => a.jetons.length >= 2 && a.jetons.length <= 3));
  assert.equal(enMots(a2.reserve[0].jetons, { mode: "numeros" }), "un, deux, esquive");
  assert.equal(annoncesPour(ex("jab-trois-vitesses"), 1), null);
});

test("les pratiques sont sauvegardées, fusionnées et réparées comme le reste", async () => {
  const a = etatVide(), b = etatVide();
  a.pratiques = { x: { id: "x", maj: 1, note: 5 } };
  b.pratiques = { x: { id: "x", maj: 2, note: 7 } };
  assert.equal(fusionner(a, b).pratiques.x.note, 7);
  assert.deepEqual(reparer({}).pratiques, {});
  const m = new Map(), ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const ecrits = [];
  const s = new Store({ local: stockageLocal(ls) });
  await s.brancherDistant({ lireTout: async () => ({}), ecrireProfil: async () => {}, ecrire: async (col, l) => ecrits.push(col) });
  const pr = s.enregistrerPratique(nouvellePratique({ exercice_id: "appuis-danses", niveau: 1, note: 5, date: "2026-12-10" }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ecrits.at(-1), "pratiques");
  assert.equal(new Store({ local: stockageLocal(ls) }).pratiques[pr.id].note, 5);
});
