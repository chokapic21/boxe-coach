import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATEGORIES, categorieDe, filtrer, compterParCategorie, idsDeLaSemaine, normaliser } from "../src/domain/bibliotheque.js";
import { rendreTechnique } from "../src/domain/garde.js";

const data = JSON.parse(readFileSync(new URL("../src/data/techniques.json", import.meta.url)));
const prog = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url)));
const fiches = data.techniques.map((t) => rendreTechnique(t, "fausse-garde", data.gardes));
const ids = (l) => l.map((t) => t.id);

test("les 8 catégories demandées, dans l'ordre", () => {
  assert.deepEqual(CATEGORIES.map((c) => c.nom), ["Coups de poing", "Combinaisons", "Défense et esquives", "Déplacements", "Shadow boxing", "Travail au sac", "Préparation physique", "Tactique et stratégie"]);
});

test("les 27 fiches sont toutes rangées, aucune perdue", () => {
  const n = compterParCategorie(fiches);
  assert.deepEqual(n, { coups: 8, combinaisons: 10, defense: 5, deplacements: 4, shadow: 0, sac: 0, physique: 0, tactique: 0 });
  assert.equal(Object.values(n).reduce((a, b) => a + b), 27);
  assert.equal(categorieDe(fiches.find((t) => t.id === "garde-de-base")), "deplacements");
});

test("une future fiche peut choisir sa catégorie, une catégorie inconnue ne fait pas disparaître la fiche", () => {
  assert.equal(categorieDe({ categorie: "coups", categorie_biblio: "shadow" }), "shadow");
  assert.equal(categorieDe({ categorie: "inconnue" }), "coups");
});

test("sans filtre : tout, dans l'ordre d'origine", () => {
  assert.deepEqual(ids(filtrer(fiches)), ids(fiches));
});

test("recherche sans accents ni majuscules", () => {
  assert.equal(normaliser("Esquive Latérale"), "esquive laterale");
  assert.ok(ids(filtrer(fiches, { q: "ESQUIVE laterale" })).includes("esquive-laterale"));
});

test("recherche : le nom passe avant le reste", () => {
  const r = ids(filtrer(fiches, { q: "crochet" }));
  assert.ok(r.length >= 2);
  assert.ok(r.slice(0, 2).every((id) => id.startsWith("crochet-")), r.join());
});

test("recherche par mots anglais courants", () => {
  assert.ok(ids(filtrer(fiches, { q: "hook" })).includes("crochet-avant"));
  assert.ok(ids(filtrer(fiches, { q: "slip" })).includes("esquive-laterale"));
  assert.ok(ids(filtrer(fiches, { q: "roll" })).includes("esquive-rotative"));
  assert.ok(ids(filtrer(fiches, { q: "cross" })).includes("direct"));
});

test("recherche d'une combinaison par ses numéros", () => {
  const r = ids(filtrer(fiches, { q: "1-2" }));
  assert.equal(r[0].startsWith("combo-1-2"), true, r.join());
  assert.ok(ids(filtrer(fiches, { q: "1-2-3-2" })).includes("combo-1-2-3-2"));
});

test("plusieurs mots : tous doivent correspondre", () => {
  const r = filtrer(fiches, { q: "uppercut arriere" });
  assert.ok(ids(r).includes("uppercut-arriere"));
  assert.ok(!ids(r).includes("jab"));
});

test("filtres catégorie et niveau, combinés", () => {
  const d = filtrer(fiches, { categorie: "defense" });
  assert.equal(d.length, 5);
  assert.deepEqual(ids(filtrer(fiches, { categorie: "defense", niveau: 2 })), ["esquive-laterale", "esquive-rotative"]);
  assert.equal(filtrer(fiches, { categorie: "shadow" }).length, 0);
});

test("fiches de la semaine du programme", () => {
  assert.deepEqual(idsDeLaSemaine(prog.semaines, 1), ["garde-de-base", "pas-avant-arriere", "jab", "combo-1-1"]);
  assert.deepEqual(ids(filtrer(fiches, { ids: idsDeLaSemaine(prog.semaines, 1) })), ["garde-de-base", "pas-avant-arriere", "jab", "combo-1-1"]);
  assert.deepEqual(idsDeLaSemaine(prog.semaines, 99), []);
});
