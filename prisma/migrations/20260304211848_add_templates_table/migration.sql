-- AlterTable
ALTER TABLE `user` ADD COLUMN `role` VARCHAR(191) NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE `templates` (
    `id` CHAR(36) NOT NULL DEFAULT (UUID()),
    `name` VARCHAR(100) NOT NULL,
    `display_name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `category_id` INTEGER NOT NULL,
    `template_key` VARCHAR(50) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL DEFAULT 0.0,
    `is_premium` BOOLEAN NOT NULL DEFAULT false,
    `is_featured` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `preview_image` VARCHAR(500) NULL,
    `thumbnail` VARCHAR(500) NULL,
    `json_config` JSON NOT NULL,
    `version` VARCHAR(20) NOT NULL DEFAULT '1.0.0',
    `author` VARCHAR(100) NOT NULL DEFAULT 'WIC-STORE',
    `tags` JSON NULL,
    `features` JSON NULL,
    `usage_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `templates_category_id_idx`(`category_id`),
    INDEX `templates_is_premium_idx`(`is_premium`),
    INDEX `templates_is_featured_idx`(`is_featured`),
    UNIQUE INDEX `templates_category_id_template_key_key`(`category_id`, `template_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `templates` ADD CONSTRAINT `templates_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categorie`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
