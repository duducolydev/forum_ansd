"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import Link from "next/link";
import { lireLangue, selon, type Langue } from "@/lib/langue";
import { envoyerEvaluationAction } from "../actions";
import { basculerA3, jourDuPanel } from "../schema";

type Texte = Record<Langue, string>;
type Choix = { value: string; label: Texte };

const texte = (fr: string, en: string, pt: string): Texte => ({ fr, en, pt });
const choix = (value: string, fr: string, en: string, pt: string): Choix => ({
  value,
  label: texte(fr, en, pt),
});

const echelles = ["1", "2", "3", "4", "5"].map((value) => choix(value, value, value, value));
const roles = [
  choix("participant", "Participant", "Participant", "Participante"),
  choix("speaker", "Intervenant / panéliste", "Speaker / panellist", "Orador / painelista"),
  choix("exhibitor", "Exposant tenant un stand", "Exhibitor with a stand", "Expositor com stand"),
];
const organisations = [
  choix("public", "Institution publique", "Public institution", "Instituição pública"),
  choix(
    "international",
    "Organisation internationale",
    "International organisation",
    "Organização internacional",
  ),
  choix("diplomatic", "Corps diplomatique", "Diplomatic corps", "Corpo diplomático"),
  choix("business", "Entreprise ou startup", "Company or startup", "Empresa ou startup"),
  choix(
    "university",
    "Université ou centre de recherche",
    "University or research centre",
    "Universidade ou centro de investigação",
  ),
  choix(
    "technical",
    "Partenaire technique et financier",
    "Technical and financial partner",
    "Parceiro técnico e financeiro",
  ),
  choix("civil", "Société civile", "Civil society", "Sociedade civil"),
  choix("media", "Média", "Media", "Meios de comunicação"),
  choix("other", "Autre", "Other", "Outro"),
];
const pays = [
  choix("senegal", "Sénégal", "Senegal", "Senegal"),
  choix("africa", "Autre pays d’Afrique", "Another African country", "Outro país africano"),
  choix("outside", "Hors d’Afrique", "Outside Africa", "Fora de África"),
];
const panels = [
  choix(
    "panel1",
    "Lundi 23 · Panel 1 — Données et statistique au service du développement",
    "Monday 23 · Panel 1 — Data and statistics for development",
    "Segunda-feira, 23 · Painel 1 — Dados e estatística ao serviço do desenvolvimento",
  ),
  choix(
    "panel2",
    "Lundi 23 · Panel 2 — Sécurité des systèmes, interopérabilité et souveraineté numérique",
    "Monday 23 · Panel 2 — Information security, interoperability and digital sovereignty",
    "Segunda-feira, 23 · Painel 2 — Segurança dos sistemas, interoperabilidade e soberania digital",
  ),
  choix(
    "panel3",
    "Lundi 23 · Panel 3 — Jeunesse et emploi : le pari démographique",
    "Monday 23 · Panel 3 — Youth and employment: the demographic challenge",
    "Segunda-feira, 23 · Painel 3 — Juventude e emprego: o desafio demográfico",
  ),
  choix(
    "panel4",
    "Mardi 24 · Panel 4 — Données et inclusion des femmes",
    "Tuesday 24 · Panel 4 — Data and women's inclusion",
    "Terça-feira, 24 · Painel 4 — Dados e inclusão das mulheres",
  ),
  choix(
    "panel5",
    "Mardi 24 · Panel 5 — Données géospatiales et cellulaires : nouvelles sources",
    "Tuesday 24 · Panel 5 — Geospatial and mobile data: new sources",
    "Terça-feira, 24 · Painel 5 — Dados geoespaciais e móveis: novas fontes",
  ),
  choix(
    "panel6",
    "Mardi 24 · Panel 6 — Données climatiques et agricoles",
    "Tuesday 24 · Panel 6 — Climate and agricultural data",
    "Terça-feira, 24 · Painel 6 — Dados climáticos e agrícolas",
  ),
  choix(
    "panel7",
    "Mercredi 25 · Panel 7 — Statistique, intelligence artificielle et compétences de demain",
    "Wednesday 25 · Panel 7 — Statistics, artificial intelligence and future skills",
    "Quarta-feira, 25 · Painel 7 — Estatística, inteligência artificial e competências do futuro",
  ),
  choix(
    "panel8",
    "Mercredi 25 · Panel 8 — Assurance qualité et harmonisation des méthodes",
    "Wednesday 25 · Panel 8 — Quality assurance and harmonisation of methods",
    "Quarta-feira, 25 · Painel 8 — Garantia da qualidade e harmonização de métodos",
  ),
  choix(
    "panel9",
    "Mercredi 25 · Panel 9 — Coordination du système statistique et ressources humaines",
    "Wednesday 25 · Panel 9 — Statistical system coordination and human resources",
    "Quarta-feira, 25 · Painel 9 — Coordenação do sistema estatístico e recursos humanos",
  ),
];
const joursForum = [
  choix("day1", "Lundi 23 novembre", "Monday 23 November", "Segunda-feira, 23 de novembro"),
  choix("day2", "Mardi 24 novembre", "Tuesday 24 November", "Terça-feira, 24 de novembro"),
  choix("day3", "Mercredi 25 novembre", "Wednesday 25 November", "Quarta-feira, 25 de novembro"),
];
const sansPanel = choix(
  "none",
  "Je n’ai suivi aucun panel",
  "I did not attend any panel",
  "Não participei em nenhum painel",
);
const attentes = [
  choix("learn", "Apprendre / échanger", "Learn / exchange ideas", "Aprender / trocar ideias"),
  choix(
    "present",
    "Présenter une étude ou une solution",
    "Present a study or solution",
    "Apresentar um estudo ou uma solução",
  ),
  choix("peers", "Rencontrer des pairs", "Meet peers", "Conhecer pares"),
  choix("partners", "Trouver des partenaires", "Find partners", "Encontrar parceiros"),
  choix("other", "Autre", "Other", "Outro"),
];
const appreciation = (fr: string, en: string, pt: string) => texte(fr, en, pt);
const B = [
  [
    "b1",
    appreciation(
      "Information reçue avant le forum (invitation, programme, consignes)",
      "Information received before the forum (invitation, programme, instructions)",
      "Informações recebidas antes do fórum (convite, programa, instruções)",
    ),
  ],
  [
    "b2",
    appreciation("Inscription et accueil", "Registration and welcome", "Inscrição e acolhimento"),
  ],
  [
    "b3",
    appreciation(
      "Lieu : salles, confort, accessibilité",
      "Venue: rooms, comfort and accessibility",
      "Local: salas, conforto e acessibilidade",
    ),
  ],
  ["b4", appreciation("Respect des horaires", "Punctuality", "Cumprimento dos horários")],
  [
    "b5",
    appreciation(
      "Qualité technique : son, projection, connexion internet",
      "Technical quality: sound, projection and internet connection",
      "Qualidade técnica: som, projeção e ligação à Internet",
    ),
  ],
  ["b6", appreciation("Restauration et pauses", "Catering and breaks", "Refeições e pausas")],
  [
    "b7",
    appreciation(
      "Orientation sur place et disponibilité de l’équipe d’organisation",
      "On-site guidance and availability of the organising team",
      "Orientação no local e disponibilidade da equipa organizadora",
    ),
  ],
  [
    "b8",
    appreciation(
      "Services d’interprétation (qualité, disponibilité)",
      "Interpretation services (quality and availability)",
      "Serviços de interpretação (qualidade e disponibilidade)",
    ),
  ],
] as const;
const C = [
  [
    "c1",
    appreciation(
      "Pertinence du thème au regard de vos besoins",
      "Relevance of the theme to your needs",
      "Relevância do tema para as suas necessidades",
    ),
  ],
  ["c2", appreciation("Qualité des panels", "Quality of the panels", "Qualidade dos painéis")],
  [
    "c4",
    appreciation(
      "Espace d’exposition : variété et utilité des solutions et contenus présentés",
      "Exhibition area: variety and usefulness of the solutions and content presented",
      "Espaço de exposição: variedade e utilidade das soluções e conteúdos apresentados",
    ),
  ],
  [
    "c5",
    appreciation(
      "Partage d’expériences : échanges concrets et utiles",
      "Sharing experiences: practical and useful exchanges",
      "Partilha de experiências: intercâmbios concretos e úteis",
    ),
  ],
  [
    "c7",
    appreciation(
      "Diversité des intervenants (pays, institutions, genre)",
      "Diversity of speakers (countries, institutions, gender)",
      "Diversidade dos oradores (países, instituições, género)",
    ),
  ],
] as const;
const D = [
  [
    "d3",
    appreciation(
      "Facilité à rencontrer les décideurs et les experts",
      "Ease of meeting decision-makers and experts",
      "Facilidade em conhecer decisores e especialistas",
    ),
  ],
  [
    "d4",
    appreciation(
      "Place laissée aux jeunes, aux startups et aux chercheurs",
      "Opportunities for young people, startups and researchers",
      "Espaço dado aos jovens, startups e investigadores",
    ),
  ],
] as const;
const G = [
  [
    "g1",
    appreciation(
      "Nombre et qualité des visiteurs de votre stand",
      "Number and quality of visitors to your stand",
      "Número e qualidade dos visitantes do seu stand",
    ),
  ],
  [
    "g2",
    appreciation(
      "Emplacement et aménagement du stand",
      "Stand location and layout",
      "Localização e organização do stand",
    ),
  ],
  [
    "g3",
    appreciation(
      "Conditions de réservation et d’installation",
      "Booking and setup arrangements",
      "Condições de reserva e instalação",
    ),
  ],
] as const;
const H = [
  [
    "h1",
    appreciation(
      "Clarté des consignes reçues (thème, durée, format)",
      "Clarity of the instructions received (theme, duration, format)",
      "Clareza das instruções recebidas (tema, duração, formato)",
    ),
  ],
  [
    "h2",
    appreciation(
      "Qualité de l’animation de votre session",
      "Quality of the moderation of your session",
      "Qualidade da moderação da sua sessão",
    ),
  ],
  [
    "h3",
    appreciation(
      "Qualité des échanges avec le public",
      "Quality of interaction with the audience",
      "Qualidade da interação com o público",
    ),
  ],
  [
    "h4",
    appreciation(
      "Gestion du temps imparti",
      "Management of the time allotted",
      "Gestão do tempo atribuído",
    ),
  ],
] as const;
const I = [
  [
    "i2",
    appreciation(
      "Information reçue avant le voyage (visa, lettre d’invitation, conseils pratiques)",
      "Information received before travelling (visa, invitation letter, practical advice)",
      "Informações recebidas antes da viagem (visto, carta-convite, conselhos práticos)",
    ),
  ],
  [
    "i3",
    appreciation(
      "Accueil à l’aéroport à l’arrivée (repérage de l’équipe, délai d’attente)",
      "Airport welcome on arrival (finding the team, waiting time)",
      "Acolhimento no aeroporto à chegada (localização da equipa, tempo de espera)",
    ),
  ],
  [
    "i4",
    appreciation(
      "Transfert de l’aéroport à l’hôtel",
      "Transfer from the airport to the hotel",
      "Transfer do aeroporto para o hotel",
    ),
  ],
  [
    "i5",
    appreciation(
      "Hôtel : confort et propreté de la chambre",
      "Hotel: room comfort and cleanliness",
      "Hotel: conforto e limpeza do quarto",
    ),
  ],
  [
    "i6",
    appreciation(
      "Hôtel : restauration, accueil du personnel et connexion internet",
      "Hotel: catering, staff welcome and internet connection",
      "Hotel: refeições, acolhimento dos funcionários e ligação à Internet",
    ),
  ],
  [
    "i7",
    appreciation(
      "Navettes entre l’hôtel et le lieu du forum (ponctualité, fréquence)",
      "Shuttles between the hotel and forum venue (punctuality, frequency)",
      "Transporte entre o hotel e o local do fórum (pontualidade, frequência)",
    ),
  ],
  [
    "i8",
    appreciation(
      "Transfert de retour vers l’aéroport",
      "Return transfer to the airport",
      "Transfer de regresso ao aeroporto",
    ),
  ],
] as const;

const attentesSuivi = [
  choix(
    "synthesis",
    "Rapport de synthèse du forum",
    "Forum summary report",
    "Relatório de síntese do fórum",
  ),
  choix(
    "presentations",
    "Accès aux présentations",
    "Access to presentations",
    "Acesso às apresentações",
  ),
  choix("webinars", "Webinaires de suivi", "Follow-up webinars", "Webinars de acompanhamento"),
  choix("training", "Ateliers de formation", "Training workshops", "Workshops de formação"),
  choix(
    "network",
    "Réseau d’échange entre participants",
    "A network for participants to exchange",
    "Rede de intercâmbio entre participantes",
  ),
  choix("other", "Autre", "Other", "Outro"),
];
const echelleRecommandation = Array.from({ length: 11 }, (_, i) =>
  choix(String(i), String(i), String(i), String(i)),
);

function Champ({
  nom,
  titre,
  valeur,
  options,
  requis = true,
  changer,
}: {
  nom: string;
  titre: Texte;
  valeur: string;
  options: Choix[];
  requis?: boolean;
  changer: (value: string) => void;
}) {
  const langue = lireLangue(useLocale());
  return (
    <fieldset className="border-border bg-surface rounded-xl border p-4">
      <legend className="text-heading px-1 text-sm font-semibold">
        <span className="text-accent-text mr-1">{nom}</span>
        {titre[langue]}
        {requis && (
          <span aria-hidden className="text-red-700">
            {" "}
            *
          </span>
        )}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option, index) => (
          <label
            key={option.value}
            className="border-border bg-bg-2 text-text-2 has-checked:border-link has-checked:bg-blue-soft flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <input
              type="radio"
              name={nom}
              value={option.value}
              checked={valeur === option.value}
              onChange={() => changer(option.value)}
              required={requis && index === 0}
              className="text-link mt-0.5"
            />
            <span>{option.label[langue]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Cases({
  nom,
  titre,
  options,
  selection,
  changer,
  requis = false,
  maximum,
}: {
  nom: string;
  titre: Texte;
  options: Choix[];
  selection: string[];
  changer: (values: string[]) => void;
  requis?: boolean;
  maximum?: number;
}) {
  const langue = lireLangue(useLocale());
  const cocher = (value: string) => {
    changer(
      selection.includes(value)
        ? selection.filter((element) => element !== value)
        : [...selection, value],
    );
  };

  return (
    <fieldset className="border-border bg-surface rounded-xl border p-4">
      <legend className="text-heading px-1 text-sm font-semibold">
        <span className="text-accent-text mr-1">{nom}</span>
        {titre[langue]}
        {requis && (
          <span aria-hidden className="text-red-700">
            {" "}
            *
          </span>
        )}
        {maximum && (
          <span className="text-text-3 ml-2 font-normal">
            {selon(langue, {
              fr: `(maximum ${maximum})`,
              en: `(maximum ${maximum})`,
              pt: `(máximo ${maximum})`,
            })}
          </span>
        )}
      </legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((option, index) => {
          const checked = selection.includes(option.value);
          const desactive = Boolean(maximum && selection.length >= maximum && !checked);
          return (
            <label
              key={option.value}
              className={`border-border bg-bg-2 text-text-2 has-checked:border-link has-checked:bg-blue-soft flex min-h-10 items-start gap-2 rounded-lg border px-3 py-2 text-sm ${desactive ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
            >
              <input
                type="checkbox"
                name={nom}
                value={option.value}
                checked={checked}
                onChange={() => cocher(option.value)}
                required={requis && selection.length === 0 && index === 0}
                disabled={desactive}
                className="text-link mt-0.5"
              />
              <span>{option.label[langue]}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** « Lundi 23 · Panel 1 — … » → « Panel 1 — … », sous l'intitulé de son jour. */
function sansJour(libelle: string): string {
  return libelle.split(" · ").slice(1).join(" · ") || libelle;
}

/**
 * A3 en deux blocs (17 décembre 2026) : les jours de présence d'abord, puis
 * les panels de chaque jour coché, rangés sous ce jour. Dans une grille
 * unique, jours et panels se confondaient. Pour le schéma, rien ne change :
 * toutes les cases portent `name="a3"`, et `basculerA3` tient la cohérence.
 */
function JoursEtPanels({
  selection,
  changer,
}: {
  selection: string[];
  changer: (values: string[]) => void;
}) {
  const langue = lireLangue(useLocale());
  const joursCoches = joursForum.filter((jour) => selection.includes(jour.value));
  const caseA3 = (option: Choix, libelle: string, requis = false) => (
    <label
      key={option.value}
      className="border-border bg-bg-2 text-text-2 has-checked:border-link has-checked:bg-blue-soft flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm"
    >
      <input
        type="checkbox"
        name="a3"
        value={option.value}
        checked={selection.includes(option.value)}
        onChange={() => changer(basculerA3(selection, option.value))}
        required={requis}
        className="text-link mt-0.5"
      />
      <span>{libelle}</span>
    </label>
  );

  return (
    <fieldset className="border-border bg-surface rounded-xl border p-4">
      <legend className="text-heading px-1 text-sm font-semibold">
        <span className="text-accent-text mr-1">a3</span>
        {selon(langue, {
          fr: "Quels jours / panels avez-vous suivis ?",
          en: "Which days / panels did you attend?",
          pt: "Em que dias / painéis participou?",
        })}
        <span aria-hidden className="text-red-700">
          {" "}
          *
        </span>
      </legend>

      <p className="text-heading mt-2 text-sm font-medium">
        {selon(langue, {
          fr: "Jours de présence",
          en: "Days attended",
          pt: "Dias de presença",
        })}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {joursForum.map((jour, index) =>
          caseA3(jour, jour.label[langue], selection.length === 0 && index === 0),
        )}
      </div>

      {joursCoches.length === 0 ? (
        <p className="text-text-3 mt-3 text-sm">
          {selon(langue, {
            fr: "Cochez d’abord vos jours de présence : les panels de ces jours s’afficheront.",
            en: "First tick the days you attended: the panels of those days will then appear.",
            pt: "Assinale primeiro os dias em que esteve presente: os painéis desses dias aparecerão.",
          })}
        </p>
      ) : (
        <div className="border-border mt-4 space-y-4 border-t pt-4">
          {joursCoches.map((jour) => (
            <div key={jour.value}>
              <p className="text-heading text-sm font-medium">
                {selon(langue, {
                  fr: `Panels — ${jour.label.fr}`,
                  en: `Panels — ${jour.label.en}`,
                  pt: `Painéis — ${jour.label.pt}`,
                })}
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {panels
                  .filter((panel) => jourDuPanel(panel.value) === jour.value)
                  .map((panel) => caseA3(panel, sansJour(panel.label[langue])))}
              </div>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-2">
            {caseA3(sansPanel, sansPanel.label[langue])}
          </div>
        </div>
      )}
    </fieldset>
  );
}

function Note({ children }: { children: Texte }) {
  const langue = lireLangue(useLocale());
  return <p className="text-text-3 text-sm">{children[langue]}</p>;
}

function Section({ id, titre, children }: { id: string; titre: Texte; children: ReactNode }) {
  const langue = lireLangue(useLocale());
  return (
    <section aria-labelledby={`section-${id}`} className="space-y-4">
      <h2
        id={`section-${id}`}
        className="border-border text-heading border-b pb-2 text-xl font-semibold"
      >
        <span className="text-accent-text mr-2">{id}.</span>
        {titre[langue]}
      </h2>
      {children}
    </section>
  );
}

export function EvaluationForm() {
  const langue = lireLangue(useLocale());
  const [reponses, soumettre, enCours] = useActionState(envoyerEvaluationAction, {});
  const [choixUn, setChoixUn] = useState<Record<string, string>>({});
  const [choixPlusieurs, setChoixPlusieurs] = useState<Record<string, string[]>>({});
  const rolesChoisis = choixPlusieurs.a0 ?? [];
  const panelsChoisis = choixPlusieurs.a3 ?? [];
  const panelsApprecies = panels.filter((panel) => panelsChoisis.includes(panel.value));
  const a3Repondu = panelsChoisis.length > 0;
  const suitesChoisies = choixPlusieurs.e2 ?? [];
  const paysChoisi = choixUn.a2;
  const aSuiviUnPanel = panelsChoisis.some((value) => value.startsWith("panel"));
  // A3 change : C3 (sessions les plus appréciées) ne garde que les panels
  // encore suivis.
  const changerA3 = (values: string[]) =>
    setChoixPlusieurs((precedent) => {
      const panelsSuivis = new Set(values.filter((value) => value.startsWith("panel")));
      return {
        ...precedent,
        a3: values,
        c3: (precedent.c3 ?? []).filter((value) => panelsSuivis.has(value)),
      };
    });
  const aucunPanel = a3Repondu && !aSuiviUnPanel;
  const horsSenegal = paysChoisi === "africa" || paysChoisi === "outside";
  const hebergementComite = choixUn.i1 === "committee";
  const autre = (value: string, nom: string, label: Texte) =>
    value === "other" ? (
      <label className="text-text-2 block text-sm">
        {label[langue]} *
        <input
          name={nom}
          required
          maxLength={200}
          className="border-border bg-surface text-heading focus:border-link mt-1 block min-h-11 w-full rounded-lg border px-3"
        />
      </label>
    ) : null;
  const champChoix = (nom: string, titre: Texte, options: Choix[], requis = true) => (
    <Champ
      nom={nom}
      titre={titre}
      options={options}
      valeur={choixUn[nom] ?? ""}
      requis={requis}
      changer={(value) => setChoixUn((precedent) => ({ ...precedent, [nom]: value }))}
    />
  );
  const champCases = (
    nom: string,
    titre: Texte,
    options: Choix[],
    requis = false,
    maximum?: number,
  ) => (
    <Cases
      nom={nom}
      titre={titre}
      options={options}
      selection={choixPlusieurs[nom] ?? []}
      requis={requis}
      maximum={maximum}
      changer={(values) => setChoixPlusieurs((precedent) => ({ ...precedent, [nom]: values }))}
    />
  );
  const champNote = (nom: string, titre: Texte) => (
    <fieldset className="border-border bg-surface rounded-xl border p-4">
      <legend className="text-heading px-1 text-sm font-semibold">
        <span className="text-accent-text mr-1">{nom}</span>
        {titre[langue]}
        <span aria-hidden className="text-red-700">
          {" "}
          *
        </span>
      </legend>
      <p className="text-text-3 mt-2 text-sm">
        {selon(langue, {
          fr: "Échelle : 1 = pas du tout satisfaisant · 2 = peu satisfaisant · 3 = moyen · 4 = satisfaisant · 5 = très satisfaisant",
          en: "Scale: 1 = very dissatisfied · 2 = dissatisfied · 3 = average · 4 = satisfied · 5 = very satisfied",
          pt: "Escala: 1 = nada satisfeito · 2 = pouco satisfeito · 3 = razoável · 4 = satisfeito · 5 = muito satisfeito",
        })}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {echelles.map((option) => (
          <label
            key={option.value}
            className="border-border bg-bg-2 text-text-2 has-checked:border-link has-checked:bg-blue-soft flex min-h-11 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <input
              type="radio"
              name={nom}
              value={option.value}
              required={option.value === "1"}
              className="text-link"
            />
            {option.value}
          </label>
        ))}
      </div>
    </fieldset>
  );

  if (reponses.envoye) {
    return (
      <div role="status" className="text-text-2 rounded-xl border border-green-700 bg-green-50 p-6">
        <h2 className="text-heading text-lg font-semibold">
          {selon(langue, {
            fr: "Merci pour votre réponse !",
            en: "Thank you for your feedback!",
            pt: "Obrigado pela sua resposta!",
          })}
        </h2>
        <p className="mt-2">
          {selon(langue, {
            fr: "Votre questionnaire a été enregistré. Vos réponses contribueront à améliorer les prochaines éditions du Forum.",
            en: "Your questionnaire has been recorded. Your feedback will help improve future editions of the Forum.",
            pt: "O seu questionário foi registado. As suas respostas ajudarão a melhorar as próximas edições do Fórum.",
          })}
        </p>
      </div>
    );
  }

  return (
    <form action={soumettre} className="space-y-10">
      <input type="hidden" name="locale" value={langue} />
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>
          Site web
          <input name="site_web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="border-border bg-blue-soft text-text-2 rounded-xl border p-4 text-sm">
        <p>
          {selon(langue, {
            fr: "Ce questionnaire prend environ 5 minutes. Vos réponses sont anonymes et serviront à améliorer les prochaines éditions. Le nom et l’adresse e-mail sont facultatifs.",
            en: "This questionnaire takes about 5 minutes. Your answers are anonymous and will help improve future editions. Name and email address are optional.",
            pt: "Este questionário demora cerca de 5 minutos. As respostas são anónimas e ajudarão a melhorar as próximas edições. O nome e o endereço de e-mail são facultativos.",
          })}
        </p>
        <p className="mt-2 font-medium">
          {selon(langue, {
            fr: "Échelle : 1 = pas du tout satisfaisant · 2 = peu satisfaisant · 3 = moyen · 4 = satisfaisant · 5 = très satisfaisant",
            en: "Scale: 1 = very dissatisfied · 2 = dissatisfied · 3 = average · 4 = satisfied · 5 = very satisfied",
            pt: "Escala: 1 = nada satisfeito · 2 = pouco satisfeito · 3 = razoável · 4 = satisfeito · 5 = muito satisfeito",
          })}
        </p>
      </div>

      <Section id="A" titre={texte("Profil", "Profile", "Perfil")}>
        {champCases(
          "a0",
          texte(
            "Quel(s) rôle(s) avez-vous eu au Forum ?",
            "What role(s) did you have at the Forum?",
            "Que papel(éis) desempenhou no Fórum?",
          ),
          roles,
          true,
        )}
        <Note>
          {texte(
            "Tous les répondants remplissent les sections A à F. Les sections G (exposants) et H (intervenants/panélistes) dépendent de votre profil.",
            "Everyone completes sections A to F. Sections G (exhibitors) and H (speakers/panellists) depend on your profile.",
            "Todos respondem às secções A a F. As secções G (expositores) e H (oradores/painelistas) dependem do seu perfil.",
          )}
        </Note>
        {champChoix(
          "a1",
          texte("Vous participiez en tant que", "You took part as a", "Participou na qualidade de"),
          organisations,
        )}
        {autre(choixUn.a1 ?? "", "a1Other", texte("Précisez", "Please specify", "Especifique"))}
        {champChoix(
          "a2",
          texte(
            "Dans quel pays travaillez-vous ?",
            "Which country do you work in?",
            "Em que país trabalha?",
          ),
          pays,
        )}
        <JoursEtPanels selection={panelsChoisis} changer={changerA3} />
        {champChoix(
          "a4",
          texte(
            "Quelle était votre principale attente ?",
            "What was your main expectation?",
            "Qual era a sua principal expectativa?",
          ),
          attentes,
        )}
        {autre(
          choixUn.a4 === "other" ? "other" : "",
          "a4Other",
          texte("Précisez", "Please specify", "Especifique"),
        )}
      </Section>

      <Section
        id="B"
        titre={texte(
          "Organisation et logistique",
          "Organisation and logistics",
          "Organização e logística",
        )}
      >
        {/* B8, l'interprétation, ne concerne que les non-francophones (schema.ts). */}
        {B.filter(([nom]) => nom !== "b8" || langue !== "fr").map(([nom, titre]) =>
          champNote(nom, titre),
        )}
      </Section>

      <Section id="C" titre={texte("Contenu du Forum", "Forum content", "Conteúdo do Fórum")}>
        {!a3Repondu && (
          <Note>
            {texte(
              "Répondez d’abord à A3 : les questions sur les panels s’afficheront selon votre réponse.",
              "Answer A3 first: panel questions will appear according to your answer.",
              "Responda primeiro à A3: as perguntas sobre os painéis aparecerão de acordo com a sua resposta.",
            )}
          </Note>
        )}
        {aucunPanel && (
          <Note>
            {texte(
              "Vous n’avez suivi aucun panel : répondez uniquement aux questions C4 et C5.",
              "You did not attend any panel: answer questions C4 and C5 only.",
              "Não participou em nenhum painel: responda apenas às perguntas C4 e C5.",
            )}
          </Note>
        )}
        {aSuiviUnPanel && (
          <>
            {C.filter(([nom]) => nom === "c1" || nom === "c2").map(([nom, titre]) =>
              champNote(nom, titre),
            )}
            {champCases(
              "c3",
              texte(
                "Quelles sessions avez-vous le plus appréciées ?",
                "Which sessions did you enjoy the most?",
                "De que sessões gostou mais?",
              ),
              panelsApprecies,
              false,
              3,
            )}
          </>
        )}
        {C.filter(([nom]) => nom === "c4" || nom === "c5").map(([nom, titre]) =>
          champNote(nom, titre),
        )}
        {aSuiviUnPanel && (
          <>
            {champChoix(
              "c6",
              texte(
                "Équilibre entre présentations et discussions",
                "Balance between presentations and discussions",
                "Equilíbrio entre apresentações e debates",
              ),
              [
                choix(
                  "too_many",
                  "Trop de présentations",
                  "Too many presentations",
                  "Demasiadas apresentações",
                ),
                choix("balanced", "Bon équilibre", "Good balance", "Bom equilíbrio"),
                choix(
                  "too_few",
                  "Pas assez de présentations",
                  "Not enough presentations",
                  "Poucas apresentações",
                ),
              ],
            )}
            {C.filter(([nom]) => nom === "c7").map(([nom, titre]) => champNote(nom, titre))}
          </>
        )}
      </Section>

      <Section
        id="D"
        titre={texte(
          "Échanges et opportunités",
          "Networking and opportunities",
          "Contactos e oportunidades",
        )}
      >
        {champChoix(
          "d1",
          texte(
            "Avez-vous établi de nouveaux contacts utiles ?",
            "Did you make useful new contacts?",
            "Estabeleceu novos contactos úteis?",
          ),
          [
            choix("several", "Oui, plusieurs", "Yes, several", "Sim, vários"),
            choix("one_or_two", "Oui, un ou deux", "Yes, one or two", "Sim, um ou dois"),
            choix("no", "Non", "No", "Não"),
          ],
        )}
        {champChoix(
          "d2",
          texte(
            "Avez-vous identifié une opportunité de collaboration ou de projet ?",
            "Did you identify a collaboration or project opportunity?",
            "Identificou uma oportunidade de colaboração ou de projeto?",
          ),
          [
            choix("yes", "Oui", "Yes", "Sim"),
            choix("maybe", "Peut-être", "Maybe", "Talvez"),
            choix("no", "Non", "No", "Não"),
          ],
        )}
        {D.map(([nom, titre]) => champNote(nom, titre))}
      </Section>

      <Section
        id="E"
        titre={texte("Impact et suites", "Impact and follow-up", "Impacto e seguimento")}
      >
        {champChoix(
          "e1",
          texte(
            "Allez-vous appliquer dans votre travail quelque chose appris au Forum ?",
            "Will you apply anything you learned at the Forum in your work?",
            "Vai aplicar no seu trabalho algo que aprendeu no Fórum?",
          ),
          [choix("yes", "Oui", "Yes", "Sim"), choix("no", "Non", "No", "Não")],
        )}
        {champCases(
          "e2",
          texte(
            "Quelles suites souhaitez-vous ?",
            "What follow-up would you like?",
            "Que seguimento gostaria de ter?",
          ),
          attentesSuivi,
        )}
        {autre(
          suitesChoisies.includes("other") ? "other" : "",
          "e2Other",
          texte("Précisez", "Please specify", "Especifique"),
        )}
        {champChoix(
          "e3",
          texte(
            "Recommanderiez-vous ce Forum à un collègue ? (0 = pas du tout probable, 10 = très probable)",
            "How likely are you to recommend this Forum to a colleague? (0 = not at all likely, 10 = very likely)",
            "Recomendaria este Fórum a um colega? (0 = nada provável, 10 = muito provável)",
          ),
          echelleRecommandation,
        )}
        {champChoix(
          "e4",
          texte(
            "Souhaitez-vous participer à une prochaine édition ?",
            "Would you like to attend a future edition?",
            "Gostaria de participar numa próxima edição?",
          ),
          [
            choix("yes", "Oui", "Yes", "Sim"),
            choix("maybe", "Peut-être", "Maybe", "Talvez"),
            choix("no", "Non", "No", "Não"),
          ],
        )}
      </Section>

      <Section
        id="F"
        titre={texte(
          "Satisfaction globale et commentaires",
          "Overall satisfaction and comments",
          "Satisfação geral e comentários",
        )}
      >
        {champNote("f1", texte("Satisfaction globale", "Overall satisfaction", "Satisfação geral"))}
        <label className="text-text-2 block text-sm font-medium">
          <span className="text-accent-text mr-1">F2</span>
          {selon(langue, {
            fr: "Suggestions pour une prochaine édition (thèmes, format, durée, lieu)",
            en: "Suggestions for a future edition (themes, format, duration, venue)",
            pt: "Sugestões para uma próxima edição (temas, formato, duração, local)",
          })}
          <textarea
            name="f2"
            rows={4}
            maxLength={2000}
            className="border-border bg-surface text-heading focus:border-link mt-1 block w-full rounded-lg border p-3"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-text-2 block text-sm font-medium">
            {selon(langue, {
              fr: "Nom (facultatif)",
              en: "Name (optional)",
              pt: "Nome (facultativo)",
            })}
            <input
              name="f3Name"
              maxLength={120}
              autoComplete="name"
              className="border-border bg-surface text-heading focus:border-link mt-1 block min-h-11 w-full rounded-lg border px-3"
            />
          </label>
          <label className="text-text-2 block text-sm font-medium">
            {selon(langue, {
              fr: "Adresse e-mail (facultative)",
              en: "Email address (optional)",
              pt: "Endereço de e-mail (facultativo)",
            })}
            <input
              type="email"
              name="f3Email"
              maxLength={190}
              autoComplete="email"
              className="border-border bg-surface text-heading focus:border-link mt-1 block min-h-11 w-full rounded-lg border px-3"
            />
          </label>
        </div>
        <p className="text-text-3 text-sm">
          {selon(langue, {
            fr: "Le nom et l’adresse e-mail ne sont enregistrés que si vous les renseignez. Consultez notre ",
            en: "Your name and email address are stored only if you provide them. See our ",
            pt: "O nome e o endereço de e-mail só são guardados se os indicar. Consulte a nossa ",
          })}
          <Link className="text-link underline" href="/confidentialite">
            {selon(langue, {
              fr: "politique de confidentialité",
              en: "privacy policy",
              pt: "política de privacidade",
            })}
          </Link>
          .
        </p>
      </Section>

      {rolesChoisis.includes("exhibitor") && (
        <Section
          id="G"
          titre={texte(
            "Pour les exposants uniquement",
            "For exhibitors only",
            "Apenas para expositores",
          )}
        >
          <Note>
            {texte(
              "Cette section s’applique si vous avez indiqué tenir un stand en A0.",
              "Complete this section if you indicated in A0 that you had a stand.",
              "Preencha esta secção se indicou em A0 que tinha um stand.",
            )}
          </Note>
          {G.map(([nom, titre]) => champNote(nom, titre))}
          {champChoix(
            "g4",
            texte(
              "Combien de contacts utiles avez-vous obtenus ?",
              "How many useful contacts did you make?",
              "Quantos contactos úteis obteve?",
            ),
            [
              choix("none", "Aucun", "None", "Nenhum"),
              choix("one_to_five", "De 1 à 5", "1 to 5", "De 1 a 5"),
              choix("six_to_ten", "De 6 à 10", "6 to 10", "De 6 a 10"),
              choix("more_than_ten", "Plus de 10", "More than 10", "Mais de 10"),
            ],
          )}
          {champChoix(
            "g5",
            texte(
              "Avez-vous identifié un partenariat ou une opportunité ?",
              "Did you identify a partnership or opportunity?",
              "Identificou uma parceria ou oportunidade?",
            ),
            [
              choix("yes", "Oui", "Yes", "Sim"),
              choix("maybe", "Peut-être", "Maybe", "Talvez"),
              choix("no", "Non", "No", "Não"),
            ],
          )}
          {champChoix(
            "g6",
            texte(
              "Souhaitez-vous exposer à nouveau ?",
              "Would you like to exhibit again?",
              "Gostaria de voltar a expor?",
            ),
            [
              choix("yes", "Oui", "Yes", "Sim"),
              choix("maybe", "Peut-être", "Maybe", "Talvez"),
              choix("no", "Non", "No", "Não"),
            ],
          )}
        </Section>
      )}

      {rolesChoisis.includes("speaker") && (
        <Section
          id="H"
          titre={texte(
            "Pour les intervenants uniquement",
            "For speakers only",
            "Apenas para oradores",
          )}
        >
          <Note>
            {texte(
              "Cette section s’applique si vous avez indiqué être intervenant ou panéliste en A0.",
              "Complete this section if you indicated in A0 that you were a speaker or panellist.",
              "Preencha esta secção se indicou em A0 que era orador ou painelista.",
            )}
          </Note>
          {H.map(([nom, titre]) => champNote(nom, titre))}
          {champChoix(
            "h5",
            texte(
              "Votre temps de parole était-il suffisant ?",
              "Was your speaking time sufficient?",
              "O tempo de intervenção foi suficiente?",
            ),
            [choix("yes", "Oui", "Yes", "Sim"), choix("no", "Non", "No", "Não")],
          )}
        </Section>
      )}

      {horsSenegal && (
        <Section
          id="I"
          titre={texte(
            "Pour les participants internationaux uniquement (voyage, accueil et hébergement)",
            "For international participants only (travel, welcome and accommodation)",
            "Apenas para participantes internacionais (viagem, acolhimento e alojamento)",
          )}
        >
          <Note>
            {texte(
              "Cette section concerne les personnes ayant voyagé depuis l’étranger.",
              "This section is for people who travelled from abroad.",
              "Esta secção destina-se a quem viajou do estrangeiro.",
            )}
          </Note>
          {champChoix(
            "i1",
            texte(
              "Votre hébergement a-t-il été organisé par le comité d’organisation ?",
              "Was your accommodation arranged by the organising committee?",
              "O seu alojamento foi organizado pela comissão organizadora?",
            ),
            [
              choix("committee", "Oui", "Yes", "Sim"),
              choix(
                "self",
                "Non, j’ai organisé mon hébergement moi-même",
                "No, I arranged my own accommodation",
                "Não, organizei o meu próprio alojamento",
              ),
            ],
          )}
          {I.filter(
            ([nom]) => nom === "i2" || nom === "i3" || nom === "i4" || nom === "i7" || nom === "i8",
          ).map(([nom, titre]) => champNote(nom, titre))}
          {hebergementComite && (
            <>
              {I.filter(([nom]) => nom === "i5" || nom === "i6").map(([nom, titre]) =>
                champNote(nom, titre),
              )}
              {champChoix(
                "i9",
                texte(
                  "Distance entre l’hôtel et le lieu du Forum (King Fahd Palace)",
                  "Distance between the hotel and the Forum venue (King Fahd Palace)",
                  "Distância entre o hotel e o local do Fórum (King Fahd Palace)",
                ),
                [
                  choix("too_far", "Trop éloignée", "Too far", "Demasiado longe"),
                  choix("acceptable", "Acceptable", "Acceptable", "Aceitável"),
                  choix("ideal", "Idéale", "Ideal", "Ideal"),
                ],
              )}
            </>
          )}
        </Section>
      )}

      {reponses.erreur && (
        <p
          role="alert"
          className="rounded-lg border border-red-700 bg-red-50 p-3 text-sm text-red-800"
        >
          {reponses.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="bg-primary text-primary-text focus-visible:outline-ansd-or hover:bg-primary-hover inline-flex min-h-12 items-center justify-center rounded-lg px-6 font-semibold transition disabled:cursor-wait disabled:opacity-60"
      >
        {enCours
          ? selon(langue, { fr: "Envoi…", en: "Submitting…", pt: "A enviar…" })
          : selon(langue, {
              fr: "Envoyer mes réponses",
              en: "Submit my answers",
              pt: "Enviar as minhas respostas",
            })}
      </button>
      <p className="text-text-3 text-xs">
        {selon(langue, {
          fr: "Les champs marqués d’un astérisque sont obligatoires.",
          en: "Fields marked with an asterisk are required.",
          pt: "Os campos assinalados com asterisco são obrigatórios.",
        })}
      </p>
    </form>
  );
}
