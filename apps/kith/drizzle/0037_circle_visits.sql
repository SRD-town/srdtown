CREATE TABLE `circle_visits` (
	`user_id` text NOT NULL,
	`circle_id` text NOT NULL,
	`seen_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `circle_id`),
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Everybody already at a table, signed up to one or at a door has been seen in its circle.
INSERT OR IGNORE INTO `circle_visits` (`user_id`, `circle_id`, `seen_at`)
SELECT DISTINCT `cm`.`user_id`, `c`.`circle_id`, (unixepoch() / 86400) * 86400
FROM `campaign_members` `cm` JOIN `campaigns` `c` ON `c`.`id` = `cm`.`campaign_id`;
--> statement-breakpoint
INSERT OR IGNORE INTO `circle_visits` (`user_id`, `circle_id`, `seen_at`)
SELECT DISTINCT `s`.`user_id`, `c`.`circle_id`, (unixepoch() / 86400) * 86400
FROM `signups` `s` JOIN `campaigns` `c` ON `c`.`id` = `s`.`target_id` AND `s`.`target_type` = 'campaign_forming';
--> statement-breakpoint
INSERT OR IGNORE INTO `circle_visits` (`user_id`, `circle_id`, `seen_at`)
SELECT DISTINCT `user_id`, `circle_id`, (unixepoch() / 86400) * 86400 FROM `server_requests`;
