import { test } from "node:test";
import assert from "node:assert/strict";
import { fichierSauvegarde, lireSauvegarde, resumeEtat, texteResume } from "../src/domain/sauvegarde.js";
import { etatVide, fusionner, reparer, VERSION_ETAT } from "../src/domain/etat.js";
import { Store, stockageLocal, CLE_LOCALE, PREFIXE_COPIE } from "../src/store/store.js";

const memoire = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

/** Un état V4 réaliste : séances (dont une supprimée), carnet, pratiques. */
function etatV4() {
  const e = etatVide();
  e.profil = { ...e.profil, prenom: "Test", jours_club: ["mardi", "jeudi"], semaine: 3, maj: 10 };
  e.logs = {
    s1: { id: "s1", code: "A", semaine: 1, date: "2026-12-01", termine: true, cree: 1, maj: 1, fatigue_avant: 3, blocs: [{ index: 0, type: "technique", cible: 4, note: 5, resultats: {} }] },
    s2: { id: "s2", code: "B", semaine: 1, date: "2026-12-03", termine: true, cree: 2, maj: 2, blocs: [{ index: 0, type: "test", cible: 9, note: 9, resultats: { "test-pompes": 18 } }] },
    s3: { id: "s3", code: "A", semaine: 2, date: "2026-12-05", termine: true, supprime: true, cree: 3, maj: 3, blocs: [] },
  };
  e.carnet = { c1: { id: "c1", date: "2026-12-02", intensite: 8, duree_min: 90, travaux: ["sac"], combos: ["1-2"], notes: "", cree: 4, maj: 4 } };
  e.pratiques = { p1: { id: "p1", exercice_id: "appuis-danses", niveau: 1, note: 6, date: "2026-12-04", cree: 5, maj: 5 } };
  return e;
}

test("résumé : compte les séances terminées, le club et les pratiques, sans les supprimés", () => {
  const r = resumeEtat(etatV4());
  assert.deepEqual(r, { seances: 2, club: 1, pratiques: 1 });
  assert.equal(texteResume(r), "2 séances, 1 cours de club, 1 exercice des pros");
});

test("fichier : nom daté, et l'aller-retour fichier → lecture ne perd rien", () => {
  const e = etatV4();
  const f = fichierSauvegarde(e, new Date(2026, 11, 11, 15, 0));
  assert.equal(f.nom, "boxe-coach-sauvegarde-2026-12-11.json");
  const r = lireSauvegarde(f.texte);
  assert.ok(r.ok);
  assert.deepEqual(r.etat, reparer(e));
});

test("une sauvegarde copiée-collée de la V4 (sans en-tête) se lit toujours", () => {
  const r = lireSauvegarde(JSON.stringify(etatV4()));
  assert.ok(r.ok);
  assert.equal(r.resume.seances, 2);
});

test("un fichier V5 reste lisible par la logique V4 (les champs en plus sont ignorés)", () => {
  const brut = JSON.parse(fichierSauvegarde(etatV4()).texte);
  assert.equal(brut.app, "boxe-coach");
  const r = reparer(brut);
  assert.equal(r.app, undefined);
  assert.equal(Object.keys(r.logs).length, 3);
});

test("textes refusés : illisible, vide, tableau, JSON d'autre chose", () => {
  for (const t of ["", "pas du json", "[]", "42", '{"nom":"autre appli"}', "null"]) {
    assert.equal(lireSauvegarde(t).ok, false, t);
  }
});

test("restaurer fusionne : aucune donnée locale ni sauvegardée n'est perdue", () => {
  const ls = memoire();
  const store = new Store({ local: stockageLocal(ls), maintenant: () => 100 });
  store.enregistrerLog({ id: "local1", code: "C", semaine: 3, date: "2026-12-10", termine: true, cree: 50, blocs: [] });
  const r = lireSauvegarde(fichierSauvegarde(etatV4()).texte);
  store.importer(r.etat);
  assert.deepEqual(store.resume(), { seances: 3, club: 1, pratiques: 1 });
  assert.ok(store.logs.s3.supprime, "une séance supprimée reste supprimée");
  // Et c'est bien enregistré sur l'appareil.
  assert.equal(Object.keys(JSON.parse(ls.getItem(CLE_LOCALE)).logs).length, 4);
});

test("restaurer garde une copie de l'état d'avant", () => {
  const ls = memoire();
  const store = new Store({ local: stockageLocal(ls), maintenant: () => Date.UTC(2026, 11, 11) });
  store.majProfil({ prenom: "Avant" });
  store.importer(etatV4());
  const c = store.copie("avant-restauration");
  assert.equal(c.etat.profil.prenom, "Avant");
  assert.equal(c.le, "2026-12-11T00:00:00.000Z");
  assert.equal(Object.keys(c.etat.logs).length, 0);
});

test("restaurer sur un téléphone neuf : les réglages de la sauvegarde reviennent", () => {
  let t = 1000;
  const store = new Store({ local: stockageLocal(memoire()), maintenant: () => ++t });
  store.majProfil({ onboarding_fait: true, jours_club: [] }); // accueil refait sur le nouveau téléphone
  store.importer(etatV4());
  assert.equal(store.profil.prenom, "Test");
  assert.deepEqual(store.profil.jours_club, ["mardi", "jeudi"]);
  assert.equal(store.profil.semaine, 3);
  assert.ok(store.profil.onboarding_fait);
  assert.ok(store.profil.maj > 1000, "le profil restauré est le plus récent, il sera recopié partout");
});

test("une sauvegarde sans profil réglé ne remplace pas les réglages actuels", () => {
  const store = new Store({ local: stockageLocal(memoire()) });
  store.majProfil({ prenom: "Garde-moi", onboarding_fait: true });
  const sansProfil = etatV4();
  sansProfil.profil = { ...etatVide().profil };
  store.importer(sansProfil);
  assert.equal(store.profil.prenom, "Garde-moi");
});

test("restaurer deux fois la même sauvegarde ne crée pas de doublons", () => {
  const store = new Store({ local: stockageLocal(memoire()) });
  store.importer(etatV4());
  store.importer(etatV4());
  assert.deepEqual(store.resume(), { seances: 2, club: 1, pratiques: 1 });
});

test("données d'une version plus ancienne : copie intacte gardée avant lecture, une seule fois", () => {
  const ancien = { ...etatV4(), version: VERSION_ETAT - 1, champ_inconnu: "gardé tel quel" };
  const ls = memoire({ [CLE_LOCALE]: JSON.stringify(ancien) });
  const s1 = new Store({ local: stockageLocal(ls) });
  const cle = `${PREFIXE_COPIE}avant-v${VERSION_ETAT}`;
  const copie = JSON.parse(ls.getItem(cle));
  assert.deepEqual(copie.etat, ancien);
  assert.equal(Object.keys(s1.logs).length, 3);
  s1.majProfil({ prenom: "Après" });
  ls.setItem(CLE_LOCALE, JSON.stringify({ ...JSON.parse(ls.getItem(CLE_LOCALE)), version: VERSION_ETAT - 1 }));
  new Store({ local: stockageLocal(ls) });
  assert.deepEqual(JSON.parse(ls.getItem(cle)).etat, ancien, "la première copie n'est jamais écrasée");
});

test("données à jour : pas de copie de migration", () => {
  const ls = memoire({ [CLE_LOCALE]: JSON.stringify(etatV4()) });
  new Store({ local: stockageLocal(ls) });
  assert.equal([...ls.m.keys()].filter((k) => k.startsWith(PREFIXE_COPIE)).length, 0);
});

test("stockage plein : la copie échoue sans bloquer la restauration", () => {
  const ls = memoire();
  const plein = { ...ls, setItem: (k, v) => { if (k.startsWith(PREFIXE_COPIE)) throw new Error("QuotaExceeded"); ls.setItem(k, v); } };
  const store = new Store({ local: stockageLocal(plein) });
  store.importer(etatV4());
  assert.equal(store.resume().seances, 2);
});

test("fusion sûre : la version la plus récente d'une même séance gagne, dans les deux sens", () => {
  const a = etatV4();
  const b = structuredClone(a);
  b.logs.s1 = { ...b.logs.s1, commentaire: "modifié", maj: 99 };
  assert.equal(fusionner(a, b).logs.s1.commentaire, "modifié");
  assert.equal(fusionner(b, a).logs.s1.commentaire, "modifié");
});
