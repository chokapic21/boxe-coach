import { test } from "node:test";
import assert from "node:assert/strict";
import { medailles, idsObtenus, compte, nouveaux, FAMILLES, PALIERS } from "../src/domain/medailles.js";
import { reparer } from "../src/domain/etat.js";

const log = (id, date, extra = {}) => ({ id, date, cree: 1, code: "A", termine: true, duree_min: 40, semaine: 1, cycle: 1, blocs: [], ...extra });
const famille = (fs, id) => fs.find((f) => f.id === id);

test("aucune donnée : 7 familles, aucun médaillon, premier objectif proposé (5 raretés)", () => {
  const fs = medailles();
  assert.equal(fs.length, 7);
  assert.equal(FAMILLES.every((f) => f.seuils.length === PALIERS.length && f.titres.length === PALIERS.length), true);
  assert.deepEqual(compte(fs), { obtenus: 0, total: 35 });
  for (const f of fs) { assert.equal(f.niveau, 0); assert.equal(f.palier, null); assert.equal(f.prochain.palier, "commun"); }
  assert.equal(famille(fs, "seances").prochain.texte, "Encore 1 séance");
  assert.equal(famille(fs, "temps").prochain.texte, "Encore 1 h");
  assert.equal(famille(fs, "regularite").prochain.texte, "Entraîne-toi 2 semaines d'affilée");
  assert.equal(famille(fs, "programme").prochain.texte, "Termine une séance de la semaine 2");
});

test("séances : seules les séances terminées et non supprimées comptent, avec la date du palier", () => {
  const logs = {
    a: log("a", "2026-12-01"), b: log("b", "2026-12-03"),
    c: { ...log("c", "2026-12-05"), termine: false }, d: { ...log("d", "2026-12-06"), supprime: true },
  };
  const f = famille(medailles({ logs }), "seances");
  assert.equal(f.valeur, 2);
  assert.equal(f.niveau, 1);
  assert.deepEqual(f.paliers[0], { id: "seances-commun", palier: "commun", nom: "Premier round", seuil: 1, obtenu: true, date: "2026-12-01" });
  assert.equal(f.prochain.texte, "Encore 3 séances");
});

test("temps : cumul des minutes, palier daté au moment où le seuil est franchi", () => {
  const logs = { a: log("a", "2026-12-01", { duree_min: 35 }), b: log("b", "2026-12-02", { duree_min: 30 }), c: log("c", "2026-12-04", { duree_min: 20 }) };
  const f = famille(medailles({ logs }), "temps");
  assert.equal(f.valeur, 85);
  assert.equal(f.paliers[0].date, "2026-12-02");
  assert.equal(f.prochain.texte, "Encore 3 h 35");
});

test("régularité : meilleure série gardée même si la série en cours est cassée", () => {
  // 3 semaines d'affilée en novembre (séance, club, pro), un trou, puis une semaine isolée.
  const logs = { a: log("a", "2026-11-03") };
  const carnet = { c: { date: "2026-11-12", intensite: 6 }, x: { date: "2026-11-19", absent: true } };
  const pratiques = { p: { date: "2026-11-18", exercice_id: "x", note: 5 } };
  const logs2 = { ...logs, b: log("b", "2026-12-08") };
  const f = famille(medailles({ logs: logs2, carnet, pratiques }), "regularite");
  assert.equal(f.valeur, 3);
  assert.equal(f.niveau, 1);
  assert.equal(f.paliers[0].date, "2026-11-09", "série de 2 atteinte la semaine du 9 nov.");
  assert.equal(f.prochain.texte, "Tiens 4 semaines d'affilée (record : 3)");
});

test("club : les absences ne comptent pas", () => {
  const carnet = { a: { date: "2026-12-01" }, b: { date: "2026-12-02", absent: true, supprime: true }, c: { date: "2026-12-03", absent: true } };
  assert.equal(famille(medailles({ carnet }), "club").valeur, 1);
});

test("technique : seules les techniques au niveau « Maîtrisé »", () => {
  const maitrise = {
    "m-jab": { technique_id: "jab", niveau: 3, date: "2026-12-01" },
    "m-direct": { technique_id: "direct", niveau: 2, date: "2026-12-02" },
    "m-crochet": { technique_id: "crochet", niveau: 3, date: "2026-12-03", supprime: true },
  };
  const f = famille(medailles({ maitrise }), "technique");
  assert.equal(f.valeur, 1);
  assert.equal(f.paliers[0].nom, "Premier coup maîtrisé");
  assert.equal(f.prochain.texte, "Encore 2 techniques");
});

test("programme : rang = semaine + 8 par cycle passé ; mythique au bout du 2e cycle", () => {
  const logs = { a: log("a", "2026-10-01", { semaine: 4 }), b: log("b", "2026-11-01", { semaine: 8 }), c: log("c", "2026-12-01", { semaine: 3, cycle: 2 }) };
  let f = famille(medailles({ logs }), "programme");
  assert.equal(f.valeur, 11);
  assert.equal(f.niveau, 3);
  assert.equal(f.paliers[1].date, "2026-10-01");
  assert.equal(f.paliers[2].date, "2026-11-01");
  assert.equal(f.prochain.texte, "Termine une séance de la semaine 4 du cycle 2");
  f = famille(medailles({ logs: { ...logs, d: log("d", "2026-12-20", { semaine: 8, cycle: 2 }) } }), "programme");
  assert.equal(f.niveau, 5);
  assert.equal(f.palier, "mythique");
  assert.equal(f.prochain, null);
});

test("pros : tous les paliers et le compte global", () => {
  const pratiques = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, { date: `2026-11-${String(i + 1).padStart(2, "0")}`, exercice_id: "x", note: 5 }]));
  const fs = medailles({ pratiques });
  const f = famille(fs, "pros");
  assert.equal(f.niveau, 4);
  assert.equal(f.paliers[3].date, "2026-11-30");
  assert.equal(f.prochain.texte, "Encore 30 exercices");
  // Les exercices des pros comptent aussi pour la régularité (6 semaines d'affilée → rare).
  assert.equal(famille(fs, "regularite").niveau, 2);
  assert.deepEqual(idsObtenus(fs), ["regularite-commun", "regularite-rare", "pros-commun", "pros-rare", "pros-epique", "pros-legendaire"]);
  assert.deepEqual(compte(fs), { obtenus: 6, total: 35 });
});

test("nouveaux : rien la première fois (vues = null), puis seulement les nouveaux", () => {
  const fs = medailles({ logs: { a: log("a", "2026-12-01") } });
  assert.deepEqual(nouveaux(fs, null), []);
  assert.deepEqual(nouveaux(fs, ["seances-commun"]), []);
  const n = nouveaux(fs, []);
  assert.equal(n.length, 1);
  assert.equal(n[0].id, "seances-commun");
  assert.equal(n[0].famille, "Séances");
});

test("état : medailles_vues par défaut à null, valeur illisible remise à null", () => {
  assert.equal(reparer({}).profil.medailles_vues, null);
  assert.equal(reparer({ profil: { medailles_vues: "x" } }).profil.medailles_vues, null);
  assert.deepEqual(reparer({ profil: { medailles_vues: ["seances-commun"] } }).profil.medailles_vues, ["seances-commun"]);
});
