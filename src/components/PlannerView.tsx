import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  ExperienceLevel,
  LLMProviderId,
  StudyPlan,
  UserProfile,
} from '../types/mentor';

export interface PlannerPrefill {
  topic: string;
  days: number;
  level: ExperienceLevel;
}

interface PlannerViewProps {
  prefill: PlannerPrefill | null;
  profile: UserProfile | null;
  selectedProvider: LLMProviderId;
  selectedModel: string;
  onPlanCreated: (plan: StudyPlan) => void;
}

const QUICK_EXAMPLES: Array<{
  topic: string;
  days: number;
  hours: number;
  level: ExperienceLevel;
}> = [
  { topic: 'Spring Boot', days: 2, hours: 4, level: 'intermediate' },
  { topic: 'FastAPI & Async Python', days: 3, hours: 3, level: 'intermediate' },
  { topic: 'Docker & Kubernetes Essentials', days: 4, hours: 2.5, level: 'beginner' },
  { topic: 'System Design & Distributed Caching', days: 3, hours: 3, level: 'advanced' },
];

export default function PlannerView({
  prefill,
  profile,
  selectedProvider,
  selectedModel,
  onPlanCreated,
}: PlannerViewProps) {
  const [topic, setTopic] = useState(prefill?.topic || 'Spring Boot');
  const [days, setDays] = useState(String(prefill?.days || 2));
  const [hoursPerDay, setHoursPerDay] = useState(
    String(profile?.preferred_hours_per_day || 4)
  );
  const [level, setLevel] = useState<ExperienceLevel>(
    prefill?.level || profile?.experience_level || 'intermediate'
  );
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefill) {
      setTopic(prefill.topic);
      setDays(String(prefill.days));
      setLevel(prefill.level);
    }
  }, [prefill]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setError('');
    try {
      const res = await api.createPlan({
        topic: topic.trim(),
        days: Number(days) || 2,
        hours_per_day: Number(hoursPerDay) || 3,
        level,
        start_date: startDate,
        provider: selectedProvider,
        model: selectedModel,
      });
      onPlanCreated(res.plan);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate study schedule.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const totalHours =
    Math.round((Number(days) || 0) * (Number(hoursPerDay) || 0) * 10) / 10;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Study Schedule Generator
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Specify the subject you want to master and your exact timeframe. AI Mentor breaks it into a day-by-day curriculum with key concepts, hands-on exercises, and calendar milestones.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Schedule Parameters
          </h2>
          <span className="font-mono text-xs text-slate-500">
            {selectedProvider}/{selectedModel}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700" htmlFor="planner-topic">
              Topic to Study
            </label>
            <input
              id="planner-topic"
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Spring Boot, React Performance, PostgreSQL Indexing"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="planner-days">
                Timeframe (Days)
              </label>
              <input
                id="planner-days"
                type="number"
                min={1}
                max={30}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="planner-hours">
                Hours per Day
              </label>
              <input
                id="planner-hours"
                type="number"
                min={0.5}
                max={14}
                step={0.5}
                required
                value={hoursPerDay}
                onChange={(e) => setHoursPerDay(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="planner-level">
                Target Level
              </label>
              <select
                id="planner-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as ExperienceLevel)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700" htmlFor="planner-start">
                Start Date
              </label>
              <input
                id="planner-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <div className="text-xs text-slate-500 tabular-nums">
              Total commitment:{' '}
              <span className="font-mono font-semibold text-slate-800">{totalHours} hours</span> across{' '}
              <span className="font-mono font-semibold text-slate-800">{days || 0} days</span>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {generating && <Loader2 className="h-4 w-4 animate-spin" />}
              {generating
                ? `Building ${days}-Day Schedule...`
                : 'Generate Study Schedule'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-3.5">
          <h3 className="text-xs font-semibold text-slate-500">
            Quick Start Templates
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {QUICK_EXAMPLES.map((preset) => (
            <div
              key={preset.topic}
              className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
            >
              <div>
                <div className="text-sm font-medium text-slate-900">
                  {preset.topic}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {preset.days} days
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                  {preset.hours}h/day
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                  <span className="capitalize">{preset.level}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTopic(preset.topic);
                  setDays(String(preset.days));
                  setHoursPerDay(String(preset.hours));
                  setLevel(preset.level);
                }}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use template
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
