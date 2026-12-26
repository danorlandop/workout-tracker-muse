ALTER TABLE `exercises` ADD `is_main_lift` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `exercises` ADD `is_active` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE TABLE `strength_goals` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `exercise_id` integer NOT NULL,
  `label` text NOT NULL,
  `target_weight` real,
  `target_reps` integer NOT NULL,
  `goal_type` text DEFAULT 'strength' NOT NULL,
  `sort_order` integer NOT NULL,
  FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
UPDATE `exercises` SET `is_main_lift` = 1 WHERE `id` IN (1, 2, 6, 7, 11, 12, 13);
--> statement-breakpoint
UPDATE `exercises` SET `work_sets` = CASE WHEN `is_main_lift` = 1 THEN 2 ELSE 3 END, `rep_min` = 4, `rep_max` = CASE WHEN `is_main_lift` = 1 THEN 8 ELSE 12 END;
--> statement-breakpoint
INSERT INTO `exercises` (`workout_id`, `name`, `sort_order`, `work_sets`, `rep_min`, `rep_max`, `warmup_sets`, `warmup_rep_min`, `warmup_rep_max`, `is_main_lift`, `is_active`)
VALUES (1, 'Weighted Dips', 6, 2, 4, 8, 0, NULL, NULL, 1, 1);
--> statement-breakpoint
INSERT INTO `exercises` (`workout_id`, `name`, `sort_order`, `work_sets`, `rep_min`, `rep_max`, `warmup_sets`, `warmup_rep_min`, `warmup_rep_max`, `is_main_lift`, `is_active`)
VALUES (2, 'Weighted Pull-Ups', 7, 2, 4, 8, 0, NULL, NULL, 1, 1);
--> statement-breakpoint
INSERT INTO `strength_goals` (`exercise_id`, `label`, `target_weight`, `target_reps`, `goal_type`, `sort_order`)
SELECT `id`, 'Bench press', 185, 6, 'strength', 1 FROM `exercises` WHERE `name` = 'Barbell Bench Press' LIMIT 1;
--> statement-breakpoint
INSERT INTO `strength_goals` (`exercise_id`, `label`, `target_weight`, `target_reps`, `goal_type`, `sort_order`)
SELECT `id`, 'Barbell row', 225, 6, 'strength', 2 FROM `exercises` WHERE `name` = 'Barbell Row' LIMIT 1;
--> statement-breakpoint
INSERT INTO `strength_goals` (`exercise_id`, `label`, `target_weight`, `target_reps`, `goal_type`, `sort_order`)
SELECT `id`, 'Weighted dips', 45, 6, 'strength', 3 FROM `exercises` WHERE `name` = 'Weighted Dips' LIMIT 1;
--> statement-breakpoint
INSERT INTO `strength_goals` (`exercise_id`, `label`, `target_weight`, `target_reps`, `goal_type`, `sort_order`)
SELECT `id`, 'Weighted pull-ups', 45, 6, 'strength', 4 FROM `exercises` WHERE `name` = 'Weighted Pull-Ups' LIMIT 1;
--> statement-breakpoint
INSERT INTO `strength_goals` (`exercise_id`, `label`, `target_weight`, `target_reps`, `goal_type`, `sort_order`)
SELECT `id`, '8 clean pull-ups', NULL, 8, 'reps', 5 FROM `exercises` WHERE `name` = 'Weighted Pull-Ups' LIMIT 1;