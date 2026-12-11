// Corrections de l'audit extérieur (11 déc.) : bonne séance proposée, rappel de sauvegarde, données illisibles gardées.
import { test } from "node:test";
import assert from "node:assert/strict";
import { seanceDuJour } from "../src/domain/coach.js";
import { rappelSauvegarde, RAPPEL_JOURS } from "../src/domain/sauvegarde.js";
import { etatVide } from "../src/domain/etat.js";
import { stockageLocal, Store, CLE_LOCALE, PREFIXE_COPIE } from "../src/store/store.js";

const es = (A = false, B = false, C = false) => ({ A, B, C });

// Planning type sans club : A lundi, B mercredi, C vendredi. Avec club mardi/jeudi : C mercredi, A vendredi, B dimanche.
const SANS_CLUB = { lundi: "A", mercredi: "B", vendredi: "C" };
const AVEC_CLUB = { mardi: "club", mercredi: "C", jeudi: "club", vendredi: "A", dimanche: "B" };
const jour = (n) => new Date(2026, 11, 14 + n); // lundi 14 déc. + n jours
const sj = (codes, n, e, ecoulee = false) => seanceDuJour({ codes, es: e, aujourdhui: jour(n), ecoulee });

test("jour du footing après des jours de boxe manqués : on rattrape A puis B avant le footing", () => {
  assert.deepEqual(sj(SANS_CLUB, 4, es()), { code: "A", statut: "rattrapage" });
  assert.deepEqual(sj(SANS_CLUB, 4, es(true)), { code: "B", statut: "rattrapage" });
  assert.deepEqual(sj(SANS_CLUB, 4, es(true, true)), { code: "C", statut: "prevue" });
  assert.equal(sj(SANS_CLUB, 4, es(true, true, true)), null);
});

test("footing prévu AVANT les jours de boxe (club mardi/jeudi) : le footing le mercredi, A le vendredi", () => {
  assert.deepEqual(sj(AVEC_CLUB, 2, es()), { code: "C", statut: "prevue" }, "A prévue vendredi n'est pas en retard le mercredi");
  assert.deepEqual(sj(AVEC_CLUB, 4, es()), { code: "A", statut: "prevue" });
  assert.equal(sj(AVEC_CLUB, 1, es()), null, "jour de club : rien");
  assert.deepEqual(sj(AVEC_CLUB, 5, es()), { code: "A", statut: "rattrapage" }, "samedi : A du vendredi à rattraper");
  assert.deepEqual(sj(AVEC_CLUB, 6, es(true)), { code: "B", statut: "prevue" });
});

test("jour de repos : la prochaine séance en option, jamais le footing", () => {
  assert.deepEqual(sj(SANS_CLUB, 1, es()), { code: "A", statut: "rattrapage" }, "mardi : A de lundi en retard");
  assert.deepEqual(sj(AVEC_CLUB, 0, es()), { code: "A", statut: "option" }, "lundi de repos, A prévue plus tard");
  assert.equal(sj(SANS_CLUB, 5, es(true, true)), null);
});

test("semaine du programme écoulée : tout ce qui manque est à rattraper, quel que soit le jour", () => {
  assert.deepEqual(sj(AVEC_CLUB, 0, es(true), true), { code: "B", statut: "rattrapage" });
  assert.deepEqual(sj(AVEC_CLUB, 2, es(false, true), true), { code: "A", statut: "rattrapage" });
});

function etatAvec(n, derniere = null) {
  const e = etatVide();
  for (let i = 0; i < n; i++) e.logs[`s${i}`] = { id: `s${i}`, termine: true, code: "A", date: "2026-12-01" };
  e.profil.derniere_sauvegarde = derniere;
  return e;
}

test("rappel de sauvegarde : pas pour une app vide, oui dès 3 éléments sans sauvegarde", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  assert.equal(rappelSauvegarde(etatAvec(0), now), null);
  assert.equal(rappelSauvegarde(etatAvec(2), now), null);
  assert.deepEqual(rappelSauvegarde(etatAvec(3), now), { jours: null });
});

test("rappel de sauvegarde : une fois par mois", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const il = (j) => new Date(now.getTime() - j * 86400000).toISOString();
  assert.equal(rappelSauvegarde(etatAvec(5, il(RAPPEL_JOURS - 1)), now), null);
  assert.deepEqual(rappelSauvegarde(etatAvec(5, il(RAPPEL_JOURS)), now), { jours: RAPPEL_JOURS });
  assert.deepEqual(rappelSauvegarde(etatAvec(5, "pas une date"), now), { jours: null });
});

function faux() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test("données illisibles : mises de côté avant de repartir de zéro, jamais écrasées ensuite", () => {
  const ls = faux();
  ls.setItem(CLE_LOCALE, "{abîmé");
  const store = new Store({ local: stockageLocal(ls) });
  assert.equal(store.profil.onboarding_fait, false);
  const copie = JSON.parse(ls.getItem(PREFIXE_COPIE + "illisible"));
  assert.equal(copie.etat.brut, "{abîmé");
  assert.ok(store.copie("illisible")?.etat, "proposée dans les copies de sécurité");
  store.majProfil({ prenom: "A" });
  ls.setItem(CLE_LOCALE, "{encore abîmé");
  new Store({ local: stockageLocal(ls) });
  assert.equal(JSON.parse(ls.getItem(PREFIXE_COPIE + "illisible")).etat.brut, "{abîmé", "la première copie est gardée");
});

test("écriture refusée : l'app est prévenue", () => {
  let appels = 0;
  const ls = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } };
  const store = new Store({ local: stockageLocal(ls), surEchecEcriture: () => appels++ });
  store.majProfil({ prenom: "B" });
  assert.equal(appels, 1);
});

// Deuxième audit : le calendrier dit la même chose que l'accueil.
import { calendrierMois } from "../src/domain/calendrier.js";

test("calendrier : aujourd'hui reprend la séance proposée par l'accueil (rattrapage de A un jour de footing)", () => {
  const vendredi = new Date(2026, 11, 11);
  const codes = { lundi: "A", mercredi: "B", vendredi: "C" };
  const jour = (cal, iso) => cal.semaines.flat().find((d) => d.iso === iso);
  const brut = calendrierMois(2026, 11, { codes, aujourdhui: vendredi });
  assert.equal(jour(brut, "2026-12-11").prevue, "C", "sans proposition : le planning brut");
  const cal = calendrierMois(2026, 11, { codes, aujourdhui: vendredi, propositionDuJour: { code: "A", rattrapage: true } });
  assert.equal(jour(cal, "2026-12-11").prevue, "A");
  assert.equal(jour(cal, "2026-12-11").rattrapage, true);
  assert.equal(jour(cal, "2026-12-14").prevue, "A", "les jours suivants gardent le planning");
  const rien = calendrierMois(2026, 11, { codes, aujourdhui: vendredi, propositionDuJour: null });
  assert.equal(jour(rien, "2026-12-11").prevue, null, "rien à proposer : rien d'affiché");
  const fait = calendrierMois(2026, 11, { codes, aujourdhui: vendredi, propositionDuJour: { code: "A", rattrapage: true }, logs: { x: { id: "x", termine: true, code: "B", date: "2026-12-11" } } });
  assert.equal(jour(fait, "2026-12-11").prevue, null, "séance déjà faite aujourd'hui : plus de proposition");
});

// Troisième audit : passage d'une semaine à l'autre.
import { semaineEcoulee } from "../src/domain/coach.js";

test("semaine écoulée : seulement si elle a commencé et qu'une nouvelle semaine du calendrier a démarré", () => {
  const log = (id, date, semaine = 1, extra = {}) => ({ id, code: "A", termine: true, date, semaine, ...extra });
  const logs = { a: log("a", "2026-12-07"), b: log("b", "2026-12-09") };
  assert.equal(semaineEcoulee({}, 1, new Date(2026, 11, 14)), false, "rien de fait : pas de passage proposé");
  assert.equal(semaineEcoulee(logs, 1, new Date(2026, 11, 13)), false, "dimanche de la même semaine");
  assert.equal(semaineEcoulee(logs, 1, new Date(2026, 11, 14)), true, "lundi suivant");
  assert.equal(semaineEcoulee(logs, 2, new Date(2026, 11, 14)), false, "autre semaine du programme");
  assert.equal(semaineEcoulee({ a: log("a", "2026-12-07", 1, { semaine_archivee: true }) }, 1, new Date(2026, 11, 14)), false, "semaine refaite : repart de zéro");
  // Rattrapage le lundi suivant : la semaine reste écoulée (comptée depuis sa première séance), pas de semaine perdue.
  const rattrape = { b: log("b", "2027-01-03", 3), a: log("a", "2027-01-04", 3) };
  assert.equal(semaineEcoulee(rattrape, 3, new Date(2027, 0, 6)), true, "mercredi après un rattrapage du lundi");
});
