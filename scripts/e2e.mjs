// Test de bout en bout dans Chrome (taille iPhone) : parcours complet d'une séance.
// Usage : node scripts/e2e.mjs <url> <dossier captures>
import { chromium } from "playwright-core";
const [url, dossier] = process.argv.slice(2);
const navigateur = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const page = await navigateur.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const erreurs = [];
// Espion de synthèse vocale : on note ce qui est dit au lieu de le prononcer.
await page.addInitScript(() => {
  window.__dits = [];
  // Session audio d'iPhone simulée (Chrome ne l'a pas) : on vérifie que l'app demande « ambient ».
  if (!navigator.audioSession) Object.defineProperty(navigator, "audioSession", { value: { type: "auto" }, configurable: true });
  if (window.speechSynthesis) {
    window.speechSynthesis.speak = (u) => { if (u.text.trim()) window.__dits.push(u.text); };
    window.speechSynthesis.cancel = () => {};
  }
});
page.on("pageerror", (e) => erreurs.push(e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|Failed to load resource/.test(m.text()) && erreurs.push(m.text()));
const verifier = (cond, msg) => { if (!cond) { throw new Error("ÉCHEC : " + msg); } console.log("ok -", msg); };
// Progrès : le détail est replié (5.8) ; les vérifications l'ouvrent comme le ferait l'utilisateur.
const ouvrirFamilles = () => page.evaluate(() => document.querySelectorAll("details.famille").forEach((d) => { d.open = true; }));
const shot = (n) => page.screenshot({ path: `${dossier}/${n}.png`, fullPage: false });

await page.goto(url);
await page.waitForSelector(".bienvenue");
await shot("01-bienvenue");
verifier(await page.locator(".option.active", { hasText: "Fausse garde" }).count() === 1, "fausse garde par défaut");
verifier(await page.locator(".bienvenue ~ .mensurations, #vue .mensurations").count() === 0, "premier lancement : pas de taille ni de poids demandés");
// Club hier et dans 2 jours : aujourd'hui n'est jamais un jour de club, hier doit être noté.
const NOMS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const nomDe = (decalage) => { const d = new Date(); d.setDate(d.getDate() + decalage); return NOMS[(d.getDay() + 6) % 7]; };
await page.click(`[data-cle="jours_club"][data-j="${nomDe(-1)}"]`);
await page.click(`[data-cle="jours_club"][data-j="${nomDe(2)}"]`);
verifier(await page.isChecked('[data-m="corde"]') && !(await page.isChecked('[data-m="sac"]')), "matériel : corde oui, sac non");
await page.click('[data-action="fin-bienvenue"]');
await page.waitForSelector(".tuto");
verifier(await page.locator("#onglets").isHidden(), "comment ça marche : pas d'onglets");
await shot("01b-tuto");
await page.click('[data-action="tuto-suivant"]'); await page.click('[data-action="tuto-suivant"]');
verifier((await page.locator(".tuto h1").innerText()).toLowerCase().includes("club"), "comment ça marche : 3e écran sur le club");
await page.click('[data-action="tuto-suivant"]');
await page.waitForSelector(".carte-jour");
await shot("02-accueil");
verifier(await page.locator(".legende-semaine").count() === 1, "la semaine explique Tech, Phys, Course");
verifier(await page.locator(".jour.c-club").count() === 2, "2 jours de club dans la semaine");
verifier(await page.locator(".carte-jour", { hasText: "Noter le cours" }).count() === 0, "premier jour : pas de rappel pour un cours d'avant l'installation");
// Installée depuis 2 jours : le cours d'hier doit être noté.
await page.evaluate(() => { const e = JSON.parse(localStorage.getItem("boxe.etat.v1")); const d = new Date(); d.setDate(d.getDate() - 2); e.profil.debut = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; localStorage.setItem("boxe.etat.v1", JSON.stringify(e)); });
await page.reload(); await page.waitForSelector(".carte-jour");
verifier(await page.locator(".carte-jour", { hasText: "Noter le cours" }).count() === 1, "accueil : une seule action, noter le cours d'hier");
await page.click('[data-action="ignorer-club"]');
await page.waitForTimeout(150);
verifier(await page.locator(".carte-jour", { hasText: "Noter le cours" }).count() === 0, "« pas de club finalement » retire le rappel");
verifier(await page.locator(".conseil").count() <= 1, "un seul conseil à la fois");
await shot("02b-accueil-simple");
// 5.24 : défi de la semaine, coché puis décoché, gardé après rechargement.
verifier(await page.locator(".defi").count() === 1 && (await page.locator(".defi .titre-bloc span").innerText()) === "0/3", "5.24 : un défi de la semaine, 0/3");
await page.click('[data-action="defi-fait"]');
await page.reload(); await page.waitForSelector(".defi");
verifier((await page.locator(".defi .titre-bloc span").innerText()) === "1/3" && await page.locator('[data-action="defi-fait"][aria-pressed="true"]').count() === 1, "5.24 : défi coché, gardé après rechargement");
await page.click(".defi-source summary");
verifier(await page.locator('.defi-source a[href^="https://"]').isVisible(), "5.24 : la source du conseil s'ouvre");
await page.locator(".defi").scrollIntoViewIfNeeded();
await shot("02e-defi");
await page.click('[data-action="defi-fait"]');
verifier((await page.locator(".defi .titre-bloc span").innerText()) === "0/3", "5.24 : défi décoché");
// 5.17 : « J'ai X minutes » dans les autres choix de la séance du jour.
if (await page.locator(".carte-jour .temps-dispo").count()) {
  await page.click(".carte-jour details.options-jour summary");
  await shot("02d-temps-dispo");
  await page.click('.carte-jour .temps-dispo [data-minutes="20"]');
  await page.waitForSelector('[data-action="fatigue"]');
  verifier((await page.locator(".seance-entete h1").textContent()).includes("(20 min)"), "5.17 : séance taillée pour 20 minutes");
  const min = Number((await page.locator(".etape .discret", { hasText: "environ" }).innerText()).match(/environ (\d+) min/)[1]);
  verifier(min <= 20 && min >= 15, `5.17 : ${min} min au programme`);
  await page.click('[data-action="etape"][data-pas="1"]');
  await page.click('[data-action="etape"][data-pas="-1"]');
  await page.goto(url + "#seance"); await page.waitForSelector('[data-action="fatigue"]');
  await page.click('[data-action="etape"][data-pas="1"]');
  await page.evaluate(() => { const e = JSON.parse(localStorage.getItem("boxe.etat.v1")); delete e.logs[e.profil.seance_en_cours]; e.profil.seance_en_cours = null; localStorage.setItem("boxe.etat.v1", JSON.stringify(e)); });
  await page.goto(url); await page.waitForSelector(".carte-jour");
} else console.log("(pas de séance proposée aujourd'hui : « J'ai X minutes » non testé ici)");
await page.click('#onglets [data-route="suivi"]');
await page.waitForSelector(".bilan");
verifier(await page.locator(".coach-prog, .famille, .test-mois").count() === 0, "Progrès d'un débutant : aucune carte vide");
verifier(await page.locator("#vue > section.bloc").count() <= 3, "Progrès d'un débutant : 3 cartes au plus");
await shot("02c-progres-debutant");

verifier(await page.locator("#onglets button").count() === 3, "trois onglets : Aujourd'hui, Apprendre, Progrès");
await page.click('#onglets [data-route="accueil"]'); await page.click('.liste-raccourcis [data-route="programme"]');
await page.waitForSelector(".grille-mois");
verifier(await page.locator(".jcal").count() >= 28, "le calendrier du mois s'affiche");
verifier(await page.locator(".jcal .m.club.prevu").count() >= 1, "les jours de club à venir sont marqués");
await page.click('[data-action="onglet-prog"][data-o="semaines"]');
await page.waitForSelector(".semaine-prog.courante");
await shot("03-programme");
verifier(await page.locator(".semaine-prog.courante .gants-difficulte").count() === 3, "5.19 : chaque séance de la semaine montre sa difficulté en gants");
verifier(await page.locator(".semaine-prog.courante .badge").count() > 0, "les blocs de sac sont marqués « adapté »");
await page.click('.semaine-prog.courante [data-seance="s1-a"]');
await page.waitForSelector('[data-action="fatigue"]');
await shot("04-seance-avant");
verifier((await page.locator(".gants-difficulte").getAttribute("aria-label")).startsWith("Difficulté"), "5.19 : avant de commencer, la difficulté en gants");
await page.click('[data-action="fatigue"][data-n="3"]');
const nbBlocs = (await page.locator(".pas i").count()) - 2;
verifier(nbBlocs === 7, `séance A semaine 1 : 7 exercices (${nbBlocs})`);
await page.click('[data-action="etape"][data-pas="1"]');
const notes = [4, 2, 5, 4, 6, 7, 1];
for (let i = 0; i < nbBlocs; i++) {
  await page.waitForSelector(`#bloc-${i}`);
  verifier(await page.locator(".exo").count() === 1, `exercice ${i + 1} seul à l'écran`);
  if (i === 4) verifier((await page.locator("#bloc-4 .consigne.fort").innerText()).includes("Remplace « Sac de frappe »"), "le sac est remplacé par du shadow");
  await page.click(`#bloc-${i} [data-action="note"][data-n="${notes[i]}"]`);
  if (i === 3) {
    await shot("05-seance-etape");
    verifier((await page.locator(".nav-etapes .ensuite").innerText()).includes("Shadow"), "5.19 : « Ensuite » annonce l'exercice suivant");
    verifier((await page.locator("#bloc-3 .lecon-annonce").textContent()).includes("Le jab"), "5.17 : l'exercice annonce les techniques nouvelles de la semaine");
    await page.click('#bloc-3 [data-action="chrono-bloc"]');
    // 5.17 : leçon avant un coup nouveau (animation, points clés), puis le chrono.
    await page.waitForSelector("#calque-chrono .lecon #anim-lecon canvas");
    verifier(await page.locator("#calque-chrono .lecon .videos, #calque-chrono iframe").count() === 0, "5.18 : la leçon montre l'animation, sans vidéo");
    verifier((await page.locator("#calque-chrono .lecon .surtitre").innerText()).includes("1/3"), "5.17 : leçon 1/3 avant les rounds");
    await shot("05b-lecon");
    await page.click('#calque-chrono [data-action="lecon-suite"]');
    await page.waitForSelector('#calque-chrono .lecon .surtitre >> text=/2\\/3/');
    await page.click('#calque-chrono [data-action="lecon-passer"]');
    await page.waitForSelector("#calque-chrono .chrono");
    const vues = await page.evaluate(() => JSON.parse(localStorage.getItem("boxe.etat.v1")).profil.lecons_vues);
    verifier(vues.length === 3, "5.17 : leçon vue + leçons passées ne reviendront pas (" + vues.join(", ") + ")");
    await page.click('#calque-chrono [data-c="go"]');
    await page.waitForTimeout(1200);
    await shot("06-chrono-prep");
    await page.click('#calque-chrono [data-c="passer"]');
    await page.waitForTimeout(400);
    verifier((await page.locator("#calque-chrono .phase").innerText()).startsWith("Round 1/2"), "le chrono passe au round 1");
    await shot("07-chrono-round");
    verifier(/ensuite/i.test(await page.locator("#calque-chrono .ensuite").innerText()), "5.19 : « Ensuite » aussi sous le chrono");
    await page.click('#calque-chrono [data-c="passer"]');
    await page.waitForTimeout(300);
    verifier((await page.locator("#calque-chrono .phase").innerText()) === "Repos", "puis au repos");
    await page.click('#calque-chrono [data-c="fermer"]');
    verifier(await page.locator("#bloc-3 .lecon-annonce").count() === 0, "5.17 : une fois vues, plus d'annonce de leçon");
  }
  if (i === 1) {
    await page.click('[data-action="etape"][data-pas="-1"]');
    verifier(await page.locator("#bloc-0").count() === 1, "Précédent ramène à l'exercice d'avant");
    await page.click('[data-action="etape"][data-pas="1"]');
  }
  await page.click('[data-action="etape"][data-pas="1"]');
}
await page.waitForSelector('[data-action="terminer"]');
await page.click('[data-action="critere"]');
await page.fill('[data-action="commentaire"]', "Jab encore trop lent à revenir <b>test</b>");
await page.fill('[data-action="duree-reelle"]', "42");
await page.fill('[data-action="rounds-faits"]', "5");
await shot("07b-seance-fin");
await page.click('[data-action="terminer"]');
await page.waitForSelector(".bilan-seance");
verifier(await page.locator(".bilan-seance .mot").count() >= 1, "fin de séance : le mot du coach s'affiche");
await shot("07c-mot-du-coach");
await page.click('[data-action="fin-bilan"]');
await page.waitForSelector(".carte-jour");
verifier((await page.locator(".jour.fait").count()) === 1, "séance A cochée dans la semaine");
verifier((await page.locator(".carte-jour .prochaine").innerText()).startsWith("Prochaine séance"), "séance faite : la prochaine séance est annoncée");
await shot("08-accueil-apres");

await page.reload();
await page.waitForSelector(".carte-jour");
verifier((await page.locator(".jour.fait").count()) === 1, "les données survivent au rechargement");
await page.click('#onglets [data-route="accueil"]'); await page.click('.liste-raccourcis [data-route="programme"]');
await page.click('[data-action="onglet-prog"][data-o="calendrier"]');
await page.waitForSelector(".grille-mois");
verifier(await page.locator(".jcal.auj .m.fait").count() === 1, "calendrier : la séance du jour est marquée faite");
verifier((await page.locator(".bloc", { hasText: "Aujourd'hui" }).innerText()).includes("Séance A"), "détail du jour : séance A");
await shot("08b-calendrier");

await page.click('#onglets [data-route="suivi"]');
await page.waitForSelector(".tuiles");
verifier(await page.locator("details.famille[open]").count() === 0, "Progrès : le détail est replié, l'écran est court");
await ouvrirFamilles();
verifier(await page.locator(".volume .col").count() === 8, "stats : volume des 8 dernières semaines");
verifier((await page.locator(".tuile", { hasText: "d'affilée" }).innerText()).startsWith("1"), "stats : 1 semaine active d'affilée");
verifier(await page.locator(".repartition li").count() >= 3, "stats : répartition du temps par type d'exercice");
verifier(await page.locator(".famille.mesures").count() === 1 && await page.locator(".famille.ressenti").count() === 1, "tableau de bord : mesures et ressenti séparés");
verifier((await page.locator(".famille.ressenti").innerText()).includes("Encore 1 séance notée"), "une seule séance : pas de courbe inventée, l'app le dit");
const bilanTxt = await page.locator(".bilan").innerText();
verifier(bilanTxt.includes("42 min") && /Rounds\s*5/.test(bilanTxt), "bilan de la semaine : durée réelle et rounds saisis comptés comme mesures");
await shot("09a-stats");
await page.click('[data-action="onglet-suivi"][data-o="historique"]');
await page.click(".histo summary");
verifier((await page.locator(".citation").innerText()).includes("<b>test</b>"), "le texte saisi n'est jamais interprété comme du HTML");
await shot("09-suivi");

await page.click('#onglets [data-route="techniques"]');
await page.waitForSelector(".grille-cat");
verifier(await page.locator(".cat-tuile").count() === 8, "bibliothèque : les 8 catégories");
verifier(await page.locator(".cat-tuile.bientot").count() === 0, "bibliothèque : les 8 catégories ont des fiches");
await shot("10a-biblio-categories");
await page.fill(".recherche", "crochet");
await page.waitForTimeout(100);
verifier((await page.locator(".liste-tech li").count()) >= 2, "recherche dans la bibliothèque");
verifier(await page.evaluate(() => document.activeElement?.classList.contains("recherche")), "le clavier reste ouvert pendant la recherche");
await page.fill(".recherche", "hook");
await page.waitForTimeout(100);
verifier((await page.locator(".liste-tech li").first().innerText()).toLowerCase().includes("crochet"), "recherche en anglais : hook → crochet");
await page.fill(".recherche", "");
await page.waitForSelector(".grille-cat");
await page.click('[data-action="biblio-semaine"]');
verifier(await page.locator(".liste-tech li").count() === 4, "raccourci : les 4 fiches de la semaine 1");
await page.click('[data-action="biblio-accueil"]');
await page.click('.cat-tuile[data-c="defense"]');
verifier(await page.locator(".liste-tech li").count() === 5, "catégorie Défense : 5 fiches");
await page.click('[data-action="biblio-niveau"][data-n="2"]');
verifier(await page.locator(".liste-tech li").count() === 2, "filtre niveau Intermédiaire : 2 fiches");
await shot("10b-biblio-defense");
await page.click('[data-action="biblio-accueil"]');
await page.click('.cat-tuile[data-c="coups"]');
await page.click('.liste-tech [data-route="tech-jab"]');
await page.waitForSelector(".etapes", { state: "attached" });
await page.click("details.execution > summary");
const txt = await page.locator(".etapes").innerText();
verifier(!/\{(av|ar)_/.test(txt), "plus de marqueurs de garde dans la fiche");
verifier(await page.locator("#anim-tech canvas.anim-toile").count() === 1, "fiche : le boxeur en 3D du jab est là");
await page.waitForSelector("#anim-tech.anim-humain", { timeout: 20000 });
verifier(true, "le corps humain lisse (boxeur.glb) est chargé à la place du corps modelé");
verifier(await page.evaluate(() => document.getElementById("anim-tech").__anim.filme?.prog.jetons.join(",")) === "1", "le jab est un vrai mouvement filmé (mouvements.json)");
// 5.18 : l'animation passe juste sous le résumé, avant les points clés ; plus aucune vidéo.
verifier(await page.evaluate(() => { const blocs = [...document.querySelectorAll("#vue section.bloc")]; return blocs.findIndex((b) => b.querySelector("#anim-tech")) === 1; }), "fiche : l'animation vient juste après le résumé");
verifier(await page.locator(".videos, iframe, .video-vignette").count() === 0, "fiche : plus de vidéo");
const positions = new Set();
const gantAv = () => page.evaluate(() => document.getElementById("anim-tech").__anim.mains.gantAv.poing.x.toFixed(2));
for (let k = 0; k < 12; k++) { positions.add(await gantAv()); await page.waitForTimeout(90); }
verifier(positions.size > 2, "l'animation bouge (le gant avant part vers l'adversaire)");
verifier((await page.getAttribute("#anim-tech canvas", "style")).includes("scaleX(-1)"), "fausse garde : l'image est le reflet (le boxeur regarde vers la gauche)");
verifier(await page.evaluate(() => { const c = document.querySelector("#anim-tech canvas"); const x = document.createElement("canvas"); x.width = c.width; x.height = c.height; const g = x.getContext("2d"); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > c.width * c.height * 0.05; }), "le boxeur est bien dessiné (image non vide)");
await page.click('[data-action="anim-ralenti"]');
await page.click('[data-action="anim-pause"]');
verifier((await page.locator('[data-action="anim-pause"]').innerText()) === "Lecture", "pause de l'animation");
await page.click("#anim-tech canvas");
verifier((await page.locator('[data-action="anim-pause"]').innerText()) === "Pause", "toucher le boxeur relance l'animation");
await page.click('[data-action="anim-pause"]');
await page.locator("#anim-tech").scrollIntoViewIfNeeded();
await shot("10-fiche-jab");
// 5.21 : studio noir avec sac de frappe ; 5.22 : mode clip plein écran (sac, ring, balle).
verifier(await page.evaluate(() => !!document.getElementById("anim-tech").__anim.sac), "fiche du jab : le sac de frappe est là");
await page.click('[data-action="anim-clip"]');
await page.waitForSelector(".clip-plein canvas.anim-toile");
await page.waitForFunction(() => document.querySelector(".clip-plein .anim").__anim?.humain, null, { timeout: 20000 });
verifier(await page.evaluate(() => { const a = document.querySelector(".clip-plein .anim").__anim; return a.clip && a.plans.join(",") === "sac,ring,balle,sacDos" && !!a.adv; }), "clip : quatre plans, avec l'adversaire du ring");
verifier(await page.evaluate(() => { const c = document.querySelector(".clip-plein canvas"); return Math.abs(c.getBoundingClientRect().height - innerHeight) < 2; }), "clip : l'animation prend tout l'écran");
await shot("10c-clip-plein-ecran");
await page.click(".clip-fermer");
verifier(await page.locator(".clip-plein").count() === 0, "clip : se ferme et rend la fiche");
await page.click('[data-action="anim-angle"]');
verifier((await page.locator('[data-action="anim-angle"]').innerText()) === "Vue profil", "changer l'angle de vue : profil");
await shot("10b-fiche-jab-profil");
await page.click('[data-action="anim-angle"]');
verifier((await page.locator('[data-action="anim-angle"]').innerText()) === "Vue face", "… puis face");
await page.goto(url + "#tech-crochet-avant");
await page.waitForSelector("#anim-tech canvas");
verifier((await page.locator('[data-action="anim-angle"]').innerText()) === "Vue face", "l'angle choisi est retenu d'une fiche à l'autre");
await page.click('[data-action="anim-angle"]');
verifier((await page.locator('[data-action="anim-angle"]').innerText()) === "Vue 3/4", "retour en trois quarts");
await page.goto(url + "#tech-combo-1-2-3-2");
await page.waitForSelector("#anim-tech .anim-jetons");
verifier(await page.locator("#anim-tech .anim-jetons span").count() === 4, "combinaison : les 4 coups sont affichés sous l'animation");
const actifs = new Set();
for (let k = 0; k < 50; k++) { actifs.add(await page.locator("#anim-tech .anim-jetons span.actif").getAttribute("data-i").catch(() => null)); await page.waitForTimeout(80); }
verifier(actifs.size >= 3, "le coup en cours s'allume dans l'enchaînement");
await page.goto(url + "#tech-shadow-boxing");
await page.waitForSelector(".niveaux-fiche");
verifier(await page.locator(".niveaux-fiche details").count() === 3, "fiche shadow : niveaux débutant, intermédiaire, avancé");
verifier((await page.locator(".sources-fiche").innerText()).includes("FFBoxe"), "fiche shadow : sources de la fédération");
verifier(await page.locator("#anim-tech canvas").count() === 1, "fiche shadow : un exemple animé");
await shot("10f-fiche-shadow");
await page.goto(url + "#tech-renforcement-boxe");
await page.waitForSelector(".entete h1");
verifier(await page.locator("#anim-tech").count() === 0, "pas d'animation vide sur une fiche sans animation");
await page.goto(url + "#tech-sac-de-frappe");
await page.waitForSelector("#anim-tech canvas");
verifier((await page.locator(".bloc", { hasText: "Pas de sac chez toi" }).count()) === 1, "fiche sac : alternative sans sac (matériel non coché)");
verifier((await page.locator(".surtitre").first().innerText()).includes("au club"), "fiche sac marquée « au club »");
// Hors connexion : toute la fiche marche, animation comprise.
await page.goto(url + "#tech-crochet-avant");
await page.waitForSelector("#anim-tech canvas");
await page.context().setOffline(true);
await page.click("details.execution > summary");
verifier(await page.locator(".etapes li").count() >= 4 && await page.locator("#anim-tech canvas").count() === 1, "hors connexion : étapes et animation toujours là");
await page.context().setOffline(false);
await page.goto(url + "#techniques");
await page.click('[data-action="biblio-accueil"]').catch(() => {});
await page.click('.cat-tuile[data-c="coups"]');
verifier(await page.locator('[data-action="biblio-video"], .a-video').count() === 0, "bibliothèque : plus de filtre ni de marque « vidéo »");

await page.click('#onglets [data-route="accueil"]'); await page.click('.liste-raccourcis [data-route="chrono"]');
await page.waitForSelector("#zone-chrono .chrono");
await page.click('[data-action="preset"][data-i="1"]');
await page.click('details.replie summary >> text=Régler moi-même');
verifier((await page.locator("#zone-chrono .round").innerText()).startsWith("3 × 3:00"), "preset amateur 3 × 3 min");
await page.click('[data-action="pas"][data-k="rounds"][data-d="1"]');
verifier((await page.locator("#zone-chrono .round").innerText()).startsWith("4 × 3:00"), "réglage du nombre de rounds");
await shot("11-chrono");
// Musique : par défaut, l'app se mélange à la musique de l'utilisateur ; volume du coach réglable.
verifier(await page.isChecked('[data-action="musique"]'), "musique : « garder ma musique » coché par défaut");
verifier(await page.evaluate(() => navigator.audioSession.type) === "ambient", "musique : session audio « ambient » (se mélange à Spotify)");
await page.locator("#volume-coach").fill("60");
verifier((await page.textContent("#volume-coach-val")).trim() === "60 %", "volume du coach : affiché pendant le réglage");
verifier(await page.evaluate(() => JSON.parse(localStorage.getItem("boxe.etat.v1")).profil.audio.volume) === 60, "volume du coach : enregistré");
await page.click('[data-action="musique"]');
verifier(await page.evaluate(() => navigator.audioSession.type) === "auto", "musique décochée : comportement normal du navigateur");
await page.click('[data-action="musique"]');
verifier(await page.evaluate(() => navigator.audioSession.type) === "ambient", "musique recochée");
await page.locator("#volume-coach").evaluate((n) => n.scrollIntoView());
await shot("11b-chrono-musique");
await page.click('#zone-chrono [data-c="go"]');
await page.waitForTimeout(300);
await page.click('#zone-chrono [data-c="go"]');

await page.click('#onglets [data-route="accueil"]');
await page.click('[data-route="profil"]');
await page.click('[data-action="garde"][data-g="orthodoxe"]');
await page.goto(url + "#tech-jab");
await page.waitForSelector(".etapes", { state: "attached" });
verifier((await page.locator(".resume + p").innerText()).includes("orthodoxe"), "la fiche suit le changement de garde");
await page.goto(url + "#profil");
await page.waitForSelector(".choix-garde");
await shot("12-profil");
// Widget iPhone (5.12) : le script copié contient la semaine type, sans les notes.
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
// 5.25 : planning envoyé sur GitHub pour le widget de l'app Claude (GitHub simulé).
const github = { fichier: null, envois: 0, refuse: true };
await page.route("https://api.github.com/**", async (r) => {
  const tetes = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const rep = (status, o = {}) => r.fulfill({ status, headers: tetes, contentType: "application/json", body: JSON.stringify(o) });
  const q = r.request();
  if (q.method() === "OPTIONS") return rep(204);
  if (github.refuse) return rep(401);
  if (q.method() === "GET") return github.fichier ? rep(200, { sha: String(github.envois) }) : rep(404);
  github.fichier = JSON.parse(Buffer.from(JSON.parse(q.postData()).content, "base64").toString("utf8")); github.envois++;
  return rep(200);
});
await page.click('#widget summary:has-text("Relier le widget")');
await page.fill("#cle-github", "github_pat_" + "x".repeat(30));
await page.click('[data-action="planning-relier"]');
await page.waitForFunction(() => document.getElementById("toast").textContent.includes("refuse la clé"));
verifier(await page.evaluate(() => localStorage.getItem("boxe.widget.github")) === null, "planning : une clé refusée n'est pas gardée");
github.refuse = false;
await page.click('[data-action="planning-relier"]');
await page.waitForSelector('[data-action="planning-envoyer"]');
verifier(Object.values(github.fichier.plan).filter((c) => c === "club").length === 2 && !("combat" in github.fichier), "planning : jours de club envoyés à la liaison");
verifier(!(await page.evaluate(() => localStorage.getItem("boxe.etat.v1"))).includes("github_pat_"), "planning : la clé n'est pas dans les données sauvegardées");
await page.locator("#widget").scrollIntoViewIfNeeded(); await shot("12b-widget-relie");
const [envoisAvant, planAvant] = [github.envois, JSON.stringify(github.fichier.plan)];
const jourLibre = await page.evaluate(() => [...document.querySelectorAll('[data-cle="jours_club"]')].find((b) => b.getAttribute("aria-pressed") !== "true" && !b.classList.contains("actif") && !b.classList.contains("active"))?.dataset.j);
await page.click(`[data-cle="jours_club"][data-j="${jourLibre}"]`);
for (let i = 0; i < 40 && github.envois === envoisAvant; i++) await page.waitForTimeout(200);
verifier(github.envois > envoisAvant && github.fichier.plan[jourLibre] === "club", "planning : un jour de club ajouté part tout seul");
await page.click(`[data-cle="jours_club"][data-j="${jourLibre}"]`);
for (let i = 0; i < 40 && JSON.stringify(github.fichier.plan) !== planAvant; i++) await page.waitForTimeout(200);
verifier(JSON.stringify(github.fichier.plan) === planAvant, "planning : le jour retiré part aussi");
await page.click('#widget summary:has-text("Ancien widget")');
await page.click('[data-action="widget-copier"]');
await page.waitForTimeout(200);
const scriptWidget = await page.evaluate(() => navigator.clipboard.readText().catch(() => document.getElementById("texte-widget").value));
verifier(/const DONNEES = \{"v":1,"maj":"[^"]+","plan":\{/.test(scriptWidget) && scriptWidget.includes('"club"') && !scriptWidget.includes('"logs"'), "widget : script copié avec la semaine type, sans les notes");
await page.waitForSelector('[data-action="widget-maj"]');
verifier(await page.locator('[data-action="widget-maj"]').count() === 1, "widget : bouton « Mettre à jour le widget » après la copie");

// ---------- V2 : carnet du club et coach vocal ----------
await page.goto(url + "#club");
await page.waitForSelector('[data-action="nouvelle-note"]');
await page.click('[data-action="nouvelle-note"]');
await page.waitForSelector('[data-action="club-intensite"]');
await page.click('[data-action="club-intensite"][data-n="9"]');
await page.click('[data-action="club-travail"][data-t="pattes"]');
await page.click('[data-action="club-travail"][data-t="sparring"]');
await page.fill("#combo-texte", "1-2 rouler crochet");
await page.click('[data-action="club-ajout-combo"]');
await page.fill("#combo-texte", "jab au corps, jab");
await page.press("#combo-texte", "Enter");
const oraux = await page.locator(".combos-club small").allInnerTexts();
verifier(oraux.length === 2 && oraux[0].includes("jab, direct, rouler, crochet"), "combos du club compris : " + oraux.join(" | "));
await shot("13-carnet-note");
await page.fill('[data-action="club-notes"]', "Coach : rentrer le menton sur le crochet");
await page.click('[data-action="club-enregistrer"]');
await page.waitForSelector(".ligne-club");
verifier((await page.locator(".ligne-club .intensite").innerText()).startsWith("9"), "cours enregistré dans le carnet");
await shot("14-carnet-liste");

await page.goto(url + "#accueil");
await page.waitForSelector(".carte-jour");
verifier(await page.locator(".conseil").count() <= 2, "accueil sobre après le cours : " + (await page.locator(".conseil").allInnerTexts()).join(" | "));
await shot("15-accueil-apres-club");
await page.click('#onglets [data-route="accueil"]'); await page.click('.liste-raccourcis [data-route="programme"]');
await page.click('[data-action="onglet-prog"][data-o="semaines"]');
await page.click('.semaine-prog.courante [data-seance="s1-b"]');
await page.waitForSelector('[data-action="fatigue"]');
verifier((await page.locator(".seance-entete .surtitre").innerText()).includes("allégée"), "cours dur → la séance suivante est allégée");
let alleges = 0;
while (await page.locator('[data-action="terminer"]').count() === 0) {
  await page.click('[data-action="etape"][data-pas="1"]');
  alleges += await page.locator(".exo .type", { hasText: "allégé" }).count();
}
verifier(alleges >= 2, `blocs allégés signalés (${alleges})`);
await page.click('[data-action="abandonner"]');
await page.click('#dialogue [data-r="1"]');

await page.click('#onglets [data-route="accueil"]'); await page.click('.liste-raccourcis [data-route="chrono"]');
await page.waitForSelector("#zone-chrono .chrono");
await page.click('details.replie summary >> text=Réglages de la voix');
verifier((await page.locator(".bloc", { hasText: "Coach vocal" }).innerText()).includes("appris au club"), "le coach vocal connaît les combos du club");
await page.click('[data-action="vocal-rythme"][data-r="rapide"]');
await page.click('[data-action="vocal-test"]');
await shot("16-chrono-vocal-reglages");
await page.evaluate(() => { window.__dits = []; scrollTo(0, 0); });
await page.click('#zone-chrono [data-c="go"]');
await page.click('#zone-chrono [data-c="passer"]');
await page.waitForTimeout(6000);
const dits = await page.evaluate(() => window.__dits);
verifier(dits.length >= 1, "la voix annonce des combos pendant le round : " + dits.join(" / "));
verifier((await page.locator("#zone-chrono .annonce").innerText()).length > 0, "l'annonce s'affiche en grand");
verifier(await page.locator("#zone-chrono .annonce").evaluate((n) => getComputedStyle(n).borderTopColor !== "rgba(0, 0, 0, 0)"), "5.19 : le combo annoncé est encadré");
await shot("17-chrono-annonce");
await page.click('#zone-chrono [data-c="vocal"]');
await page.evaluate(() => { window.__dits = []; });
await page.waitForTimeout(4000);
verifier((await page.evaluate(() => window.__dits)).length === 0, "voix coupée : plus rien n'est dit");
await page.click('#zone-chrono [data-c="go"]');
// 5.17 : en pause, les derniers coups annoncés et leur fiche, sans perdre le chrono.
await page.waitForSelector("#zone-chrono .revoir-coups:not([hidden]) li");
const nbRevoir = await page.locator("#zone-chrono .revoir-coups li").count();
verifier(nbRevoir >= 1 && nbRevoir <= 3, `5.17 : en pause, les ${nbRevoir} derniers coups annoncés`);
const tempsPause = await page.locator("#zone-chrono .temps").innerText();
await page.locator("#zone-chrono .revoir-coups .puce").first().scrollIntoViewIfNeeded();
await shot("17b-pause-derniers-coups");
await page.locator("#zone-chrono .revoir-coups .puce").first().click();
await page.waitForSelector("#zone-chrono .fiche-rapide:not([hidden]) .anim canvas");
await shot("17c-pause-fiche");
await page.click('#zone-chrono [data-c="fiche-fermer"]');
verifier(await page.locator("#zone-chrono .fiche-rapide").isHidden() && (await page.locator("#zone-chrono .temps").innerText()) === tempsPause, "5.17 : la fiche se referme, le chrono n'a pas bougé");
await page.click('#zone-chrono [data-c="go"]');
verifier(await page.locator("#zone-chrono .revoir-coups").isHidden(), "5.17 : on reprend, la liste disparaît");
await page.click('#zone-chrono [data-c="go"]');

// ---------- V3 : exercices des pros ----------
await page.goto(url + "#profil");
await page.click('[data-action="garde"][data-g="fausse-garde"]');
await page.goto(url + "#techniques");
await page.click('.segments.biblio [data-route="pros"]');
await page.waitForSelector(".tech-num.pro");
verifier(await page.locator(".tech-num.pro").count() === 11, "11 exercices des pros à source solide");
verifier(await page.locator("details.replie", { hasText: "Comment ces exercices ont été choisis" }).evaluate((d) => !d.open), "coulisses des pros repliées");
verifier((await page.locator(".tech-num.pro").allInnerTexts()).join(",") === "1,2,3,4,5,6,7,8,9,10,11", "exercices des pros numérotés de 1 à 11");
await page.click("summary:has-text('Comment ces exercices ont été choisis')");
verifier((await page.locator(".bloc", { hasText: "Retirés" }).innerText()).includes("Le numéro et la défense"), "les 5 exercices retirés sont listés");
verifier(await page.locator(".regle-pro").count() === 2, "2 règles des pros affichées");
await shot("18-pros-liste");
await page.goto(url + "#pro-jab-trois-vitesses");
await page.waitForSelector(".exo");
verifier(await page.locator(".carte-niveau").count() === 0, "fiche pro jamais pratiquée : pas de « Niveau 1 » répété");
verifier(await page.locator(".exo:visible").count() === 1, "fiche pro : seul le niveau conseillé est déplié");
await page.click('details.replie summary >> text=autres niveaux');
verifier((await page.locator(".exo").nth(1).innerText()).includes("Sans sac : en shadow"), "niveau au sac adapté sans sac");
verifier((await page.locator(".exo").nth(0).innerText()).includes("main droite revient au menton"), "fausse garde : jab de la main droite");
await page.goto(url + "#pro-appuis-danses");
await page.waitForSelector(".exo");
for (const note of ["5", "6"]) {
  await page.click(`[data-action="pro-note"][data-n="${note}"]`);
  await page.click('[data-action="pro-enregistrer"]');
  await page.waitForTimeout(150);
}
verifier((await page.locator(".niveau-gros").innerText()).startsWith("Niveau 2"), "deux séances ≤ 6/10 → niveau 2 conseillé");
await shot("19-pro-progression");
await page.click('[data-action="pro-note"][data-n="9"]');
await page.click('[data-action="pro-enregistrer"]');
await page.waitForTimeout(150);
verifier((await page.locator(".niveau-gros").innerText()).startsWith("Niveau 1"), "9/10 → on redescend");
await page.goto(url + "#suivi");
await page.click('[data-action="onglet-suivi"][data-o="progres"]');
await page.waitForSelector(".tuiles"); await ouvrirFamilles();
verifier((await page.locator(".bloc", { hasText: "Exercices des pros" }).innerText()).includes("Appuis dansés"), "le suivi montre les exercices des pros pratiqués");
await page.screenshot({ path: `${dossier}/20b-tableau-de-bord.png`, fullPage: true });

await page.screenshot({ path: `${dossier}/20-suivi-final.png`, fullPage: true });

// ---------- V5 étape 0 : sauvegarde en fichier et restauration sans perte ----------
const compter = () => page.evaluate(() => {
  const e = JSON.parse(localStorage.getItem("boxe.etat.v1"));
  const n = (c) => Object.values(e[c]).filter((o) => !o.supprime).length;
  return { seances: Object.values(e.logs).filter((l) => !l.supprime && l.termine).length, club: n("carnet"), pratiques: n("pratiques"), prenom: e.profil.prenom, garde: e.profil.garde, jours_club: e.profil.jours_club.length };
});
await page.goto(url + "#profil");
await page.fill('[data-action="prenom"]', "Testeur");
const avant = await compter();
verifier(avant.seances === 1 && avant.club === 1 && avant.pratiques === 3, `données avant sauvegarde : ${JSON.stringify(avant)}`);
await page.waitForSelector('[data-action="enregistrer-fichier"]');
await page.locator(".sauvegarde").scrollIntoViewIfNeeded();
await shot("21-sauvegarde");
const [telechargement] = await Promise.all([page.waitForEvent("download"), page.click('[data-action="enregistrer-fichier"]')]);
verifier(/^boxe-coach-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(telechargement.suggestedFilename()), "fichier de sauvegarde nommé et daté : " + telechargement.suggestedFilename());
const cheminSauvegarde = `${dossier}/sauvegarde.json`;
await telechargement.saveAs(cheminSauvegarde);
const contenu = JSON.parse((await import("node:fs")).readFileSync(cheminSauvegarde, "utf8"));
verifier(contenu.app === "boxe-coach" && Object.keys(contenu.logs).length >= 1, "le fichier contient toutes les données");

// Téléphone « vide » : on efface tout, on refait l'accueil, puis on restaure le fichier.
await page.evaluate(() => localStorage.clear());
await page.goto(url);
await page.reload();
await page.waitForSelector(".bienvenue");
await page.click('[data-action="fin-bienvenue"]');
await page.click('[data-action="tuto-fin"]');
await page.waitForSelector(".carte-jour");
await page.goto(url + "#profil");
await page.waitForSelector('[data-action="ouvrir-fichier"]', { state: "attached" });
// Un mauvais fichier est refusé proprement.
await page.setInputFiles('[data-action="ouvrir-fichier"]', { name: "photo.json", mimeType: "application/json", buffer: Buffer.from('{"autre":"chose"}') });
await page.waitForTimeout(200);
verifier((await page.locator("#toast").innerText()).includes("pas une sauvegarde"), "un fichier qui n'est pas une sauvegarde est refusé");
await page.setInputFiles('[data-action="ouvrir-fichier"]', cheminSauvegarde);
await page.waitForSelector("#dialogue:not([hidden])");
verifier((await page.locator("#dialogue").innerText()).includes("1 séance, 1 cours de club, 3 exercices des pros"), "la restauration annonce ce qu'elle contient");
await shot("22-restauration");
await page.click('#dialogue [data-r="1"]');
await page.waitForTimeout(200);
const apres = await compter();
verifier(JSON.stringify(apres) === JSON.stringify(avant), `tout est restauré à l'identique : ${JSON.stringify(apres)}`);
verifier(await page.locator("summary", { hasText: "Copies de sécurité" }).count() === 1, "une copie de l'état d'avant restauration est proposée");
await page.goto(url + "#suivi");
await page.click('[data-action="onglet-suivi"][data-o="historique"]');
verifier(await page.locator(".histo").count() === 5, "l'historique restauré s'affiche : 1 séance, 1 cours, 3 exercices des pros");
await page.click('[data-action="filtre-histo"][data-t="seance"]');
verifier(await page.locator(".histo").count() === 1, "filtre de l'historique : séances seulement");
await page.click('[data-action="filtre-histo"][data-t="pros"]');
verifier(await page.locator(".histo").count() === 3, "filtre de l'historique : exercices des pros");
await shot("23-historique-pros");
await page.click('[data-action="filtre-histo"][data-t=""]');
await page.reload();
verifier((await compter()).seances === 1, "la restauration survit au rechargement");
// Ancien format : copier-coller du texte de la V4 (sans en-tête).
const texteV4 = JSON.stringify({ ...contenu, app: undefined, exporte_le: undefined });
await page.evaluate(() => localStorage.clear());
await page.goto(url + "#profil");
await page.reload();
await page.waitForSelector(".bienvenue");
await page.click('[data-action="fin-bienvenue"]');
await page.click('[data-action="tuto-fin"]');
await page.goto(url + "#profil");
await page.click('summary >> text=Par copier-coller');
await page.click('[data-action="montrer-import"]');
await page.fill("#texte-import", texteV4);
await page.click('[data-action="importer"]');
await page.click('#dialogue [data-r="1"]');
await page.waitForTimeout(200);
verifier(JSON.stringify(await compter()) === JSON.stringify(avant), "une sauvegarde copiée-collée de la V4 se restaure aussi");

// --- V5 étape 6 : migration v1 → v2, mensurations, maîtrise, test du mois ---
const etatV1 = { version: 1, profil: { onboarding_fait: true, garde: "fausse-garde", jours_club: ["mardi"], semaine: 1, maj: 1 },
  logs: { a: { id: "a", code: "A", titre: "Technique", semaine: 1, date: "2026-11-02", cree: 1, maj: 1, termine: true, blocs: [] } }, carnet: {}, pratiques: {} };
await page.evaluate((e) => { localStorage.clear(); localStorage.setItem("boxe.etat.v1", JSON.stringify(e)); }, etatV1);
await page.goto(url + "#profil"); await page.reload();
await page.waitForSelector("#replie-mensurations");
const copieV2 = await page.evaluate(() => JSON.parse(localStorage.getItem("boxe.copie.avant-v2")));
verifier(JSON.stringify(copieV2?.etat) === JSON.stringify(etatV1), "migration : copie intacte des données v1 gardée (avant-v2)");
await page.click("#replie-mensurations > summary");
await page.click('.mensurations [data-action="sexe"][data-s="homme"]');
await page.fill('[data-action="mensuration"][data-k="taille_cm"]', "178");
await page.fill('[data-action="poids"]', "72,5");
await page.fill('[data-action="mensuration"][data-k="allonge_cm"]', "183");
verifier((await page.locator("#texte-categorie").innerText()).includes("Moyen (70 à 75 kg)"), "poids 72,5 kg homme → catégorie Moyen (FFBoxe)");
await page.locator(".mensurations").screenshot({ path: `${dossier}/30-mensurations.png` });
await page.reload(); await page.click("#replie-mensurations > summary"); await page.waitForSelector("#replie-mensurations[open] .mensurations");
verifier(await page.inputValue('[data-action="poids"]') === "72.5" && await page.inputValue('[data-action="mensuration"][data-k="taille_cm"]') === "178", "mensurations gardées après rechargement");
const apresMigr = await page.evaluate(() => JSON.parse(localStorage.getItem("boxe.etat.v1")));
verifier(apresMigr.version === 2 && apresMigr.logs.a && apresMigr.profil.jours_club[0] === "mardi", "migration : version 2, séances et réglages conservés");
await page.goto(url + "#tech-jab"); await page.waitForSelector(".maitrise");
await page.click('.maitrise [data-n="3"]');
verifier(await page.locator('.maitrise [aria-checked="true"]').innerText() === "Maîtrisé", "fiche : auto-évaluation « Maîtrisé » enregistrée");
await page.goto(url + "#suivi"); await page.waitForSelector(".bilan");
await ouvrirFamilles();
verifier((await page.locator(".famille.ressenti").innerText()).includes("Le jab"), "Progrès : la maîtrise apparaît côté ressenti");
verifier((await page.locator(".famille.mesures").innerText()).includes("72.5 kg"), "Progrès : le poids apparaît côté mesures");
await page.click('.test-mois [data-route="test-mois"]');
await page.waitForSelector('[data-action="test-valeur"]');
verifier(await page.locator('[data-t="test-burpees"]').count() === 1 || await page.locator('[data-t="test-corde"]').count() === 1, "test du mois : corde ou burpees selon le matériel");
await page.click('[data-action="test-enregistrer"]');
verifier(await page.locator(".test-mois, .bilan").count() === 0, "test vide refusé");
await page.fill('[data-t="test-pompes"]', "20");
await page.click('[data-action="test-enregistrer"]');
await page.waitForSelector(".bilan");
await ouvrirFamilles();
verifier((await page.locator(".test-mois").innerText()).includes("Prochain"), "test enregistré : le prochain est dans 4 semaines");
verifier((await page.locator(".famille.mesures").innerText()).includes("Pompes"), "le résultat du test rejoint les tests physiques");
await page.click('[data-action="onglet-suivi"][data-o="historique"]');
await page.click('[data-action="filtre-histo"][data-t="mesure"]');
verifier(await page.locator(".histo").count() === 2, "historique : filtre Mesures (pesée + test)");
await page.click('[data-action="onglet-suivi"][data-o="progres"]');
await page.click('[data-action="periode"][data-p="mois"]');
verifier((await page.locator(".bilan").innerText()).includes("mois d'avant"), "bilan du mois comparé au mois d'avant");
await page.screenshot({ path: `${dossier}/31-bilan.png`, fullPage: true });

// --- V5 étape 7 : coach de progression ---
await page.evaluate(() => {
  const e = JSON.parse(localStorage.getItem("boxe.etat.v1"));
  const d = (k) => { const x = new Date(); x.setDate(x.getDate() - k); return x.toISOString().slice(0, 10); };
  for (const [i, k] of [[1, 5], [2, 3]]) e.logs["dur" + i] = { id: "dur" + i, code: "A", titre: "Technique", semaine: 1, date: d(k), cree: i, maj: i, termine: true, fatigue_avant: 3,
    blocs: [{ index: 0, type: "physique", exercice_id: "gainage", cible: 6, note: 9, fait: true, resultats: {}, def: { type: "physique", exercice_id: "gainage", format: "3 × 30 s, repos 30 s", duree_min: 2.5 } }] };
  e.profil.semaine = 2;
  e.maitrise = { ...e.maitrise, "m-pas-avant-arriere": { id: "m-pas-avant-arriere", technique_id: "pas-avant-arriere", niveau: 2, date: d(1), historique: [], maj: 1 } };
  localStorage.setItem("boxe.etat.v1", JSON.stringify(e));
});
await page.goto(url + "#accueil"); await page.reload();
await page.waitForSelector(".carte-jour");
await page.goto(url + "#suivi"); await page.waitForSelector(".coach-prog");
const prop = page.locator(".proposition.baisser");
verifier(await prop.count() === 1 && (await prop.innerText()).includes("9/10 (cible 6) puis 9/10"), "coach : gainage trop dur deux fois → un cran de moins, avec les notes qui le justifient");
verifier((await prop.innerText()).includes("3 × 30 s, repos 30 s → 2 × 30 s, repos 30 s"), "coach : l'exemple montre le changement exact");
await page.locator(".coach-prog").screenshot({ path: `${dossier}/32-coach.png` });
await prop.locator('[data-action="prop-appliquer"]').click();
verifier(await page.locator(".proposition.baisser").count() === 0 && (await page.locator(".ajustements").first().innerText()).includes("Gainage"), "ajustement appliqué et listé");
await page.goto(url + "#programme"); await page.click('[data-action="onglet-prog"][data-o="semaines"]'); await page.waitForSelector(".semaine-prog");
const ligneGainage = page.locator(".semaine-prog.courante li", { hasText: "Gainage ventral" }).first();
verifier((await ligneGainage.innerText()).includes("2 × 30 s") && (await ligneGainage.innerText()).includes("ajusté −1"), "programme : le gainage passe à 2 séries, marqué « ajusté »");
await page.goto(url + "#suivi"); await page.waitForSelector(".coach-prog");
await page.click('.coach-prog [data-action="revision-ajouter"][data-t="pas-avant-arriere"]');
verifier((await page.locator(".coach-prog").innerText()).includes("en révision"), "technique notée « En cours » d'une semaine passée mise en révision");
await page.click('[data-action="ajust-annuler"]');
await page.goto(url + "#programme"); await page.click('[data-action="onglet-prog"][data-o="semaines"]'); await page.waitForSelector(".semaine-prog");
verifier((await page.locator(".semaine-prog.courante li", { hasText: "Gainage ventral" }).first().innerText()).includes("3 × 30 s"), "annuler : retour exact au programme");

// 5.9 : séance faite sans l'app, correction d'une séance passée, rappels dans le Calendrier.
await page.evaluate(() => { const e = JSON.parse(localStorage.getItem("boxe.etat.v1")); for (const l of Object.values(e.logs)) l.supprime = true; e.profil.seance_en_cours = null; localStorage.setItem("boxe.etat.v1", JSON.stringify(e)); });
await page.goto(url + "#accueil"); await page.reload(); await page.waitForSelector(".carte-jour");
if (await page.locator('.carte-jour [data-action="sans-app"]').count()) {
  verifier(await page.locator('.carte-jour .options-jour:not([open])').count() === 1, "carte du jour : les autres choix sont rangés");
  await page.click(".carte-jour .options-jour > summary");
  await page.click('.carte-jour [data-action="sans-app"]');
  verifier((await page.locator(".sans-app").innerText()).includes("Vise environ"), "sans l'app : une seule note, avec la difficulté visée");
  await page.click('.sans-app [data-action="sans-app-note"][data-n="5"]');
  await page.waitForTimeout(150);
  verifier(await page.locator(".jour.auj.fait").count() === 1, "sans l'app : la séance compte dans la semaine");
  await page.goto(url + "#suivi"); await page.click('[data-action="onglet-suivi"][data-o="historique"]');
  await page.click(".histo summary >> nth=0");
  verifier((await page.locator(".histo").first().innerText()).includes("sans l'app"), "historique : séance marquée « sans l'app »");
  await page.click('.histo [data-action="histo-modifier"] >> nth=0');
  await page.selectOption('.edition-seance select >> nth=1', "8");
  await page.click('[data-action="histo-fin-edition"]');
  const notes = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("boxe.etat.v1")).logs).filter((l) => l.sans_app && !l.supprime)[0].blocs.map((b) => b.note));
  verifier(notes[1] === 8, "historique : une note corrigée est enregistrée");
}
await page.goto(url + "#profil"); await page.waitForSelector('[data-action="rappels-calendrier"]');
const [telIcs] = await Promise.all([page.waitForEvent("download"), page.click('[data-action="rappels-calendrier"]')]);
const ics = (await import("node:fs")).readFileSync(await telIcs.path(), "utf8");
verifier(ics.startsWith("BEGIN:VCALENDAR") && (ics.match(/BEGIN:VEVENT/g) ?? []).length >= 3, "rappels : fichier Calendrier avec les séances de la semaine");

// Idée 18 : objectif personnel (profil), il ne change pas le programme.
await page.selectOption('[data-action="objectif"]', "endurance");
await page.waitForFunction(() => document.querySelector(".objectif p")?.textContent.includes("séance course"));
verifier(JSON.parse(await page.evaluate(() => localStorage.getItem("boxe.etat.v1"))).profil.objectif === "endurance", "objectif : enregistré dans le profil");
// Idée 17 : image du bilan du mois (PNG 1080 × 1350).
await page.goto(url + "#suivi"); await page.click('[data-action="onglet-suivi"][data-o="progres"]'); await page.click('[data-action="periode"][data-p="mois"]');
const [telImg] = await Promise.all([page.waitForEvent("download"), page.click('[data-action="image-mois"]')]);
const png = (await import("node:fs")).readFileSync(await telImg.path());
verifier(png.subarray(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350 && telImg.suggestedFilename().startsWith("bilan-boxe-"), "bilan du mois : image PNG 1080 × 1350 téléchargée");
// Idée 19 : fiche tactique fausse garde face à un droitier, avec ses sources.
await page.goto(url + "#tech-gaucher-contre-droitier"); await page.waitForSelector("h1, h2");
verifier((await page.textContent("main")).includes("pied avant") && (await page.locator('a[href*="boxingnewsonline"]').count()) > 0, "fiche fausse garde face à un droitier : affichée avec ses sources");
// Préparation combat (13 déc.) : la date saisie adapte la semaine en cours.
const dansJours = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
await page.goto(url + "#profil"); await page.waitForSelector('[data-action="combat-date"]');
await page.fill('[data-action="combat-date"]', dansJours(20));
await page.waitForSelector('[data-action="combat-format"]');
const etatCombat = () => page.evaluate(() => JSON.parse(localStorage.getItem("boxe.etat.v1")).profil);
verifier((await etatCombat()).combat?.date === dansJours(20) && (await etatCombat()).objectif === "endurance", "combat : date enregistrée, objectif choisi gardé");
verifier((await page.textContent(".combat .conseil")).includes("J-20"), "combat : le profil dit où on en est (J-20)");
await shot("40-combat-profil");
await page.goto(url + "#accueil"); await page.waitForSelector(".bandeau-combat");
verifier((await page.textContent(".bandeau-combat")).includes("spécifique"), "combat : bandeau sur l'accueil (phase spécifique)");
await shot("41-combat-accueil");
await page.goto(url + "#programme"); await page.click('[data-action="onglet-prog"][data-o="semaines"]'); await page.waitForSelector(".semaine-prog.courante");
verifier((await page.textContent(".semaine-prog.courante")).includes("Simulation de combat"), "combat : simulation de combat dans la semaine en cours");
await page.goto(url + "#profil"); await page.waitForSelector('[data-action="combat-format"]');
await page.selectOption('[data-action="combat-format"]', "3x3");
await page.fill('[data-action="combat-date"]', dansJours(1));
await page.waitForFunction(() => document.querySelector(".combat .conseil")?.textContent.includes("Demain"));
await page.goto(url + "#programme"); await page.click('[data-action="onglet-prog"][data-o="semaines"]'); await page.waitForSelector(".semaine-prog.courante");
verifier((await page.locator(".semaine-prog.courante h4", { hasText: "Activation de la veille" }).count()) >= 2, "combat : la veille, activation légère à la place des séances");
await page.goto(url + "#profil"); await page.waitForSelector('[data-action="combat-retirer"]');
await page.click('[data-action="combat-retirer"]'); await page.click('#dialogue [data-r="1"]');
await page.waitForFunction(() => !document.querySelector('[data-action="combat-retirer"]'));
verifier((await etatCombat()).combat === null, "combat : retiré, programme normal");
await page.goto(url + "#accueil"); await page.waitForSelector(".carte-jour");
verifier(await page.locator(".bandeau-combat").count() === 0, "combat : plus de bandeau une fois retiré");
// Bilan après le combat (13 déc.) : le lendemain, il s'ouvre tout seul à l'ouverture de l'app.
const majProfilE2e = (patch) => page.evaluate((p) => { const e = JSON.parse(localStorage.getItem("boxe.etat.v1")); Object.assign(e.profil, p, { maj: Date.now() }); localStorage.setItem("boxe.etat.v1", JSON.stringify(e)); }, patch);
await majProfilE2e({ combat: { date: dansJours(-1), format: "3x2" } });
await page.goto(url + "#accueil"); await page.reload(); await page.waitForSelector(".bilan-combat");
verifier(page.url().endsWith("#bilan-combat") && await page.locator("#onglets").isHidden(), "bilan du combat : s'ouvre tout seul le lendemain, sans onglets");
verifier(await page.locator(".question-combat .noteur.onze").count() >= 5 && await page.locator('[data-action="bilan-note"][data-q="fatigue"]').count() === 11, "bilan du combat : questions notées de 0 à 10");
await shot("42-bilan-combat");
await page.click('[data-action="bilan-plus-tard"]'); await page.waitForSelector(".carte-jour");
await page.reload(); await page.waitForSelector(".carte-jour");
verifier(!page.url().endsWith("#bilan-combat") && (await page.textContent(".bandeau-combat")).includes("Bilan du combat"), "bilan du combat : « plus tard » = pas aujourd'hui, rappel sur l'accueil");
await page.click(".bandeau-combat"); await page.waitForSelector(".bilan-combat");
await page.click('[data-action="bilan-note"][data-q="fatigue"][data-n="8"]');
await page.click('[data-action="bilan-note"][data-q="stress_avant"][data-n="6"]');
await page.click('[data-action="bilan-note"][data-q="technique"][data-n="0"]');
await page.click('[data-action="bilan-resultat"][data-v="victoire"]');
await page.click('[data-action="bilan-arret"][data-v="non"]');
await page.fill('[data-action="bilan-notes"]', "Bien tenu le jab");
await page.click('[data-action="bilan-enregistrer"]'); await page.waitForSelector(".bilan-combat h1");
const bilanE2e = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("boxe.etat.v1")).mesures).find((m) => m.type === "bilan-combat"));
verifier(bilanE2e && bilanE2e.reponses.fatigue === 8 && bilanE2e.reponses.technique === 0 && bilanE2e.reponses.coups === null && bilanE2e.resultat === "victoire" && bilanE2e.notes === "Bien tenu le jab", "bilan du combat : réponses enregistrées (0 compris, vides laissées vides)");
verifier((await page.textContent(".bilan-combat")).includes("Tenir les rounds"), "bilan du combat : conseil de reprise tiré des réponses (cardio)");
await shot("43-bilan-combat-conseils");
await page.click('[data-action="bilan-conseil"][data-objectif="endurance"]');
verifier((await etatCombat()).objectif === "endurance", "bilan du combat : le conseil choisit l'objectif endurance");
await page.click('[data-action="bilan-fin"]'); await page.waitForSelector(".carte-jour");
await page.reload(); await page.waitForSelector(".carte-jour");
verifier(!page.url().endsWith("#bilan-combat"), "bilan du combat : ne s'ouvre plus une fois fait");
verifier((await page.textContent(".carte-jour h2")).includes("Récupération") || (await page.locator('.carte-jour [data-action="noter-club"]').count()) > 0, "lendemain de combat : pas de séance proposée, récupération");
await page.goto(url + "#programme"); await page.click('[data-action="onglet-prog"][data-o="semaines"]'); await page.waitForSelector(".semaine-prog.courante");
verifier((await page.locator(".semaine-prog.courante .badge", { hasText: "prépa combat" }).count()) >= 2, "combat : semaine de reprise allégée");
await page.goto(url + "#suivi"); await page.click('[data-action="onglet-suivi"][data-o="progres"]'); await page.waitForSelector(".combats");
verifier((await page.textContent(".combats")).includes("8/10"), "bilan du combat : visible dans Progrès");
await page.click('[data-action="onglet-suivi"][data-o="historique"]');
verifier(await page.locator(".histo", { hasText: "Bilan du combat" }).count() === 1, "bilan du combat : dans l'historique");
await majProfilE2e({ combat: null });

verifier(erreurs.length === 0, "aucune erreur JavaScript" + (erreurs.length ? " : " + erreurs.join(" | ") : ""));
await navigateur.close();
