import { test } from "node:test";
import assert from "node:assert/strict";
import { conseils, conseilFatigue, ecartSeance, progressionExercice, etatSemaine, stats } from "../src/domain/coach.js";
import { fusionner, reparer, nouvelleSeance, PROFIL_DEFAUT, etatVide } from "../src/domain/etat.js";
import { Store, stockageLocal } from "../src/store/store.js";
import { dateISO, lireDate, lundiDe, nomJour } from "../src/domain/jours.js";

let n = 0;
const log = (code, notes, extra = {}) => ({
  id: `l${++n}`, code, semaine: 1, date: `2026-12-0${Math.min(9, n)}`, cree: n, maj: n, termine: true,
  blocs: notes.map(([cible, note], i) => ({ index: i, type: "x", exercice_id: "shadow", cible, note })), ...extra,
});
const parId = (...ls) => Object.fromEntries(ls.map((l) => [l.id, l]));
const mercredi = new Date(2026, 11, 9); // mercredi 9 décembre 2026

test("écart à la cible : moyenne des blocs notés, retour au calme ignoré", () => {
  const l = log("A", [[4, 6], [5, 9]]);
  l.blocs.push({ type: "retour_calme", cible: 1, note: 1 });
  assert.equal(ecartSeance(l), 3);
  assert.equal(ecartSeance(log("A", [[4, null]])), null);
});

test("règle trop-dur : +2 sur deux séances de suite", () => {
  const c = conseils({ logs: parId(log("A", [[4, 7]]), log("B", [[5, 8]])), profil: PROFIL_DEFAUT, aujourdhui: mercredi });
  assert.ok(c.some((x) => x.id === "trop-dur"));
});

test("règle trop-dur : pas déclenchée par une seule séance dure", () => {
  const c = conseils({ logs: parId(log("A", [[4, 4]]), log("B", [[5, 9]])), profil: PROFIL_DEFAUT, aujourdhui: mercredi });
  assert.ok(!c.some((x) => x.id === "trop-dur"));
});

test("règle trop-facile : seulement si le critère technique est validé", () => {
  const sans = conseils({ logs: parId(log("A", [[6, 3]]), log("B", [[6, 3]])), profil: PROFIL_DEFAUT, aujourdhui: mercredi });
  assert.ok(sans.some((x) => x.id === "trop-facile-sans-critere"));
  const avec = conseils({ logs: parId(log("A", [[6, 3]]), log("B", [[6, 3]], { critere_valide: true })), profil: PROFIL_DEFAUT, aujourdhui: mercredi });
  assert.ok(avec.some((x) => x.id === "trop-facile"));
});

test("les séances C optionnelles ne comptent pas pour trop-dur", () => {
  const c = conseils({ logs: parId(log("A", [[4, 7]]), log("C", [[4, 4]]), log("B", [[5, 8]])), profil: PROFIL_DEFAUT, aujourdhui: mercredi });
  assert.ok(c.some((x) => x.id === "trop-dur"));
});

test("veille de club et jour de club", () => {
  const c = conseils({ logs: {}, profil: { ...PROFIL_DEFAUT, jours_club: ["jeudi"] }, aujourdhui: mercredi });
  assert.ok(c.some((x) => x.id === "veille-club"));
  const j = conseils({ logs: {}, profil: { ...PROFIL_DEFAUT, jours_club: ["mercredi"] }, aujourdhui: mercredi });
  assert.ok(j.some((x) => x.id === "jour-club"));
});

test("fatigue ≥ 7 ou douleur : le coach freine", () => {
  assert.equal(conseilFatigue(6), null);
  assert.equal(conseilFatigue(7).niveau, "alerte");
  assert.equal(conseilFatigue(2, true).niveau, "stop");
});

test("progression par exercice : monter après deux ≤ 6, redescendre à 9-10", () => {
  assert.equal(progressionExercice(parId(log("A", [[5, 6]]), log("A", [[5, 5]])), "shadow").sens, "monter");
  assert.equal(progressionExercice(parId(log("A", [[5, 6]]), log("A", [[5, 9]])), "shadow").sens, "descendre");
  assert.equal(progressionExercice(parId(log("A", [[5, 7]]), log("A", [[5, 6]])), "shadow").sens, "garder");
  assert.equal(progressionExercice({}, "shadow"), null);
  // Deux blocs de shadow dans la même séance ne font pas « deux fois ».
  assert.equal(progressionExercice(parId(log("A", [[5, 5], [5, 4]])), "shadow").sens, "garder");
});

test("état de la semaine et séances supprimées ou non terminées ignorées", () => {
  const a = log("A", [[4, 5]]), b = log("B", [[4, 5]], { supprime: true }), b2 = log("B", [[4, 5]], { termine: false });
  assert.deepEqual(etatSemaine(parId(a, b, b2), 1), { A: true, B: false, C: false, complete: false, critere: false });
});

test("refaire la semaine : les séances archivées ne comptent plus pour la semaine", () => {
  const a = log("A", [[4, 5]]), b = log("B", [[4, 5]], { semaine_archivee: true });
  assert.equal(etatSemaine(parId(a, b), 1).B, false);
});

test("stats : total, minutes, difficulté moyenne", () => {
  const s = stats(parId(log("A", [[4, 4]], { duree_min: 36, date: "2026-12-08" }), log("B", [[4, 6]], { duree_min: 47, date: "2026-12-09" })), mercredi);
  assert.deepEqual(s, { total: 2, minutes: 83, cesSeptJours: 2, difficulteMoyenne: 5 });
});

test("dates locales (pas de décalage UTC)", () => {
  assert.equal(dateISO(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
  assert.equal(lireDate("2026-12-09").getDate(), 9);
  assert.equal(nomJour(mercredi), "mercredi");
  assert.equal(dateISO(lundiDe(mercredi)), "2026-12-07");
  assert.equal(dateISO(lundiDe(new Date(2026, 11, 13))), "2026-12-07");
});

test("réparer : un état corrompu ou ancien ne casse jamais l'app", () => {
  assert.deepEqual(reparer(null).profil.garde, "fausse-garde");
  const r = reparer({ profil: { garde: "n'importe", jours_club: ["lundi", "funday"], semaine: 42, chrono: { rounds: 5 } }, logs: { x: { id: "y" } } });
  assert.equal(r.profil.garde, "fausse-garde");
  assert.deepEqual(r.profil.jours_club, ["lundi"]);
  assert.equal(r.profil.semaine, 8);
  assert.equal(r.profil.chrono.rounds, 5);
  assert.equal(r.profil.chrono.round_s, 180);
  assert.deepEqual(r.logs, {});
});

test("fusion entre deux appareils : le plus récent gagne, rien n'est perdu", () => {
  const a = etatVide(), b = etatVide();
  a.profil = { ...a.profil, jours_club: ["mardi"], maj: 10 };
  b.profil = { ...b.profil, jours_club: ["jeudi"], maj: 20 };
  a.logs = { x: { id: "x", maj: 5, termine: false }, y: { id: "y", maj: 1 } };
  b.logs = { x: { id: "x", maj: 7, termine: true }, z: { id: "z", maj: 3 } };
  const f = fusionner(a, b);
  assert.deepEqual(f.profil.jours_club, ["jeudi"]);
  assert.equal(f.logs.x.termine, true);
  assert.deepEqual(Object.keys(f.logs).sort(), ["x", "y", "z"]);
  assert.deepEqual(fusionner(b, a).logs.x.termine, true);
});

test("nouvelle séance : un bloc noté par bloc du programme, avec sa cible", () => {
  const s = nouvelleSeance({ seance: { id: "s1-a", code: "A", titre: "Technique", duree_estimee_min: 36, blocs: [{ type: "echauffement", exercice_id: "corde", difficulte_cible: 4 }] }, semaine: 1, date: "2026-12-10", maintenant: 1 });
  assert.equal(s.blocs[0].cible, 4);
  assert.equal(s.blocs[0].note, null);
  assert.equal(s.termine, false);
});

function faux(ls = new Map()) {
  return { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v), m: ls };
}

test("store : sauvegarde locale et relecture après redémarrage", () => {
  const ls = faux();
  const s1 = new Store({ local: stockageLocal(ls) });
  s1.majProfil({ jours_club: ["mardi", "jeudi"] });
  const l = nouvelleSeance({ seance: { id: "s1-a", code: "A", titre: "T", duree_estimee_min: 30, blocs: [] }, semaine: 1, date: "2026-12-10" });
  s1.enregistrerLog(l);
  const s2 = new Store({ local: stockageLocal(ls) });
  assert.deepEqual(s2.profil.jours_club, ["mardi", "jeudi"]);
  assert.ok(s2.logs[l.id]);
});

test("store : localStorage indisponible → l'app marche quand même", () => {
  const casse = { getItem() { throw new Error("refusé"); }, setItem() { throw new Error("refusé"); } };
  const s = new Store({ local: stockageLocal(casse) });
  s.majProfil({ garde: "orthodoxe" });
  assert.equal(s.profil.garde, "orthodoxe");
});

test("store : synchronisation avec la copie distante dans les deux sens", async () => {
  const distant = { profil: { ...PROFIL_DEFAUT, jours_club: ["samedi"], maj: 999999999999999 }, logs: { d1: { id: "d1", maj: 1, termine: true } } };
  const ecrits = [];
  const fauxDistant = {
    async lireTout() { return structuredClone(distant); },
    async ecrireProfil(p) { ecrits.push(["profil", p.jours_club]); },
    async ecrire(col, l) { ecrits.push([col === "logs" ? "log" : col, l.id]); },
  };
  const s = new Store({ local: stockageLocal(faux()) });
  const l = s.enregistrerLog({ id: "loc1", termine: true, maj: 0 });
  await s.brancherDistant(fauxDistant);
  assert.deepEqual(s.profil.jours_club, ["samedi"]);
  assert.ok(s.logs.d1 && s.logs.loc1);
  assert.deepEqual(ecrits, [["log", "loc1"]]);
  assert.equal(s.statutSync, "ok");
  s.majProfil({ garde: "orthodoxe" });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(ecrits.at(-1), ["profil", ["samedi"]]);
});

test("store : une panne du distant ne bloque pas l'app", async () => {
  const s = new Store({ local: stockageLocal(faux()) });
  await s.brancherDistant({ lireTout: async () => { throw new Error("réseau"); } });
  assert.equal(s.statutSync, "erreur");
  s.majProfil({ semaine: 2 });
  assert.equal(s.profil.semaine, 2);
});
