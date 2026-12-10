// Stockage : toujours une copie locale (localStorage), plus une copie distante
// optionnelle (base de données de l'artifact Claude, par utilisateur) qui permet
// de retrouver ses données sur un autre appareil. Les deux sont fusionnées.
import { etatVide, fusionner, reparer, COLLECTIONS } from "../domain/etat.js";

export const CLE_LOCALE = "boxe.etat.v1";

/** Stockage local sûr : renvoie null si localStorage est absent ou refuse. */
export function stockageLocal(ls = globalThis.localStorage) {
  return {
    lire() {
      try { const t = ls?.getItem(CLE_LOCALE); return t ? JSON.parse(t) : null; } catch { return null; }
    },
    ecrire(etat) {
      try { ls?.setItem(CLE_LOCALE, JSON.stringify(etat)); return true; } catch { return false; }
    },
  };
}

export class Store {
  /** @param {{local: ReturnType<typeof stockageLocal>, maintenant?: () => number}} o */
  constructor({ local, maintenant = () => Date.now() }) {
    this.local = local;
    this.maintenant = maintenant;
    this.etat = reparer(local.lire() ?? etatVide());
    this.distant = null;
    this.ecouteurs = new Set();
    this.statutSync = "local"; // local | sync | ok | erreur
  }
  ecouter(fn) { this.ecouteurs.add(fn); return () => this.ecouteurs.delete(fn); }
  _changer() {
    this.local.ecrire(this.etat);
    for (const fn of this.ecouteurs) fn(this.etat);
  }
  get profil() { return this.etat.profil; }
  get logs() { return this.etat.logs; }
  get carnet() { return this.etat.carnet; }
  get pratiques() { return this.etat.pratiques; }

  majProfil(patch) {
    this.etat.profil = { ...this.etat.profil, ...patch, maj: this.maintenant() };
    this._changer();
    this._pousser(() => this.distant?.ecrireProfil(this.etat.profil));
  }
  _enregistrer(col, obj) {
    const l = { ...obj, maj: Math.max(this.maintenant(), (obj.maj ?? 0) + 1) };
    this.etat[col] = { ...this.etat[col], [l.id]: l };
    this._changer();
    this._pousser(() => this.distant?.ecrire(col, l));
    return l;
  }
  enregistrerLog(log) { return this._enregistrer("logs", log); }
  enregistrerClub(entree) { return this._enregistrer("carnet", entree); }
  enregistrerPratique(p) { return this._enregistrer("pratiques", p); }
  supprimerPratique(id) { const l = this.etat.pratiques[id]; if (l) this.enregistrerPratique({ ...l, supprime: true }); }
  supprimerLog(id) { const l = this.etat.logs[id]; if (l) this.enregistrerLog({ ...l, supprime: true }); }
  supprimerClub(id) { const l = this.etat.carnet[id]; if (l) this.enregistrerClub({ ...l, supprime: true }); }
  /** Remplace tout (import d'une sauvegarde) en fusionnant avec l'existant. */
  importer(donnees) {
    this.etat = fusionner(this.etat, donnees);
    this._changer();
    if (this.distant) this._pousser(() => this._envoyerTout());
  }

  /** Branche le stockage distant : lit, fusionne, renvoie ce qui manque de l'autre côté. */
  async brancherDistant(distant) {
    this.distant = distant;
    this.statutSync = "sync";
    this._signal();
    try {
      const d = await distant.lireTout();
      this.etat = fusionner(this.etat, d ?? {});
      this._changer();
      await this._envoyerDiff(d ?? {});
      this.statutSync = "ok";
    } catch (e) {
      this.statutSync = "erreur";
    }
    this._signal();
  }
  async _envoyerDiff(d) {
    if ((d.profil?.maj ?? -1) < (this.etat.profil.maj ?? 0)) await this.distant.ecrireProfil(this.etat.profil);
    for (const col of COLLECTIONS) {
      const dl = d[col] ?? {};
      for (const l of Object.values(this.etat[col])) {
        if (!dl[l.id] || (dl[l.id].maj ?? 0) < (l.maj ?? 0)) await this.distant.ecrire(col, l);
      }
    }
  }
  async _envoyerTout() {
    await this.distant.ecrireProfil(this.etat.profil);
    for (const col of COLLECTIONS) for (const l of Object.values(this.etat[col])) await this.distant.ecrire(col, l);
  }
  _pousser(fn) {
    if (!this.distant) return;
    Promise.resolve().then(fn).then(
      () => { if (this.statutSync !== "ok") { this.statutSync = "ok"; this._signal(); } },
      () => { this.statutSync = "erreur"; this._signal(); });
  }
  _signal() { for (const fn of this.ecouteurs) fn(this.etat); }
}
