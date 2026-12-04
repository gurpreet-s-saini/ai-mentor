import { ArrowRight, Download } from 'lucide-react';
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
      textClass: 'text-emerald-700',
      cellClass: 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50',
    };
  }
  if (anyStarted) {
    return {
      label: 'In Progress',
      textClass: 'text-amber-700',
      cellClass: 'border-amber-300 bg-amber-50/50 hover:bg-amber-50',
    };
  }
  if (day.scheduled_date < todayIso) {
    return {
      label: 'Overdue',
      textClass: 'text-red-700',
      cellClass: 'border-red-200 bg-red-50/40 hover:bg-red-50',
    };
  }
  return {
    label: 'Scheduled',
    textClass: 'text-blue-700',
    cellClass: 'border-blue-200 bg-blue-50/40 hover:bg-blue-50',
  };
}

export default function CalendarView({
  plan,
  onOpenTaskInWorkspace,
  onGoToPlanner,
}: CalendarViewProps) {
  if (!plan) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="text-lg font-semibold text-slate-900">
          No study calendar available
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          Create a study plan to visualize scheduled learning days, monitor daily completion milestones, and export events to your calendar app.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Progress Calendar — {plan.topic}
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            <span>{plan.overall_progress}% overall completion</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{plan.total_days} scheduled days</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{plan.hours_per_day}h/day target</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenTaskInWorkspace()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Workspace
          </button>
          <a
            href={`/api/plans/${plan.id}/ics`}
            download
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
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
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {monthTitle}
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span className="text-blue-700 font-medium">Scheduled</span>
                <span className="text-amber-700 font-medium">In Progress</span>
                <span className="text-emerald-700 font-medium">Completed</span>
                <span className="text-red-700 font-medium">Overdue</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-slate-500">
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
                      className="min-h-[96px] rounded-lg border border-slate-100 bg-slate-50/50"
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
                          ? 'border-slate-400 bg-white'
                          : 'border-slate-200/70 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isToday ? 'font-bold text-slate-900' : 'text-slate-500'
                          }`}
                        >
                          {dt.getDate()}
                        </span>
                        {isToday && (
                          <span className="text-[11px] font-medium text-slate-500">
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
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {dt.getDate()}
                        </span>
                        <span className={`text-[11px] font-semibold ${status.textClass}`}>
                          Day {ds.day_number}
                        </span>
                      </div>
                      <p
                        className="mt-1 line-clamp-2 text-xs font-medium text-slate-800"
                        title={ds.focus_theme}
                      >
                        {ds.focus_theme}
                      </p>
                    </div>

                    <div className="mt-2 space-y-1">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/80">
                        <div
                          className={`h-full rounded-full ${
                            pct === 100 ? 'bg-emerald-600' : 'bg-blue-700'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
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
          </section>
        );
      })}

      {/* Daily Breakdown Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Daily Milestone Breakdown
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Day</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Focus Theme</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Completion</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plan.days.map((day) => {
                const status = getDayStatus(day, todayIso);
                const doneCount = day.tasks.filter(
                  (t) => t.status === 'completed'
                ).length;
                const pct = day.tasks.length
                  ? Math.round((doneCount / day.tasks.length) * 100)
                  : 0;

                return (
                  <tr key={day.day_number} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      Day {day.day_number}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums">
                      {day.scheduled_date}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {day.focus_theme}
                    </td>
                    <td className={`px-4 py-3.5 text-xs font-medium ${status.textClass}`}>
                      {status.label}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {doneCount}/{day.tasks.length} ({pct}%)
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenTaskInWorkspace(day.tasks[0]?.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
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
