CREATE TABLE `program_settings` (
  `id` integer PRIMARY KEY NOT NULL,
  `current_week` integer NOT NULL DEFAULT 1,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `program_settings` (`id`, `current_week`, `updated_at`) VALUES (1, 1, unixepoch('subsec') * 1000);
