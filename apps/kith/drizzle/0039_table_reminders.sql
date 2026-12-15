ALTER TABLE `campaigns` ADD `day_of_hour` integer;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `player_dms` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `bot_dms` integer DEFAULT 1 NOT NULL;