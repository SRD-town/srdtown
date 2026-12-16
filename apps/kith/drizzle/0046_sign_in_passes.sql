CREATE TABLE `sign_in_passes` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`audience` text NOT NULL,
	`challenge` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sign_in_passes_by_expiry` ON `sign_in_passes` (`expires_at`);