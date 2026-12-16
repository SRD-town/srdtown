CREATE TABLE `feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` text NOT NULL,
	`source` text NOT NULL,
	`kind` text NOT NULL,
	`text` text,
	`page` text,
	`created_at` integer NOT NULL,
	`issue` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`filing_since` integer
);
--> statement-breakpoint
CREATE INDEX `feedback_by_sender` ON `feedback` (`sender`,`created_at`);--> statement-breakpoint
CREATE INDEX `feedback_by_created` ON `feedback` (`created_at`);