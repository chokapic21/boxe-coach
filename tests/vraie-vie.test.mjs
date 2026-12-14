// Cas de la vraie vie (analyse du 12 déc.) : séance finie après minuit, changement de semaine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateDeFin } from "../src/domain/etat.js";
import { seancesAArchiver, etatSemaine, planDuJour } from "../src/domain/coach.js";

const log = (o) => ({ id: o.id, code: o.code, semaine: o.semaine, date: o.date, termine: true, cree: Date.parse(o.date + "T18:00:00"), blocs: [], ...o });

test("séance commencée à 23 h 30, finie à 0 h 20 : elle compte pour la veille", () => {
  const l = { date: "2026-12-11", cree: new Date(2026, 11, 11, 23, 30).getTime() };
  assert.equal(dateDeFin(l, new Date(2026, 11, 12, 0, 20)), "2026-12-11");
});

test("séance reprise le lendemain soir : elle compte pour le jour où elle est finie", () => {
  const l = { date: "2026-12-11", cree: new Date(2026, 11, 11, 19, 0).getTime() };
  assert.equal(dateDeFin(l, new Date(2026, 11, 12, 19, 0)), "2026-12-12");
});

test("séance sans date de début connue : date du jour", () => {
  assert.equal(dateDeFin({}, new Date(2026, 11, 12, 10, 0)), "2026-12-12");
});

test("revenir en semaine 1 après une pause : la semaine repart de zéro", () => {
  const logs = Object.fromEntries([
    log({ id: "a", code: "A", semaine: 1, date: "2026-11-02" }),
    log({ id: "b", code: "B", semaine: 1, date: "2026-11-04" }),
    log({ id: "c", code: "A", semaine: 2, date: "2026-11-09" }),
    log({ id: "d", code: "B", semaine: 1, date: "2026-10-01", semaine_archivee: true }),
  ].map((l) => [l.id, l]));
  const aArchiver = seancesAArchiver(logs, 1).map((l) => l.id).sort();
  assert.deepEqual(aArchiver, ["a", "b"]);
  // Avant : la semaine 1 paraît déjà finie et l'accueil propose de passer à la suite.
  const codes = { lundi: "A", mercredi: "B", samedi: "C" };
  assert.equal(planDuJour({ codes, logs, semaine: 1, aujourdhui: new Date(2027, 0, 4) }).type, "passer");
  // Après archivage : on refait la séance A.
  for (const l of seancesAArchiver(logs, 1)) logs[l.id] = { ...l, semaine_archivee: true };
  assert.equal(etatSemaine(logs, 1).complete, false);
  const plan = planDuJour({ codes, logs, semaine: 1, aujourdhui: new Date(2027, 0, 4) });
  assert.equal(plan.type, "seance"); assert.equal(plan.code, "A");
});
