import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Workout = Dashboard["workouts"][number];
type Exercise = Workout["exercises"][number];
type LoggedSet = NonNullable<Dashboard["activeSession"]>["logs"][number];
type Checkin = Dashboard["progressCheckins"][number];
type View = "train" | "progress" | "body" | "history";

function formatWeight(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function formatDuration(start: string, end: string | null) {
  if (!end) return "In progress";
  const mins = Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
  return `${mins} min`;
}

function SetEntry({ sessionId, exercise, index, label, target, existing, onPr }: {
  sessionId: number;
  exercise: Exercise;
  index: number;
  label: string;
  target: string;
  existing?: LoggedSet;
  onPr: () => void;
}) {
  const queryClient = useQueryClient();
  const [weight, setWeight] = useState(existing ? String(existing.weight) : "");
  const [reps, setReps] = useState(existing ? String(existing.reps) : "");
  const save = useMutation({
    mutationFn: () => api.logSet({ sessionId, exerciseId: exercise.id, setNumber: index + 1, weight: Number(weight), reps: Number(reps) }),
    onSuccess: (result) => {
      if (result.isPr) onPr();
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const remove = useMutation({
    mutationFn: () => existing ? api.deleteSet({ setId: existing.id }) : Promise.resolve({ ok: true as const }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (weight === "" || reps === "" || Number(weight) < 0 || Number(reps) <= 0) return;
    save.mutate();
  }

  return (
    <form className={`set-row ${existing ? "set-row--done" : ""}`} onSubmit={submit}>
      <div className="set-label"><span>{label}</span><small>{target}</small>{existing?.isPr && <span className="pr-badge" aria-label="Personal record">PR</span>}</div>
      <label className="field-shell">
        <span className="sr-only">{exercise.name} {label} weight in pounds</span>
        <input aria-label={`${exercise.name} ${label} weight in pounds`} inputMode="decimal" type="number" min="0" step="0.5" placeholder="lbs" value={weight} onChange={(event) => setWeight(event.target.value)} />
      </label>
      <span className="multiply">×</span>
      <label className="field-shell">
        <span className="sr-only">{exercise.name} {label} reps</span>
        <input aria-label={`${exercise.name} ${label} reps`} inputMode="numeric" type="number" min="1" max="200" placeholder="reps" value={reps} onChange={(event) => setReps(event.target.value)} />
      </label>
      {existing ? (
        <button type="button" className="set-action set-action--done" aria-label={`Remove ${exercise.name} ${label}`} onClick={() => remove.mutate()} disabled={remove.isPending}>
          <CheckIcon />
        </button>
      ) : (
        <button type="submit" className="set-action" aria-label={`Save ${exercise.name} ${label}`} disabled={save.isPending || weight === "" || reps === ""}>
          <CheckIcon />
        </button>
      )}
    </form>
  );
}

function ActiveWorkout({ data }: { data: Dashboard }) {
  const queryClient = useQueryClient();
  const session = data.activeSession;
  const [prNotice, setPrNotice] = useState(false);
  const [finishError, setFinishError] = useState("");
  const workout = data.workouts.find((item) => item.id === session?.workoutId);
  const finish = useMutation({
    mutationFn: () => session ? api.completeSession({ sessionId: session.id }) : Promise.reject(new Error("No active workout")),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: () => setFinishError("Could not finish the workout. Try again."),
  });

  useEffect(() => {
    if (!prNotice) return;
    const timer = window.setTimeout(() => setPrNotice(false), 2600);
    return () => window.clearTimeout(timer);
  }, [prNotice]);

  if (!session || !workout) return null;
  const expected = workout.exercises.reduce((sum, exercise) => sum + exercise.workSets + exercise.warmupSets, 0);
  const progress = expected ? Math.round((session.logs.length / expected) * 100) : 0;

  return (
    <div className="active-shell">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <header className="active-head">
        <div>
          <p className="overline">Training now</p>
          <h1>{workout.name}</h1>
        </div>
        <div className="progress-ring" aria-label={`${progress}% complete`} style={{ "--progress": `${progress * 3.6}deg` } as CSSProperties}>
          <span>{session.logs.length}</span><small>/{expected}</small>
        </div>
      </header>

      {prNotice && <div className="pr-toast" role="status"><BoltIcon /> New personal record</div>}

      <main className="exercise-stack">
        {workout.exercises.map((exercise, exerciseIndex) => {
          const totalSets = exercise.warmupSets + exercise.workSets;
          const best = [...exercise.benchmarks].sort((a, b) => b.estimatedMax - a.estimatedMax)[0];
          return (
            <section className="exercise-block" key={exercise.id}>
              <div className="exercise-heading">
                <span className="exercise-index">{String(exerciseIndex + 1).padStart(2, "0")}</span>
                <div>
                  <div className="exercise-title-line"><h2>{exercise.name}</h2><EditExercise exercise={exercise} compact /></div>
                  <p>
                    {exercise.warmupSets > 0 ? `${exercise.warmupSets} warm-up · ` : ""}
                    {exercise.isMainLift ? "Main lift · 2 RPT sets" : "Accessory · 3 RPT sets"}
                  </p>
                </div>
                {best && <span className="mini-best">Best<br /><strong>{formatWeight(best.weight)}×{best.reps}</strong></span>}
              </div>
              <div className="set-labels" aria-hidden="true"><span>Set</span><span>Weight</span><span></span><span>Reps</span><span></span></div>
              {Array.from({ length: totalSets }, (_, index) => {
                const isWarmup = index < exercise.warmupSets;
                const workIndex = index - exercise.warmupSets;
                const label = isWarmup ? `W${index + 1}` : String(workIndex + 1);
                const target = isWarmup
                  ? `${exercise.warmupRepMin ?? 3}–${exercise.warmupRepMax ?? 5}`
                  : workIndex === 0 ? "4–6" : workIndex === 1 ? "6–8" : "8–12";
                const existing = session.logs.find((log) => log.exerciseId === exercise.id && log.setNumber === index + 1);
                return <SetEntry key={`${exercise.id}-${index}-${existing?.id ?? "new"}`} sessionId={session.id} exercise={exercise} index={index} label={label} target={target} existing={existing} onPr={() => setPrNotice(true)} />;
              })}
            </section>
          );
        })}
      </main>

      <footer className="finish-bar">
        <div><strong>{session.logs.length} sets logged</strong><span>{finishError || "Finish when your last set is in."}</span></div>
        <button className="primary-button compact" onClick={() => finish.mutate()} disabled={finish.isPending || session.logs.length === 0}>Finish</button>
      </footer>
    </div>
  );
}

function RenameWorkout({ workout }: { workout: Workout }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(workout.name);
  const rename = useMutation({
    mutationFn: () => api.renameWorkout({ workoutId: workout.id, name }),
    onSuccess: () => {
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  if (!editing) return <button className="text-button" onClick={() => setEditing(true)} aria-label={`Rename ${workout.name}`}>Rename</button>;
  return (
    <form className="rename-form" onSubmit={(event) => { event.preventDefault(); if (name.trim()) rename.mutate(); }}>
      <input aria-label={`New name for ${workout.name}`} value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoFocus />
      <button type="submit" disabled={rename.isPending}>Save</button>
    </form>
  );
}

function EditExercise({ exercise, compact = false }: { exercise: Exercise; compact?: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(exercise.name);
  const [isMainLift, setIsMainLift] = useState(exercise.isMainLift);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const update = useMutation({
    mutationFn: () => api.updateExercise({ exerciseId: exercise.id, name, isMainLift }),
    onSuccess: () => {
      setEditing(false);
      setError("");
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : "Could not update this exercise."),
  });
  const remove = useMutation({
    mutationFn: () => api.archiveExercise({ exerciseId: exercise.id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: (reason) => setError(reason instanceof Error ? reason.message : "Could not remove this exercise."),
  });

  function openEditor() {
    setName(exercise.name);
    setIsMainLift(exercise.isMainLift);
    setConfirmDelete(false);
    setError("");
    setEditing(true);
  }

  if (!editing) {
    return <button type="button" className={`exercise-rename${compact ? " exercise-rename--compact" : ""}`} onClick={openEditor} aria-label={`Edit ${exercise.name}`}><EditIcon /><span>{compact ? "" : "Edit"}</span></button>;
  }

  return (
    <form className={`exercise-edit-form${compact ? " exercise-edit-form--compact" : ""}`} onSubmit={(event) => { event.preventDefault(); if (name.trim()) update.mutate(); }}>
      <label className="exercise-edit-name"><span>Name</span><input aria-label={`Name for ${exercise.name}`} value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus /></label>
      <fieldset className="lift-type-picker">
        <legend>RPT setup</legend>
        <label><input type="radio" name={`type-${exercise.id}`} checked={isMainLift} onChange={() => setIsMainLift(true)} /><span>Main lift</span><small>2 sets · 4–6, 6–8</small></label>
        <label><input type="radio" name={`type-${exercise.id}`} checked={!isMainLift} onChange={() => setIsMainLift(false)} /><span>Accessory</span><small>3 sets · 4–6, 6–8, 8–12</small></label>
      </fieldset>
      <div className="exercise-edit-actions">
        <button type="submit" disabled={update.isPending || !name.trim()}>Save</button>
        <button type="button" className="rename-cancel" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
        {!compact && !confirmDelete && <button type="button" className="remove-exercise" onClick={() => setConfirmDelete(true)}>Remove</button>}
      </div>
      {!compact && confirmDelete && <div className="confirm-remove"><span>Remove from this routine?</span><button type="button" onClick={() => remove.mutate()} disabled={remove.isPending}>Yes, remove</button><button type="button" onClick={() => setConfirmDelete(false)}>Keep</button></div>}
      {error && <span className="rename-error" role="alert">{error}</span>}
    </form>
  );
}

function AddExerciseForm({ workout }: { workout: Workout }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [isMainLift, setIsMainLift] = useState(false);
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => api.addExercise({ workoutId: workout.id, name, isMainLift }),
    onSuccess: () => {
      setName("");
      setIsMainLift(false);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : "Could not add this exercise."),
  });
  if (!open) return <button type="button" className="add-exercise-button" onClick={() => setOpen(true)}><PlusIcon /> Add exercise</button>;
  return (
    <form className="add-exercise-form" onSubmit={(event) => { event.preventDefault(); if (name.trim()) add.mutate(); }}>
      <label><span>Exercise name</span><input aria-label={`New exercise for ${workout.name}`} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} autoFocus /></label>
      <label className="main-lift-check"><input type="checkbox" checked={isMainLift} onChange={(event) => setIsMainLift(event.target.checked)} /><span>Main lift (2 RPT sets)</span></label>
      <div><button type="submit" disabled={!name.trim() || add.isPending}>Add</button><button type="button" onClick={() => { setOpen(false); setError(""); }}>Cancel</button></div>
      {error && <span className="rename-error" role="alert">{error}</span>}
    </form>
  );
}

function ProgramWeekSelector({ currentWeek }: { currentWeek: number }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const update = useMutation({
    mutationFn: (week: number) => api.setProgramWeek({ week }),
    onSuccess: () => {
      setError("");
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: () => setError("Could not update the program week. Try again."),
  });

  return (
    <section className="week-selector" aria-labelledby="program-week-heading">
      <div className="week-selector-head">
        <div>
          <span>Current program week</span>
          <h2 id="program-week-heading">Week {currentWeek} <small>of 12</small></h2>
        </div>
        <span className="week-progress" aria-hidden="true">{Math.round((currentWeek / 12) * 100)}%</span>
      </div>
      <div className="week-progress-track" aria-label={`Week ${currentWeek} of 12`}><span style={{ width: `${(currentWeek / 12) * 100}%` }} /></div>
      <div className="week-grid" aria-label="Choose current program week">
        {Array.from({ length: 12 }, (_, index) => index + 1).map((week) => (
          <button
            key={week}
            type="button"
            className={week === currentWeek ? "active" : week < currentWeek ? "complete" : ""}
            aria-label={`Week ${week}${week === currentWeek ? ", current week" : ""}`}
            aria-current={week === currentWeek ? "step" : undefined}
            disabled={update.isPending}
            onClick={() => week !== currentWeek && update.mutate(week)}
          >
            <span>W</span>{week}
          </button>
        ))}
      </div>
      {error && <p className="week-error" role="alert">{error}</p>}
    </section>
  );
}

function TrainView({ data }: { data: Dashboard }) {
  const queryClient = useQueryClient();
  const [startError, setStartError] = useState("");
  const start = useMutation({
    mutationFn: (workoutId: number) => api.startSession({ workoutId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: () => setStartError("Could not start that workout. Try again."),
  });
  const last = data.recentSessions[0];

  return (
    <main className="page-content">
      <section className="opening">
        <p className="overline">12-week program</p>
        <div className="program-heading"><div><h1>Train with<br />a number.</h1><p className="opening-copy">Reverse pyramid training on every movement. Beat the logbook, one top set at a time.</p></div><div className="program-count"><strong>{data.totalCompleted}</strong><span>workouts<br />complete</span></div></div>
        <ProgramWeekSelector currentWeek={data.currentProgramWeek} />
        <div className="rpt-key" aria-label="Reverse pyramid set pattern"><strong>RPT</strong><span><b>1</b> 4–6 reps</span><span><b>2</b> 6–8 reps</span><span><b>3</b> 8–12 reps</span></div>
        {last && <p className="last-session">Last trained {formatDate(last.completedAt ?? last.startedAt)} · {last.workoutName}</p>}
      </section>

      {startError && <p className="inline-error" role="alert">{startError}</p>}
      <section className="workout-list" aria-label="Workouts">
        {data.workouts.map((workout, index) => (
          <article className={`workout-row ${index === 0 ? "workout-row--lead" : ""}`} key={workout.id}>
            <div className="workout-number">0{index + 1}</div>
            <div className="workout-main">
              <div className="workout-title-line"><h2>{workout.name}</h2><RenameWorkout workout={workout} /></div>
              <p>{workout.exercises.length} exercises · {workout.exercises.reduce((sum, exercise) => sum + exercise.workSets, 0)} working sets</p>
              <div className="exercise-preview" aria-label={`${workout.name} exercises`}>
                {workout.exercises.map((exercise) => <div className="exercise-preview-row" key={exercise.id}><div><span>{exercise.name}</span><small>{exercise.isMainLift ? "Main lift · 4–6, 6–8" : "Accessory · 4–6, 6–8, 8–12"}</small></div><EditExercise exercise={exercise} /></div>)}
                <AddExerciseForm workout={workout} />
              </div>
            </div>
            <button className="start-button" aria-label={`Start ${workout.name}`} onClick={() => start.mutate(workout.id)} disabled={start.isPending}>
              <PlayIcon />
            </button>
          </article>
        ))}
      </section>
    </main>
  );
}

function ProgressView({ data }: { data: Dashboard }) {
  const exercises = useMemo(() => data.workouts.flatMap((workout) => workout.exercises.map((exercise) => ({ ...exercise, workoutName: workout.name }))), [data.workouts]);
  const withRecords = exercises
    .filter((exercise) => exercise.benchmarks.length > 0)
    .sort((a, b) => Math.max(...b.benchmarks.map((entry) => entry.estimatedMax)) - Math.max(...a.benchmarks.map((entry) => entry.estimatedMax)));
  const [selectedGoalId, setSelectedGoalId] = useState(data.strengthGoals[0]?.id ?? 0);
  const selectedGoal = data.strengthGoals.find((goal) => goal.id === selectedGoalId) ?? data.strengthGoals[0];
  const chartData = selectedGoal?.progressPoints.map((point) => ({
    ...point,
    time: new Date(point.recordedAt).getTime(),
    value: selectedGoal.goalType === "strength" ? point.weight : point.reps,
  })) ?? [];
  const latest = chartData.at(-1);
  const previous = chartData.at(-2);
  const trend = !latest ? "No sets logged yet" : !previous ? "First mark recorded" : latest.value > previous.value ? "Moving up" : latest.value === previous.value ? "Holding steady" : "Below the last set";
  const target = selectedGoal?.goalType === "strength" ? selectedGoal.targetWeight : selectedGoal?.targetReps;
  const current = selectedGoal?.goalType === "strength" ? selectedGoal.currentWeight : selectedGoal?.currentReps;
  const progress = target && current !== null && current !== undefined ? Math.min(100, Math.round((current / target) * 100)) : 0;

  return (
    <main className="page-content">
      <section className="section-intro goals-intro">
        <p className="overline">Strength goals</p>
        <h1>Strength,<br />on a line.</h1>
        <p>Main-lift targets plus a clean pull-ups milestone. Select a goal to see whether the working weight is moving or stuck.</p>
      </section>

      {selectedGoal && (
        <section className="goal-dashboard" aria-label="Strength goal progress">
          <div className="goal-tabs" role="tablist" aria-label="Tracked goals">
            {data.strengthGoals.map((goal) => (
              <button key={goal.id} role="tab" aria-selected={goal.id === selectedGoal.id} className={goal.id === selectedGoal.id ? "active" : ""} onClick={() => setSelectedGoalId(goal.id)}>{goal.label}</button>
            ))}
          </div>
          <div className="goal-score">
            <div><span>Current</span><strong>{current === null || current === undefined ? "—" : `${formatWeight(current)}${selectedGoal.goalType === "strength" ? " lb" : " reps"}`}</strong></div>
            <div><span>Target</span><strong>{target === null || target === undefined ? "—" : `${formatWeight(target)}${selectedGoal.goalType === "strength" ? ` lb × ${selectedGoal.targetReps}` : " reps"}`}</strong></div>
            <div><span>Trend</span><strong>{trend}</strong></div>
          </div>
          <div className="goal-progress-track" aria-label={`${progress}% of target`}><span style={{ width: `${progress}%` }} /></div>
          <div className="chart-head"><div><p>{selectedGoal.exerciseName}</p><h2>{selectedGoal.goalType === "strength" ? "Logged weight over time" : "Logged reps over time"}</h2></div><span>{progress}%</span></div>
          {chartData.length === 0 ? (
            <div className="chart-empty"><TrendIcon /><strong>No line yet</strong><span>Log the first set for {selectedGoal.exerciseName} to start this chart.</span></div>
          ) : (
            <div className="progress-chart" aria-label={`${selectedGoal.label} progress chart`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 18, right: 16, left: -14, bottom: 2 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(value) => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(Number(value)))} tick={{ fill: "var(--dim)", fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={30} />
                  <YAxis domain={["auto", "auto"]} tick={{ fill: "var(--dim)", fontSize: 10 }} axisLine={false} tickLine={false} width={42} unit={selectedGoal.goalType === "strength" ? " lb" : ""} />
                  <Tooltip labelFormatter={(value) => formatDate(new Date(Number(value)).toISOString())} formatter={(value) => [`${formatWeight(Number(value))}${selectedGoal.goalType === "strength" ? " lb" : " reps"}`, selectedGoal.goalType === "strength" ? "Weight" : "Reps"]} contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" }} />
                  {target !== null && target !== undefined && <ReferenceLine y={target} stroke="var(--success)" strokeDasharray="5 4" label={{ value: "Goal", fill: "var(--success)", fontSize: 10, position: "insideTopRight" }} />}
                  <Line type="monotone" dataKey="value" name={selectedGoal.goalType === "strength" ? "Weight" : "Reps"} stroke="var(--accent)" strokeWidth={3} dot={{ r: 4, fill: "var(--accent)", strokeWidth: 0 }} activeDot={{ r: 6 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      <section className="records-heading"><div><p className="overline">Personal records</p><h2>PR history</h2></div><span>{withRecords.reduce((sum, exercise) => sum + exercise.benchmarks.length, 0)} total</span></section>
      {withRecords.length === 0 ? (
        <div className="empty-state"><BoltIcon /><h2>No records yet</h2><p>Log your first set and its benchmark will appear here.</p></div>
      ) : (
        <section className="record-list" aria-label="Personal record history by exercise">
          {withRecords.map((exercise, index) => {
            const best = [...exercise.benchmarks].sort((a, b) => b.estimatedMax - a.estimatedMax)[0];
            return (
              <article className="record-row" key={exercise.id}>
                <div className="record-summary">
                  <span className="record-rank">{String(index + 1).padStart(2, "0")}</span>
                  <div className="record-name"><h2>{exercise.name}</h2><p>{exercise.workoutName} · {exercise.benchmarks.length} {exercise.benchmarks.length === 1 ? "PR" : "PRs"}</p></div>
                  {best && <div className="record-best"><span>Best</span><strong>{formatWeight(best.weight)} <small>lb</small> × {best.reps}</strong></div>}
                </div>
                <ol className="pr-history" aria-label={`${exercise.name} PR history`}>
                  {exercise.benchmarks.map((benchmark) => (
                    <li key={benchmark.id}>
                      <span className="pr-history-mark"><BoltIcon /><span>PR</span></span>
                      <strong>{formatWeight(benchmark.weight)} <small>lb</small> × {benchmark.reps}</strong>
                      <time dateTime={benchmark.recordedAt}>{formatDate(benchmark.recordedAt)}</time>
                    </li>
                  ))}
                </ol>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

function todayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function CheckinForm({ initial, suggestedWeek, onClose }: { initial?: Checkin; suggestedWeek: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [measuredOn, setMeasuredOn] = useState(initial?.measuredOn ?? todayKey());
  const [programWeek, setProgramWeek] = useState(String(initial?.programWeek ?? suggestedWeek));
  const [unit, setUnit] = useState<"in" | "cm">(initial?.unit ?? "in");
  const [hips, setHips] = useState(initial ? String(initial.hips) : "");
  const [chest, setChest] = useState(initial ? String(initial.chest) : "");
  const [arm, setArm] = useState(initial ? String(initial.arm) : "");
  const [glutes, setGlutes] = useState(initial ? String(initial.glutes) : "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState(initial?.photoUrl ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const save = useMutation({
    mutationFn: async () => {
      let photoBase64: string | undefined;
      let photoMimeType: "image/jpeg" | "image/png" | "image/webp" | undefined;
      if (photo) {
        if (photo.size > 10_000_000) throw new Error("Choose a photo smaller than 10 MB.");
        if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) throw new Error("Choose a JPEG, PNG, or WebP image.");
        const encoded = await fileToBase64(photo);
        photoBase64 = encoded.dataBase64;
        photoMimeType = encoded.mimeType as typeof photoMimeType;
      }
      return api.saveProgressCheckin({
        ...(initial ? { id: initial.id } : {}),
        measuredOn,
        programWeek: Number(programWeek),
        unit,
        hips: Number(hips),
        chest: Number(chest),
        arm: Number(arm),
        glutes: Number(glutes),
        ...(photoBase64 && photoMimeType ? { photoBase64, photoMimeType } : {}),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onClose();
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : "Could not save this check-in."),
  });

  const valid = Boolean(measuredOn && Number(programWeek) > 0 && Number(hips) > 0 && Number(chest) > 0 && Number(arm) > 0 && Number(glutes) > 0 && (initial || photo));
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (valid) save.mutate();
  }

  return (
    <form className="checkin-form" onSubmit={submit}>
      <div className="form-head"><div><p className="overline">{initial ? "Update check-in" : "New check-in"}</p><h2>Photo + measurements</h2></div><button type="button" className="text-button" onClick={onClose}>Cancel</button></div>
      <button type="button" className={`photo-picker ${preview ? "has-photo" : ""}`} onClick={() => fileInput.current?.click()} aria-label={preview ? "Replace progress photo" : "Choose progress photo"}>
        {preview ? <img src={preview} alt="Progress photo preview" /> : <><CameraIcon /><strong>Choose a progress photo</strong><span>JPEG, PNG or WebP · up to 10 MB</span></>}
      </button>
      <input ref={fileInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event: ChangeEvent<HTMLInputElement>) => { setPhoto(event.target.files?.[0] ?? null); event.target.value = ""; }} />
      <div className="checkin-meta-fields">
        <label><span>Date</span><input type="date" value={measuredOn} onChange={(event) => setMeasuredOn(event.target.value)} required /></label>
        <label><span>Program week</span><input type="number" min="1" max="104" inputMode="numeric" value={programWeek} onChange={(event) => setProgramWeek(event.target.value)} required /></label>
        <label><span>Unit</span><select value={unit} onChange={(event) => setUnit(event.target.value as "in" | "cm")}><option value="in">inches</option><option value="cm">centimetres</option></select></label>
      </div>
      <div className="measurement-grid">
        {([
          ["Hips", hips, setHips],
          ["Chest", chest, setChest],
          ["Arm", arm, setArm],
          ["Glutes", glutes, setGlutes],
        ] as const).map(([label, value, setter]) => (
          <label key={label}><span>{label}</span><div><input aria-label={`${label} measurement in ${unit}`} type="number" min="0.1" max="500" step="0.1" inputMode="decimal" value={value} onChange={(event) => setter(event.target.value)} required /><small>{unit}</small></div></label>
        ))}
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <button className="primary-button full-button" type="submit" disabled={!valid || save.isPending}>{save.isPending ? "Saving…" : initial ? "Save changes" : "Save check-in"}</button>
    </form>
  );
}

function BodyProgressView({ data }: { data: Dashboard }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<number | "new" | null>(data.progressCheckins.length === 0 ? "new" : null);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const checkins = data.progressCheckins;
  const suggestedWeek = checkins[0] ? checkins[0].programWeek + 3 : 6;
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteProgressCheckin({ id }),
    onSuccess: async () => { setPendingDelete(null); await queryClient.invalidateQueries({ queryKey: ["dashboard"] }); },
  });

  if (editing) {
    const initial = editing === "new" ? undefined : checkins.find((item) => item.id === editing);
    return <main className="page-content"><CheckinForm key={editing} initial={initial} suggestedWeek={suggestedWeek} onClose={() => setEditing(null)} /></main>;
  }

  return (
    <main className="page-content">
      <section className="section-intro body-intro">
        <p className="overline">Body progress</p>
        <h1>See the work<br />take shape.</h1>
        <p>Keep each photo with the measurements from the same day. Add a new check-in every three weeks.</p>
        <button className="primary-button add-checkin" onClick={() => setEditing("new")}><CameraIcon /> Add check-in</button>
      </section>
      {checkins.length === 0 ? (
        <div className="empty-state"><CameraIcon /><h2>No check-ins yet</h2><p>Your first photo and measurements will appear here.</p></div>
      ) : (
        <section className="checkin-list" aria-label="Progress check-ins">
          {checkins.map((checkin, index) => {
            const previous = index === 0 ? checkins[1] : undefined;
            return (
              <article className="checkin-card" key={checkin.id}>
                <div className="checkin-photo"><img src={checkin.photoUrl} alt={`Progress at program week ${checkin.programWeek}`} /></div>
                <div className="checkin-details">
                  <div className="checkin-title"><div><p>Week {checkin.programWeek}</p><h2>{new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${checkin.measuredOn}T00:00:00Z`))}</h2></div><button className="text-button" onClick={() => setEditing(checkin.id)}>Edit</button></div>
                  <dl className="measurement-list">
                    {(["hips", "chest", "arm", "glutes"] as const).map((key) => {
                      const delta = previous && previous.unit === checkin.unit ? checkin[key] - previous[key] : null;
                      return <div key={key}><dt>{key[0]?.toUpperCase()}{key.slice(1)}</dt><dd>{checkin[key]} <small>{checkin.unit}</small>{delta !== null && delta !== 0 && <span>{delta > 0 ? "+" : ""}{delta.toFixed(1)}</span>}</dd></div>;
                    })}
                  </dl>
                  {pendingDelete === checkin.id ? (
                    <div className="delete-checkin"><span>Delete this check-in?</span><button type="button" onClick={() => remove.mutate(checkin.id)} disabled={remove.isPending}>Delete</button><button type="button" onClick={() => setPendingDelete(null)}>Keep</button></div>
                  ) : <button className="delete-link" type="button" onClick={() => setPendingDelete(checkin.id)}>Delete check-in</button>}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

function HistoryView({ data }: { data: Dashboard }) {
  return (
    <main className="page-content">
      <section className="section-intro history-intro">
        <p className="overline">History</p>
        <h1>{data.totalCompleted}<span> workouts complete</span></h1>
      </section>
      {data.recentSessions.length === 0 ? (
        <div className="empty-state"><HistoryIcon /><h2>Your log starts here</h2><p>Finished workouts will collect here with their date, duration, and set count.</p></div>
      ) : (
        <section className="history-list">
          {data.recentSessions.map((session) => (
            <article className="history-row" key={session.id}>
              <time dateTime={session.completedAt ?? session.startedAt}><strong>{new Date(session.completedAt ?? session.startedAt).getDate()}</strong><span>{new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(session.completedAt ?? session.startedAt))}</span></time>
              <div><h2>{session.workoutName}</h2><p>{session.setCount} sets · {formatDuration(session.startedAt, session.completedAt)}{session.logs.some((log) => log.isPr) ? ` · ${session.logs.filter((log) => log.isPr).length} PR${session.logs.filter((log) => log.isPr).length === 1 ? "" : "s"}` : ""}</p></div>
              <CheckIcon />
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

function BottomNav({ view, setView }: { view: View; setView: (view: View) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Workout tracker sections">
      <button className={view === "train" ? "active" : ""} onClick={() => setView("train")}><PlayIcon /><span>Train</span></button>
      <button className={view === "progress" ? "active" : ""} onClick={() => setView("progress")}><TrendIcon /><span>Goals</span></button>
      <button className={view === "body" ? "active" : ""} onClick={() => setView("body")}><CameraIcon /><span>Body</span></button>
      <button className={view === "history" ? "active" : ""} onClick={() => setView("history")}><HistoryIcon /><span>History</span></button>
    </nav>
  );
}

export function App() {
  const [view, setView] = useState<View>("train");
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard({}) });
  if (dashboard.isPending) return <div className="loading"><span></span><p>Loading your split</p></div>;
  if (dashboard.error || !dashboard.data) return <div className="error-state"><h1>Couldn’t load your workouts.</h1><button className="primary-button" onClick={() => void dashboard.refetch()}>Try again</button></div>;
  if (dashboard.data.activeSession) return <ActiveWorkout data={dashboard.data} />;
  return (
    <div className="app-shell">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {view === "train" && <TrainView data={dashboard.data} />}
      {view === "progress" && <ProgressView data={dashboard.data} />}
      {view === "body" && <BodyProgressView data={dashboard.data} />}
      {view === "history" && <HistoryView data={dashboard.data} />}
      <BottomNav view={view} setView={setView} />
    </div>
  );
}

function PlayIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.8v12.4L18 12 8 5.8Z" fill="currentColor" /></svg>; }
function CheckIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function BoltIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13h6l-.7 9L19 10h-6l.5-8Z" fill="currentColor" /></svg>; }
function CameraIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h3l1.4-2h7.2l1.4 2h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>; }
function HistoryIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v5h5M5.5 9A8 8 0 1 1 4 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>; }
function EditIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 4.2-1 10-10a2.4 2.4 0 0 0-3.4-3.4l-10 10L4 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="m13.6 6.8 3.6 3.6" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>; }
function PlusIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>; }
function TrendIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18 10 12l4 3 6-9M16 6h4v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
