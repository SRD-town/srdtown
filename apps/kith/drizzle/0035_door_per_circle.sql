-- A door request per person and circle. Every request so far was the first
-- circle's (`kith`), whose server was the only door.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_server_requests` (
	`user_id` text NOT NULL,
	`circle_id` text DEFAULT 'kith' NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`invite_code` text,
	`invite_expires_at` integer,
	`discord_message_id` text,
	`decided_by` text,
	`decided_at` integer,
	`joined_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `circle_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`discord_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_server_requests`("user_id", "circle_id", "state", "invite_code", "invite_expires_at", "discord_message_id", "decided_by", "decided_at", "joined_at", "created_at", "updated_at") SELECT "user_id", 'kith', "state", "invite_code", "invite_expires_at", "discord_message_id", "decided_by", "decided_at", "joined_at", "created_at", "updated_at" FROM `server_requests`;--> statement-breakpoint
DROP TABLE `server_requests`;--> statement-breakpoint
ALTER TABLE `__new_server_requests` RENAME TO `server_requests`;--> statement-breakpoint
PRAGMA foreign_keys=ON;