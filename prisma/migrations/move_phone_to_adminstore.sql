-- Step 1: Add phone column to adminstore (temporarily nullable)
ALTER TABLE `adminstore` ADD COLUMN `phone` VARCHAR(20) NULL;

-- Step 2: Copy phone data from user to adminstore
UPDATE `adminstore` a
JOIN `user` u ON a.user_id = u.id
SET a.`phone` = u.`phone`;

-- Step 3: Make phone column NOT NULL in adminstore
ALTER TABLE `adminstore` MODIFY COLUMN `phone` VARCHAR(20) NOT NULL;

-- Step 4: Remove email column from adminstore (if no longer needed)
ALTER TABLE `adminstore` DROP COLUMN `email`;

-- Step 5: Remove phone column from user
ALTER TABLE `user` DROP COLUMN `phone`;