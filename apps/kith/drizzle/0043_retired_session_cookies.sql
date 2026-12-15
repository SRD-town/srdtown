CREATE TABLE `retired_session_cookies` (
	`hash` text PRIMARY KEY NOT NULL,
	`retired_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`session_id` text,
	`signed_out` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `retired_session_cookies_by_session` ON `retired_session_cookies` (`session_id`);