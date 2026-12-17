"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Globe, RotateCcw, Send, Trash2 } from "lucide-react";
import { Bouton } from "@/components/ui/bouton";
import { auClicConfirme } from "@/components/ui/confirmer";
import type { BoiteEnvoi } from "@/lib/mail";
import {
  apercuEnvoiAction,
  depublierAction,
  publierEtEnvoyerAction,
  publierSansEnvoyerAction,
  relancerEnvoiAction,
  supprimerNewsletterAction,
} from "../actions";
import type { Lot } from "@/modules/notifications/repartition";
import { TablePlan } from "@/modules/notifications/components/table-plan";
import { ChoixBoites, type BoiteProposee } from "@/modules/notifications/components/choix-boites";
import { lirePrecis } from "../schema";

interface Apercu {
  destinataires: number;
  lots: Lot[];
  jours: number;
  doublons: BoiteEnvoi[];
  introuvables: string[];
  erreur?: string;
}

/**
 * Publication et envoi d'une newsletter (25 novembre 2026).
 *
 * L'annonce aux participants part **avec la publication**, d'un seul bouton
 * qui dit sa portée et demande confirmation. « Publier sans envoyer » reste
 * possible, l'envoi se faisant alors plus tard depuis ce même panneau.
 *
 * L'aperçu se recalcule à chaque changement de ciblage : combien de
 * participants, et quelle boîte envoie combien, quel jour. Une boîte repliée
 * sur le compte d'une autre est signalée — la cocher en plus n'ajoute aucune
 * capacité.
 */
export function PublicationNewsletter({
  id,
  titre,
  publiee,
  aUnFichier,
  categories,
  statuts,
  boites,
  mode = "publication",
}: {
  id: string;
  titre: string;
  publiee: boolean;
  aUnFichier: boolean;
  categories: { id: string; libelle: string; effectif: number }[];
  statuts: { valeur: string; libelle: string }[];
  boites: BoiteProposee[];
  /**
   * `relance` (28 novembre 2026) : après un envoi, pour le reprendre vers un
   * nouveau ciblage ou une liste précise, sans réécrire à ceux qui l'ont reçue.
   */
  mode?: "publication" | "relance";
}) {
  const relance = mode === "relance";
  const router = useRouter();
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [choixStatuts, setChoixStatuts] = useState<string[]>(statuts.map((s) => s.valeur));
  // Par défaut : les boîtes à compte propre, hors transactionnelle — celle des
  // codes du BackOffice, qu'une newsletter ne doit pas assécher.
  // Un compte en pause n'est pas proposé par défaut : ses messages attendraient
  // la fin du blocage.
  const [choixBoites, setChoixBoites] = useState<BoiteEnvoi[]>(
    boites
      .filter((b) => b.boite !== "transactionnel" && !b.partageAvec && !b.pauseJusqua)
      .map((b) => b.boite),
  );
  const [exclureDejaServis, setExclureDejaServis] = useState(relance);
  const [precisTexte, setPrecisTexte] = useState("");
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [enCours, startTransition] = useTransition();
  const [calcul, startCalcul] = useTransition();

  const precis = useMemo(() => lirePrecis(precisTexte), [precisTexte]);
  const ciblage = useMemo(
    () => ({
      categoryIds,
      // Avec une liste précise, les statuts ne filtrent plus rien ; le schéma
      // en exige un, d'où ce repli.
      statuts: precis.length && choixStatuts.length === 0 ? ["CONFIRMED"] : choixStatuts,
      boites: choixBoites,
      exclureDejaServis,
      precis,
    }),
    [categoryIds, choixStatuts, choixBoites, exclureDejaServis, precis],
  );
  const libelles = Object.fromEntries(boites.map((b) => [b.boite, b.libelle]));

  useEffect(() => {
    if ((choixStatuts.length === 0 && precis.length === 0) || choixBoites.length === 0) {
      setApercu(null);
      return;
    }
    const minuterie = setTimeout(() => {
      startCalcul(async () => {
        const resultat = await apercuEnvoiAction(id, ciblage).catch(() => ({
          erreur: "Aperçu indisponible : le serveur n'a pas répondu.",
        }));
        setApercu(
          "destinataires" in resultat
            ? resultat
            : {
                destinataires: 0,
                lots: [],
                jours: 0,
                doublons: [],
                introuvables: [],
                erreur: resultat.erreur,
              },
        );
      });
    }, 300);
    return () => clearTimeout(minuterie);
  }, [id, ciblage, choixStatuts.length, choixBoites.length, precis.length]);

  function basculer<T>(liste: T[], valeur: T, coche: boolean): T[] {
    return coche ? [...liste, valeur] : liste.filter((v) => v !== valeur);
  }

  const nombre = apercu?.destinataires ?? 0;
  const bloque =
    enCours ||
    calcul ||
    !aUnFichier ||
    !apercu ||
    Boolean(apercu.erreur) ||
    nombre === 0 ||
    (choixStatuts.length === 0 && precis.length === 0) ||
    choixBoites.length === 0;

  function lancer(action: () => Promise<{ erreur?: string; avis?: string }>) {
    startTransition(async () => {
      // Une coupure réseau devient un message, au lieu de faire tomber la page.
      const resultat = await action().catch(() => ({
        erreur: "Le serveur n'a pas répondu. Vérifiez la connexion avant de réessayer.",
        avis: undefined,
      }));
      setMessage(
        resultat.erreur
          ? { texte: resultat.erreur, erreur: true }
          : { texte: resultat.avis ?? "C'est fait.", erreur: false },
      );
      router.refresh();
    });
  }

  const pluriel = nombre > 1 ? "s" : "";
  const libelleEnvoi = relance
    ? `Relancer vers ${nombre} participant${pluriel}`
    : `${publiee ? "Envoyer" : "Publier et envoyer"} à ${nombre} participant${pluriel}`;
  const etalement =
    apercu && apercu.jours > 1
      ? ` L'envoi s'étalera sur ${apercu.jours} jours pour tenir les quotas des boîtes.`
      : "";

  return (
    <div className="flex flex-col gap-5">
      <div className="border-border bg-surface flex flex-col gap-4 rounded-xl border p-6">
        <div>
          <h3 className="mb-1 text-lg">
            {relance
              ? "Relancer l'envoi"
              : publiee
                ? "Envoyer aux participants"
                : "Publier et envoyer"}
          </h3>
          <p className="text-text-2 text-sm">
            {relance
              ? "Reprend l'envoi vers les participants choisis ci-dessous. Si l'envoi précédent est encore en cours, il est d'abord arrêté : personne ne reçoit le courriel deux fois par deux files."
              : "La newsletter est mise en ligne sur le portail, et un courriel l'annonce aux participants visés, avec le lien de téléchargement du fichier."}
          </p>
        </div>

        {!aUnFichier && (
          <p className="text-warn-text bg-warn-soft rounded-lg px-3 py-2.5 text-sm">
            Aucun fichier PDF : déposez-le dans le formulaire ci-dessus avant de publier.
          </p>
        )}

        {relance && (
          <label className="text-text flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={exclureDejaServis}
              onChange={(e) => setExclureDejaServis(e.target.checked)}
            />
            <span>
              Exclure ceux qui l&apos;ont déjà reçue
              <span className="text-text-3 block text-xs">
                D&apos;après le journal d&apos;envoi : un message parti n&apos;est pas renvoyé.
              </span>
            </span>
          </label>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`precis-${mode}`} className="text-heading text-sm font-semibold">
            Destinataires précis (facultatif)
          </label>
          <textarea
            id={`precis-${mode}`}
            rows={3}
            value={precisTexte}
            onChange={(e) => setPrecisTexte(e.target.value)}
            placeholder={"aminata.sow@exemple.sn\nFID26-7K3M2P"}
            className="border-border bg-surface text-text w-full rounded-lg border px-3 py-2.5 font-mono text-sm"
          />
          <span className="text-text-3 text-xs">
            Adresses e-mail ou identifiants, un par ligne. Renseignée, cette liste remplace les
            catégories et les statuts ci-dessous.
            {precis.length > 0 && ` ${precis.length} saisi(s).`}
          </span>
        </div>

        <fieldset
          className={`flex flex-col gap-2 ${precis.length ? "opacity-50" : ""}`}
          disabled={precis.length > 0}
        >
          <legend className="text-heading mb-1 text-sm font-semibold">
            Catégories de participants
          </legend>
          <span className="text-text-3 text-xs">Aucune cochée : toutes les catégories.</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {categories.map((categorie) => (
              <label key={categorie.id} className="text-text-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={categoryIds.includes(categorie.id)}
                  onChange={(e) =>
                    setCategoryIds((avant) => basculer(avant, categorie.id, e.target.checked))
                  }
                />
                {categorie.libelle}
                <span className="text-text-3 text-xs">({categorie.effectif})</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset
          className={`flex flex-col gap-2 ${precis.length ? "opacity-50" : ""}`}
          disabled={precis.length > 0}
        >
          <legend className="text-heading mb-1 text-sm font-semibold">Statuts</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {statuts.map((statut) => (
              <label key={statut.valeur} className="text-text-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={choixStatuts.includes(statut.valeur)}
                  onChange={(e) =>
                    setChoixStatuts((avant) => basculer(avant, statut.valeur, e.target.checked))
                  }
                />
                {statut.libelle}
              </label>
            ))}
          </div>
        </fieldset>

        <ChoixBoites
          pour="la newsletter"
          aide="Les participants sont répartis entre les boîtes cochées, chacune dans la limite de son quota du jour ; le surplus part les jours suivants. 20 % de chaque quota restent réservés aux autres courriels (connexions, badges, confirmations)."
          boites={boites}
          choix={choixBoites}
          onChange={(boite, coche) => setChoixBoites((avant) => basculer(avant, boite, coche))}
        />

        <div className="flex flex-col gap-2" aria-live="polite">
          {calcul && !apercu && <p className="text-text-3 text-sm">Calcul de l&apos;envoi…</p>}
          {apercu?.erreur && <p className="text-danger-text text-sm">{apercu.erreur}</p>}
          {apercu && !apercu.erreur && (
            <>
              <p className="text-text text-sm">
                <strong>{apercu.destinataires}</strong> participant
                {apercu.destinataires > 1 ? "s" : ""} visé{apercu.destinataires > 1 ? "s" : ""}.
                {etalement}
              </p>
              {apercu.introuvables.length > 0 && (
                <p className="text-warn-text text-xs">
                  Aucun participant pour : {apercu.introuvables.join(", ")}.
                </p>
              )}
              {apercu.doublons.length > 0 && (
                <p className="text-warn-text text-xs">
                  {apercu.doublons.map((b) => libelles[b]).join(", ")} : même compte qu&apos;une
                  autre boîte cochée, sans effet sur la capacité.
                </p>
              )}
              <TablePlan lots={apercu.lots} libelles={libelles} />
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <Bouton
            ton="principal"
            icone={relance ? RotateCcw : Send}
            disabled={bloque}
            onClick={auClicConfirme(
              {
                titre: relance
                  ? `Relancer « ${titre} » ?`
                  : `${publiee ? "Envoyer" : "Publier et envoyer"} « ${titre} » ?`,
                texte: `Le courriel d'annonce partira vers ${nombre} participant(s).${etalement} Les messages partis ne se rappellent pas.`,
                confirmer: relance ? "Relancer" : publiee ? "Envoyer" : "Publier et envoyer",
                ton: "neutre",
              },
              () =>
                lancer(() =>
                  relance ? relancerEnvoiAction(id, ciblage) : publierEtEnvoyerAction(id, ciblage),
                ),
            )}
          >
            {enCours ? "Envoi…" : libelleEnvoi}
          </Bouton>

          {relance ? null : !publiee ? (
            <Bouton
              ton="discret"
              icone={Globe}
              disabled={enCours || !aUnFichier}
              onClick={auClicConfirme(
                {
                  titre: `Publier « ${titre} » sans l'envoyer ?`,
                  texte:
                    "La newsletter sera en ligne sur le portail, sans courriel. Vous pourrez l'envoyer plus tard depuis ce panneau.",
                  confirmer: "Publier sans envoyer",
                  ton: "neutre",
                },
                () => lancer(() => publierSansEnvoyerAction(id)),
              )}
            >
              Publier sans envoyer
            </Bouton>
          ) : (
            <Bouton
              ton="discret"
              icone={EyeOff}
              disabled={enCours}
              onClick={auClicConfirme(
                {
                  titre: `Retirer « ${titre} » du portail ?`,
                  texte: "Sa page et son fichier ne seront plus accessibles au public.",
                  confirmer: "Retirer",
                  ton: "danger",
                },
                () => lancer(() => depublierAction(id)),
              )}
            >
              Retirer du portail
            </Bouton>
          )}
        </div>

        {message && (
          <p
            role="status"
            className={`text-sm ${message.erreur ? "text-danger-text" : "text-accent-text"}`}
          >
            {message.texte}
          </p>
        )}
      </div>

      {!relance && (
        <div className="border-border bg-surface rounded-xl border p-6">
          <h3 className="mb-1 text-lg">Supprimer</h3>
          <p className="text-text-2 mb-3 text-sm">
            Possible tant que la newsletter n&apos;a pas été envoyée. Son fichier est supprimé avec
            elle.
          </p>
          <Bouton
            ton="danger"
            taille="petit"
            icone={Trash2}
            disabled={enCours}
            onClick={auClicConfirme(
              {
                titre: `Supprimer « ${titre} » ?`,
                texte: "La newsletter et son fichier sont supprimés définitivement.",
                confirmer: "Supprimer",
                ton: "danger",
              },
              () =>
                startTransition(async () => {
                  const resultat = await supprimerNewsletterAction(id, {}).catch(() => ({
                    erreur: "Le serveur n'a pas répondu.",
                  }));
                  if (resultat.erreur) {
                    setMessage({ texte: resultat.erreur, erreur: true });
                    return;
                  }
                  router.push("/admin/newsletters");
                }),
            )}
          >
            Supprimer cette newsletter
          </Bouton>
        </div>
      )}
    </div>
  );
}
