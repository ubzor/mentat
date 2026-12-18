CREATE TABLE `user_goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`target_weight_kg` real,
	`bp_sys_max` integer DEFAULT 130 NOT NULL,
	`bp_dia_max` integer DEFAULT 85 NOT NULL,
	`pulse_max` integer DEFAULT 80 NOT NULL,
	`kcal_max` integer DEFAULT 2100 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_goals_user_id_unique` ON `user_goals` (`user_id`);