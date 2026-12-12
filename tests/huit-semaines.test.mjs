// Simulation de 8 semaines d'utilisation, jour par jour, avec la vraie règle de l'accueil (planDuJour).
// Club mardi et jeudi : le planning met le footing (C) le mercredi, A le vendredi, B le dimanche.
import { test } from "node:test";
import assert from "node:assert/strict";
import programme from "../src/data/programme.json" with { type: "json" };
import { programmePourProfil } from "../src/domain/programme.js";
import { planDuJour, etatSemaine } from "../src/domain/coach.js";
import { etatVide } from "../src/domain/etat.js";
import { dateISO, nomJour } from "../src/domain/jours.js";

function simuler({ joursClub, rate = () => false, footing = true }) {
  const profil = { ...etatVide().profil, jours_club: joursClub };
  const codes = programmePourProfil(programme, profil).semaine_type.codes;
  const logs = {};
  let semaine = 1, n = 0;
  const journal = [];
  for (let j = 0; j < 56; j++) {
    const d = new Date(2026, 11, 14 + j);
    let plan = planDuJour({ codes, logs, semaine, aujourdhui: d });
    if (plan.type === "passer" && semaine < 8) { semaine++; plan = planDuJour({ codes, logs, semaine, aujourdhui: d }); }
    journal.push({ iso: dateISO(d), jour: nomJour(d), code: codes[nomJour(d)], semaine, plan });
    // L'utilisateur fait ce que l'accueil met en avant (séance du jour ou à rattraper), pas les séances « en option » des jours de repos.
    if (plan.type === "seance" && plan.statut !== "option" && !rate(semaine, nomJour(d), plan) && (plan.code !== "C" || footing)) {
      n++;
      logs[`l${n}`] = { id: `l${n}`, code: plan.code, semaine, date: dateISO(d), termine: true };
    }
  }
  return { codes, journal, semaine, logs };
}

test("8 semaines sans accroc : le programme est fini en 8 semaines, footing compris", () => {
  const { journal, semaine, logs } = simuler({ joursClub: ["mardi", "jeudi"] });
  assert.equal(semaine, 8);
  assert.ok(etatSemaine(logs, 8).complete, "semaine 8 terminée le dimanche de la 8e semaine");
  for (let s = 1; s <= 8; s++) assert.ok(etatSemaine(logs, s).C, `footing proposé et fait en semaine ${s}`);
  // Jamais de séance de boxe proposée en avance comme un retard.
  for (const e of journal) if (e.plan.type === "seance" && e.plan.statut === "rattrapage") assert.fail(`rattrapage inattendu le ${e.iso}`);
});

test("8 semaines avec une séance ratée : rattrapée le lundi, aucune semaine perdue", () => {
  const { journal, semaine, logs } = simuler({ joursClub: ["mardi", "jeudi"], rate: (s, jour, p) => s === 3 && ["vendredi", "samedi"].includes(jour) && p.code === "A" });
  const lundi = journal.find((e) => e.iso === "2027-01-04");
  assert.deepEqual([lundi.plan.type, lundi.plan.code, lundi.plan.statut], ["seance", "A", "rattrapage"]);
  const mardi = journal.find((e) => e.iso === "2027-01-05");
  assert.equal(mardi.semaine, 4, "dès le lendemain du rattrapage, la semaine 4 commence");
  // Aucun jour de séance prévu (A, B, C) ne reste sans proposition, sauf si une séance est déjà faite ce jour-là.
  for (const e of journal) {
    if (["A", "B", "C"].includes(e.code) && e.plan.type === "rien" && !e.plan.dejaFaite && !(e.code === "C" && e.plan.es.C)) {
      assert.fail(`« Repos » un jour de séance : ${e.iso} (${e.code}, semaine ${e.semaine})`);
    }
  }
  assert.equal(semaine, 8, "la semaine ratée ne fait pas prendre de retard sur le calendrier");
  assert.ok(etatSemaine(logs, 8).A && etatSemaine(logs, 8).B);
});

test("8 semaines sans club (planning A lundi, B mercredi, C vendredi) : même rythme", () => {
  const { semaine, logs } = simuler({ joursClub: [] });
  assert.equal(semaine, 8);
  assert.ok(etatSemaine(logs, 8).complete);
});

// Semaine refaite après des séances trop dures : conseil retiré et séances allégées.
import { conseils } from "../src/domain/coach.js";
import { allegementDuJour, alleger } from "../src/domain/carnet.js";

test("semaine refaite : le conseil « trop dur » disparaît et les séances sont allégées", () => {
  const dur = (id, date, archivee = false) => ({ id, code: id.startsWith("a") ? "A" : "B", semaine: 5, date, termine: true, semaine_archivee: archivee, blocs: [{ exercice_id: "shadow", note: 9, difficulte_cible: 5, cible: 5 }] });
  const profil = { ...etatVide().profil, semaine: 5 };
  const avant = { a1: dur("a1", "2027-01-22"), b1: dur("b1", "2027-01-24") };
  assert.ok(conseils({ logs: avant, profil, aujourdhui: new Date(2027, 0, 25) }).some((c) => c.id === "trop-dur"), "trop dur avant de refaire");
  const apres = { a1: dur("a1", "2027-01-22", true), b1: dur("b1", "2027-01-24", true) };
  assert.ok(!conseils({ logs: apres, profil, aujourdhui: new Date(2027, 0, 26) }).some((c) => c.id === "trop-dur"), "plus de conseil pendant la semaine refaite");

  assert.equal(allegementDuJour({ carnet: {}, profil, aujourdhui: new Date(2027, 0, 29) }), null);
  const r = allegementDuJour({ carnet: {}, profil: { ...profil, semaine_allegee: 5 }, aujourdhui: new Date(2027, 0, 29) });
  assert.match(r.texte, /un round et un tour de circuit en moins/);
  assert.equal(allegementDuJour({ carnet: {}, profil: { ...profil, semaine: 6, semaine_allegee: 5 } }), null, "la semaine suivante est normale");
  const s5a = programme.semaines[4].seances[0];
  const legere = alleger(s5a, r);
  assert.ok(legere.duree_estimee_min < s5a.duree_estimee_min);
});

// --- Après la semaine 8 : cycle 2 (semaines 5 à 8 avec un cran de plus), choix de l'utilisateur du 11 déc. ---
import { suiteDuProgramme, programmeDuCycle, programmeAjuste, renfortDuCycle } from "../src/domain/progression.js";

test("suite du programme : semaine suivante, puis cycle 2 à la semaine 5 après la 8", () => {
  assert.deepEqual(suiteDuProgramme({ semaine: 3, cycle: 1 }), { semaine: 4, cycle: 1, nouveauCycle: false });
  assert.deepEqual(suiteDuProgramme({ semaine: 8, cycle: 1 }), { semaine: 5, cycle: 2, nouveauCycle: true });
  assert.deepEqual(suiteDuProgramme({ semaine: 8, cycle: 2 }), { semaine: 5, cycle: 3, nouveauCycle: true });
  assert.deepEqual(suiteDuProgramme({ semaine: 8 }), { semaine: 5, cycle: 2, nouveauCycle: true }, "ancien profil sans cycle");
  assert.equal(renfortDuCycle(1), 0);
  assert.equal(renfortDuCycle(2), 1);
  assert.equal(renfortDuCycle(5), 2, "jamais plus de 2 crans");
});

test("cycle 2 : semaines 5 à 8 plus dures, semaines 1 à 4 et tests inchangés", () => {
  const prog = programmePourProfil(programme, etatVide().profil);
  assert.equal(programmeDuCycle(prog, 1), prog, "cycle 1 = programme de base");
  const c2 = programmeDuCycle(prog, 2);
  for (const s of c2.semaines) {
    const base = prog.semaines[s.numero - 1];
    if (s.numero < 5) { assert.equal(s, base); continue; }
    let renforces = 0;
    s.seances.forEach((se, i) => {
      se.blocs.forEach((b, k) => {
        const b0 = base.seances[i].blocs[k];
        if (b.type === "test") assert.deepEqual(b, b0, "les tests ne changent pas");
        if (b.renfort) {
          renforces++;
          assert.equal(b.renfort, 1);
          assert.equal(Number(b.format.match(/^\d+/)[0]), Number(b0.format.match(/^\d+/)[0]) + 1);
          assert.equal(b.ajuste, undefined, "le renfort n'est pas compté comme un ajustement du coach");
        }
      });
      if (se.code !== "C") assert.ok(se.duree_estimee_min >= base.seances[i].duree_estimee_min);
    });
    assert.ok(renforces > 0, `semaine ${s.numero} renforcée`);
  }
  // Les ajustements du coach s'ajoutent au renfort.
  const k = c2.semaines[4].seances[0].blocs.findIndex((x) => x.renfort);
  const b = c2.semaines[4].seances[0].blocs[k];
  const cle = b.type === "circuit" ? "circuit" : `${b.type}:${b.exercice_id}`;
  const aj = programmeAjuste(c2, { [cle]: { delta: 1 } }).semaines[4].seances[0].blocs[k];
  assert.equal(Number(aj.format.match(/^\d+/)[0]), Number(b.format.match(/^\d+/)[0]) + 1);
  assert.equal(aj.renfort, 1);
});

test("12 semaines : après la semaine 8, le cycle 2 reprend en semaine 5 sans semaine perdue", () => {
  const profil = { ...etatVide().profil, jours_club: ["mardi", "jeudi"] };
  const codes = programmePourProfil(programme, profil).semaine_type.codes;
  const logs = {};
  let semaine = 1, cycle = 1, n = 0;
  for (let j = 0; j < 84; j++) {
    const d = new Date(2026, 11, 14 + j);
    let plan = planDuJour({ codes, logs, semaine, aujourdhui: d });
    if (plan.type === "passer") {
      const suite = suiteDuProgramme({ semaine, cycle });
      // Même archivage que l'accueil : les semaines 5 à 8 du cycle d'avant ne comptent plus.
      if (suite.nouveauCycle) for (const l of Object.values(logs)) if (l.semaine >= suite.semaine) l.semaine_archivee = true;
      ({ semaine, cycle } = suite);
      plan = planDuJour({ codes, logs, semaine, aujourdhui: d });
      if (suite.nouveauCycle) {
        assert.equal(dateISO(d), "2027-02-08", "cycle 2 proposé le lundi qui suit la 8e semaine");
        assert.notEqual(plan.type, "passer", "la semaine 5 du cycle 2 repart de zéro");
      }
    }
    if (plan.type === "seance" && plan.statut !== "option") logs[`l${++n}`] = { id: `l${n}`, code: plan.code, semaine, date: dateISO(d), termine: true };
  }
  assert.equal(cycle, 2);
  assert.equal(semaine, 8);
  assert.ok(etatSemaine(logs, 8).complete, "semaine 8 du cycle 2 finie au bout de 12 semaines");
});

// --- 6e analyse : conseils périmés au changement de cycle, reprise après une coupure ---
import { conseils as conseilsCoach } from "../src/domain/coach.js";

test("nouveau cycle : un vieux « trop dur » de la semaine 4 ne revient pas", () => {
  const log = (id, semaine, date, note, archivee = false) => ({ id, code: "A", semaine, date, termine: true, cree: 0, semaine_archivee: archivee, blocs: [{ type: "technique", note, cible: 5 }] });
  const logs = {
    a: log("a", 4, "2027-01-15", 8), b: log("b", 4, "2027-01-17", 8),
    c: log("c", 8, "2027-02-05", 5, true), d: log("d", 8, "2027-02-07", 5, true),
  };
  const ids = conseilsCoach({ logs, profil: { jours_club: [] }, aujourdhui: new Date(2027, 1, 8) }).map((c) => c.id);
  assert.ok(!ids.includes("trop-dur"), ids.join());
  // Deux nouvelles séances trop dures dans le cycle 2 : le conseil revient.
  logs.e = log("e", 5, "2027-02-10", 8); logs.f = log("f", 5, "2027-02-12", 8);
  assert.ok(conseilsCoach({ logs, profil: { jours_club: [] }, aujourdhui: new Date(2027, 1, 13) }).some((c) => c.id === "trop-dur"));
});

test("reprise après 10 jours sans séance : la séance est allégée", () => {
  const logs = { a: { id: "a", code: "A", semaine: 2, date: "2026-12-25", termine: true } };
  assert.equal(allegementDuJour({ carnet: {}, profil: {}, logs, aujourdhui: new Date(2027, 0, 3) }), null, "9 jours : normal");
  const r = allegementDuJour({ carnet: {}, profil: {}, logs, aujourdhui: new Date(2027, 0, 8) });
  assert.equal(r.reprise, 14);
  assert.match(r.texte, /Reprise après 14 jours/);
  assert.equal(allegementDuJour({ carnet: {}, profil: {}, logs: {}, aujourdhui: new Date(2027, 0, 8) }), null, "première séance : normale");
});

test("cycle 2 progressif : un exercice sur deux prend un cran, tous au cycle 3", async () => {
  const { renfortBloc } = await import("../src/domain/progression.js");
  assert.deepEqual([0, 1, 2, 3].map((k) => renfortBloc(2, k)), [0, 1, 0, 1]);
  assert.deepEqual([0, 1, 2, 3].map((k) => renfortBloc(3, k)), [1, 1, 1, 1]);
  assert.deepEqual([0, 1].map((k) => renfortBloc(9, k)), [2, 2], "jamais plus de 2 crans");
  const prog = programmePourProfil(programme, etatVide().profil);
  const b5 = (p) => p.semaines[4].seances.find((x) => x.code === "B").duree_estimee_min;
  const avant = b5(prog), c2 = b5(programmeDuCycle(prog, 2)), c3 = b5(programmeDuCycle(prog, 3));
  assert.ok(c2 > avant && c3 > c2, `durées ${avant} → ${c2} → ${c3}`);
  assert.ok(c2 - avant <= (c3 - avant) * 0.75, "le cycle 2 monte moins d'un coup que le cycle 3");
});
