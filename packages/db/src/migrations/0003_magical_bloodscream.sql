CREATE TABLE `health_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`systolic` integer,
	`diastolic` integer,
	`bpm` integer,
	`weight_kg` real,
	`med_id` text,
	`med_name` text,
	`recorded_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `health_user_id_idx` ON `health_entries` (`user_id`);--> statement-breakpoint
CREATE INDEX `health_user_date_idx` ON `health_entries` (`user_id`,`date`);--> statement-breakpoint
CREATE TABLE `meds` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`qty` integer DEFAULT 1 NOT NULL,
	`unit` text DEFAULT 'tablet' NOT NULL,
	`amount` text,
	`slot` text NOT NULL,
	`time` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `meds_user_id_idx` ON `meds` (`user_id`);