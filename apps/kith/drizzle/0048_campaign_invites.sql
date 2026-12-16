CREATE TABLE `campaign_invites` (
	`code` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campaign_invites_live` ON `campaign_invites` (`campaign_id`) WHERE revoked_at is null;