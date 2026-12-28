import { test } from "node:test";
import assert from "node:assert/strict";
import { planningPublic, empreinte, lireCle, envoyerPlanning, LIEN_DEPOT, LIEN_CLE } from "../src/domain/planning-github.js";

const LUNDI = new Date(2026, 11, 28, 9);
const base = { codes: { lundi: "A", mardi: "club", mercredi: "B", jeudi: null, vendredi: "C" }, maintenant: LUNDI };
const CLE = "github_pat_" + "a".repeat(30);

test("planning : seulement les jours, les séances faites et les durées", () => {
  const p = planningPublic({ ...base, reportee: "2026-12-28",
    logs: { x: { id: "x", code: "A", date: "2026-12-28", termine: true, note_libre: "secret", fatigue_avant: 8 } },
    carnet: { c: { id: "c", date: "2026-12-22", intensite: 9, notes: "secret" } },
    seances: [{ code: "A", duree_estimee_min: 36 }, { code: "B", duree_estimee_min: 47 }] });
  assert.deepEqual(Object.keys(p).sort(), ["faits", "maj", "min", "plan", "reportee", "v"]);
  assert.deepEqual(p.plan, { lundi: "A", mardi: "club", mercredi: "B", vendredi: "C" });
  assert.deepEqual(p.faits, { "2026-12-28": ["A"], "2026-12-22": ["club"] });
  assert.deepEqual(p.min, { A: 36, B: 47 });
  assert.ok(!JSON.stringify(p).includes("secret"));
});

test("planning : l'empreinte change avec le planning, pas avec l'heure", () => {
  const a = planningPublic(base), b = planningPublic({ ...base, maintenant: new Date(2026, 11, 28, 20) });
  assert.equal(empreinte(a), empreinte(b));
  assert.notEqual(empreinte(a), empreinte(planningPublic({ ...base, reportee: "2026-12-28" })));
  assert.notEqual(empreinte(a), empreinte(planningPublic({ ...base, codes: { lundi: "club" } })));
});

test("clé : seule une clé limitée est acceptée", () => {
  assert.deepEqual(lireCle(` ${CLE}\n`), { ok: true, cle: CLE });
  assert.match(lireCle("ghp_" + "a".repeat(36)).erreur, /tous tes dépôts/);
  assert.equal(lireCle("bonjour").ok, false);
});

test("liens : dépôt public et clé limitée au contenu", () => {
  assert.equal(new URL(LIEN_DEPOT).searchParams.get("visibility"), "public");
  assert.equal(new URL(LIEN_CLE).searchParams.get("contents"), "write");
  assert.ok(new URL(LIEN_CLE).searchParams.get("name").length <= 40);
});

/** Faux GitHub : répond dans l'ordre et note les appels. */
function faux(...reponses) {
  const appels = [];
  return { appels, fetch: async (url, o = {}) => { appels.push({ url, ...o }); const r = reponses.shift(); if (r instanceof Error) throw r; return { ok: r[0] < 300, status: r[0], json: async () => r[1] ?? {} }; } };
}

test("envoi : premier envoi sans sha, puis mise à jour avec le sha", async () => {
  const p = { plan: { lundi: "A" }, texte: "é" };
  const un = faux([404], [201]);
  assert.deepEqual(await envoyerPlanning(p, CLE, un), { ok: true });
  const corps = JSON.parse(un.appels[1].body);
  assert.equal(corps.sha, undefined);
  assert.deepEqual(JSON.parse(Buffer.from(corps.content, "base64").toString("utf8")), p);
  assert.equal(un.appels[1].headers.Authorization, `Bearer ${CLE}`);
  const deux = faux([200, { sha: "abc" }], [200]);
  await envoyerPlanning(p, CLE, deux);
  assert.equal(JSON.parse(deux.appels[1].body).sha, "abc");
});

test("envoi : un conflit est rejoué une seule fois, les erreurs sont dites clairement", async () => {
  assert.equal((await envoyerPlanning({}, CLE, faux([200, { sha: "a" }], [409], [200, { sha: "b" }], [200]))).ok, true);
  assert.equal((await envoyerPlanning({}, CLE, faux([200, { sha: "a" }], [409], [200, { sha: "b" }], [409]))).statut, 409);
  assert.match((await envoyerPlanning({}, CLE, faux([401]))).erreur, /expiré/);
  assert.match((await envoyerPlanning({}, CLE, faux([404], [404]))).erreur, /boxe-planning/);
  assert.match((await envoyerPlanning({}, CLE, faux(new Error("réseau")))).erreur, /connexion/);
});
