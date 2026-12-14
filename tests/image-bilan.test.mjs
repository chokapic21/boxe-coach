import test from "node:test";
import assert from "node:assert/strict";
import { contenuImageMois, nomMois, nomFichierImage } from "../src/domain/image-bilan.js";

const bil = (s, c, rounds = null, diff = null) => ({ mesures: { seances: s, club: c, rounds, minutes_reelles: null }, ressenti: { difficulte: diff, club: 7, fatigue: null, douleurs: 0 } });

test("image du mois : titre, chiffres et évolutions", () => {
  const x = contenuImageMois({ a: bil(10, 8, 40, 6.5), b: bil(7, 8, 30), debut: "2026-12-01", semaine: 4, cycle: 2, maitrisees: 3, points: ["a", "b", "c", "d"], objectif: "endurance", travaille: ["Jab", "Jab", "Direct"] });
  assert.deepEqual(x.travaille, ["Jab", "Direct"]);
  assert.deepEqual(x.programme, { semaine: 4, total: 8 });
  assert.equal(nomMois("2026-12-01"), "décembre 2026");
  assert.equal(x.titre, "Bilan de décembre 2026");
  assert.equal(x.sousTitre, "Semaine 4 du programme · cycle 2 · objectif : endurance");
  assert.deepEqual(x.chiffres.map((c) => c.valeur), ["10", "8", "40", "3"]);
  assert.equal(x.chiffres[0].detail, "+3 vs mois d'avant");
  assert.equal(x.chiffres[1].detail, "comme le mois d'avant");
  assert.ok(x.ressenti.includes("Difficulté moyenne : 6,5/10"));
  assert.equal(x.points.length, 3);
  assert.equal(x.vide, false);
  assert.equal(nomFichierImage("2026-12-01"), "bilan-boxe-2026-12.png");
});

test("image du mois vide : signalée, sans mois d'avant", () => {
  const x = contenuImageMois({ a: bil(0, 0), b: null, debut: "2026-01-01", semaine: 1 });
  assert.equal(x.vide, true);
  assert.equal(x.chiffres[0].detail, "");
  assert.equal(x.sousTitre, "Semaine 1 du programme");
});
