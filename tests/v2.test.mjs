import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reserveAppels, tirer, enMots, enChiffres, Annonceur, appelsDeTechnique, delaiApres, cle } from "../src/domain/annonces.js";
import { lireCombo, combosDuClub, raisonAllegement, alleger, clubANoter, SEUIL_DUR } from "../src/domain/carnet.js";
import { etatSemaine } from "../src/domain/coach.js";
import { etatA, normaliser } from "../src/domain/chrono.js";
import { fusionner, reparer, etatVide, nouvelleEntreeClub } from "../src/domain/etat.js";
import { Store, stockageLocal } from "../src/store/store.js";
import { programmePourProfil } from "../src/domain/programme.js";
import { nomJour } from "../src/domain/jours.js";

const lire = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const brut = lire("../src/data/programme.json");
const tech = lire("../src/data/techniques.json");
const FG = tech.gardes["fausse-garde"].variables;
const rngFixe = (...v) => { let i = 0; return () => v[i++ % v.length]; };

// ---------- Coach vocal ----------
test("chaque technique utile au shadow a au moins un appel vocal", () => {
  for (const t of tech.techniques) if (t.id !== "garde-de-base") assert.ok(appelsDeTechnique(t).length, t.id);
});

test("semaine 1 : seulement ce qui a été vu (jab, pas, double jab)", () => {
  const r = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 1 });
  assert.deepEqual(r.map((a) => cle(a.jetons)).sort(), ["1", "1-1", "avance", "recule"]);
});

test("semaine 3 : techniques de la semaine trois fois plus probables que les anciennes", () => {
  const r = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 3 });
  const p = (k) => r.find((a) => cle(a.jetons) === k)?.poids;
  assert.equal(p("1-2-3"), 3);
  assert.equal(p("1-2"), 1);
  assert.equal(p("5"), undefined, "pas d'uppercut avant la semaine 5");
});

test("les combos du club entrent dans la réserve avec un poids fort", () => {
  const r = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 1, combosClub: [["1", "2", "~sors"], ["1", "1"]] });
  const club = r.find((a) => cle(a.jetons) === "1-2-~sors");
  assert.equal(club.source, "club");
  assert.equal(club.poids, 3);
  assert.equal(r.filter((a) => cle(a.jetons) === "1-1").length, 1, "pas de doublon");
});

test("focus : les techniques du bloc passent devant", () => {
  const r = reserveAppels({ techniques: tech.techniques, semaines: brut.semaines, semaine: 4, focus: ["combo-1-2-3"] });
  assert.equal(r.find((a) => cle(a.jetons) === "1-2-3").poids, 3);
  assert.equal(r.find((a) => cle(a.jetons) === "1-2").poids, 1);
});

test("tirage pondéré et jamais deux fois le même appel de suite", () => {
  const r = [{ jetons: ["1"], poids: 1 }, { jetons: ["1", "2"], poids: 3 }];
  assert.equal(cle(tirer(r, () => 0.1).jetons), "1");
  assert.equal(cle(tirer(r, () => 0.5).jetons), "1-2");
  for (let i = 0; i < 20; i++) assert.equal(cle(tirer(r, Math.random, "1-2").jetons), "1");
  assert.equal(cle(tirer([r[0]], Math.random, "1").jetons), "1", "un seul appel : on le répète");
});

test("en mots : noms, numéros, côtés en fausse garde", () => {
  assert.equal(enMots(["1", "2", "3"]), "jab, direct, crochet");
  assert.equal(enMots(["4", "6", "1c"]), "crochet arrière, uppercut arrière, jab au corps");
  assert.equal(enMots(["1", "2", "esquive", "2"], { mode: "numeros" }), "un, deux, esquive, deux");
  assert.equal(enMots(["2", "3", "4"], { cotes: true, variables: FG }), "direct du gauche, crochet du droit, crochet du gauche");
  assert.equal(enMots(["~sortie en diagonale"]), "sortie en diagonale");
  assert.equal(enChiffres(["1", "2", "rotation"]), "1 · 2 · rouler");
  assert.equal(enChiffres(["1c", "1"]), "1 corps · 1");
});

test("rythmes : lent > moyen > rapide, et les longs combos laissent plus de temps", () => {
  const m = (r) => delaiApres(["1", "2"], r, () => 0.5);
  assert.ok(m("lent") > m("moyen") && m("moyen") > m("rapide"));
  assert.ok(delaiApres(["1", "2", "3", "2"], "moyen", () => 0.5) > m("moyen"));
});

test("annonceur : parle pendant les rounds seulement, jamais dans les 1,5 dernières secondes", () => {
  const c = normaliser({ prep_s: 10, round_s: 60, repos_s: 30, rounds: 2 });
  const a = new Annonceur({ reserve: [{ jetons: ["1"], poids: 1 }, { jetons: ["1", "2"], poids: 1 }], rythme: "rapide", rng: () => 0.5 });
  const quand = [];
  for (let t = 0; t <= 160; t += 0.1) {
    const e = etatA(c, t);
    const x = a.tick(e, t);
    if (x) quand.push({ t, e });
  }
  assert.ok(quand.length > 20, `${quand.length} annonces`);
  assert.ok(quand.every((q) => q.e.phase === "round" && q.e.restant >= 1.5));
  assert.ok(quand[0].t >= 11.5 && quand[0].t < 11.7, "1,5 s après la cloche");
  assert.ok(quand.some((q) => q.e.round === 2));
});

test("annonceur : réserve vide → silence", () => {
  const a = new Annonceur({ reserve: [] });
  assert.equal(a.tick({ phase: "round", round: 1, restant: 50 }, 20), null);
});

// ---------- Carnet du club ----------
test("lecture des combos notés librement", () => {
  assert.deepEqual(lireCombo("1-2-3"), ["1", "2", "3"]);
  assert.deepEqual(lireCombo("123"), ["1", "2", "3"]);
  assert.deepEqual(lireCombo("jab jab direct"), ["1", "1", "2"]);
  assert.deepEqual(lireCombo("Jab au corps, jab à la tête"), ["1c", "1"]);
  assert.deepEqual(lireCombo("1 corps - 1"), ["1c", "1"]);
  assert.deepEqual(lireCombo("crochet arrière, uppercut"), ["4", "5"]);
  assert.deepEqual(lireCombo("1-2, esquive, 2"), ["1", "2", "esquive", "2"]);
  assert.deepEqual(lireCombo("1-2 puis rouler et crochet du droit"), ["1", "2", "rotation", "3"]);
  assert.deepEqual(lireCombo("2c-3"), ["2c", "3"]);
  assert.deepEqual(lireCombo("1-2 sortie en diagonale"), ["1", "2", "~sortie en diagonale"]);
  assert.deepEqual(lireCombo(""), []);
});

const entree = (date, intensite, extra = {}) => ({ id: `c-${date}-${intensite}`, date, intensite, travaux: [], combos: [], ...extra });
const parId = (...es) => Object.fromEntries(es.map((e) => [e.id, e]));
const jeudi = new Date(2026, 11, 10);

test("combos du club : récents d'abord, sans doublon, entrées supprimées ignorées", () => {
  const c = parId(
    entree("2026-12-01", 5, { combos: [{ texte: "1-2" }] }),
    entree("2026-12-08", 6, { combos: [{ texte: "jab direct" }, { texte: "1-1-2" }] }),
    entree("2026-12-09", 6, { supprime: true, combos: [{ texte: "6" }] }),
  );
  assert.deepEqual(combosDuClub(c), [["1", "2"], ["1", "1", "2"]]);
});

test(`allègement : cours d'hier ≥ ${SEUIL_DUR}/10 → séance allégée ; sinon rien`, () => {
  assert.equal(raisonAllegement(parId(entree("2026-12-09", 7)), jeudi), null);
  assert.equal(raisonAllegement(parId(entree("2026-12-08", 9)), jeudi), null, "avant-hier ne compte pas");
  const r = raisonAllegement(parId(entree("2026-12-09", 9)), jeudi);
  assert.equal(r.intensite, 9);
  assert.match(r.texte, /hier/);
});

test("version allégée : un round, une série, un tour en moins, cible −1, tests intacts", () => {
  const prog = programmePourProfil(brut, { jours_club: [], materiel: ["gants", "bandes", "corde", "telephone"] });
  const a = prog.semaines[0].seances[0], b = prog.semaines[0].seances[1];
  const la = alleger(a, { texte: "dur" }), lb = alleger(b, { texte: "dur" });
  const combos = a.blocs.find((x) => x.type === "combinaisons"), lcombos = la.blocs.find((x) => x.type === "combinaisons");
  assert.equal(lcombos.rounds, combos.rounds - 1);
  assert.match(lcombos.format, new RegExp(`^${combos.rounds - 1} rounds de`));
  assert.equal(lcombos.difficulte_cible, combos.difficulte_cible - 1);
  assert.equal(la.blocs[0].format, "2 × 2 min, repos 30 s");
  const circ = lb.blocs.find((x) => x.type === "circuit");
  assert.equal(circ.tours, 1);
  assert.match(circ.format, /^1 tour,/);
  assert.deepEqual(lb.blocs.find((x) => x.type === "test"), b.blocs.find((x) => x.type === "test"));
  assert.ok(la.duree_estimee_min < a.duree_estimee_min);
  assert.equal(la.allegee, "dur");
  assert.notEqual(a.blocs[0].format, la.blocs[0].format, "l'original n'est pas modifié");
  assert.equal(a.blocs[0].format, "3 × 2 min, repos 30 s");
});

test("rappel de carnet : jour de club sans note aujourd'hui ou hier", () => {
  assert.equal(clubANoter({}, ["mercredi"], jeudi, nomJour), "2026-12-09");
  assert.equal(clubANoter(parId(entree("2026-12-09", 5)), ["mercredi"], jeudi, nomJour), null);
  assert.equal(clubANoter({}, ["mercredi"], jeudi, nomJour, "2026-12-10"), null, "cours d'avant l'installation : pas de rappel");
  assert.equal(clubANoter({}, ["jeudi", "mercredi"], jeudi, nomJour), "2026-12-10");
  assert.equal(clubANoter({}, ["lundi"], jeudi, nomJour), null);
});

// ---------- Données ----------
test("le carnet est sauvegardé, fusionné entre appareils et réparé", () => {
  const a = etatVide(), b = etatVide();
  a.carnet = { x: { id: "x", date: "2026-12-09", maj: 1, intensite: 5 } };
  b.carnet = { x: { id: "x", date: "2026-12-09", maj: 2, intensite: 8 }, y: { id: "y", date: "2026-12-10", maj: 1 } };
  const f = fusionner(a, b);
  assert.equal(f.carnet.x.intensite, 8);
  assert.ok(f.carnet.y);
  assert.deepEqual(reparer({ profil: {} }).carnet, {});
  assert.equal(reparer({ profil: { vocal: { rythme: "turbo" } } }).profil.vocal.rythme, "moyen");
  assert.equal(reparer({ profil: {} }).profil.vocal.actif, true);
});

test("store : entrée de club enregistrée, relue et envoyée au distant", async () => {
  const m = new Map(), ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const ecrits = [];
  const s = new Store({ local: stockageLocal(ls) });
  await s.brancherDistant({ lireTout: async () => ({}), ecrireProfil: async () => {}, ecrire: async (col, l) => ecrits.push([col, l.id]) });
  const e = s.enregistrerClub({ ...nouvelleEntreeClub({ date: "2026-12-09" }), intensite: 7 });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(ecrits.at(-1), ["carnet", e.id]);
  assert.equal(new Store({ local: stockageLocal(ls) }).carnet[e.id].intensite, 7);
  s.supprimerClub(e.id);
  assert.equal(s.carnet[e.id].supprime, true);
});

test("une séance allégée compte quand même pour la semaine", () => {
  const l = { id: "l1", code: "A", semaine: 1, termine: true, date: "2026-12-10", cree: 1, allegee: "dur", blocs: [] };
  assert.equal(etatSemaine({ l1: l }, 1).A, true);
});

test("« pas de club finalement » fait taire le rappel", async () => {
  const { clubANoter } = await import("../src/domain/carnet.js");
  const { nomJour } = await import("../src/domain/jours.js");
  const d = new Date(2026, 11, 10);
  const jour = nomJour(d);
  assert.equal(clubANoter({}, [jour], d, nomJour), "2026-12-10");
  const carnet = { x: { id: "x", date: "2026-12-10", absent: true, supprime: true } };
  assert.equal(clubANoter(carnet, [jour], d, nomJour), null);
});
