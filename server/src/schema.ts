import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const workouts = sqliteTable("workouts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const exercises = sqliteTable("exercises", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workoutId: integer("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull(),
  workSets: integer("work_sets").notNull(),
  repMin: integer("rep_min").notNull(),
  repMax: integer("rep_max").notNull(),
  warmupSets: integer("warmup_sets").notNull().default(0),
  warmupRepMin: integer("warmup_rep_min"),
  warmupRepMax: integer("warmup_rep_max"),
  isMainLift: integer("is_main_lift", { mode: "boolean" }).notNull().default(false),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workoutId: integer("workout_id").notNull().references(() => workouts.id),
  status: text("status", { enum: ["active", "completed"] }).notNull().default("active"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

export const setLogs = sqliteTable("set_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  exerciseId: integer("exercise_id").notNull().references(() => exercises.id),
  setNumber: integer("set_number").notNull(),
  weight: real("weight").notNull(),
  reps: integer("reps").notNull(),
  isPr: integer("is_pr", { mode: "boolean" }).notNull().default(false),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("set_logs_session_exercise_set_unique").on(table.sessionId, table.exerciseId, table.setNumber)]);

export const benchmarks = sqliteTable("benchmarks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  exerciseId: integer("exercise_id").notNull().references(() => exercises.id, { onDelete: "cascade" }),
  setLogId: integer("set_log_id"),
  weight: real("weight").notNull(),
  reps: integer("reps").notNull(),
  recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  note: text("note"),
}, (table) => [uniqueIndex("benchmarks_set_log_unique").on(table.setLogId)]);

export const strengthGoals = sqliteTable("strength_goals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  exerciseId: integer("exercise_id").notNull().references(() => exercises.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  targetWeight: real("target_weight"),
  targetReps: integer("target_reps").notNull(),
  goalType: text("goal_type", { enum: ["strength", "reps"] }).notNull().default("strength"),
  sortOrder: integer("sort_order").notNull(),
});

export const programSettings = sqliteTable("program_settings", {
  id: integer("id").primaryKey(),
  currentWeek: integer("current_week").notNull().default(1),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const progressCheckins = sqliteTable("progress_checkins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  measuredOn: text("measured_on").notNull(),
  programWeek: integer("program_week").notNull(),
  unit: text("unit", { enum: ["in", "cm"] }).notNull().default("in"),
  hips: real("hips").notNull(),
  chest: real("chest").notNull(),
  arm: real("arm").notNull(),
  glutes: real("glutes").notNull(),
  photoBlobKey: text("photo_blob_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
