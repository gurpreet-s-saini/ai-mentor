import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Code2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import MarkdownRenderer from './MarkdownRenderer';
import type {
  LLMProviderId,
  StudyPlan,
  StudyTask,
  TaskStatus,
} from '../types/mentor';

interface TopicWorkspaceViewProps {
  plan: StudyPlan | null;
  initialTaskId?: string | null;
  selectedProvider: LLMProviderId;
  selectedModel: string;
  onPlanUpdated: (plan: StudyPlan) => void;
  onGoToCalendar: () => void;
  onGoToInterview: () => void;
  onGoToPlanner: () => void;
}

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export default function TopicWorkspaceView({
  plan,
  initialTaskId,
  selectedProvider,
  selectedModel,
  onPlanUpdated,
  onGoToCalendar,
  onGoToInterview,
  onGoToPlanner,
}: TopicWorkspaceViewProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<'all' | 'remaining' | 'done'>('all');
  const [notes, setNotes] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [error, setError] = useState('');

  const allTasks: StudyTask[] = plan
    ? plan.days.flatMap((d) => d.tasks)
    : [];

  const activeTask =
    allTasks.find((t) => t.id === selectedTaskId) || allTasks[0] || null;

  useEffect(() => {
    if (!plan) {
      setSelectedTaskId(null);
      return;
    }
    if (initialTaskId && allTasks.some((t) => t.id === initialTaskId)) {
      setSelectedTaskId(initialTaskId);
      return;
    }
    if (!selectedTaskId || !allTasks.some((t) => t.id === selectedTaskId)) {
      setSelectedTaskId(allTasks[0]?.id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, initialTaskId]);

  useEffect(() => {
    setNotes(activeTask?.notes || '');
    setNoteSaved(false);
    setError('');
  }, [activeTask?.id]);

  if (!plan) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No active interview prep plan selected
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Generate an India interview-readiness schedule with top repeatedly asked questions, follow-up cross-questions, and concise model answers.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Create Interview Prep Plan
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const activeDay = plan.days.find((d) =>
    d.tasks.some((t) => t.id === activeTask?.id)
  );

  const handleStatusChange = async (newStatus: TaskStatus) => {
    if (!activeTask) return;
    setUpdatingStatus(true);
    setError('');
    try {
      const res = await api.updateTask(plan.id, activeTask.id, {
        status: newStatus,
        notes,
      });
      onPlanUpdated(res.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!activeTask) return;
    setSavingNote(true);
    setNoteSaved(false);
    setError('');
    try {
      const res = await api.updateTask(plan.id, activeTask.id, { notes });
      onPlanUpdated(res.plan);
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notes.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleGenerateLesson = async (regenerate = false) => {
    if (!activeTask) return;
    setLessonLoading(true);
    setError('');
    try {
      const res = await api.generateLesson(plan.id, activeTask.id, {
        provider: selectedProvider,
        model: selectedModel,
        regenerate,
      });
      onPlanUpdated(res.plan);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate structured lesson.'
      );
    } finally {
      setLessonLoading(false);
    }
  };

  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'completed').length;
  const taskNumberMap = new Map(allTasks.map((t, idx) => [t.id, idx + 1]));

  return (
    <div className="space-y-6">
      {/* Plan Summary & Progress Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{plan.experience_years || plan.level}</span>
              {plan.interview_region && (
                <>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="font-medium text-teal-800 dark:text-teal-300">
                    {plan.interview_region} Interview Pattern
                  </span>
                </>
              )}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span>{plan.total_days} days</span>
              <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span>{plan.hours_per_day}h/day</span>
              <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono">{plan.llm_provider}/{plan.llm_model}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-teal-950 dark:text-teal-100">
              {plan.topic}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {plan.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onGoToCalendar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5" />
              View Calendar
            </button>
            <button
              type="button"
              onClick={onGoToInterview}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                plan.is_completed
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                  : 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500'
              }`}
            >
              {plan.is_completed ? 'Take Mock Interview Round' : 'Practice Mock Round'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="h-2 flex-1 min-w-[200px] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                plan.is_completed ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-blue-700 dark:bg-blue-500'
              }`}
              style={{ width: `${plan.overall_progress}%` }}
            />
          </div>
          <div className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap shrink-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{plan.overall_progress}%</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>
              {completedTasks}/{totalTasks} questions ready
            </span>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Question List Sidebar */}
        <aside className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-teal-100 bg-teal-50/70 px-4 py-3.5 dark:border-teal-900/60 dark:bg-teal-950/45">
            <h2 className="text-sm font-semibold text-teal-900 dark:text-teal-200">Interview Questions</h2>
            <div className="flex items-center rounded-lg bg-white/80 p-0.5 text-xs dark:bg-slate-900/80">
              {(['all', 'remaining', 'done'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTaskFilter(tab)}
                  className={`rounded-md px-2 py-1 font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    taskFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {plan.days.map((day) => {
              const filteredTasks = day.tasks.filter((t) => {
                if (taskFilter === 'remaining') return t.status !== 'completed';
                if (taskFilter === 'done') return t.status === 'completed';
                return true;
              });
              if (filteredTasks.length === 0) return null;

              const dayDone = day.tasks.filter((t) => t.status === 'completed').length;
              return (
                <div key={day.day_number}>
                  <div className="bg-slate-50/90 px-4 py-2.5 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between text-xs font-semibold text-teal-900 dark:text-teal-200">
                      <span>Day {day.day_number}</span>
                      <span className="font-mono font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                        {day.scheduled_date} · {dayDone}/{day.tasks.length}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                      {day.focus_theme}
                    </div>
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredTasks.map((task) => {
                      const qNum = taskNumberMap.get(task.id) ?? 1;
                      const isSelected = activeTask?.id === task.id;
                      const statusLabel =
                        task.status === 'completed'
                          ? 'Ready'
                          : task.status === 'in_progress'
                            ? 'Practicing'
                            : 'Pending';
                      const statusColor =
                        task.status === 'completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : task.status === 'in_progress'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-400 dark:text-slate-500';
                      const freqColor =
                        task.frequency === 'Very High'
                          ? 'text-rose-700 dark:text-rose-400'
                          : task.frequency === 'High'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400';

                      return (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                            className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50/70 dark:bg-blue-950/50'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                                Q{qNum}
                              </span>
                              <span
                                className={`text-sm font-medium ${
                                  isSelected
                                    ? 'text-blue-900 dark:text-blue-200'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs tabular-nums">
                              <span className={`font-medium ${statusColor}`}>
                                {statusLabel}
                              </span>
                              {task.frequency && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                                  <span className={`font-medium ${freqColor}`}>
                                    {task.frequency} freq
                                  </span>
                                </>
                              )}
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                {task.estimated_hours}h
                              </span>
                              {task.lesson_markdown && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                                  <span className="text-slate-500 dark:text-slate-400">Answer ready</span>
                                </>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Active Interview Question & Model Answer Viewer */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          {!activeTask ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Select an interview question from the list to view answer strategy and model code.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {/* Question Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 bg-blue-50/55 p-6 dark:bg-blue-950/40">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-y-1 text-xs text-blue-800/80 dark:text-blue-300/80 tabular-nums">
                    <span className="font-mono font-semibold text-blue-900 dark:text-blue-200">
                      Q{taskNumberMap.get(activeTask.id) ?? 1}
                    </span>
                    {activeDay && (
                      <>
                        <span className="mx-1.5 text-blue-300 dark:text-blue-700" aria-hidden="true">·</span>
                        <span>Day {activeDay.day_number}</span>
                        <span className="mx-1.5 text-blue-300 dark:text-blue-700" aria-hidden="true">·</span>
                        <span className="font-mono">{activeDay.scheduled_date}</span>
                      </>
                    )}
                    {activeTask.frequency && (
                      <>
                        <span className="mx-1.5 text-blue-300 dark:text-blue-700" aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            activeTask.frequency === 'Very High'
                              ? 'text-rose-700 dark:text-rose-400'
                              : activeTask.frequency === 'High'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-blue-900 dark:text-blue-200'
                          }`}
                        >
                          {activeTask.frequency} frequency
                        </span>
                      </>
                    )}
                    {activeTask.company_tier && (
                      <>
                        <span className="mx-1.5 text-blue-300 dark:text-blue-700" aria-hidden="true">·</span>
                        <span>{activeTask.company_tier}</span>
                      </>
                    )}
                    <span className="mx-1.5 text-blue-300 dark:text-blue-700" aria-hidden="true">·</span>
                    <span className="font-mono">{activeTask.estimated_hours}h prep</span>
                  </div>
                  <h2 className="text-xl font-bold leading-snug tracking-tight text-blue-950 dark:text-blue-100">
                    {activeTask.interview_question || activeTask.title}
                  </h2>
                </div>

                {/* Interactive Status Segmented Control */}
                <div
                  role="group"
                  aria-label="Question readiness status"
                  className="inline-flex items-center rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800"
                >
                  {STATUS_OPTIONS.map((opt) => {
                    const isActive = activeTask.status === opt.value;
                    const activeClasses =
                      opt.value === 'completed'
                        ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                        : opt.value === 'in_progress'
                          ? 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100';
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange(opt.value)}
                        className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? activeClasses
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Answer Strategy, Cross-Questions & Live Coding Prompt */}
              <div className="space-y-4 p-6">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    What Interviewers Look For &amp; Answer Strategy
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeTask.description}
                  </p>
                </div>

                {activeTask.key_concepts.length > 0 && (
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Keywords interviewers listen for:{' '}
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {activeTask.key_concepts.join(' · ')}
                    </span>
                  </div>
                )}

                {activeTask.follow_up_questions &&
                  activeTask.follow_up_questions.length > 0 && (
                    <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/60 dark:bg-amber-950/35">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                        Common Follow-Up Cross-Questions
                      </div>
                      <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {activeTask.follow_up_questions.map((fq, idx) => (
                          <li key={idx}>{fq}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                {activeTask.practice_exercise && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Live Coding / Whiteboard Prompt
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {activeTask.practice_exercise}
                    </p>
                  </div>
                )}
              </div>

              {/* Interview-Ready Model Answer & Syntax-Highlighted Code */}
              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-indigo-900 dark:text-indigo-200">
                      Interview-Ready Model Answer &amp; Code
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Generates a 30-second spoken pitch, key talking points, short code snippet, and cross-question answers using{' '}
                      <span className="font-mono">{selectedProvider}/{selectedModel}</span>.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={lessonLoading}
                    onClick={() =>
                      handleGenerateLesson(Boolean(activeTask.lesson_markdown))
                    }
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTask.lesson_markdown
                        ? 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                    }`}
                  >
                    {lessonLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating Answer...
                      </>
                    ) : activeTask.lesson_markdown ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate Answer
                      </>
                    ) : (
                      <>
                        <Code2 className="h-3.5 w-3.5" />
                        Generate Model Answer &amp; Code
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-5">
                  {lessonLoading ? (
                    <div className="space-y-3 py-4">
                      <div className="h-5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                      <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                      <div className="mt-4 h-40 w-full animate-pulse rounded-lg bg-slate-900/10 dark:bg-slate-800/80" />
                    </div>
                  ) : activeTask.lesson_markdown ? (
                    <MarkdownRenderer content={activeTask.lesson_markdown} />
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-800/40">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        No model answer generated for this question yet
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Generate a crisp 30-second spoken answer, short interview-ready code snippet, and direct follow-up cross-question answers.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Study Notes */}
              <div className="p-6">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="task-notes"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Personal Study Notes
                  </label>
                  {noteSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                </div>
                <textarea
                  id="task-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Capture key takeaways, commands, or questions to revisit before your interview..."
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
                />
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={handleSaveNotes}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {savingNote ? 'Saving...' : 'Save Notes'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
