import type { Parametres } from "@/modules/settings/schema";

/**
 * Réglages repris par une nouvelle édition (21 décembre 2026).
 *
 * On garde ce qui décrit la structure ou ses habitudes : thème, pied de page,
 * réseaux, langues, messages de clôture et d'intermède du direct, validation
 * par le comité. On vide ce qui n'avait de sens que pour les dates de
 * l'édition reprise :
 *
 * - **dates d'ouverture et de fermeture** des inscriptions : celles de 2026
 *   laisseraient le guichet fermé dès la création ;
 * - **jauges** : leurs clés sont les journées de l'ancienne édition et ne
 *   correspondraient à aucune journée de la nouvelle ;
 * - **flux vidéo du direct**, et le direct lui-même, coupé : une page
 *   `/direct` ouverte sur la retransmission de l'année passée serait pire
 *   qu'une page absente.
 *
 * Seules les sections connues sont reprises. Les clés anciennes que le
 * document gardait par `.passthrough()` (`registrationsOpenAt`,
 * `featureFlags`) ne passent pas à l'édition suivante : rien ne les lit.
 *
 * Fonction pure, pour être vérifiée sans base.
 */
export function parametresPourNouvelleEdition(source: Parametres): Parametres {
  return {
    inscriptions: {
      ...source.inscriptions,
      ouvertureLe: "",
      fermetureLe: "",
      jauges: {},
    },
    theme: { ...source.theme },
    piedDePage: {
      ...source.piedDePage,
      reseaux: source.piedDePage.reseaux.map((reseau) => ({ ...reseau })),
      liens: source.piedDePage.liens.map((lien) => ({ ...lien })),
    },
    langues: { ...source.langues },
    direct: {
      ...source.direct,
      actif: false,
      video: null,
      messages: source.direct.messages.map((message) => ({ ...message })),
    },
    // Le fichier est dupliqué par `creerEditionDepuis` : deux éditions ne
    // partagent jamais un fichier.
    logo: { ...source.logo },
  };
}
