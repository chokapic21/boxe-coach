// Musique de l'utilisateur sous la voix et la cloche (idée n° 1 de l'analyse des apps des stores).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { lireAudio, AUDIO_DEFAUT, VOLUME_MIN } from "../src/domain/audio.js";
import { reparer, etatVide } from "../src/domain/etat.js";
import { reglerAudio, appliquerSession, volumeCoach, garderMusique } from "../src/ui/session-audio.js";

test("réglages audio : valeurs par défaut et nettoyage", () => {
  assert.deepEqual(lireAudio(undefined), { musique: true, volume: 100 });
  assert.deepEqual(lireAudio({ musique: false, volume: 55 }), { musique: false, volume: 55 });
  assert.equal(lireAudio({ volume: 3 }).volume, VOLUME_MIN, "jamais muet : la voix reste audible");
  assert.equal(lireAudio({ volume: 400 }).volume, 100);
  assert.equal(lireAudio({ volume: "abc" }).volume, 100);
  assert.equal(lireAudio({ volume: null }).volume, 100);
  assert.equal(lireAudio({ musique: "oui" }).musique, false, "seul true active");
});

test("profil : un ancien état reçoit les réglages audio par défaut, un état abîmé est réparé", () => {
  assert.deepEqual(etatVide().profil.audio, AUDIO_DEFAUT);
  assert.deepEqual(reparer({ profil: { prenom: "A" } }).profil.audio, AUDIO_DEFAUT);
  assert.deepEqual(reparer({ profil: { audio: { musique: false, volume: 0 } } }).profil.audio, { musique: false, volume: VOLUME_MIN });
});

test("session audio : « ambient » pour garder la musique, « auto » sinon, rien si le navigateur ne sait pas", () => {
  const nav = { audioSession: { type: "auto" } };
  assert.equal(reglerAudio({ musique: true, volume: 60 }, nav), true);
  assert.equal(nav.audioSession.type, "ambient");
  assert.equal(volumeCoach(), 0.6);
  assert.equal(garderMusique(), true);
  reglerAudio({ musique: false }, nav);
  assert.equal(nav.audioSession.type, "auto");
  assert.equal(appliquerSession({}), false);
  assert.equal(appliquerSession(undefined), false);
  const refuse = { get audioSession() { return { set type(_) { throw new Error("non"); } }; } };
  assert.equal(appliquerSession(refuse), false, "une erreur du navigateur ne casse pas le chrono");
  reglerAudio(AUDIO_DEFAUT, {});
});

// Faux AudioContext : compte les mises en veille et réveils, et les sons joués.
class FauxContexte {
  static dernier = null;
  constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; this.suspensions = 0; this.reveils = 0; this.sons = 0; FauxContexte.dernier = this; }
  resume() { this.reveils++; this.state = "running"; return { then: (ok) => ok() }; }
  suspend() { this.suspensions++; this.state = "suspended"; return Promise.resolve(); }
  createOscillator() { const c = this; return { type: "", frequency: {}, connect: (g) => g, start() { c.sons++; }, stop() {} }; }
  createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x) => x }; }
}

test("son de l'app : en veille entre deux annonces, réveillé juste avant chaque bip", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.AudioContext = FauxContexte;
  try {
    const { debloquerSon, jouer, sonEnVeille, VEILLE_MS } = await import("../src/ui/son.js");
    assert.equal(debloquerSon(), true);
    const ctx = FauxContexte.dernier;
    mock.timers.tick(VEILLE_MS + 100);
    assert.equal(ctx.state, "suspended", "après le déblocage, le son de l'app se met en veille");
    assert.equal(sonEnVeille(), true);

    const avant = ctx.sons;
    jouer("debut-round");
    assert.equal(ctx.reveils >= 1, true);
    assert.equal(ctx.state, "running");
    assert.ok(ctx.sons > avant, "la cloche sonne bien après le réveil");
    mock.timers.tick(1000);
    assert.equal(ctx.state, "running", "pas de veille pendant que la cloche sonne");
    mock.timers.tick(1250 + VEILLE_MS);
    assert.equal(ctx.state, "suspended");

    // Décompte 3-2-1 : un bip par seconde, le son reste éveillé entre les bips.
    const s0 = ctx.suspensions;
    jouer("decompte"); mock.timers.tick(1000);
    jouer("decompte"); mock.timers.tick(1000);
    jouer("decompte");
    assert.equal(ctx.suspensions, s0, "pas de veille au milieu du décompte");
    mock.timers.tick(200 + VEILLE_MS + 10);
    assert.equal(ctx.suspensions, s0 + 1);

    // Son coupé dans les réglages : aucun réveil.
    const r0 = ctx.reveils;
    jouer("fin-round", false);
    assert.equal(ctx.reveils, r0);
    assert.equal(ctx.state, "suspended");
  } finally {
    mock.timers.reset();
    delete globalThis.AudioContext;
  }
});

test("voix : volume du coach appliqué, session audio réglée avant de parler", async () => {
  const dits = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.speechSynthesis = { speaking: false, pending: false, getVoices: () => [], speak: (u) => dits.push(u), cancel() {}, addEventListener() {} };
  const nav = { audioSession: { type: "auto" } };
  const ancien = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  try {
    reglerAudio({ musique: true, volume: 70 }, nav);
    nav.audioSession.type = "auto"; // quelqu'un d'autre l'a changé : on le remet avant de parler
    const { dire } = await import("../src/ui/voix.js");
    assert.equal(dire("jab direct"), true);
    assert.equal(dits.at(-1).volume, 0.7);
    assert.equal(nav.audioSession.type, "ambient");
  } finally {
    if (ancien) Object.defineProperty(globalThis, "navigator", ancien); else delete globalThis.navigator;
    delete globalThis.SpeechSynthesisUtterance; delete globalThis.speechSynthesis;
    reglerAudio(AUDIO_DEFAUT, {});
  }
});
