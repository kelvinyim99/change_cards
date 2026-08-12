CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`player_name` text NOT NULL,
	`player_name_key` text NOT NULL,
	`inventory_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_player_name_key_unique` ON `profiles` (`player_name_key`);