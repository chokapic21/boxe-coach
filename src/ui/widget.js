// Widget iPhone (Scriptable) : copie du script et mise à jour en un toucher.
import { donneesWidget, scriptWidget, lienMiseAJour } from "../domain/widget.js";
import MODELE_WIDGET from "../widget/widget-scriptable.txt";

/** Données du widget à partir de l'état actuel (planning, combat, séances et cours notés). */
function donneesActuelles(ctx) {
  const st = ctx.store;
  return donneesWidget({ codes: ctx.prog().semaine_type.codes, combat: st.profil.combat, logs: st.logs, carnet: st.carnet, semaine: st.profil.semaine });
}

/** Le script Scriptable à coller, avec les données du moment. */
export const scriptPourWidget = (ctx) => scriptWidget(MODELE_WIDGET, donneesActuelles(ctx));

/** Ouvre Scriptable avec les données à jour : le script « Boxe » les garde pour le widget. */
export function mettreAJourWidget(ctx) {
  ctx.store.majProfil({ widget_maj: new Date().toISOString() });
  location.href = lienMiseAJour(donneesActuelles(ctx));
}
