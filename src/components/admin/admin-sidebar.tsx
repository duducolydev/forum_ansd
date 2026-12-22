"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, ChevronDown, Globe, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { ecrireEtatMenu, type EtatMenu } from "@/lib/sidebar";
import { utiliseLaCamera } from "@/lib/pages-camera";
import { menuPour, type NavGroup } from "./nav";
import { MenuUtilisateur } from "./menu-utilisateur";
import { LogoForum } from "../site/logo-forum";
import type { ImageLogo } from "@/modules/settings/logo";

/**
 * Navigation du BackOffice : repliable, en rubriques dépliables.
 *
 * L'état — menu réduit, rubriques fermées — est persisté en cookie et **lu par
 * le serveur** (`lib/sidebar-serveur.ts`), si bien que le premier rendu est déjà
 * dans le bon état, sans saut de mise en page à chaque navigation.
 *
 * Le cookie est écrit **dans le même geste** que l'état local, sans Server
 * Action : autrement, replier le menu puis cliquer aussitôt sur un lien
 * repartait avec l'ancienne valeur, l'écriture serveur étant encore en vol.
 *
 * La rubrique qui contient la page courante est toujours dépliée, quel que soit
 * le cookie : se retrouver sur un écran dont l'entrée de menu est cachée fait
 * perdre le fil de l'endroit où l'on est.
 */
export function AdminSidebar({
  userName,
  roleName,
  permissions,
  etatInitial,
  logo,
  sigle = "ANSD",
}: {
  userName: string;
  roleName: string;
  permissions: readonly string[];
  etatInitial: EtatMenu;
  /** Logo de l'édition (`logoSite`), choisi côté serveur. */
  logo?: ImageLogo;
  /** Sigle de l'organisation, pour le nom accessible du logo. */
  sigle?: string;
}) {
  const chemin = usePathname();
  const [etat, setEtat] = useState<EtatMenu>(etatInitial);

  const groupes = menuPour(permissions);

  function enregistrer(suivant: EtatMenu) {
    setEtat(suivant);
    // Écriture synchrone : l'état local et le cookie changent dans le même
    // geste, si bien qu'une navigation immédiate part déjà avec la bonne valeur.
    ecrireEtatMenu(suivant);
  }

  function basculerRepli() {
    enregistrer({ ...etat, replie: !etat.replie });
  }

  function basculerRubrique(label: string) {
    const fermees = etat.fermees.includes(label)
      ? etat.fermees.filter((entree) => entree !== label)
      : [...etat.fermees, label];
    enregistrer({ ...etat, fermees });
  }

  /** Une entrée est active si le chemin courant est elle-même ou l'une de ses sous-pages. */
  function estActive(href: string): boolean {
    return chemin === href || chemin.startsWith(`${href}/`);
  }

  function contientLaPageCourante(groupe: NavGroup): boolean {
    return groupe.items.some((item) => estActive(item.href));
  }

  const replie = etat.replie;

  return (
    <aside
      data-replie={replie ? "true" : "false"}
      className={`border-dark-panel-line bg-dark-panel text-dark-panel-muted transition-tout sticky top-0 flex h-screen flex-col border-r py-4 ${
        replie ? "w-[68px] px-2" : "w-[236px] px-3.5"
      }`}
    >
      {/*
        Déplié, le logo occupe sa propre ligne, centré, et le bouton de repli
        passe en dessous, aligné à droite. Côte à côte, il ne restait au logo
        qu'une centaine de pixels, où son texte devenait illisible ; étiré sur
        toute la largeur, il mangeait le haut d'une barre qui défile déjà.
        Replié, il ne reste que le bouton, centré.
      */}
      <div className={`mb-3 flex ${replie ? "justify-center" : "flex-col gap-2"}`}>
        {!replie && (
          /*
           * Logo officiel plutôt que la pastille de barres qui tenait cette
           * place, et sans le libellé « Forum ANSD » qui le doublait : le logo
           * porte déjà le nom.
           *
           * Il est posé sur un fond **clair**, et non directement sur le
           * panneau : son texte est en bleu nuit, illisible sur le bleu foncé
           * de la barre latérale. C'est la même raison qui garde la barre du
           * site public en fond clair, thème sombre compris.
           *
           * Un seul lien, vers le tableau de bord. Un second lien vers
           * l'accueil, imbriqué dans celui-ci, ne serait pas du HTML valide :
           * le navigateur fermerait le premier en rencontrant le second, et
           * React signalerait une erreur d'hydratation à chaque chargement.
           */
          <Link
            href="/admin"
            aria-label={`Forum ${sigle} — tableau de bord`}
            className="self-center rounded-lg bg-white/95 px-3 py-2"
          >
            <LogoForum alt="" taille="h-14" prioritaire logo={logo} />
          </Link>
        )}
        <button
          type="button"
          onClick={basculerRepli}
          aria-label={replie ? "Déplier le menu" : "Replier le menu"}
          title={replie ? "Déplier le menu" : "Replier le menu"}
          className={`transition-tout text-dark-panel-muted grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/10 hover:text-white ${
            replie ? "" : "self-end"
          }`}
        >
          {replie ? (
            <PanelLeftOpen aria-hidden size={18} />
          ) : (
            <PanelLeftClose aria-hidden size={18} />
          )}
        </button>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto">
        {groupes.map((groupe) => {
          const ouvert =
            replie || !groupe.label
              ? true
              : !etat.fermees.includes(groupe.label) || contientLaPageCourante(groupe);
          const Rubrique = groupe.icone;

          return (
            <div key={groupe.label ?? "racine"} className={groupe.label ? "mt-1.5" : ""}>
              {groupe.label && !replie && (
                <button
                  type="button"
                  onClick={() => basculerRubrique(groupe.label!)}
                  aria-expanded={ouvert}
                  className="transition-tout text-dark-panel-muted flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[0.7rem] font-semibold tracking-wide uppercase hover:text-white"
                >
                  {Rubrique && <Rubrique aria-hidden size={13} />}
                  <span className="flex-1 text-left">{groupe.label}</span>
                  <ChevronDown
                    aria-hidden
                    size={14}
                    className={`transition-transform ${ouvert ? "" : "-rotate-90"}`}
                  />
                </button>
              )}

              {/* Séparateur discret quand le menu est réduit : sans les
                  intitulés, les rubriques se confondraient en une seule liste. */}
              {groupe.label && replie && <div className="bg-dark-panel-line mx-2 my-1.5 h-px" />}

              {ouvert &&
                groupe.items.map((item) => {
                  const Icone = item.icone;
                  const active = estActive(item.href);
                  const classes = `transition-tout group relative flex items-center gap-2.5 rounded-lg py-2.5 text-[0.88rem] ${
                    replie ? "justify-center px-0" : "px-2.5"
                  } ${
                    active
                      ? "bg-white/12 font-semibold text-white"
                      : "text-dark-panel-muted hover:bg-white/8 hover:text-white"
                  }`;

                  const contenu = (
                    <>
                      {/* Repère de position, en plus de la couleur : un état
                          signalé par la seule teinte échappe à qui la distingue mal. */}
                      {active && (
                        <span
                          aria-hidden
                          className="bg-ansd-vert-vif absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r"
                        />
                      )}
                      <Icone
                        aria-hidden
                        size={17}
                        strokeWidth={active ? 2.4 : 2}
                        className="transition-tout shrink-0 group-hover:scale-110"
                      />
                      {!replie && <span className="truncate">{item.label}</span>}
                    </>
                  );

                  /*
                   * Pages caméra (scanner, comptoir d'accueil) : lien ordinaire,
                   * donc **rechargement complet**. Une navigation interne garderait
                   * la `Permissions-Policy` du document courant, qui refuse la
                   * caméra — c'est ce qui rendait le scanner aveugle quand on
                   * l'ouvrait depuis ce menu (PLAN.md §16).
                   */
                  return utiliseLaCamera(item.href) ? (
                    <a
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={replie ? item.label : undefined}
                      className={classes}
                    >
                      {contenu}
                    </a>
                  ) : (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={replie ? item.label : undefined}
                      className={classes}
                    >
                      {contenu}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>

      <div className="border-dark-panel-line mt-3 border-t pt-3">
        {/*
         * Retour au portail public (demande du 30 septembre 2026). Même ligne
         * que les entrées du menu, icône seule et infobulle quand il est replié.
         */}
        <Link
          href="/"
          title={replie ? "Portail public" : undefined}
          aria-label={replie ? "Portail public" : undefined}
          className={`transition-tout group text-dark-panel-muted mb-2 flex items-center gap-2.5 rounded-lg py-2.5 text-[0.88rem] hover:bg-white/8 hover:text-white ${
            replie ? "justify-center px-0" : "px-2.5"
          }`}
        >
          <Globe aria-hidden size={17} className="transition-tout shrink-0 group-hover:scale-110" />
          {!replie && <span className="flex-1 truncate">Portail public</span>}
          {!replie && <ArrowUpRight aria-hidden size={14} className="shrink-0 opacity-70" />}
        </Link>
        <MenuUtilisateur userName={userName} roleName={roleName} replie={replie} />
      </div>
    </aside>
  );
}
