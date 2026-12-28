import { test } from "node:test";
import assert from "node:assert/strict";
import { capacitesA, ficheBoxeur, CAPACITES, pointRadar } from "../src/domain/capacites.js";

const techniques = [
  { id: "jab", categorie: "coups" }, { id: "direct", categorie: "coups" },
  { id: "parade", categorie: "defense" }, { id: "combo-1-2", categorie: "combinaisons" },
  { id: "pivot", categorie: "deplacements" }, { id: "garde-de-base", categorie: "garde" },
];
const val = (axes, id) => axes.find((a) => a.id === id).valeur;
const auj = new Date(2026, 11, 16);

test("8 capacités, toutes à 0 sans données ; fiche vide sans point faible", () => {
  assert.equal(CAPACITES.length, 8);
  const a = capacitesA({ techniques }, auj);
  assert.deepEqual(a.map((x) => x.valeur), [0, 0, 0, 0, 0, 0, 0, 0]);
  const f = ficheBoxeur({ techniques }, auj);
  assert.equal(f.vide, true);
  assert.equal(f.pointFaible, null);
  assert.equal(f.globale, 0);
});

test("attaque : maîtrise des coups, à la date demandée (historique)", () => {
  const maitrise = {
    "m-jab": { technique_id: "jab", niveau: 3, date: "2026-12-10", historique: [{ date: "2026-11-01", niveau: 2 }, { date: "2026-12-10", niveau: 3 }] },
    "m-direct": { technique_id: "direct", niveau: 2, date: "2026-12-01", historique: [{ date: "2026-12-01", niveau: 2 }] },
  };
  // Aujourd'hui : (100 + 50) / 2 = 75 → 0,8 × 75 = 60. Il y a 30 jours (16 nov.) : jab en cours seulement → 0,8 × 25 = 20.
  assert.equal(val(capacitesA({ maitrise, techniques }, auj), "attaque"), 60);
  const f = ficheBoxeur({ maitrise, techniques }, auj);
  const att = f.axes.find((a) => a.id === "attaque");
  assert.equal(att.avant, 20);
  assert.equal(f.pointFaible.id !== "attaque", true);
});

test("tests chiffrés : pompes et corde donnent force et cardio ; le dernier test compte", () => {
  const logs = { a: { id: "a", date: "2026-12-01", termine: true, blocs: [{ type: "test", fait: true, resultats: { "test-pompes": 10, "test-corde": 12 } }] } };
  const mesures = { t: { type: "test", date: "2026-12-12", resultats: { "test-pompes": 20 } } };
  const a = capacitesA({ logs, mesures, techniques }, auj);
  assert.equal(val(a, "force"), 25, "20 pompes = 50/100, moitié du score (pas de renforcement)");
  assert.equal(val(a, "cardio"), 20, "12 fautes de corde = 40/100, moitié du score");
});

test("ring et défense : travaux notés au club ; les absences ne comptent pas", () => {
  const carnet = {
    a: { date: "2026-12-01", travaux: ["sparring", "defense"] },
    b: { date: "2026-12-03", travaux: ["pattes"] },
    c: { date: "2026-12-05", absent: true, travaux: ["sparring"] },
  };
  const a = capacitesA({ carnet, techniques }, auj);
  assert.equal(val(a, "ring"), Math.round(100 * (1 - Math.exp(-3 / 15))));
  assert.ok(val(a, "defense") > 0);
});

test("régularité : 4 dernières semaines contre (jours de club + 3) × 4", () => {
  const logs = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`l${i}`, { id: `l${i}`, date: `2026-12-${String(i + 1).padStart(2, "0")}`, termine: true, blocs: [] }]));
  const carnet = { c1: { date: "2026-12-02" }, c2: { date: "2026-12-09" }, vieux: { date: "2026-10-01" } };
  const a = capacitesA({ logs, carnet, techniques, profil: { jours_club: ["mardi"] } }, auj);
  assert.equal(val(a, "regularite"), 63, "10 entraînements sur 16 attendus");
  assert.equal(val(capacitesA({ logs: { ...logs, ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`x${i}`, { date: "2026-12-14", termine: true }])) }, techniques }, auj), "regularite"), 100, "plafond à 100");
});

test("fiche : note globale = moyenne, point faible = plus basse note", () => {
  const carnet = { a: { date: "2026-12-10", travaux: ["sparring"] } };
  const f = ficheBoxeur({ carnet, techniques, profil: { jours_club: [] } }, auj);
  assert.equal(f.vide, false);
  assert.equal(f.globale, Math.round(f.axes.reduce((s, a) => s + a.valeur, 0) / 8));
  assert.equal(f.pointFaible.id, "attaque", "à égalité (0), la première capacité");
  assert.ok(f.pointFaible.conseil.length > 10);
});

test("pointRadar : axe 0 en haut, axe 2 à droite (octogone)", () => {
  const [x0, y0] = pointRadar(0, 8, 10);
  assert.ok(Math.abs(x0) < 1e-9 && Math.abs(y0 + 10) < 1e-9);
  const [x2, y2] = pointRadar(2, 8, 10);
  assert.ok(Math.abs(x2 - 10) < 1e-9 && Math.abs(y2) < 1e-9);
});
