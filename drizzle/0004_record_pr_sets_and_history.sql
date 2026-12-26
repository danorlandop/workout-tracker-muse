ALTER TABLE `set_logs` ADD `is_pr` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `benchmarks` ADD `set_log_id` integer;
--> statement-breakpoint
CREATE UNIQUE INDEX `benchmarks_set_log_unique` ON `benchmarks` (`set_log_id`);
--> statement-breakpoint
UPDATE `set_logs` AS current
SET `is_pr` = 1
WHERE NOT EXISTS (
  SELECT 1
  FROM `set_logs` AS prior
  WHERE prior.`exercise_id` = current.`exercise_id`
    AND (
      prior.`completed_at` < current.`completed_at`
      OR (prior.`completed_at` = current.`completed_at` AND prior.`id` < current.`id`)
    )
    AND prior.`weight` >= current.`weight`
    AND prior.`reps` >= current.`reps`
)
AND NOT EXISTS (
  SELECT 1
  FROM `benchmarks` AS baseline
  WHERE baseline.`exercise_id` = current.`exercise_id`
    AND baseline.`recorded_at` <= current.`completed_at`
    AND baseline.`weight` >= current.`weight`
    AND baseline.`reps` >= current.`reps`
);
--> statement-breakpoint
INSERT INTO `benchmarks` (`exercise_id`, `set_log_id`, `weight`, `reps`, `recorded_at`, `note`)
SELECT `exercise_id`, `id`, `weight`, `reps`, `completed_at`, 'Workout PR'
FROM `set_logs`
WHERE `is_pr` = 1;