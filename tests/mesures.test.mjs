import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriePoids, texteLimites, lirePoids, lireTaille, reparerMensurations, nouvellePesee, seriePoids, dernierPoids, evaluer, niveauxMaitrise, testsDuMois, nouveauTest, etatTestDuMois, ecartAllonge, CATEGORIES_POIDS } from "../src/domain/mesures.js";
import { reparer, etatVide, fusionner, VERSION_ETAT, COLLECTIONS } from "../src/domain/etat.js";
import { Store } from "../src/store/store.js";
import programme from "../src/data/programme.json" with { type: "json" };

test("catégories FFBoxe : limites incluses, sexe requis", () => {
  assert.equal(categoriePoids(70, "homme").nom, "Moyen-léger");
  assert.equal(categoriePoids(70.1, "homme").nom, "Moyen");
  assert.equal(categoriePoids(95, "homme").nom, "Super-lourd");
  assert.equal(texteLimites(categoriePoids(95, "homme")), "plus de 90 kg");
  assert.equal(texteLimites(categoriePoids(64, "homme")), "63 à 65 kg");
  assert.equal(categoriePoids(47, "homme").nom, "Poids minimum");
  assert.equal(categoriePoids(44, "homme").sous_minimum, true);
  assert.equal(categoriePoids(82, "femme").nom, "Lourd");
  assert.equal(categoriePoids(70, null), null);
  assert.equal(categoriePoids(null, "homme"), null);
  assert.equal(CATEGORIES_POIDS.homme.liste.length, 14);
  assert.equal(CATEGORIES_POIDS.femme.liste.length, 12);
});

test("saisies : virgule acceptée, valeurs absurdes refusées", () => {
  assert.equal(lirePoids("72,5"), 72.5);
  assert.equal(lirePoids("720"), null);
  assert.equal(lireTaille("abc"), null);
  assert.deepEqual(reparerMensurations({ taille_cm: 178, allonge_cm: 9999, sexe: "x" }), { taille_cm: 178, allonge_cm: null, sexe: null });
  assert.equal(ecartAllonge({ taille_cm: 178, allonge_cm: 183 }), 5);
  assert.equal(ecartAllonge({ taille_cm: 178 }), null);
});

test("pesées : une par jour, la dernière saisie du jour remplace", () => {
  const a = nouvellePesee({ date: "2026-12-01", poids_kg: 70, maintenant: 1 });
  const b = nouvellePesee({ date: "2026-12-01", poids_kg: 71, maintenant: 2 });
  const c = nouvellePesee({ date: "2026-11-01", poids_kg: 72, maintenant: 3 });
  assert.equal(a.id, b.id);
  const m = { [b.id]: b, [c.id]: c, t: { id: "t", type: "test", date: "2026-12-02", resultats: {} } };
  assert.deepEqual(seriePoids(m).map((x) => x.valeur), [72, 71]);
  assert.equal(dernierPoids(m).valeur, 71);
  assert.equal(dernierPoids({}), null);
});

test("auto-évaluation : 3 crans, historique, retoucher le même cran efface", () => {
  let e = evaluer(null, { technique_id: "jab", niveau: 2, date: "2026-12-01", maintenant: 1 });
  assert.equal(e.id, "m-jab");
  e = evaluer(e, { technique_id: "jab", niveau: 3, date: "2026-12-05", maintenant: 2 });
  assert.equal(e.niveau, 3);
  assert.deepEqual(e.historique.map((h) => h.niveau), [2, 3]);
  assert.deepEqual(niveauxMaitrise({ [e.id]: e }), { jab: 3 });
  e = evaluer(e, { technique_id: "jab", niveau: 3, date: "2026-12-05", maintenant: 3 });
  assert.equal(e.niveau, null);
  assert.deepEqual(niveauxMaitrise({ [e.id]: e }), {});
});

test("test du mois : tests chiffrés seulement, corde remplacée par burpees sans corde", () => {
  assert.deepEqual(testsDuMois(programme.tests, ["corde"]).map((t) => t.id), ["test-pompes", "test-gainage", "test-corde"]);
  assert.deepEqual(testsDuMois(programme.tests, []).map((t) => t.id), ["test-pompes", "test-gainage", "test-burpees"]);
});

test("test du mois : dû après 28 jours, compte aussi les tests des séances", () => {
  const auj = new Date(2026, 11, 11);
  assert.equal(etatTestDuMois({ logs: {}, mesures: {}, aujourdhui: auj }).du, true);
  const t = nouveauTest({ date: "2026-11-20", resultats: { "test-pompes": 20 }, maintenant: 5 });
  const r = etatTestDuMois({ logs: {}, mesures: { [t.id]: t }, aujourdhui: auj });
  assert.deepEqual([r.du, r.jours, r.prochain], [false, 21, "2026-12-18"]);
  const log = { id: "l", termine: true, date: "2026-11-01", blocs: [{ resultats: { "test-pompes": 15 } }] };
  assert.equal(etatTestDuMois({ logs: { l: log }, mesures: {}, aujourdhui: auj }).du, true);
  const vide = nouveauTest({ date: "2026-12-10", resultats: { "test-pompes": null }, maintenant: 6 });
  assert.equal(etatTestDuMois({ logs: {}, mesures: { [vide.id]: vide }, aujourdhui: auj }).du, true);
});

test("migration v1 → v2 : additive, rien n'est perdu, copie avant-v2", () => {
  const v1 = { version: 1, profil: { garde: "orthodoxe", jours_club: ["mardi"], onboarding_fait: true, maj: 5 },
    logs: { a: { id: "a", termine: true, date: "2026-12-01", blocs: [] } }, carnet: { c: { id: "c", date: "2026-12-02" } }, pratiques: {} };
  const copies = {};
  const local = { lire: () => structuredClone(v1), ecrire() {}, lireCopie: (n) => copies[n] ?? null, ecrireCopie: (n, e) => { copies[n] = { nom: n, etat: e }; } };
  const s = new Store({ local });
  assert.equal(VERSION_ETAT, 2);
  assert.deepEqual(copies["avant-v2"].etat, v1);
  assert.equal(s.profil.garde, "orthodoxe");
  assert.deepEqual(s.profil.jours_club, ["mardi"]);
  assert.ok(s.logs.a && s.carnet.c);
  assert.deepEqual(s.profil.mensurations, { taille_cm: null, allonge_cm: null, sexe: null });
  assert.deepEqual(s.mesures, {});
  assert.deepEqual(s.maitrise, {});
});

test("v2 : mesures et maîtrise fusionnées entre appareils comme les autres collections", () => {
  assert.ok(COLLECTIONS.includes("mesures") && COLLECTIONS.includes("maitrise"));
  const p = nouvellePesee({ date: "2026-12-01", poids_kg: 70, maintenant: 1 });
  const a = { ...etatVide(), mesures: { [p.id]: p } };
  const p2 = { ...p, poids_kg: 69, maj: 9 };
  const b = { ...etatVide(), mesures: { [p.id]: p2 }, maitrise: { "m-jab": { id: "m-jab", technique_id: "jab", niveau: 2, date: "2026-12-01", maj: 2 } } };
  const f = fusionner(a, b);
  assert.equal(f.mesures[p.id].poids_kg, 69);
  assert.equal(f.maitrise["m-jab"].niveau, 2);
  assert.equal(reparer({ profil: { mensurations: { taille_cm: "180" } } }).profil.mensurations.taille_cm, 180);
});
