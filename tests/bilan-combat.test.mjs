// Bilan après le combat : ouverture automatique, enregistrement, conseils de reprise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS_COMBAT, nouveauBilanCombat, bilanAOuvrir, bilanPossible, bilansCombat, bilanDu, conseilsBilan, comparerBilans, prochainCombatPossible } from "../src/domain/bilan-combat.js";
import { reparer, fusionner } from "../src/domain/etat.js";
import { seriePoids, etatTestDuMois } from "../src/domain/mesures.js";
import { historique as histoUnifie } from "../src/domain/analyse.js";

const COMBAT = { date: "2027-01-09", format: "3x2" };
const jour = (iso) => { const [a, m, j] = iso.split("-").map(Number); return new Date(a, m - 1, j, 10); };
const profil = (x = {}) => ({ combat: COMBAT, ...x });
const toutA = (n) => Object.fromEntries(QUESTIONS_COMBAT.map((q) => [q.id, n]));

test("bilan : questions courtes, notées de 0 à 10", () => {
  assert.ok(QUESTIONS_COMBAT.length >= 5 && QUESTIONS_COMBAT.length <= 8);
  assert.ok(QUESTIONS_COMBAT.some((q) => q.id === "fatigue") && QUESTIONS_COMBAT.some((q) => q.id === "stress_avant"));
  const b = nouveauBilanCombat({ date: COMBAT.date, reponses: { fatigue: 0, stress_avant: 10, technique: 11, coups: -1, douleur: 2.5 }, resultat: "victoire", arret: "n'importe" });
  assert.equal(b.id, "bilan-combat-2027-01-09");
  assert.equal(b.type, "bilan-combat");
  assert.equal(b.reponses.fatigue, 0);
  assert.equal(b.reponses.stress_avant, 10);
  assert.equal(b.reponses.technique, null);
  assert.equal(b.reponses.coups, null);
  assert.equal(b.reponses.douleur, null);
  assert.equal(b.resultat, "victoire");
  assert.equal(b.arret, null);
});

test("bilan : s'ouvre tout seul du lendemain à 14 jours après, une fois", () => {
  const p = profil();
  assert.equal(bilanAOuvrir({ profil: p, aujourdhui: jour("2027-01-08") }), false);
  assert.equal(bilanAOuvrir({ profil: p, aujourdhui: jour("2027-01-09") }), false, "jour J : bouton seulement");
  assert.equal(bilanPossible({ profil: p, aujourdhui: jour("2027-01-09") }), true);
  assert.equal(bilanAOuvrir({ profil: p, aujourdhui: jour("2027-01-10") }), true);
  assert.equal(bilanAOuvrir({ profil: p, aujourdhui: jour("2027-01-23") }), true);
  assert.equal(bilanAOuvrir({ profil: p, aujourdhui: jour("2027-01-24") }), false);
  assert.equal(bilanAOuvrir({ profil: {}, aujourdhui: jour("2027-01-10") }), false);
  // Fait : plus rien.
  const b = nouveauBilanCombat({ date: COMBAT.date, reponses: toutA(5) });
  assert.equal(bilanAOuvrir({ profil: p, mesures: { [b.id]: b }, aujourdhui: jour("2027-01-10") }), false);
  assert.equal(bilanPossible({ profil: p, mesures: { [b.id]: b }, aujourdhui: jour("2027-01-10") }), false);
  // Supprimé : redemandé.
  assert.equal(bilanAOuvrir({ profil: p, mesures: { [b.id]: { ...b, supprime: true } }, aujourdhui: jour("2027-01-10") }), true);
  // Plus tard : pas aujourd'hui, mais demain.
  assert.equal(bilanAOuvrir({ profil: profil({ bilan_combat_plus_tard: "2027-01-10" }), aujourdhui: jour("2027-01-10") }), false);
  assert.equal(bilanAOuvrir({ profil: profil({ bilan_combat_plus_tard: "2027-01-10" }), aujourdhui: jour("2027-01-11") }), true);
  // Ne pas faire : plus jamais pour ce combat, mais oui pour le suivant.
  assert.equal(bilanAOuvrir({ profil: profil({ bilan_combat_ignore: "2027-01-09" }), aujourdhui: jour("2027-01-11") }), false);
  assert.equal(bilanAOuvrir({ profil: { combat: { date: "2027-03-06" }, bilan_combat_ignore: "2027-01-09" }, aujourdhui: jour("2027-03-07") }), true);
});

test("bilan : rangé dans les mesures sans gêner pesées, tests et historique", () => {
  const b = nouveauBilanCombat({ date: COMBAT.date, reponses: toutA(5) });
  const e = reparer({ profil: {}, mesures: { [b.id]: b } });
  assert.deepEqual(bilanDu(e.mesures, COMBAT.date).reponses, b.reponses);
  assert.deepEqual(seriePoids(e.mesures), []);
  assert.equal(etatTestDuMois({ logs: {}, mesures: e.mesures, aujourdhui: jour("2027-01-10") }).dernier ?? null, null);
  assert.equal(histoUnifie({ logs: {}, carnet: {}, pratiques: {}, mesures: e.mesures }).length, 1);
  // Deux téléphones : le plus récent gagne.
  const b2 = { ...b, reponses: toutA(8), maj: 99 };
  assert.equal(fusionner({ mesures: { [b.id]: { ...b, maj: 1 } } }, { mesures: { [b.id]: b2 } }).mesures[b.id].reponses.fatigue, 8);
  const b0 = nouveauBilanCombat({ date: "2026-11-01" });
  assert.deepEqual(bilansCombat({ [b.id]: b, [b0.id]: b0 }).map((x) => x.date), ["2026-11-01", "2027-01-09"]);
});

test("bilan : repos imposé par la FFBoxe (règle 10)", () => {
  assert.equal(prochainCombatPossible(nouveauBilanCombat({ date: COMBAT.date, arret: "non" })), null);
  assert.equal(prochainCombatPossible(nouveauBilanCombat({ date: COMBAT.date, arret: "arbitre" })), "2027-01-20");
  assert.equal(prochainCombatPossible(nouveauBilanCombat({ date: COMBAT.date, arret: "ko" })), "2027-02-07");
});

test("bilan : conseils de reprise", () => {
  const ids = (x) => conseilsBilan(nouveauBilanCombat({ date: COMBAT.date, ...x })).map((c) => c.id);
  assert.deepEqual(ids({ reponses: { ...toutA(3), technique: 8 } }), ["bravo"]);
  assert.deepEqual(ids({}), ["bravo"], "rien de noté : pas d'alerte");
  assert.deepEqual(ids({ reponses: toutA(3) }), ["technique"]);
  assert.deepEqual(ids({ arret: "ko", reponses: toutA(3) }).slice(0, 2), ["ko", "tete"]);
  assert.deepEqual(ids({ arret: "arbitre", reponses: { ...toutA(3), technique: 8 } }), ["arret"]);
  assert.ok(ids({ reponses: { coups: 8 } }).includes("tete"));
  assert.ok(ids({ reponses: { douleur: 7 } }).includes("douleur"));
  assert.ok(ids({ reponses: { fatigue: 9 } }).includes("cardio"));
  assert.ok(ids({ reponses: { stress_pendant: 8 } }).includes("stress"));
  assert.ok(ids({ reponses: { technique: 3 } }).includes("technique"));
  const ko = conseilsBilan(nouveauBilanCombat({ date: COMBAT.date, arret: "ko" }))[0];
  assert.equal(ko.niveau, "stop");
  assert.match(ko.texte, /07\/02\/2027/);
  assert.equal(conseilsBilan(nouveauBilanCombat({ date: COMBAT.date, reponses: { fatigue: 9 } })).find((c) => c.id === "cardio").action.objectif, "endurance");
  assert.deepEqual(conseilsBilan(null), []);
});

test("bilan : comparaison avec le combat d'avant (positif = mieux)", () => {
  const a = nouveauBilanCombat({ date: "2026-11-01", reponses: { fatigue: 8, technique: 4, stress_avant: 6 } });
  const b = nouveauBilanCombat({ date: "2027-01-09", reponses: { fatigue: 5, technique: 6, stress_avant: 6, coups: 3 } });
  assert.deepEqual(comparerBilans(a, b), { fatigue: 3, technique: 2 });
  assert.deepEqual(comparerBilans(null, b), {});
});
