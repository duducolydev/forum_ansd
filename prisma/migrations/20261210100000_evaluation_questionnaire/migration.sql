CREATE TABLE `EvaluationResponse` (
    `id` VARCHAR(191) NOT NULL,
    `editionId` VARCHAR(191) NOT NULL,
    `locale` VARCHAR(2) NOT NULL,
    `name` VARCHAR(120) NULL,
    `email` VARCHAR(190) NULL,
    `answers` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EvaluationResponse_editionId_createdAt_idx`(`editionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `EvaluationResponse`
    ADD CONSTRAINT `EvaluationResponse_editionId_fkey`
    FOREIGN KEY (`editionId`) REFERENCES `Edition`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
