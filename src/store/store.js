// Stockage : toujours une copie locale (localStorage), plus une copie distante
// optionnelle (base de données de l'artifact Claude, par utilisateur) qui permet
// de retrouver ses données sur un autre appareil. Les deux sont fusionnées.
import { resumeEtat } from "../domain/sauvegarde.js";
import { etatVide, fusionner, reparer, COLLECTIONS, VERSION_ETAT } from "../domain/etat.js";

export const CLE_LOCALE = "boxe.etat.v1";
/** Copies de sécurité : « boxe.copie.<nom> » = { nom, le (ISO), etat }. Jamais lues par l'app, seulement proposées au téléchargement. */
export const PREFIXE_COPIE = "boxe.copie.";

/** Stockage local sûr : renvoie null si localStorage est absent ou refuse. */
export function stockageLocal(ls = globalThis.localStorage) {
  return {
    lire() {
      let t = null;
      try { t = ls?.getItem(CLE_LOCALE) ?? null; } catch { return null; }
      if (!t) return null;
      try { return JSON.parse(t); } catch {
        // Données illisibles : on les met de côté telles quelles (une seule fois) avant que l'app ne reparte de zéro,
        // pour qu'elles restent récupérables depuis Profil → Sauvegarde → Copies de sécurité.
        try { if (!ls.getItem(PREFIXE_COPIE + "illisible")) ls.setItem(PREFIXE_COPIE + "illisible", JSON.stringify({ nom: "illisible", le: new Date().toISOString(), etat: { brut: t } })); } catch { /* rien de plus à faire */ }
        return null;
      }
    },
    ecrire(etat) {
      try { ls?.setItem(CLE_LOCALE, JSON.stringify(etat)); return true; } catch { return false; }
    },
    lireCopie(nom) {
      try { const t = ls?.getItem(PREFIXE_COPIE + nom); return t ? JSON.parse(t) : null; } catch { return null; }
    },
    ecrireCopie(nom, etat, le = new Date().toISOString()) {
      try { ls?.setItem(PREFIXE_COPIE + nom, JSON.stringify({ nom, le, etat })); return true; } catch { return false; }
    },
  };
}

export class Store {
  /** @param {{local: ReturnType<typeof stockageLocal>, maintenant?: () => number, surEchecEcriture?: () => void}} o */
  constructor({ local, maintenant = () => Date.now(), surEchecEcriture = null }) {
    this.local = local;
    this.surEchecEcriture = surEchecEcriture;
    this.maintenant = maintenant;
    const lu = local.lire();
    // Avant de lire des données d'une version plus ancienne, on en garde une copie intacte (une seule fois par version).
    if (lu && typeof lu === "object" && (Number(lu.version) || 0) < VERSION_ETAT && !local.lireCopie?.(`avant-v${VERSION_ETAT}`)) {
      local.ecrireCopie?.(`avant-v${VERSION_ETAT}`, lu, new Date(this.maintenant()).toISOString());
    }
    this.etat = reparer(lu ?? etatVide());
    this.distant = null;
    this.ecouteurs = new Set();
    this.statutSync = "local"; // local | sync | ok | erreur
  }
  ecouter(fn) { this.ecouteurs.add(fn); return () => this.ecouteurs.delete(fn); }
  _changer() {
    // Écriture refusée (mémoire pleine, navigation privée…) : on prévient au lieu de perdre en silence.
    if (this.local.ecrire(this.etat) === false) this.surEchecEcriture?.();
    for (const fn of this.ecouteurs) fn(this.etat);
  }
  get profil() { return this.etat.profil; }
  get logs() { return this.etat.logs; }
  get carnet() { return this.etat.carnet; }
  get pratiques() { return this.etat.pratiques; }
  get mesures() { return this.etat.mesures; }
  get maitrise() { return this.etat.maitrise; }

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
  enregistrerMesure(m) { return this._enregistrer("mesures", m); }
  enregistrerMaitrise(m) { return this._enregistrer("maitrise", m); }
  supprimerPratique(id) { const l = this.etat.pratiques[id]; if (l) this.enregistrerPratique({ ...l, supprime: true }); }
  supprimerLog(id) { const l = this.etat.logs[id]; if (l) this.enregistrerLog({ ...l, supprime: true }); }
  supprimerClub(id) { const l = this.etat.carnet[id]; if (l) this.enregistrerClub({ ...l, supprime: true }); }
  /** Remplace tout (import d'une sauvegarde) en fusionnant avec l'existant. */
  importer(donnees) {
    // Copie de l'état juste avant la restauration : on peut toujours la retrouver.
    this.local.ecrireCopie?.("avant-restauration", this.etat, new Date(this.maintenant()).toISOString());
    const sauvegarde = reparer(donnees);
    this.etat = fusionner(this.etat, sauvegarde);
    // Séances, club, pratiques : tout est fusionné. Les réglages, eux, sont ceux de la sauvegarde
    // (sinon, sur un nouveau téléphone, l'accueil qu'on vient de remplir écraserait garde et jours de club).
    if (sauvegarde.profil.onboarding_fait || sauvegarde.profil.maj) {
      this.etat.profil = { ...sauvegarde.profil, onboarding_fait: true, maj: Math.max(this.maintenant(), (this.etat.profil.maj ?? 0) + 1) };
    }
    this._changer();
    if (this.distant) this._pousser(() => this._envoyerTout());
  }

  /** Nombre de séances, cours de club et pratiques enregistrés. */
  resume() { return resumeEtat(this.etat); }
  /** Copie de sécurité enregistrée sur cet appareil (ou null). */
  copie(nom) { return this.local.lireCopie?.(nom) ?? null; }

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
