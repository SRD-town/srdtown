CREATE TABLE `site_backports` (
	`site` text NOT NULL,
	`site_campaign_id` text NOT NULL,
	`campaign_id` text NOT NULL,
	`gm_user_id` text NOT NULL,
	`state` text DEFAULT 'waiting' NOT NULL,
	`refusal` text,
	`uncovered_at` integer,
	`claimed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`settled_at` integer,
	PRIMARY KEY(`site`, `site_campaign_id`),
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_backports_campaign_id_unique` ON `site_backports` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `site_backports_gm_idx` ON `site_backports` (`gm_user_id`,`state`);