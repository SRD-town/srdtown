CREATE TABLE `sign_in_accounts` (
	`account_id` text PRIMARY KEY NOT NULL,
	`discord_id` text,
	`name` text,
	`avatar_url` text,
	`email` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_accounts_discord_id_unique` ON `sign_in_accounts` (`discord_id`);--> statement-breakpoint
CREATE TABLE `sign_in_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `sign_in_accounts`(`account_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sign_in_sessions_by_account` ON `sign_in_sessions` (`account_id`);