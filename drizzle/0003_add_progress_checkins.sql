CREATE TABLE `progress_checkins` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `measured_on` text NOT NULL,
  `program_week` integer NOT NULL,
  `unit` text DEFAULT 'in' NOT NULL,
  `hips` real NOT NULL,
  `chest` real NOT NULL,
  `arm` real NOT NULL,
  `glutes` real NOT NULL,
  `photo_blob_key` text NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
