import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const setSchema = z.object({
  id: z.number(),
  exerciseId: z.number(),
  setNumber: z.number(),
  weight: z.number(),
  reps: z.number(),
  isPr: z.boolean(),
  completedAt: z.string(),
});

const benchmarkSchema = z.object({
  id: z.number(),
  setLogId: z.number().nullable(),
  weight: z.number(),
  reps: z.number(),
  recordedAt: z.string(),
  note: z.string().nullable(),
  estimatedMax: z.number(),
});

const exerciseSchema = z.object({
  id: z.number(),
  name: z.string(),
  sortOrder: z.number(),
  workSets: z.number(),
  repMin: z.number(),
  repMax: z.number(),
  warmupSets: z.number(),
  warmupRepMin: z.number().nullable(),
  warmupRepMax: z.number().nullable(),
  isMainLift: z.boolean(),
  benchmarks: z.array(benchmarkSchema),
});

const progressPointSchema = z.object({
  id: z.string(),
  recordedAt: z.string(),
  weight: z.number(),
  reps: z.number(),
});

const strengthGoalSchema = z.object({
  id: z.number(),
  exerciseId: z.number(),
  exerciseName: z.string(),
  label: z.string(),
  targetWeight: z.number().nullable(),
  targetReps: z.number(),
  goalType: z.enum(["strength", "reps"]),
  currentWeight: z.number().nullable(),
  currentReps: z.number().nullable(),
  progressPoints: z.array(progressPointSchema),
});

const workoutSchema = z.object({
  id: z.number(),
  name: z.string(),
  sortOrder: z.number(),
  exercises: z.array(exerciseSchema),
});

const sessionSchema = z.object({
  id: z.number(),
  workoutId: z.number(),
  workoutName: z.string(),
  status: z.enum(["active", "completed"]),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
  setCount: z.number(),
  logs: z.array(setSchema),
});

const checkinSchema = z.object({
  id: z.number(),
  measuredOn: z.string(),
  programWeek: z.number(),
  unit: z.enum(["in", "cm"]),
  hips: z.number(),
  chest: z.number(),
  arm: z.number(),
  glutes: z.number(),
  photoUrl: z.string(),
  createdAt: z.string(),
});

const dashboardResponse = z.object({
  workouts: z.array(workoutSchema),
  activeSession: sessionSchema.nullable(),
  recentSessions: z.array(sessionSchema),
  totalCompleted: z.number(),
  currentProgramWeek: z.number(),
  progressCheckins: z.array(checkinSchema),
  strengthGoals: z.array(strengthGoalSchema),
});

const progressInput = z.object({
  id: z.number().int().positive().optional(),
  measuredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  programWeek: z.number().int().positive().max(104),
  unit: z.enum(["in", "cm"]),
  hips: z.number().positive().max(500),
  chest: z.number().positive().max(500),
  arm: z.number().positive().max(500),
  glutes: z.number().positive().max(500),
  photoBase64: z.string().min(1).max(16_000_000).optional(),
  photoMimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
}).refine((args) => Boolean((args.id && !args.photoBase64 && !args.photoMimeType) || (args.photoBase64 && args.photoMimeType)), { message: "Choose a progress photo" });

const score = (weight: number, reps: number) => weight * (1 + reps / 30);

export const Actions = {
  getDashboard: defineAction({
    request: z.object({}),
    response: dashboardResponse,
    async handler(ctx): Promise<z.infer<typeof dashboardResponse>> {
      const db = ctx.db<typeof schema>();
      const [workoutRows, exerciseRows, benchmarkRows, sessionRows, logRows, checkinRows, goalRows, settingsRows] = await Promise.all([
        db.select().from(schema.workouts).orderBy(asc(schema.workouts.sortOrder)),
        db.select().from(schema.exercises).orderBy(asc(schema.exercises.workoutId), asc(schema.exercises.sortOrder)),
        db.select().from(schema.benchmarks).orderBy(desc(schema.benchmarks.recordedAt)),
        db.select().from(schema.sessions).orderBy(desc(schema.sessions.startedAt)).limit(20),
        db.select().from(schema.setLogs).orderBy(asc(schema.setLogs.exerciseId), asc(schema.setLogs.completedAt)),
        db.select().from(schema.progressCheckins).orderBy(desc(schema.progressCheckins.measuredOn), desc(schema.progressCheckins.id)),
        db.select().from(schema.strengthGoals).orderBy(asc(schema.strengthGoals.sortOrder)),
        db.select().from(schema.programSettings).where(eq(schema.programSettings.id, 1)).limit(1),
      ]);

      const savedBenchmarks = new Map<number, typeof benchmarkRows>();
      for (const row of benchmarkRows) {
        const list = savedBenchmarks.get(row.exerciseId) ?? [];
        list.push(row);
        savedBenchmarks.set(row.exerciseId, list);
      }

      const workouts = workoutRows.map((workout) => ({
        id: workout.id,
        name: workout.name,
        sortOrder: workout.sortOrder,
        exercises: exerciseRows
          .filter((exercise) => exercise.workoutId === workout.id && exercise.isActive)
          .map((exercise) => {
            const history = [...(savedBenchmarks.get(exercise.id) ?? [])]
              .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
              .map((entry) => ({
                id: entry.id,
                setLogId: entry.setLogId,
                weight: entry.weight,
                reps: entry.reps,
                recordedAt: entry.recordedAt.toISOString(),
                note: entry.note,
                estimatedMax: Math.round(score(entry.weight, entry.reps) * 10) / 10,
              }));
            return {
              id: exercise.id,
              name: exercise.name,
              sortOrder: exercise.sortOrder,
              workSets: exercise.workSets,
              repMin: exercise.repMin,
              repMax: exercise.repMax,
              warmupSets: exercise.warmupSets,
              warmupRepMin: exercise.warmupRepMin,
              warmupRepMax: exercise.warmupRepMax,
              isMainLift: exercise.isMainLift,
              benchmarks: history,
            };
          }),
      }));

      const sessionToResponse = (session: typeof sessionRows[number]) => {
        const workout = workoutRows.find((item) => item.id === session.workoutId);
        const logs = logRows.filter((log) => log.sessionId === session.id).map((log) => ({
          id: log.id,
          exerciseId: log.exerciseId,
          setNumber: log.setNumber,
          weight: log.weight,
          reps: log.reps,
          isPr: log.isPr,
          completedAt: log.completedAt.toISOString(),
        }));
        return {
          id: session.id,
          workoutId: session.workoutId,
          workoutName: workout?.name ?? "Workout",
          status: session.status,
          startedAt: session.startedAt.toISOString(),
          completedAt: session.completedAt?.toISOString() ?? null,
          setCount: logs.length,
          logs,
        };
      };

      const activeRow = sessionRows.find((session) => session.status === "active");
      const completedRows = sessionRows.filter((session) => session.status === "completed");
      const progressCheckins = await Promise.all(checkinRows.map(async (checkin) => ({
        id: checkin.id,
        measuredOn: checkin.measuredOn,
        programWeek: checkin.programWeek,
        unit: checkin.unit,
        hips: checkin.hips,
        chest: checkin.chest,
        arm: checkin.arm,
        glutes: checkin.glutes,
        photoUrl: await ctx.blobs.getUrl(checkin.photoBlobKey),
        createdAt: checkin.createdAt.toISOString(),
      })));
      const strengthGoals = goalRows.map((goal) => {
        const exercise = exerciseRows.find((row) => row.id === goal.exerciseId);
        const logged = logRows.filter((row) => row.exerciseId === goal.exerciseId);
        const standaloneBenchmarks = benchmarkRows.filter((row) => row.exerciseId === goal.exerciseId && row.setLogId === null);
        const performances = [
          ...standaloneBenchmarks.map((row) => ({ id: `b-${row.id}`, weight: row.weight, reps: row.reps, recordedAt: row.recordedAt })),
          ...logged.map((row) => ({ id: `s-${row.id}`, weight: row.weight, reps: row.reps, recordedAt: row.completedAt })),
        ].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
        const qualifying = goal.goalType === "strength"
          ? performances.filter((entry) => entry.reps >= goal.targetReps)
          : performances;
        const current = [...qualifying].sort((a, b) => goal.goalType === "strength" ? b.weight - a.weight : b.reps - a.reps)[0];
        return {
          id: goal.id,
          exerciseId: goal.exerciseId,
          exerciseName: exercise?.name ?? goal.label,
          label: goal.label,
          targetWeight: goal.targetWeight,
          targetReps: goal.targetReps,
          goalType: goal.goalType,
          currentWeight: current?.weight ?? null,
          currentReps: current?.reps ?? null,
          progressPoints: performances.map((entry) => ({ id: entry.id, weight: entry.weight, reps: entry.reps, recordedAt: entry.recordedAt.toISOString() })),
        };
      });
      return {
        workouts,
        activeSession: activeRow ? sessionToResponse(activeRow) : null,
        recentSessions: completedRows.slice(0, 8).map(sessionToResponse),
        totalCompleted: completedRows.length,
        currentProgramWeek: settingsRows[0]?.currentWeek ?? 1,
        progressCheckins,
        strengthGoals,
      };
    },
  }),

  setProgramWeek: defineAction({
    request: z.object({ week: z.number().int().min(1).max(12) }),
    response: z.object({ ok: z.literal(true), week: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; week: number }> {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.programSettings).values({
        id: 1,
        currentWeek: args.week,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: schema.programSettings.id,
        set: { currentWeek: args.week, updatedAt: new Date() },
      });
      ctx.invalidateQueries();
      return { ok: true, week: args.week };
    },
  }),

  startSession: defineAction({
    request: z.object({ workoutId: z.number().int().positive() }),
    response: z.object({ sessionId: z.number(), resumed: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const active = await db.select().from(schema.sessions).where(eq(schema.sessions.status, "active")).limit(1);
      const existing = active[0];
      if (existing) return { sessionId: existing.id, resumed: true };
      const workout = await db.select({ id: schema.workouts.id }).from(schema.workouts).where(eq(schema.workouts.id, args.workoutId)).limit(1);
      if (!workout[0]) throw new Error("Workout not found");
      const inserted = await db.insert(schema.sessions).values({ workoutId: args.workoutId, status: "active", startedAt: new Date() }).returning({ id: schema.sessions.id });
      const row = inserted[0];
      if (!row) throw new Error("Could not start workout");
      ctx.invalidateQueries();
      return { sessionId: row.id, resumed: false };
    },
  }),

  logSet: defineAction({
    request: z.object({
      sessionId: z.number().int().positive(),
      exerciseId: z.number().int().positive(),
      setNumber: z.number().int().positive().max(20),
      weight: z.number().nonnegative().max(2000),
      reps: z.number().int().positive().max(200),
    }),
    response: z.object({ ok: z.literal(true), isPr: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; isPr: boolean }> {
      const db = ctx.db<typeof schema>();
      const sessionRows = await db.select().from(schema.sessions).where(and(eq(schema.sessions.id, args.sessionId), eq(schema.sessions.status, "active"))).limit(1);
      const session = sessionRows[0];
      if (!session) throw new Error("This workout is no longer active");
      const exerciseRows = await db.select().from(schema.exercises).where(and(eq(schema.exercises.id, args.exerciseId), eq(schema.exercises.workoutId, session.workoutId))).limit(1);
      if (!exerciseRows[0]) throw new Error("Exercise does not belong to this workout");

      const [benchmarks, priorLogs, existingRows] = await Promise.all([
        db.select().from(schema.benchmarks).where(eq(schema.benchmarks.exerciseId, args.exerciseId)),
        db.select().from(schema.setLogs).where(eq(schema.setLogs.exerciseId, args.exerciseId)),
        db.select().from(schema.setLogs).where(and(
          eq(schema.setLogs.sessionId, args.sessionId),
          eq(schema.setLogs.exerciseId, args.exerciseId),
          eq(schema.setLogs.setNumber, args.setNumber),
        )).limit(1),
      ]);
      const existing = existingRows[0];
      const priorPerformance = [
        ...benchmarks.filter((entry) => entry.setLogId === null),
        ...priorLogs.filter((entry) => entry.id !== existing?.id),
      ];
      const isPr = !priorPerformance.some((entry) => entry.weight >= args.weight && entry.reps >= args.reps);
      const completedAt = new Date();
      const inserted = await db.insert(schema.setLogs).values({
        sessionId: args.sessionId,
        exerciseId: args.exerciseId,
        setNumber: args.setNumber,
        weight: args.weight,
        reps: args.reps,
        isPr,
        completedAt,
      }).onConflictDoUpdate({
        target: [schema.setLogs.sessionId, schema.setLogs.exerciseId, schema.setLogs.setNumber],
        set: { weight: args.weight, reps: args.reps, isPr, completedAt },
      }).returning({ id: schema.setLogs.id });
      const savedSet = inserted[0];
      if (!savedSet) throw new Error("Could not save this set");

      if (isPr) {
        await db.insert(schema.benchmarks).values({
          exerciseId: args.exerciseId,
          setLogId: savedSet.id,
          weight: args.weight,
          reps: args.reps,
          recordedAt: completedAt,
          note: "Workout PR",
        }).onConflictDoUpdate({
          target: schema.benchmarks.setLogId,
          set: { weight: args.weight, reps: args.reps, recordedAt: completedAt, note: "Workout PR" },
        });
      } else {
        await db.delete(schema.benchmarks).where(eq(schema.benchmarks.setLogId, savedSet.id));
      }
      ctx.invalidateQueries();
      return { ok: true, isPr };
    },
  }),

  deleteSet: defineAction({
    request: z.object({ setId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.benchmarks).where(eq(schema.benchmarks.setLogId, args.setId)),
        db.delete(schema.setLogs).where(eq(schema.setLogs.id, args.setId)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  completeSession: defineAction({
    request: z.object({ sessionId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.sessions).set({ status: "completed", completedAt: new Date() }).where(and(eq(schema.sessions.id, args.sessionId), eq(schema.sessions.status, "active")));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveProgressCheckin: defineAction({
    request: progressInput,
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; id: number }> {
      const db = ctx.db<typeof schema>();
      const existing = args.id
        ? (await db.select().from(schema.progressCheckins).where(eq(schema.progressCheckins.id, args.id)).limit(1))[0]
        : undefined;
      if (args.id && !existing) throw new Error("That check-in could not be found");

      let photoBlobKey = existing?.photoBlobKey;
      if (args.photoBase64 && args.photoMimeType) {
        const bytes = Buffer.from(args.photoBase64, "base64");
        if (bytes.byteLength > 10_000_000) throw new Error("Choose a photo smaller than 10 MB");
        const extension = args.photoMimeType === "image/png" ? "png" : args.photoMimeType === "image/webp" ? "webp" : "jpg";
        photoBlobKey = `progress/${globalThis.crypto.randomUUID()}.${extension}`;
        await ctx.blobs.put(photoBlobKey, bytes, { contentType: args.photoMimeType });
      }
      if (!photoBlobKey) throw new Error("Choose a progress photo");

      const values = {
        measuredOn: args.measuredOn,
        programWeek: args.programWeek,
        unit: args.unit,
        hips: args.hips,
        chest: args.chest,
        arm: args.arm,
        glutes: args.glutes,
        photoBlobKey,
        updatedAt: new Date(),
      };
      let id: number;
      if (existing) {
        await db.update(schema.progressCheckins).set(values).where(eq(schema.progressCheckins.id, existing.id));
        id = existing.id;
        if (photoBlobKey !== existing.photoBlobKey) {
          try { await ctx.blobs.delete(existing.photoBlobKey); } catch { /* the new photo is already saved */ }
        }
      } else {
        const inserted = await db.insert(schema.progressCheckins).values({ ...values, createdAt: new Date() }).returning({ id: schema.progressCheckins.id });
        const row = inserted[0];
        if (!row) throw new Error("Could not save the check-in");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { ok: true, id };
    },
  }),

  deleteProgressCheckin: defineAction({
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const existing = (await db.select({ photoBlobKey: schema.progressCheckins.photoBlobKey }).from(schema.progressCheckins).where(eq(schema.progressCheckins.id, args.id)).limit(1))[0];
      await db.delete(schema.progressCheckins).where(eq(schema.progressCheckins.id, args.id));
      if (existing?.photoBlobKey) {
        try { await ctx.blobs.delete(existing.photoBlobKey); } catch { /* the check-in is already removed */ }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  renameWorkout: defineAction({
    request: z.object({ workoutId: z.number().int().positive(), name: z.string().trim().min(1).max(40) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.workouts).set({ name: args.name }).where(eq(schema.workouts.id, args.workoutId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  renameExercise: defineAction({
    request: z.object({ exerciseId: z.number().int().positive(), name: z.string().trim().min(1).max(60) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const exercise = (await db.select({ id: schema.exercises.id }).from(schema.exercises).where(eq(schema.exercises.id, args.exerciseId)).limit(1))[0];
      if (!exercise) throw new Error("Exercise not found");
      await db.update(schema.exercises).set({ name: args.name }).where(eq(schema.exercises.id, args.exerciseId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateExercise: defineAction({
    request: z.object({
      exerciseId: z.number().int().positive(),
      name: z.string().trim().min(1).max(60),
      isMainLift: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const exercise = (await db.select().from(schema.exercises).where(eq(schema.exercises.id, args.exerciseId)).limit(1))[0];
      if (!exercise) throw new Error("Exercise not found");
      const workSets = args.isMainLift ? 2 : 3;
      const repMax = args.isMainLift ? 8 : 12;

      const activeSession = (await db.select({ id: schema.sessions.id }).from(schema.sessions).where(and(eq(schema.sessions.workoutId, exercise.workoutId), eq(schema.sessions.status, "active"))).limit(1))[0];
      if (activeSession) {
        const activeLogs = await db.select({ setNumber: schema.setLogs.setNumber }).from(schema.setLogs).where(and(eq(schema.setLogs.sessionId, activeSession.id), eq(schema.setLogs.exerciseId, args.exerciseId)));
        const highestWorkSet = activeLogs.reduce((highest, log) => Math.max(highest, log.setNumber - exercise.warmupSets), 0);
        if (workSets < highestWorkSet) throw new Error(`Keep this as an accessory until the active workout is finished`);
      }

      await db.update(schema.exercises).set({
        name: args.name,
        isMainLift: args.isMainLift,
        workSets,
        repMin: 4,
        repMax,
      }).where(eq(schema.exercises.id, args.exerciseId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addExercise: defineAction({
    request: z.object({
      workoutId: z.number().int().positive(),
      name: z.string().trim().min(1).max(60),
      isMainLift: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; id: number }> {
      const db = ctx.db<typeof schema>();
      const workout = (await db.select({ id: schema.workouts.id }).from(schema.workouts).where(eq(schema.workouts.id, args.workoutId)).limit(1))[0];
      if (!workout) throw new Error("Workout not found");
      const rows = await db.select({ sortOrder: schema.exercises.sortOrder }).from(schema.exercises).where(eq(schema.exercises.workoutId, args.workoutId));
      const sortOrder = rows.reduce((highest, row) => Math.max(highest, row.sortOrder), 0) + 1;
      const inserted = await db.insert(schema.exercises).values({
        workoutId: args.workoutId,
        name: args.name,
        sortOrder,
        workSets: args.isMainLift ? 2 : 3,
        repMin: 4,
        repMax: args.isMainLift ? 8 : 12,
        warmupSets: 0,
        isMainLift: args.isMainLift,
        isActive: true,
      }).returning({ id: schema.exercises.id });
      const row = inserted[0];
      if (!row) throw new Error("Could not add exercise");
      ctx.invalidateQueries();
      return { ok: true, id: row.id };
    },
  }),

  archiveExercise: defineAction({
    request: z.object({ exerciseId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const exercise = (await db.select().from(schema.exercises).where(eq(schema.exercises.id, args.exerciseId)).limit(1))[0];
      if (!exercise) throw new Error("Exercise not found");
      const active = (await db.select({ id: schema.sessions.id }).from(schema.sessions).where(and(eq(schema.sessions.workoutId, exercise.workoutId), eq(schema.sessions.status, "active"))).limit(1))[0];
      if (active) throw new Error("Finish the active workout before removing an exercise");
      await db.batch([
        db.delete(schema.strengthGoals).where(eq(schema.strengthGoals.exerciseId, args.exerciseId)),
        db.update(schema.exercises).set({ isActive: false }).where(eq(schema.exercises.id, args.exerciseId)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  replaceExerciseName: defineAction({
    request: z.object({ workoutName: z.string().trim().min(1).max(40), currentName: z.string().trim().min(1).max(60), name: z.string().trim().min(1).max(60) }),
    response: z.object({ ok: z.literal(true), changed: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; changed: boolean }> {
      const db = ctx.db<typeof schema>();
      const workout = (await db.select({ id: schema.workouts.id }).from(schema.workouts).where(eq(schema.workouts.name, args.workoutName)).limit(1))[0];
      if (!workout) throw new Error("Workout not found");
      const exercise = (await db.select({ id: schema.exercises.id }).from(schema.exercises).where(and(eq(schema.exercises.workoutId, workout.id), eq(schema.exercises.name, args.currentName))).limit(1))[0];
      if (!exercise) {
        const alreadyRenamed = (await db.select({ id: schema.exercises.id }).from(schema.exercises).where(and(eq(schema.exercises.workoutId, workout.id), eq(schema.exercises.name, args.name))).limit(1))[0];
        if (alreadyRenamed) return { ok: true, changed: false };
        throw new Error("Exercise not found");
      }
      await db.update(schema.exercises).set({ name: args.name }).where(eq(schema.exercises.id, exercise.id));
      ctx.invalidateQueries();
      return { ok: true, changed: true };
    },
  }),
} satisfies ActionsModule;
