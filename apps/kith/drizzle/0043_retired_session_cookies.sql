CREATE TABLE `retired_session_cookies` (
	`hash` text PRIMARY KEY NOT NULL,
	`retired_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`session_id` text
);
