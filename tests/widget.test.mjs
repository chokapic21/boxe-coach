// Widget iPhone via Scriptable : le script copié est exécuté ici avec une imitation de l'API Scriptable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { donneesWidget as donneesBrutes, scriptWidget, lienMiseAJour, MARQUE_DONNEES } from "../src/domain/widget.js";
import { planifier } from "../src/domain/programme.js";
import { phaseCombat } from "../src/domain/combat.js";
import { ajouterJours, dateISO } from "../src/domain/jours.js";

const MODELE = readFileSync(new URL("../src/widget/widget-scriptable.txt", import.meta.url), "utf8");
const { codes } = planifier(["mardi", "jeudi"]); // club mar/jeu → C mer, A ven, B dim
const LUNDI = new Date(2026, 11, 14, 10, 0); // lundi 14 déc. 2026, 10 h
const le = (n, h = 10) => new Date(2026, 11, 14 + n, h, 0);
const donneesWidget = (o) => donneesBrutes({ maintenant: LUNDI, ...o });

/** Imitation minimale de Scriptable : enregistre ce qui est dessiné. */
function scriptable({ runsInWidget = true, widgetFamily = "small", maintenant = LUNDI, fichiers = {}, parametres = {} } = {}) {
  const textes = [], journal = { textes, fichiers, alertes: [] };
  const RealDate = Date;
  class FausseDate extends RealDate { constructor(...a) { super(...(a.length ? a : [maintenant.getTime()])); } static now() { return maintenant.getTime(); } }
  class Pile {
    constructor() { this.enfants = []; }
    addText(t) { const o = { t, font: null, textColor: null }; textes.push(o); this.enfants.push(o); return o; }
    addStack() { const p = new Pile(); this.enfants.push(p); return p; }
    addSpacer() {} layoutHorizontally() {} layoutVertically() {} setPadding() {} centerAlignContent() {}
  }
  class ListWidget extends Pile { presentMedium() { journal.presente = "medium"; return Promise.resolve(); } }
  const ctx = {
    Date: FausseDate, ListWidget,
    Color: class { constructor(h) { this.hex = h; } },
    Size: class { constructor(w, h) { this.w = w; this.h = h; } },
    Font: Object.assign(class { constructor(n, s) { this.nom = n; this.taille = s; } }, { boldSystemFont: (s) => ({ s }), mediumSystemFont: (s) => ({ s }) }),
    config: { runsInWidget, widgetFamily },
    args: { queryParameters: parametres },
    FileManager: { local: () => ({ documentsDirectory: () => "/docs", joinPath: (a, b) => `${a}/${b}`,
      fileExists: (c) => c in fichiers, readString: (c) => fichiers[c], writeString: (c, t) => { fichiers[c] = t; } }) },
    Alert: class { constructor() { journal.alertes.push(this); } addAction() {} present() { return Promise.resolve(0); } },
    Script: { setWidget(w) { journal.widget = w; }, complete() { journal.fini = true; } },
    console,
  };
  return { ctx, journal };
}

async function lancer(script, options) {
  const { ctx, journal } = scriptable(options);
  vm.createContext(ctx);
  await vm.runInContext(`(async () => {\n${script}\n})()`, ctx);
  return journal;
}

/** Évalue contenu() du script, sans dessiner. */
function contenu(donnees, maintenant) {
  const { ctx } = scriptable({ maintenant });
  vm.createContext(ctx);
  const sansLancement = scriptWidget(MODELE, donnees).replace("await principal();", "");
  vm.runInContext(`${sansLancement}\nglobalThis.__c = contenu(DONNEES, new Date(${maintenant.getTime()}));`, ctx);
  return JSON.parse(JSON.stringify(ctx.__c));
}

test("widget : seules la semaine type et la date du combat sont confiées au script", () => {
  const d = donneesWidget({ codes, combat: { date: "2027-02-13", format: "3x3" } });
  assert.deepEqual(d, { v: 1, maj: LUNDI.toISOString(), plan: { mardi: "club", mercredi: "C", jeudi: "club", vendredi: "A", dimanche: "B" }, combat: { date: "2027-02-13", format: "3x3" }, faits: {} });
  assert.equal(donneesWidget({ codes, combat: { date: "n'importe" } }).combat, null);
  const s = scriptWidget(MODELE, d);
  assert.ok(!s.includes(MARQUE_DONNEES));
  assert.ok(s.includes('"2027-02-13"'));
  assert.ok(!/notes|logs|historique"/.test(JSON.stringify(d)));
  assert.throws(() => scriptWidget("rien", d));
  // Un texte piégé dans les données ne peut pas sortir de la chaîne JSON.
  assert.ok(!scriptWidget(MODELE, { x: "</script>\u2028" }).includes("</script>"));
});

test("widget : prochaine séance prévue selon le jour et l'heure", () => {
  const d = donneesWidget({ codes });
  let c = contenu(d, LUNDI);
  assert.equal(c.prochaine.quand, "Demain");
  assert.equal(c.prochaine.titre, "Club");
  assert.deepEqual(c.aVenir.map((s) => s.code), ["club", "C", "club"]);
  assert.equal(c.combat, null);
  c = contenu(d, le(4)); // vendredi 10 h : Tech aujourd'hui
  assert.equal(c.prochaine.quand, "Aujourd'hui");
  assert.equal(c.prochaine.titre, "Tech");
  c = contenu(d, le(4, 21)); // vendredi 21 h : la journée est passée → dimanche
  assert.equal(c.prochaine.titre, "Phys");
  assert.equal(c.prochaine.quand, "Dim. 20/12");
  c = contenu(d, le(5)); // samedi : demain Phys
  assert.equal(c.prochaine.quand, "Demain");
  // Planning vide : rien de prévu, mais pas d'erreur.
  assert.equal(contenu({ v: 1, plan: {}, combat: null }, LUNDI).prochaine, null);
});

test("widget : compte à rebours et phases identiques à l'app", () => {
  const combat = { date: dateISO(ajouterJours(LUNDI, 60)), format: "3x2" };
  const NOMS = { avant: "Avant le camp", construction: "Construction", specifique: "Spécifique", affutage: "Affûtage", affutage2: "Affûtage", veille: "Veille du combat", jour: "Jour du combat" };
  for (let n = 0; n <= 60; n++) {
    const auj = le(n);
    const c = contenu(donneesWidget({ codes, combat }), auj);
    const p = phaseCombat(combat, auj);
    assert.equal(c.combat.jours, p.jours, `jour ${n}`);
    assert.equal(c.combat.phase, NOMS[p.id], `jour ${n}`);
    assert.equal(c.combat.gros, p.jours === 0 ? "Jour J" : `J-${p.jours}`);
  }
  assert.equal(contenu(donneesWidget({ codes, combat }), le(61)).combat, null); // combat passé : plus de compte à rebours
});

test("widget : veille = activation légère, jour J = combat", () => {
  // Combat le samedi 19 déc. : veille vendredi (Tech prévue) → activation.
  const d = donneesWidget({ codes, combat: { date: "2026-12-19", format: "3x2" } });
  const c = contenu(d, le(4));
  assert.equal(c.prochaine.titre, "Activation");
  assert.equal(c.aVenir[1].code, "combat");
  assert.equal(c.aVenir[1].quand, "Demain");
  // Combat un mercredi (veille = club mardi) : club léger.
  const c2 = contenu(donneesWidget({ codes, combat: { date: "2026-12-16" } }), LUNDI);
  assert.equal(c2.prochaine.detail, "Léger, pas de sparring");
  assert.equal(c2.aVenir[1].code, "combat");
  assert.equal(c2.combat.format, "3 × 2 min");
});

test("widget : le script complet tourne dans toutes les tailles", async () => {
  const s = scriptWidget(MODELE, donneesWidget({ codes, combat: { date: "2027-01-30", format: "3x3" } }));
  for (const famille of ["small", "medium", "large", "accessoryRectangular", "accessoryInline", "accessoryCircular"]) {
    const j = await lancer(s, { widgetFamily: famille });
    assert.ok(j.widget && j.fini, famille);
    assert.ok(j.textes.some((t) => t.t.includes("J-47")), famille);
    assert.ok(j.widget.refreshAfterDate > LUNDI);
  }
  const j = await lancer(s, { runsInWidget: false });
  assert.equal(j.presente, "medium");
  // Sans données (script copié tel quel) : message d'aide.
  const vide = await lancer(MODELE, {});
  assert.ok(vide.textes.some((t) => t.t.includes("Profil > Widget iPhone")));
  // Sans combat, petit widget : la séance en gros.
  const sans = await lancer(scriptWidget(MODELE, donneesWidget({ codes })), { widgetFamily: "small" });
  assert.deepEqual(sans.textes.map((t) => t.t), ["À VENIR", "0/3", "Dem.", "Club", "16/12", "Footing", "17/12", "Club", "18/12", "Tech", "20/12", "Phys"]);
});

const FICHIER = "/docs/boxe-coach-widget.json";
const log = (date, code, o = {}) => ({ id: date + code, date, code, termine: true, blocs: [{ note: 7 }], ...o });

test("widget : séances faites et cours notés, sans les notes, sur 14 jours", () => {
  const logs = { a: log("2026-12-13", "B"), b: log("2026-12-11", "A", { supprime: true }), c: log("2026-12-12", "C", { termine: false }), d: log("2026-11-20", "A") };
  const carnet = { x: { date: "2026-12-10", intensite: 8, notes: "dur" }, y: { date: "2026-12-08", supprime: true, absent: true }, z: { date: "2026-12-03", supprime: true } };
  const d = donneesWidget({ codes, logs, carnet });
  assert.deepEqual(d.faits, { "2026-12-13": ["B"], "2026-12-10": ["club"], "2026-12-08": ["club"] });
  assert.ok(!JSON.stringify(d).includes("dur") && !JSON.stringify(d).includes("note"));
  const lien = lienMiseAJour(d);
  assert.ok(lien.startsWith("scriptable:///run/Boxe?donnees="));
  assert.deepEqual(JSON.parse(decodeURIComponent(lien.split("donnees=")[1])), d);
});

test("widget : une séance ou un cours déjà fait laisse place au suivant", () => {
  // Vendredi : Tech faite → la prochaine est Phys dimanche.
  let c = contenu(donneesWidget({ codes, logs: { a: log("2026-12-18", "A") }, maintenant: le(4) }), le(4));
  assert.equal(c.prochaine.titre, "Phys");
  // Une autre séance faite ce jour-là compte aussi (B faite à la place de A).
  c = contenu(donneesWidget({ codes, logs: { a: log("2026-12-18", "B") }, maintenant: le(4) }), le(4));
  assert.equal(c.prochaine.titre, "Phys");
  // Mardi : cours noté → mercredi Footing.
  c = contenu(donneesWidget({ codes, carnet: { x: { date: "2026-12-15" } }, maintenant: le(1) }), le(1));
  assert.equal(c.prochaine.titre, "Footing");
});

test("widget : le lien de l'app enregistre les données, et le widget prend les plus récentes", async () => {
  const ancien = scriptWidget(MODELE, donneesWidget({ codes }));
  const fichiers = {};
  const nouvelles = donneesWidget({ codes: { ...codes, mardi: null }, logs: { a: log("2026-12-14", "A") }, maintenant: le(0, 12) });
  const parametres = { donnees: decodeURIComponent(lienMiseAJour(nouvelles).split("donnees=")[1]) };
  const j = await lancer(ancien, { runsInWidget: false, fichiers, parametres });
  assert.equal(j.alertes[0].title, "Widget à jour");
  assert.deepEqual(JSON.parse(fichiers[FICHIER]), nouvelles);
  assert.equal(j.widget, undefined);
  // Le widget lit le fichier : mardi n'est plus un jour de club → mercredi Footing.
  const w = await lancer(ancien, { fichiers, maintenant: le(0, 13) });
  assert.ok(w.textes.some((t) => t.t === "Footing"));
  // Un script recopié plus tard (plus récent) passe devant le fichier.
  const recopie = scriptWidget(MODELE, donneesWidget({ codes, maintenant: le(1) }));
  const w2 = await lancer(recopie, { fichiers, maintenant: le(1) });
  assert.ok(w2.textes.some((t) => t.t === "Club"));
  // Paramètre illisible ou fichier abîmé : ignorés, pas d'erreur.
  const j3 = await lancer(ancien, { runsInWidget: false, fichiers: { [FICHIER]: "{abîmé" }, parametres: { donnees: "pas du json" } });
  assert.equal(j3.alertes.length, 0);
  assert.equal(j3.presente, "medium");
});

test("widget : ligne du temps (style 18) avec et sans combat", () => {
  // Combat le 30 janv. : prochaine séance, puis début du camp (5/12 passé), spécifique 2/1, affûtage 16/1, combat.
  let f = contenu(donneesWidget({ codes, combat: { date: "2027-01-30" } }), LUNDI).frise;
  assert.deepEqual(f.map((x) => x.quand), ["Dem.", "16/12", "2/1", "16/1", "30/1"]);
  assert.deepEqual(f.map((x) => x.titre), ["Club", "Footing", "Spécifique", "Affûtage", "Combat"]);
  // Combat dans 4 jours : plus d'étape, on complète avec les séances (activation la veille), puis le combat.
  f = contenu(donneesWidget({ codes, combat: { date: "2026-12-19" } }), LUNDI).frise;
  assert.deepEqual(f.map((x) => x.titre), ["Club", "Footing", "Club", "Activation", "Combat"]);
  assert.equal(f.at(-1).quand, "19/12");
  // Sans combat : les 5 prochaines séances.
  f = contenu(donneesWidget({ codes }), LUNDI).frise;
  assert.deepEqual(f.map((x) => x.titre), ["Club", "Footing", "Club", "Tech", "Phys"]);
  assert.equal(f[0].genre, "prochaine");
  // Jour du combat : le combat seul en tête (pas de séance ce jour-là).
  f = contenu(donneesWidget({ codes, combat: { date: "2026-12-14" } }), LUNDI).frise;
  assert.equal(f.at(-1).titre, "Combat");
  assert.equal(f.at(-1).quand, "Auj.");
});

test("widget : semaine du programme et séances faites cette semaine", () => {
  const logs = { a: log("2026-12-14", "A"), b: log("2026-12-13", "B") }; // dimanche 13 = semaine d'avant
  const d = donneesWidget({ codes, logs, carnet: { x: { date: "2026-12-15" } }, semaine: 3, maintenant: le(2) });
  assert.equal(d.semaine, 3);
  assert.equal(donneesWidget({ codes, semaine: 12 }).semaine, undefined);
  const b = contenu(d, le(2)).bilan;
  assert.deepEqual([b.faites, b.prevues, b.semaine], [1, 3, "Semaine 3/8"]);
});

test("widget : les 2 jours après le combat, pas de séance (comme l'app)", () => {
  // Combat le vendredi 18 déc. : samedi J+1 rien, dimanche J+2 (Phys prévue) sauté → club mardi.
  const c = contenu(donneesWidget({ codes, combat: { date: "2026-12-18", format: "3x2" } }), le(5));
  assert.notEqual(c.prochaine?.code, "B");
  assert.equal(c.prochaine.code, "club");
  assert.equal(c.prochaine.quand, "Mar. 22/12");
});
