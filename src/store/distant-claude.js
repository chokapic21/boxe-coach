// Adaptateur vers la base de données de l'artifact Claude (capacité « db »).
// Chaque personne a ses données privées dans data/users/<id> : un document
// « profil », un document par séance (log_<id>) et un par cours de club (club_<id>). Si la capacité est absente (page
// hébergée ailleurs, hors connexion), on reste en local.

export async function distantClaude({ delaiMs = 15000 } = {}) {
  if (!globalThis.claude?.use) return null;
  const attente = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), delaiMs))]);
  const db = await attente(globalThis.claude.use("db"));
  const user = await attente(globalThis.claude.use("user"));
  if (!db || !user) return null;
  const uid = await attente(user.id());
  if (!uid) return null;
  const col = db.collection(`data/users/${uid}`);
  const plat = (o) => JSON.parse(JSON.stringify(o));
  // Une écriture à la fois par document.
  const files = new Map();
  const enFile = (cle, fn) => {
    const p = (files.get(cle) ?? Promise.resolve()).then(fn, fn);
    files.set(cle, p.catch(() => {}));
    return p;
  };
  return {
    async lireTout() {
      const snap = await col.get();
      const out = { profil: null, logs: {}, carnet: {}, pratiques: {}, mesures: {}, maitrise: {} };
      for (const d of snap.docs) {
        const v = d.data();
        if (d.id === "profil") out.profil = v.valeur ?? null;
        else if (d.id.startsWith("log_") && v.valeur?.id) out.logs[v.valeur.id] = v.valeur;
        else if (d.id.startsWith("club_") && v.valeur?.id) out.carnet[v.valeur.id] = v.valeur;
        else if (d.id.startsWith("pro_") && v.valeur?.id) out.pratiques[v.valeur.id] = v.valeur;
        else if (d.id.startsWith("mes_") && v.valeur?.id) out.mesures[v.valeur.id] = v.valeur;
        else if (d.id.startsWith("mai_") && v.valeur?.id) out.maitrise[v.valeur.id] = v.valeur;
      }
      return out;
    },
    ecrireProfil(p) { return enFile("profil", () => col.doc("profil").set({ valeur: plat(p) })); },
    /** collection : "logs" (doc log_<id>), "carnet" (club_<id>) ou "pratiques" (pro_<id>). */
    ecrire(collection, l) {
      const prefixe = { carnet: "club_", pratiques: "pro_", mesures: "mes_", maitrise: "mai_" }[collection] ?? "log_";
      return enFile(prefixe + l.id, () => col.doc(prefixe + l.id).set({ valeur: plat(l) }));
    },
  };
}
