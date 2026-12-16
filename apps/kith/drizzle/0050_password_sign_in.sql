CREATE TABLE `sign_in_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sign_in_attempts_by_window` ON `sign_in_attempts` (`window_start`);--> statement-breakpoint
CREATE TABLE `sign_in_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`kind` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `sign_in_accounts`(`account_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sign_in_tokens_by_account` ON `sign_in_tokens` (`account_id`);--> statement-breakpoint
ALTER TABLE `sign_in_accounts` ADD `password_email` text;--> statement-breakpoint
ALTER TABLE `sign_in_accounts` ADD `password_hash` text;--> statement-breakpoint
ALTER TABLE `sign_in_accounts` ADD `email_verified_at` integer;--> statement-breakpoint
ALTER TABLE `sign_in_accounts` ADD `google_id` text;--> statement-breakpoint
ALTER TABLE `sign_in_accounts` ADD `linked_discord_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_accounts_by_password_email` ON `sign_in_accounts` (`password_email`);--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_accounts_by_google_id` ON `sign_in_accounts` (`google_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sign_in_accounts_by_linked_discord_id` ON `sign_in_accounts` (`linked_discord_id`);