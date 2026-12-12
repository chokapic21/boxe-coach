// Idées 11 à 15 (12 déc.) : prochaine séance, mot du coach, séance faite sans l'app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { prochaineSeance, motDuCoach, etatSemaine } from "../src/domain/coach.js";
import { seanceSansApp } from "../src/domain/etat.js";

const codes = { mardi: "club", mercredi: "C", jeudi: "club", vendredi: "A", dimanche: "B" };
const log = (id, code, date, notes = [], o = {}) => ({ id, code, semaine: 1, date, termine: true, cree: Date.parse(date), blocs: notes.map((n, i) => ({ index: i, type: "technique", exercice_id: "shadow", cible: 4, note: n, def: { type: "technique", format: "2 rounds de 2 min, repos 1 min" } })), ...o });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("prochaine séance : le prochain jour prévu de la semaine", () => {
  const p = prochaineSeance({ codes, logs: {}, semaine: 1, aujourdhui: new Date(2026, 11, 15) }); // mardi
  assert.equal(p.code, "C"); assert.equal(iso(p.date), "2026-12-16");
});

test("prochaine séance : séance déjà faite sautée, jusqu'à dimanche", () => {
  const logs = { a: log("a", "A", "2026-12-18") };
  const p = prochaineSeance({ codes, logs, semaine: 1, aujourdhui: new Date(2026, 11, 18) }); // vendredi
  assert.equal(p.code, "B"); assert.equal(iso(p.date), "2026-12-20");
});

test("prochaine séance : dimanche soir, B manquée → à rattraper lundi", () => {
  const logs = { a: log("a", "A", "2026-12-18") };
  const p = prochaineSeance({ codes, logs, semaine: 1, aujourdhui: new Date(2026, 11, 20) });
  assert.deepEqual([p.code, p.rattrapage, iso(p.date)], ["B", true, "2026-12-21"]);
});

test("prochaine séance : semaine finie → 1re séance de la semaine suivante", () => {
  const logs = { a: log("a", "A", "2026-12-18"), b: log("b", "B", "2026-12-20") };
  const p = prochaineSeance({ codes, logs, semaine: 1, aujourdhui: new Date(2026, 11, 20) });
  assert.deepEqual([p.code, p.nouvelleSemaine, iso(p.date)], ["C", true, "2026-12-23"]);
});

test("mot du coach : plus dur que prévu, pile dans la cible, plus facile", () => {
  assert.equal(motDuCoach(log("x", "A", "2026-12-18", [7, 7])).lignes[0].type, "trop-dur");
  assert.equal(motDuCoach(log("x", "A", "2026-12-18", [4, 5])).lignes[0].type, "juste");
  assert.equal(motDuCoach(log("x", "A", "2026-12-18", [1, 2])).lignes[0].type, "trop-facile");
  assert.equal(motDuCoach(log("x", "A", "2026-12-18", [])).lignes[0].type, "sans-note");
});

test("mot du coach : signale l'exercice qui peut monter d'un cran, et la douleur", () => {
  const l1 = log("a", "A", "2026-12-16", [5]), l2 = log("b", "A", "2026-12-18", [5], { douleur: true });
  const m = motDuCoach(l2, { a: l1, b: l2 });
  assert.ok(m.lignes.some((x) => x.type === "monter" && x.exercice_id === "shadow"));
  assert.ok(m.lignes.some((x) => x.type === "douleur")); assert.equal(m.ton, "alerte");
});

test("séance faite sans l'app : comptée dans la semaine, une note pour chaque exercice", () => {
  const seance = { id: "s1-a", code: "A", titre: "Technique", duree_estimee_min: 36, blocs: [{ type: "echauffement", difficulte_cible: 2 }, { type: "technique", exercice_id: "shadow", difficulte_cible: 4 }, { type: "retour_calme", difficulte_cible: 1 }] };
  const l = seanceSansApp({ seance, semaine: 1, date: "2026-12-18", note: 6 });
  assert.equal(l.termine, true); assert.equal(l.sans_app, true);
  // Cibles 2 et 4 (moyenne 3), note globale 6 : chaque exercice 3 crans au-dessus de sa cible.
  assert.deepEqual(l.blocs.map((b) => b.note), [5, 7, null], "le retour au calme n'est pas noté");
  const juste = seanceSansApp({ seance, semaine: 1, date: "2026-12-18", note: 3 });
  assert.deepEqual(juste.blocs.map((b) => b.note), [2, 4, null], "note dans la moyenne visée : chaque exercice à sa cible");
  assert.equal(etatSemaine({ [l.id]: l }, 1).A, true);
});

test("rappels : un événement par séance et par jour de club, chaque semaine, avec alerte", async () => {
  const { calendrierIcs } = await import("../src/domain/rappels.js");
  const ics = calendrierIcs({ codes, heure: "18:30", url: "https://exemple.test/", maintenant: new Date(2026, 11, 14, 9) });
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 5, "A, B, C + 2 jours de club");
  assert.match(ics, /DTSTART:20261218T183000\r\nDTEND:20261218T191500\r\nRRULE:FREQ=WEEKLY;BYDAY=FR\r\nSUMMARY:Boxe : séance Tech \(technique\)/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=TU\r\nSUMMARY:Boxe : noter le cours du club/);
  assert.equal((ics.match(/BEGIN:VALARM/g) ?? []).length, 5);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "lignes terminées par CRLF");
  assert.match(calendrierIcs({ codes, club: false }), /^(?![\s\S]*club)/, "sans rappel de club si décoché");
});

test("mot du coach : pas de « round de plus » sur un footing en minutes", () => {
  const f = (id, date) => ({ id, code: "C", semaine: 1, date, termine: true, cree: Date.parse(date), blocs: [{ index: 0, type: "cardio", exercice_id: "footing", cible: 4, note: 3, def: { type: "cardio", format: "20 min" } }] });
  const a = f("a", "2026-12-16"), b = f("b", "2026-12-23");
  assert.ok(!motDuCoach(b, { a, b }).lignes.some((x) => x.type === "monter"));
});
