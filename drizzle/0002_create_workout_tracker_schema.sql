DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  work_sets INTEGER NOT NULL,
  rep_min INTEGER NOT NULL,
  rep_max INTEGER NOT NULL,
  warmup_sets INTEGER NOT NULL DEFAULT 0,
  warmup_rep_min INTEGER,
  warmup_rep_max INTEGER
);
--> statement-breakpoint
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id),
  status TEXT NOT NULL DEFAULT 'active',
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);
--> statement-breakpoint
CREATE TABLE set_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  set_number INTEGER NOT NULL,
  weight REAL NOT NULL,
  reps INTEGER NOT NULL,
  completed_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX set_logs_session_exercise_set_unique ON set_logs(session_id, exercise_id, set_number);
--> statement-breakpoint
CREATE TABLE benchmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  weight REAL NOT NULL,
  reps INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL,
  note TEXT
);
--> statement-breakpoint
INSERT INTO workouts (id, name, sort_order, created_at) VALUES
  (1, 'Push Day', 1, 1735689600000),
  (2, 'Pull Day', 2, 1735689600000),
  (3, 'Leg Day', 3, 1735689600000);
--> statement-breakpoint
INSERT INTO exercises (id, workout_id, name, sort_order, work_sets, rep_min, rep_max, warmup_sets, warmup_rep_min, warmup_rep_max) VALUES
  (1, 1, 'Barbell Bench Press', 1, 2, 4, 8, 0, NULL, NULL),
  (2, 1, 'Incline Dumbbell Press', 2, 2, 4, 8, 0, NULL, NULL),
  (3, 1, 'Cable Fly', 3, 3, 8, 12, 0, NULL, NULL),
  (4, 1, 'Lateral Raises', 4, 3, 8, 12, 0, NULL, NULL),
  (5, 1, 'Triceps Pushdown', 5, 3, 8, 12, 2, 3, 5),
  (6, 2, 'Barbell Row', 1, 2, 4, 8, 0, NULL, NULL),
  (7, 2, 'Lat Pulldown', 2, 2, 4, 8, 0, NULL, NULL),
  (8, 2, 'Seated Cable Row', 3, 3, 8, 12, 0, NULL, NULL),
  (9, 2, 'Face Pulls', 4, 3, 8, 12, 0, NULL, NULL),
  (10, 2, 'Hammer Curl', 5, 3, 8, 12, 0, NULL, NULL),
  (11, 2, 'Deadlift', 6, 2, 4, 8, 0, NULL, NULL),
  (12, 3, 'Squat', 1, 2, 4, 8, 0, NULL, NULL),
  (13, 3, 'Romanian Deadlift', 2, 2, 4, 8, 0, NULL, NULL),
  (14, 3, 'Leg Press', 3, 3, 8, 12, 0, NULL, NULL),
  (15, 3, 'Leg Curl', 4, 3, 8, 12, 0, NULL, NULL),
  (16, 3, 'Standing Calf Raise', 5, 3, 8, 12, 0, NULL, NULL);
--> statement-breakpoint
-- Dummy sample benchmarks only (invented data for the public export).
INSERT INTO benchmarks (exercise_id, weight, reps, recorded_at, note) VALUES
  (1, 135, 5, 1735689600000, 'Sample PR'),
  (1, 125, 8, 1735689600000, 'Sample PR'),
  (6, 155, 6, 1735689600000, 'Sample PR'),
  (6, 145, 8, 1735689600000, 'Sample PR'),
  (7, 120, 6, 1735689600000, 'Sample PR');