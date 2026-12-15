PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_meds` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`qty` real DEFAULT 1 NOT NULL,
	`unit` text DEFAULT 'tablet' NOT NULL,
	`amount` text,
	`slot` text NOT NULL,
	`time` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_meds`("id", "user_id", "name", "qty", "unit", "amount", "slot", "time", "created_at", "updated_at") SELECT "id", "user_id", "name", "qty", "unit", "amount", "slot", "time", "created_at", "updated_at" FROM `meds`;--> statement-breakpoint
DROP TABLE `meds`;--> statement-breakpoint
ALTER TABLE `__new_meds` RENAME TO `meds`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `meds_user_id_idx` ON `meds` (`user_id`);