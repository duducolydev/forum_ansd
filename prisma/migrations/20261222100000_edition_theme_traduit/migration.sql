-- 22 décembre 2026 : thème de l'édition en anglais et en portugais.
--
-- Le thème n'existait qu'en français. La page du questionnaire de
-- satisfaction l'écrivait donc en dur dans les trois langues, avec les dates
-- et le lieu de 2026. Ces textes viennent désormais de l'édition : il lui
-- faut un thème traduit, comme son titre (titleEn, titlePt).
--
-- Deux colonnes ajoutées, vides. Puis un remplissage, pour FID-2026
-- seulement, avec les traductions que portait la page : il ne se fait que si
-- le thème français est celui d'origine et que la traduction est encore
-- vide. Un thème retouché dans le BackOffice n'est jamais écrasé.

ALTER TABLE `Edition`
    ADD COLUMN `themeEn` VARCHAR(191) NULL,
    ADD COLUMN `themePt` VARCHAR(191) NULL;

UPDATE `Edition`
SET `themeEn` = 'Economic and social governance: data at the heart of development'
WHERE `code` = 'FID-2026'
  AND `themeEn` IS NULL
  AND `theme` LIKE 'Gouvernance économique et sociale%';

UPDATE `Edition`
SET `themePt` = 'Governação económica e social: os dados no centro do desenvolvimento'
WHERE `code` = 'FID-2026'
  AND `themePt` IS NULL
  AND `theme` LIKE 'Gouvernance économique et sociale%';
