// Rappels sans serveur (5.9) : une app web installée sur iPhone ne peut pas programmer de notification
// toute seule (il faudrait un serveur d'envoi). On passe par le Calendrier de l'iPhone : un fichier .ics
// avec un rendez-vous chaque semaine pour chaque séance, et une alerte à l'heure choisie.
import { JOURS } from "./jours.js";

const JOUR_ICS = { lundi: "MO", mardi: "TU", mercredi: "WE", jeudi: "TH", vendredi: "FR", samedi: "SA", dimanche: "SU" };
const NOMS = { A: "Tech (technique)", B: "Phys (physique et cardio)", C: "Footing et mobilité (facultatif)" };

const deux = (n) => String(n).padStart(2, "0");
const dateIcs = (d, h, m) => `${d.getFullYear()}${deux(d.getMonth() + 1)}${deux(d.getDate())}T${deux(h)}${deux(m)}00`;
// Texte iCalendar : antislash, virgule, point-virgule et retours à la ligne échappés.
const echapper = (t) => String(t).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");

/**
 * Fichier .ics : un événement hebdomadaire par séance du planning (A, B, C), à l'heure choisie,
 * avec une alerte à l'heure de l'événement, et une le soir des jours de club pour noter le cours.
 * @param {{codes: Record<string,string>, heure?: string, duree?: number, url?: string, club?: boolean, maintenant?: Date}} o
 */
export function calendrierIcs({ codes = {}, heure = "18:00", duree = 45, url = "", club = true, maintenant = new Date() }) {
  const [h, m] = heure.split(":").map(Number);
  const tampon = `${maintenant.getUTCFullYear()}${deux(maintenant.getUTCMonth() + 1)}${deux(maintenant.getUTCDate())}T${deux(maintenant.getUTCHours())}${deux(maintenant.getUTCMinutes())}00Z`;
  const prochain = (jour) => {
    const i = JOURS.indexOf(jour), auj = (maintenant.getDay() + 6) % 7;
    return new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + ((i - auj + 7) % 7));
  };
  const evenement = (uid, jour, titre, texte, hh, mm, minutes) => {
    const d = prochain(jour), fin = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm + minutes);
    return ["BEGIN:VEVENT", `UID:boxe-coach-${uid}@boxe-coach`, `DTSTAMP:${tampon}`,
      `DTSTART:${dateIcs(d, hh, mm)}`, `DTEND:${dateIcs(fin, fin.getHours(), fin.getMinutes())}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${JOUR_ICS[jour]}`, `SUMMARY:${echapper(titre)}`, `DESCRIPTION:${echapper(texte)}`,
      ...(url ? [`URL:${url}`] : []),
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${echapper(titre)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"];
  };
  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Boxe Coach//Rappels//FR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Boxe Coach"];
  for (const jour of JOURS) {
    const c = codes[jour];
    if (NOMS[c]) lignes.push(...evenement(`${c}-${jour}`, jour, `Boxe : séance ${NOMS[c]}`, "Ouvre Boxe Coach : la séance du jour t'attend sur l'accueil.", h, m, duree));
    if (c === "club" && club) lignes.push(...evenement(`club-${jour}`, jour, "Boxe : noter le cours du club", "30 secondes dans Boxe Coach : intensité, travail du jour, combos appris.", 21, 30, 5));
  }
  lignes.push("END:VCALENDAR");
  return lignes.join("\r\n") + "\r\n";
}
