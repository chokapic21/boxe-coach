import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { videosDe, fichesAvecVideo, urlIntegration, urlYoutube, noteGarde, problemesCatalogue, passagesDe, passagesPour, minutes } from "../src/domain/videos.js";
import { filtrer } from "../src/domain/bibliotheque.js";

const lire = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url)));
const catalogue = lire("videos.json");
const tech = lire("techniques.json");
const idsTech = new Set([...tech.techniques, ...lire("fiches-v5.json").fiches].map((t) => t.id));

test("catalogue : chaque vidéo est complète, datée, liée à une vraie fiche et à un coach prouvé", () => {
  assert.deepEqual(problemesCatalogue(catalogue, idsTech), []);
});

test("chaque coup de poing et chaque combinaison a au moins une vidéo", () => {
  const ids = tech.techniques.filter((t) => t.categorie === "coups" || t.categorie === "combinaisons").map((t) => t.id);
  const sans = ids.filter((id) => !videosDe(catalogue, id).length);
  assert.deepEqual(sans, []);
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

test("passages : la vidéo démarre et s'arrête sur le moment utile", () => {
  const v = catalogue.videos.find((x) => x.id === "jeffries-cross-erreurs");
  const [demo] = passagesDe(v);
  assert.equal(demo.titre, "Démonstration du direct");
  assert.equal(urlIntegration(v, demo), "https://www.youtube-nocookie.com/embed/sK-6Ujp3KYY?autoplay=1&playsinline=1&rel=0&start=384&end=473");
  assert.equal(urlYoutube(v, demo), "https://www.youtube.com/watch?v=sK-6Ujp3KYY&t=384s");
  assert.equal(urlIntegration(v, { debut: 150, fin: null }), "https://www.youtube-nocookie.com/embed/sK-6Ujp3KYY?autoplay=1&playsinline=1&rel=0&start=150");
  assert.equal(minutes(384), "6:24");
  assert.deepEqual(passagesDe({}), []);
});

test("depuis une fiche, la vidéo ouvre sur le passage de cette fiche", () => {
  const v = catalogue.videos.find((x) => x.id === "jeffries-defenses");
  assert.equal(passagesPour(v, "parade")[0].titre, "Parer");
  assert.equal(passagesPour(v, "retrait")[0].titre, "Se pencher en arrière");
  assert.equal(passagesPour(v, "esquive-laterale")[0].debut, 183);
  assert.equal(passagesPour(v, "parade").length, passagesDe(v).length, "les autres passages restent proposés");
  assert.equal(passagesPour(v, "autre")[0].titre, "Parer");
});

test("étape 3 : toute la défense et les déplacements ont une vidéo", () => {
  for (const id of ["parade", "blocage-couvert", "esquive-laterale", "esquive-rotative", "retrait", "pivot", "pas-avant-arriere", "pas-lateraux", "garde-de-base"]) {
    assert.ok(videosDe(catalogue, id).length, id);
  }
});

test("passages incohérents repérés", () => {
  const c = structuredClone(catalogue);
  c.videos[0].passages = [{ debut: 50, fin: 40, titre: "x" }, { debut: -1, titre: "y" }];
  assert.equal(problemesCatalogue(c, idsTech).filter((p) => p.includes("passage incohérent")).length, 2);
});

test("rappel de garde seulement en fausse garde, pour une vidéo filmée en orthodoxe", () => {
  assert.match(noteGarde({ garde_montree: "orthodoxe" }, "fausse-garde"), /inverse les côtés/);
  assert.equal(noteGarde({ garde_montree: "orthodoxe" }, "orthodoxe"), null);
  assert.equal(noteGarde({ garde_montree: "les-deux" }, "fausse-garde"), null);
});

test("filtre « avec vidéo » dans la bibliothèque", () => {
  const avec = fichesAvecVideo(catalogue);
  const r = filtrer(tech.techniques, { categorie: "coups", avec });
  assert.equal(r.length, tech.techniques.filter((t) => t.categorie === "coups").length);
  assert.ok(r.some((t) => t.id === "crochet-arriere"));
});

test("toutes les vidéos vont droit au passage utile (plus aucune lue en entier)", () => {
  const entieres = catalogue.videos.filter((v) => !passagesDe(v).length).map((v) => v.id);
  assert.deepEqual(entieres, []);
});

test("depuis une fiche combinaison, la vidéo commune ouvre sur le bon enchaînement", () => {
  const v = catalogue.videos.find((x) => x.id === "jeffries-boxer-4-minutes");
  assert.equal(passagesPour(v, "combo-1-2-3")[0].titre, "Le 1-2-crochet");
  assert.equal(passagesPour(v, "combo-1-2-esquive-2")[0].debut, 170);
  assert.equal(passagesPour(v, "combo-2-3-2")[0].fin, 231);
  const c = catalogue.videos.find((x) => x.id === "jeffries-crochet-arriere");
  assert.equal(urlIntegration(c, passagesDe(c)[0]), "https://www.youtube-nocookie.com/embed/n-PBmzmeXSI?autoplay=1&playsinline=1&rel=0&start=266&end=328");
});
