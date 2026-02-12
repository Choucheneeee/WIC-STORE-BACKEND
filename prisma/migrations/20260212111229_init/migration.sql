/*
  Warnings:

  - Added the required column `categorie_id` to the `store` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `store` ADD COLUMN `categorie_id` INTEGER NOT NULL;

-- CreateTable
CREATE TABLE `categorie` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nom` VARCHAR(70) NOT NULL,
    `description` VARCHAR(230) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `categorie_id_fkey` ON `store`(`categorie_id`);

-- AddForeignKey
ALTER TABLE `store` ADD CONSTRAINT `store_categorie_id_fkey` FOREIGN KEY (`categorie_id`) REFERENCES `categorie`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
