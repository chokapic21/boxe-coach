// Widget iPhone via Scriptable : le script copié est exécuté ici avec une imitation de l'API Scriptable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { donneesWidget, scriptWidget, MARQUE_DONNEES } from "../src/domain/widget.js";
import { planifier } from "../src/domain/programme.js";
import { phaseCombat } from "../src/domain/combat.js";
import { ajouterJours, dateISO } from "../src/domain/jours.js";

const MODELE = readFileSync(new URL("../src/widget/widget-scriptable.txt", import.meta.url), "utf8");
const { codes } = planifier(["mardi", "jeudi"]); // club mar/jeu → C mer, A ven, B dim
const LUNDI = new Date(2026, 11, 14, 10, 0); // lundi 14 déc. 2026, 10 h
const le = (n, h = 10) => new Date(2026, 11, 14 + n, h, 0);

/** Imitation minimale de Scriptable : enregistre ce qui est dessiné. */
function scriptable({ runsInWidget = true, widgetFamily = "small", maintenant = LUNDI } = {}) {
  const textes = [], journal = { textes };
  const RealDate = Date;
  class FausseDate extends RealDate { constructor(...a) { super(...(a.length ? a : [maintenant.getTime()])); } static now() { return maintenant.getTime(); } }
  class Pile {
    constructor() { this.enfants = []; }
    addText(t) { const o = { t, font: null, textColor: null }; textes.push(o); this.enfants.push(o); return o; }
    addStack() { const p = new Pile(); this.enfants.push(p); return p; }
    addSpacer() {} layoutHorizontally() {} layoutVertically() {} setPadding() {}
  }
  class ListWidget extends Pile { presentMedium() { journal.presente = "medium"; return Promise.resolve(); } }
  const ctx = {
    Date: FausseDate, ListWidget,
    Color: class { constructor(h) { this.hex = h; } },
    Font: Object.assign(class { constructor(n, s) { this.nom = n; this.taille = s; } }, { boldSystemFont: (s) => ({ s }), mediumSystemFont: (s) => ({ s }) }),
    config: { runsInWidget, widgetFamily },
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
  assert.deepEqual(d, { v: 1, plan: { mardi: "club", mercredi: "C", jeudi: "club", vendredi: "A", dimanche: "B" }, combat: { date: "2027-02-13", format: "3x3" } });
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
  assert.deepEqual(sans.textes.map((t) => t.t), ["BOXE COACH", "DEMAIN", "Club", "Cours au club"]);
});
