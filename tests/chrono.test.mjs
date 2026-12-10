import { test } from "node:test";
import assert from "node:assert/strict";
import { etatA, evenements, normaliser, dureeTotale, Horloge, mmss, chronoPourBloc, debutPhaseSuivante } from "../src/domain/chrono.js";

const c = normaliser({ prep_s: 10, round_s: 180, repos_s: 60, rounds: 3, alerte_s: 10 });

test("durée totale = prépa + rounds + repos entre les rounds", () => {
  assert.equal(dureeTotale(c), 10 + 3 * 180 + 2 * 60);
});

test("enchaînement des phases", () => {
  assert.deepEqual(etatA(c, 0).phase, "prep");
  assert.deepEqual([etatA(c, 10).phase, etatA(c, 10).round], ["round", 1]);
  assert.equal(etatA(c, 10 + 179.5).restant, 0.5);
  assert.deepEqual([etatA(c, 190).phase, etatA(c, 190).round], ["repos", 1]);
  assert.deepEqual([etatA(c, 250).phase, etatA(c, 250).round], ["round", 2]);
  assert.deepEqual([etatA(c, 10 + 3 * 180 + 2 * 60 - 1).phase, etatA(c, 669).round], ["round", 3]);
  assert.equal(etatA(c, 670).phase, "fini");
  assert.equal(etatA(c, 99999).phase, "fini");
});

test("pas de repos après le dernier round", () => {
  const e = etatA(c, 10 + 2 * 240 + 179);
  assert.equal(e.phase, "round");
  assert.equal(e.round, 3);
});

test("événements sonores : début, alerte 10 s, fin de round, décompte, fin", () => {
  const a = (t) => etatA(c, t);
  assert.deepEqual(evenements(a(9.9), a(10.1), c), ["debut-round"]);
  assert.deepEqual(evenements(a(10 + 169.9), a(10 + 170.1), c), ["alerte"]);
  assert.deepEqual(evenements(a(189.9), a(190.1), c), ["fin-round"]);
  assert.deepEqual(evenements(a(246.9), a(247.1), c), ["decompte"]);
  assert.deepEqual(evenements(a(669.9), a(670.1), c), ["fini"]);
  assert.deepEqual(evenements(a(50), a(50.2), c), []);
});

test("normaliser borne les valeurs absurdes", () => {
  const n = normaliser({ round_s: -4, rounds: 1000, repos_s: "abc" });
  assert.equal(n.round_s, 5);
  assert.equal(n.rounds, 30);
  assert.equal(n.repos_s, 0);
});

test("horloge : pause, reprise et décalage", () => {
  let t = 0;
  const h = new Horloge(() => t);
  h.demarrer(); t = 5000; h.pause(); t = 60000;
  assert.equal(h.ecouleS(), 5);
  h.demarrer(); t = 62000;
  assert.equal(h.ecouleS(), 7);
  h.decaler(10);
  assert.equal(h.ecouleS(), 17);
});

test("passer à la phase suivante", () => {
  assert.equal(debutPhaseSuivante(c, 3), 10);
  assert.equal(debutPhaseSuivante(c, 100), 190);
  assert.equal(debutPhaseSuivante(c, 200), 250);
});

test("affichage m:ss arrondi à la seconde supérieure", () => {
  assert.equal(mmss(180), "3:00");
  assert.equal(mmss(179.2), "3:00");
  assert.equal(mmss(59.01), "1:00");
  assert.equal(mmss(0.2), "0:01");
  assert.equal(mmss(0), "0:00");
});

test("chrono déduit des blocs du programme", () => {
  assert.deepEqual(chronoPourBloc({ rounds: 4, duree_round_s: 150, repos_s: 60 }), { prep_s: 10, round_s: 150, repos_s: 60, rounds: 4, alerte_s: 10 });
  assert.deepEqual(chronoPourBloc({ format: "4 × 1 min, repos 45 s" }), { prep_s: 10, round_s: 60, repos_s: 45, rounds: 4, alerte_s: 10 });
  assert.deepEqual(chronoPourBloc({ format: "3 × 30 s, repos 30 s" }), { prep_s: 10, round_s: 30, repos_s: 30, rounds: 3, alerte_s: 0 });
  assert.deepEqual(chronoPourBloc({ format: "5 rounds de 2 min 30 s, repos 1 min" }), { prep_s: 10, round_s: 150, repos_s: 60, rounds: 5, alerte_s: 10 });
  assert.equal(chronoPourBloc({ format: "20 min" }).round_s, 1200);
  assert.equal(chronoPourBloc({ format: "1 round de 2 min filmé" }).round_s, 120);
  assert.equal(chronoPourBloc({ format: "2 tours, 30 s entre exercices, 1 min 30 entre tours" }), null);
});

test("tous les blocs à rounds du programme ont un chrono cohérent", async () => {
  const { readFileSync } = await import("node:fs");
  const p = JSON.parse(readFileSync(new URL("../src/data/programme.json", import.meta.url), "utf8"));
  for (const s of p.semaines) for (const se of s.seances) for (const b of se.blocs) {
    if (/×|rounds? de/.test(b.format)) {
      const ch = chronoPourBloc(b);
      assert.ok(ch, b.format);
      if (b.rounds) assert.equal(ch.rounds, b.rounds);
    }
  }
});
