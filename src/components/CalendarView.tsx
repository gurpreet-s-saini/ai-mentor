import { ArrowRight, Download } from 'lucide-react';
import { api } from '../lib/api';
import type { DaySchedule, StudyPlan } from '../types/mentor';

interface CalendarViewProps {
  plan: StudyPlan | null;
  onOpenTaskInWorkspace: (taskId?: string) => void;
  onGoToPlanner: () => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildMonthGrid(year: number, monthIndex: number): Array<Date | null> {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<Date | null> = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(year, monthIndex, d));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function toIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayStatus(day: DaySchedule, todayIso: string): {
  label: string;
  textClass: string;
  cellClass: string;
} {
  const allDone =
    day.tasks.length > 0 && day.tasks.every((t) => t.status === 'completed');
  const anyStarted = day.tasks.some((t) => t.status !== 'pending');

  if (allDone) {
    return {
      label: 'Completed',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      cellClass:
        'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 dark:border-emerald-800/80 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/55',
    };
  }
  if (anyStarted) {
    return {
      label: 'In Progress',
      textClass: 'text-amber-700 dark:text-amber-400',
      cellClass:
        'border-amber-300 bg-amber-50/50 hover:bg-amber-50 dark:border-amber-800/80 dark:bg-amber-950/35 dark:hover:bg-amber-950/55',
    };
  }
  if (day.scheduled_date < todayIso) {
    return {
      label: 'Overdue',
      textClass: 'text-red-700 dark:text-red-400',
      cellClass:
        'border-red-200 bg-red-50/40 hover:bg-red-50 dark:border-red-900/70 dark:bg-red-950/35 dark:hover:bg-red-950/55',
    };
  }
  return {
    label: 'Scheduled',
    textClass: 'text-blue-700 dark:text-blue-400',
    cellClass:
      'border-blue-200 bg-blue-50/40 hover:bg-blue-50 dark:border-blue-800/70 dark:bg-blue-950/35 dark:hover:bg-blue-950/55',
  };
}

export default function CalendarView({
  plan,
  onOpenTaskInWorkspace,
  onGoToPlanner,
}: CalendarViewProps) {
  if (!plan) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No study calendar available
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Create a study plan to visualize scheduled learning days, monitor daily completion milestones, and export events to your calendar app.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Create Study Plan
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const todayIso = toIsoDate(new Date());
  const dayMap: Record<string, DaySchedule> = {};
  const monthsMap = new Map<string, { year: number; month: number }>();

  for (const d of plan.days) {
    dayMap[d.scheduled_date] = d;
    const [y, m] = d.scheduled_date.split('-').map(Number);
    if (y && m) {
      const key = `${y}-${m - 1}`;
      if (!monthsMap.has(key)) {
        monthsMap.set(key, { year: y, month: m - 1 });
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100">
            Progress Calendar — {plan.topic}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            <span>{plan.overall_progress}% overall completion</span>
            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>{plan.total_days} scheduled days</span>
            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>{plan.hours_per_day}h/day target</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenTaskInWorkspace()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Workspace
          </button>
          <a
            href={api.getIcsUrl(plan.id)}
            download
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export .ICS Calendar
          </a>
        </div>
      </div>

      {/* Monthly Grids */}
      {Array.from(monthsMap.values()).map(({ year, month }) => {
        const monthTitle = new Date(year, month, 1).toLocaleString('en-US', {
          month: 'long',
          year: 'numeric',
        });
        const cells = buildMonthGrid(year, month);

        return (
          <section
            key={`${year}-${month}`}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/70 px-5 py-4 dark:border-emerald-900/60 dark:bg-emerald-950/45">
              <h2 className="text-base font-semibold text-emerald-900 dark:text-emerald-200">
                {monthTitle}
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-blue-700 dark:text-blue-400">Scheduled</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">In Progress</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">Completed</span>
                <span className="font-medium text-red-700 dark:text-red-400">Overdue</span>
              </div>
            </div>

            <div className="p-5">

            <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-2">
              {cells.map((dt, idx) => {
                if (!dt) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[96px] rounded-lg border border-slate-100 bg-slate-50/50 dark:border-slate-800/60 dark:bg-slate-950/40"
                    />
                  );
                }

                const iso = toIsoDate(dt);
                const ds = dayMap[iso];
                const isToday = iso === todayIso;

                if (!ds) {
                  return (
                    <div
                      key={iso}
                      className={`min-h-[96px] rounded-lg border p-2.5 ${
                        isToday
                          ? 'border-slate-400 bg-white dark:border-slate-600 dark:bg-slate-900'
                          : 'border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isToday
                              ? 'font-bold text-slate-900 dark:text-slate-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {dt.getDate()}
                        </span>
                        {isToday && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Today
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }

                const status = getDayStatus(ds, todayIso);
                const doneCount = ds.tasks.filter(
                  (t) => t.status === 'completed'
                ).length;
                const pct = ds.tasks.length
                  ? Math.round((doneCount / ds.tasks.length) * 100)
                  : 0;

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => onOpenTaskInWorkspace(ds.tasks[0]?.id)}
                    className={`flex min-h-[96px] flex-col justify-between rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${status.cellClass}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {dt.getDate()}
                        </span>
                        <span className={`text-[11px] font-semibold ${status.textClass}`}>
                          Day {ds.day_number}
                        </span>
                      </div>
                      <p
                        className="mt-1 line-clamp-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                        title={ds.focus_theme}
                      >
                        {ds.focus_theme}
                      </p>
                    </div>

                    <div className="mt-2 space-y-1">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            pct === 100
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-blue-700 dark:bg-blue-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        <span>{status.label}</span>
                        <span className="font-mono">
                          {doneCount}/{ds.tasks.length}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            </div>
          </section>
        );
      })}

      {/* Daily Breakdown Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-teal-100 bg-teal-50/70 px-5 py-4 dark:border-teal-900/60 dark:bg-teal-950/45">
          <h2 className="text-base font-semibold text-teal-900 dark:text-teal-200">
            Daily Milestone Breakdown
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-5 py-3">Day</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Focus Theme</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Completion</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {plan.days.map((day) => {
                const status = getDayStatus(day, todayIso);
                const doneCount = day.tasks.filter(
                  (t) => t.status === 'completed'
                ).length;
                const pct = day.tasks.length
                  ? Math.round((doneCount / day.tasks.length) * 100)
                  : 0;

                return (
                  <tr key={day.day_number} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      Day {day.day_number}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {day.scheduled_date}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {day.focus_theme}
                    </td>
                    <td className={`px-4 py-3.5 text-xs font-medium ${status.textClass}`}>
                      {status.label}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      {doneCount}/{day.tasks.length} ({pct}%)
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenTaskInWorkspace(day.tasks[0]?.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Study day
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
