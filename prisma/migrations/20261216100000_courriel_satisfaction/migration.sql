-- 16 décembre 2026 : « Votre avis sur le Forum », invitation à remplir le
-- questionnaire de satisfaction.
--
-- Le Forum est passé, et ce qu'il reste à en tirer tient dans ce que les
-- participants voudront bien en dire : la page `/evaluation` existe depuis le
-- 10 décembre, mais rien ne la leur annonce. Ce modèle est ce qui lui amène
-- son public, tant que l'édition est encore fraîche dans les mémoires.
--
-- Le lien part en `{{lien_evaluation}}` plutôt qu'en adresse écrite en dur :
-- la variable est remplie à l'envoi depuis l'adresse du site, et le rendu en
-- fait un bouton « Répondre au questionnaire » (`courriel.ts`).
--
-- Aucun envoi automatique : le modèle est destiné à « Envoi groupé », avec les
-- filtres de statut et de catégorie — c'est le comité qui décide du moment et
-- du public, comme pour `thank_you` et `live_announcement`.
--
-- Le pied de page du gabarit porte déjà l'intitulé de l'édition, ses dates et
-- le nom de l'Agence : la signature du corps s'arrête donc au comité
-- d'organisation, pour ne pas les imprimer deux fois.
--
-- Un ajout, aucun retrait : l'insertion ne se fait que si la clé est absente
-- de l'édition, de sorte qu'un rejeu de la migration ne duplique rien et
-- qu'un texte déjà retouché dans le BackOffice n'est jamais écrasé.

INSERT INTO `NotificationTemplate` (`id`, `editionId`, `key`, `channel`, `subjectFr`, `subjectEn`, `subjectPt`, `bodyFr`, `bodyEn`, `bodyPt`, `variables`, `createdAt`, `updatedAt`)
SELECT CONCAT('tpl', REPLACE(UUID(), '-', '')), e.`id`, 'satisfaction_survey', 'EMAIL',
       'Votre avis sur le Forum international sur les données',
       'Your feedback on the International Data Forum',
       'A sua opinião sobre o Fórum Internacional sobre Dados',
       'Madame, Monsieur,\n\nNous tenons à vous remercier chaleureusement pour votre participation au Forum international sur les données, tenu du 23 au 25 novembre 2026 à Dakar.\n\nAfin d''améliorer les prochaines éditions, nous vous invitons à partager votre appréciation en remplissant notre questionnaire de satisfaction. Cela ne vous prendra que quelques minutes.\n\n{{lien_evaluation}}\n\nVos retours nous sont précieux et contribueront directement à la qualité des futurs échanges.\n\nEn vous remerciant par avance pour votre contribution, nous vous prions d''agréer, Madame, Monsieur, l''expression de nos salutations distinguées.\n\nLe comité d''organisation',
       'Dear Madam, Dear Sir,\n\nWe warmly thank you for taking part in the International Data Forum, held in Dakar from 23 to 25 November 2026.\n\nTo help us improve future editions, we invite you to share your views by filling in our satisfaction questionnaire. It will only take a few minutes.\n\n{{lien_evaluation}}\n\nYour feedback matters to us and will directly shape the quality of future discussions.\n\nThank you in advance for your contribution.\n\nThe organising committee',
       'Exma. Senhora, Exmo. Senhor,\n\nAgradecemos vivamente a sua participação no Fórum Internacional sobre Dados, realizado em Dacar de 23 a 25 de novembro de 2026.\n\nPara melhorarmos as próximas edições, convidamo-lo a partilhar a sua apreciação preenchendo o nosso questionário de satisfação. Não lhe tomará mais do que alguns minutos.\n\n{{lien_evaluation}}\n\nOs seus comentários são preciosos para nós e contribuirão diretamente para a qualidade dos próximos encontros.\n\nAgradecendo desde já a sua contribuição,\n\nO comité organizador',
       JSON_ARRAY('lien_evaluation'), NOW(3), NOW(3)
FROM `Edition` e
WHERE NOT EXISTS (
  SELECT 1 FROM `NotificationTemplate` t
  WHERE t.`editionId` = e.`id` AND t.`key` = 'satisfaction_survey' AND t.`channel` = 'EMAIL'
);
