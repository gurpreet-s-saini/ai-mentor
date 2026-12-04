import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  DashboardPayload,
  ExperienceLevel,
  LLMProviderId,
  TrendingTopic,
} from '../types/mentor';

interface DashboardViewProps {
  dashboard: DashboardPayload | null;
  industries: string[];
  selectedProvider: LLMProviderId;
  selectedModel: string;
  onOpenPlan: (planId: string) => void;
  onDeletePlan: (planId: string) => Promise<void>;
  onLaunchTopicPlan: (topic: string, days: number, level: ExperienceLevel) => void;
  onGoToProfile: () => void;
  onGoToPlanner: () => void;
}

export default function DashboardView({
  dashboard,
  industries,
  selectedProvider,
  selectedModel,
  onOpenPlan,
  onDeletePlan,
  onLaunchTopicPlan,
  onGoToProfile,
  onGoToPlanner,
}: DashboardViewProps) {
  const stats = dashboard?.stats;
  const profile = dashboard?.profile;

  const [industry, setIndustry] = useState<string>(
    profile?.industry || industries[0] || 'IT & Software Engineering'
  );
  const [trending, setTrending] = useState<TrendingTopic[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(false);
  const [trendingError, setTrendingError] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.industry) {
      setIndustry(profile.industry);
    }
  }, [profile?.industry]);

  const loadTrending = async (targetIndustry: string, refresh = false) => {
    setLoadingTrending(true);
    setTrendingError('');
    try {
      const res = await api.getTrending({
        industry: targetIndustry,
        provider: selectedProvider,
        model: selectedModel,
        refresh,
      });
      setTrending(res.topics || []);
    } catch (err) {
      setTrendingError(
        err instanceof Error ? err.message : 'Unable to load trending topics.'
      );
    } finally {
      setLoadingTrending(false);
    }
  };

  useEffect(() => {
    loadTrending(industry, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [industry]);

  const filteredTopics = useMemo(() => {
    const list = stats?.topics_learned || [];
    return list.filter((item) => {
      if (historyFilter === 'active' && item.is_completed) return false;
      if (historyFilter === 'completed' && !item.is_completed) return false;
      if (
        historyQuery.trim() &&
        !item.topic.toLowerCase().includes(historyQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [stats?.topics_learned, historyFilter, historyQuery]);

  const handleConfirmDelete = async (planId: string) => {
    setDeletingId(planId);
    try {
      await onDeletePlan(planId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const taskPct = stats?.total_tasks
    ? Math.round((stats.completed_tasks / stats.total_tasks) * 100)
    : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {profile ? `Welcome back, ${profile.name}` : 'Learning Overview'}
          </h1>
          <p className="text-sm text-slate-600">
            {profile ? (
              <>
                {profile.current_role}
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                {profile.industry}
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="capitalize">{profile.experience_level}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">{profile.preferred_hours_per_day}h/day pace</span>
              </>
            ) : (
              'Build your learner profile to tailor industry trends, study roadmaps, and mock interviews.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToProfile}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {profile ? 'Edit Profile' : 'Setup Learner Profile'}
          </button>
          <button
            type="button"
            onClick={onGoToPlanner}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Study Plan
          </button>
        </div>
      </div>

      <section
        aria-label="Learning statistics"
        className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Topics Completed</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            <span>{stats?.completed_plans ?? 0}</span>
            <span className="text-sm font-normal text-slate-400">
              / {stats?.total_plans ?? 0}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats?.active_plans ?? 0} active study plans
          </div>
        </div>

        <div className="border-t border-slate-200 p-5 sm:border-l sm:border-t-0 lg:border-l-0">
          <div className="text-xs font-medium text-slate-500">Tasks Completed</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            <span>{stats?.completed_tasks ?? 0}</span>
            <span className="text-sm font-normal text-slate-400">
              / {stats?.total_tasks ?? 0}
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-200"
                style={{ width: `${taskPct}%` }}
              />
            </div>
            <span className="font-mono text-xs text-slate-600 tabular-nums">{taskPct}%</span>
          </div>
        </div>

        <div className="border-t border-slate-200 p-5 lg:border-t-0">
          <div className="text-xs font-medium text-slate-500">Study Hours Logged</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            <span>{stats?.hours_completed ?? 0}h</span>
            <span className="text-sm font-normal text-slate-400">
              / {stats?.total_hours_planned ?? 0}h
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats?.in_progress_tasks ?? 0} modules currently in progress
          </div>
        </div>

        <div className="border-t border-slate-200 p-5 sm:border-l lg:border-l-0 lg:border-t-0">
          <div className="text-xs font-medium text-slate-500">Avg Interview Score</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            <span>{stats?.average_interview_score ?? 0}</span>
            <span className="text-sm font-normal text-slate-400">/ 10</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats?.total_interviews ?? 0} completed assessments
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Topics Learned &amp; Study History
              </h2>
              <p className="text-xs text-slate-500">
                Resume a study plan, track completion, or review past sessions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Filter topics..."
                  aria-label="Filter study plans"
                  className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs">
                {(['all', 'active', 'completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setHistoryFilter(tab)}
                    className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      historyFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!stats?.topics_learned?.length ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No study plans created yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Generate a tailored schedule for any subject like Spring Boot, Kubernetes, or System Design, or choose a trending topic below.
              </p>
              <button
                type="button"
                onClick={onGoToPlanner}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create First Study Plan
              </button>
            </div>
          ) : filteredTopics.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No study plans match the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Topic</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3 text-right">Interview</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTopics.map((item) => {
                    const isActivePlan = dashboard?.active_plan_id === item.plan_id;
                    return (
                      <tr
                        key={item.plan_id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenPlan(item.plan_id)}
                              className="text-left font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                            >
                              {item.topic}
                            </button>
                            {isActivePlan && (
                              <span className="text-xs font-medium text-blue-700">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            <span className="capitalize">{item.level}</span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            <span>{item.total_days}d</span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            <span>Starts {item.start_date}</span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            <span className="font-mono">{item.llm}</span>
                          </div>
                        </td>
                        <td className="min-w-[140px] px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  item.is_completed ? 'bg-emerald-600' : 'bg-blue-700'
                                }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                item.is_completed
                                  ? 'font-medium text-emerald-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {item.progress}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                          {item.latest_interview_score !== null ? (
                            <span
                              className={
                                item.latest_interview_score >= 7
                                  ? 'font-semibold text-emerald-700'
                                  : 'font-semibold text-amber-700'
                              }
                            >
                              {item.latest_interview_score}/10
                            </span>
                          ) : (
                            <span className="text-slate-400">Not tested</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {confirmDeleteId === item.plan_id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={deletingId === item.plan_id}
                                  onClick={() => handleConfirmDelete(item.plan_id)}
                                  className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {deletingId === item.plan_id ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenPlan(item.plan_id)}
                                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Open
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${item.topic} plan`}
                                  onClick={() => setConfirmDeleteId(item.plan_id)}
                                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Interview Scores
            </h2>
            <p className="text-xs text-slate-500">
              Post-completion verification history.
            </p>
          </div>
          {!stats?.recent_interviews?.length ? (
            <div className="px-5 py-10 text-sm text-slate-500">
              Complete a study plan and take a mock interview with the Interviewer Agent to record readiness evaluations here.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.recent_interviews.map((iv) => (
                <li
                  key={iv.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenPlan(iv.plan_id)}
                      className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                    >
                      {iv.topic}
                    </button>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      <span>{iv.readiness_level}</span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(iv.conducted_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                      iv.overall_score >= 7 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {iv.overall_score}/10
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Trending Topics for {industry}
            </h2>
            <p className="text-xs text-slate-500">
              Curated high-demand technical skills tailored to your industry selection.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Select industry for trending topics"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadTrending(industry, true)}
              disabled={loadingTrending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingTrending ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>

        <div className="p-5">
          {trendingError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {trendingError}
            </div>
          )}

          {loadingTrending ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-2.5 py-2">
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="h-5 w-4/5 animate-pulse rounded bg-slate-200" />
                  <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
              {trending.map((topic, idx) => (
                <article
                  key={`${topic.title}-${idx}`}
                  className="flex flex-col justify-between border-b border-slate-100 pb-5 last:border-b-0 md:border-b-0 md:pb-0"
                >
                  <div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      <span className="capitalize">{topic.difficulty}</span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                      <span>{topic.recommended_days} days</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                      {topic.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {topic.relevance_reason}
                    </p>
                    {topic.key_tags.length > 0 && (
                      <div className="mt-2.5 font-mono text-xs text-slate-500">
                        {topic.key_tags.join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchTopicPlan(
                          topic.title,
                          topic.recommended_days,
                          topic.difficulty
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 transition-colors hover:text-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Build {topic.recommended_days}-day plan
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
