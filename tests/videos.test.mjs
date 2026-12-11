import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { videosDe, fichesAvecVideo, urlIntegration, urlYoutube, noteGarde, problemesCatalogue } from "../src/domain/videos.js";
import { filtrer } from "../src/domain/bibliotheque.js";

const lire = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url)));
const catalogue = lire("videos.json");
const tech = lire("techniques.json");
const idsTech = new Set(tech.techniques.map((t) => t.id));

test("catalogue : chaque vidéo est complète, datée, liée à une vraie fiche et à un coach prouvé", () => {
  assert.deepEqual(problemesCatalogue(catalogue, idsTech), []);
});

test("premier lot : chaque coup de poing a au moins une vidéo, sauf le crochet arrière (pas de source solide trouvée)", () => {
  const coups = tech.techniques.filter((t) => t.categorie === "coups").map((t) => t.id);
  const sans = coups.filter((id) => !videosDe(catalogue, id).length);
  assert.deepEqual(sans, ["crochet-arriere"]);
  assert.ok(catalogue.videos.length >= 10);
});

test("le contrôle repère les erreurs", () => {
  const faux = {
    methodes: { m: "x" }, coachs: { c: { preuve: "pas une url" } },
    videos: [
      { id: "a", youtube: "court", coach: "inconnu", techniques: ["nope"], langue: "de", verification: { date: "hier", methode: "?" } },
      { id: "a", youtube: "court", coach: "c", techniques: [], langue: "fr", titre: "t", chaine: "c", resume: "r", verification: { date: "2026-12-11", methode: "m" } },
    ],
  };
  const pb = problemesCatalogue(faux, idsTech).join("\n");
  for (const attendu of ["en double", "YouTube invalide", "même vidéo", "coach inconnu", "fiche inconnue", "langue inconnue", "non datée", "manquant", "liée à aucune", "pas de source"]) {
    assert.ok(pb.includes(attendu), attendu);
  }
});

test("vidéos d'une fiche : les plus simples d'abord", () => {
  const vs = videosDe(catalogue, "crochet-avant");
  assert.equal(vs.length, 2);
  assert.deepEqual(vs.map((v) => v.niveau), [1, 2]);
  assert.deepEqual(videosDe(catalogue, "inexistante"), []);
});

test("adresses : lecteur sans cookies, lecture dans la page sur iPhone, et lien vers la source", () => {
  const v = { youtube: "odM78vAS86M" };
  assert.equal(urlIntegration(v), "https://www.youtube-nocookie.com/embed/odM78vAS86M?autoplay=1&playsinline=1&rel=0");
  assert.equal(urlYoutube(v), "https://www.youtube.com/watch?v=odM78vAS86M");
});

test("rappel de garde seulement en fausse garde, pour une vidéo filmée en orthodoxe", () => {
  assert.match(noteGarde({ garde_montree: "orthodoxe" }, "fausse-garde"), /inverse les côtés/);
  assert.equal(noteGarde({ garde_montree: "orthodoxe" }, "orthodoxe"), null);
  assert.equal(noteGarde({ garde_montree: "les-deux" }, "fausse-garde"), null);
});

test("filtre « avec vidéo » dans la bibliothèque", () => {
  const avec = fichesAvecVideo(catalogue);
  const r = filtrer(tech.techniques, { categorie: "coups", avec });
  assert.equal(r.length, 6);
  assert.ok(!r.some((t) => t.id === "crochet-arriere"));
});
