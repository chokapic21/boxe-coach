import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compterParCategorie, filtrer, CATEGORIES } from "../src/domain/bibliotheque.js";
import { rendreTechnique } from "../src/domain/garde.js";
import { videosDe } from "../src/domain/videos.js";

const lire = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url)));
const tech = lire("techniques.json"), v5 = lire("fiches-v5.json"), videos = lire("videos.json");
const toutes = [...tech.techniques, ...v5.fiches];
const ids = new Set(toutes.map((t) => t.id));

test("fiches V5 : ids uniques, aucune ne remplace une fiche existante", () => {
  assert.equal(ids.size, toutes.length);
  assert.equal(tech.techniques.length, 25, "les 25 fiches d'origine sont intactes");
});

test("fiches V5 : complètes (étapes, points clés, erreurs avec correction, exercices, niveaux, sources)", () => {
  for (const f of v5.fiches) {
    for (const k of ["nom", "resume"]) assert.ok(f[k], `${f.id} ${k}`);
    for (const k of ["execution", "points_cles", "erreurs_frequentes", "exercices", "sources"]) assert.ok(f[k]?.length, `${f.id} ${k}`);
    // Les niveaux viennent des fiches FFBoxe (Gants blanc, jaune, rouge) : obligatoires seulement pour elles.
    if (f.sources.some((s) => s.startsWith("ffb-"))) assert.ok(f.niveaux?.length, `${f.id} niveaux`);
    for (const e of f.erreurs_frequentes) assert.ok(e.erreur && e.correction, f.id);
    for (const n of f.niveaux) assert.ok(["Débutant", "Intermédiaire", "Avancé"].includes(n.nom) && n.consignes.length && v5.sources[n.origine], `${f.id} niveau ${n.nom}`);
    for (const s of f.sources) assert.match(v5.sources[s]?.url ?? "", /^https:\/\//, `${f.id} source ${s}`);
    for (const p of f.prerequis) assert.ok(ids.has(p), `${f.id} prérequis ${p}`);
    assert.ok(CATEGORIES.some((c) => c.id === f.categorie), f.id);
  }
});

test("avec les fiches V5, les 8 catégories ont au moins une fiche", () => {
  const n = compterParCategorie(toutes);
  for (const c of CATEGORIES) assert.ok(n[c.id] > 0, c.nom);
  assert.equal(Object.values(n).reduce((a, b) => a + b), 32);
});

test("fiches V5 : textes adaptés à la garde sans marqueur oublié, et trouvables", () => {
  for (const f of v5.fiches) assert.ok(!/\{(av|ar)_/.test(JSON.stringify(rendreTechnique(f, "fausse-garde", tech.gardes))), f.id);
  assert.ok(filtrer(toutes, { q: "shadow" }).some((t) => t.id === "shadow-boxing"));
  assert.ok(filtrer(toutes, { q: "contre attaque" }).some((t) => t.id === "contre-attaque"));
});

test("vidéos des nouvelles fiches", () => {
  assert.ok(videosDe(videos, "sac-de-frappe").length);
  assert.ok(videosDe(videos, "shadow-boxing").length);
  assert.ok(videosDe(videos, "contre-attaque").length);
});

test("fiche garde inverse : s'adapte à la garde (fausse garde ↔ orthodoxe)", () => {
  const tech = lire("techniques.json");
  const f = v5.fiches.find((x) => x.id === "gaucher-contre-droitier");
  const fg = rendreTechnique(f, "fausse-garde", tech.gardes), or = rendreTechnique(f, "orthodoxe", tech.gardes);
  assert.match(fg.execution[0], /ton pied droit à l'extérieur/);
  assert.match(fg.execution[3], /vers ta droite/);
  assert.match(or.execution[0], /ton pied gauche à l'extérieur/);
  assert.match(or.execution[3], /vers ta gauche/);
  assert.ok(![fg.resume, ...fg.execution, ...fg.points_cles].join(" ").match(/\{\w+\}/));
});
