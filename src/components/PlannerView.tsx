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

const EXPERIENCE_BANDS: Array<{
  value: string;
  label: string;
  level: ExperienceLevel;
}> = [
  {
    value: '0-2 years (Fresher / SDE-1)',
    label: '0-2 yrs — Fresher / SDE-1',
    level: 'beginner',
  },
  {
    value: '2-5 years (Mid-Level / SDE-2)',
    label: '2-5 yrs — Mid-Level / SDE-2',
    level: 'intermediate',
  },
  {
    value: '5-8 years (Senior / SDE-3)',
    label: '5-8 yrs — Senior / SDE-3',
    level: 'advanced',
  },
  {
    value: '8+ years (Lead / Staff / Architect)',
    label: '8+ yrs — Lead / Architect',
    level: 'advanced',
  },
];

function bandForLevel(level: ExperienceLevel): string {
  if (level === 'beginner') return EXPERIENCE_BANDS[0].value;
  if (level === 'advanced') return EXPERIENCE_BANDS[2].value;
  return EXPERIENCE_BANDS[1].value;
}

const QUICK_EXAMPLES: Array<{
  topic: string;
  days: number;
  hours: number;
  level: ExperienceLevel;
  experienceYears: string;
}> = [
  {
    topic: 'Spring Boot & Microservices',
    days: 2,
    hours: 4,
    level: 'intermediate',
    experienceYears: '2-5 years (Mid-Level / SDE-2)',
  },
  {
    topic: 'Java 8+ Streams & Multithreading',
    days: 2,
    hours: 3,
    level: 'intermediate',
    experienceYears: '2-5 years (Mid-Level / SDE-2)',
  },
  {
    topic: 'React & Frontend Machine Coding',
    days: 3,
    hours: 3,
    level: 'beginner',
    experienceYears: '0-2 years (Fresher / SDE-1)',
  },
  {
    topic: 'System Design (LLD & HLD)',
    days: 3,
    hours: 3,
    level: 'advanced',
    experienceYears: '5-8 years (Senior / SDE-3)',
  },
];

export default function PlannerView({
  prefill,
  profile,
  selectedProvider,
  selectedModel,
  onPlanCreated,
}: PlannerViewProps) {
  const initialLevel: ExperienceLevel =
    prefill?.level || profile?.experience_level || 'intermediate';

  const [topic, setTopic] = useState(prefill?.topic || 'Spring Boot & Microservices');
  const [days, setDays] = useState(String(prefill?.days || 2));
  const [hoursPerDay, setHoursPerDay] = useState(
    String(profile?.preferred_hours_per_day || 4)
  );
  const [level, setLevel] = useState<ExperienceLevel>(initialLevel);
  const [experienceYears, setExperienceYears] = useState<string>(
    bandForLevel(initialLevel)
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
      setExperienceYears(bandForLevel(prefill.level));
    }
  }, [prefill]);

  const handleBandChange = (bandValue: string) => {
    setExperienceYears(bandValue);
    const match = EXPERIENCE_BANDS.find((b) => b.value === bandValue);
    if (match) {
      setLevel(match.level);
    }
  };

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
        experience_years: experienceYears,
        start_date: startDate,
        provider: selectedProvider,
        model: selectedModel,
      });
      onPlanCreated(res.plan);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate interview prep schedule.'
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
        <h1 className="text-2xl font-bold tracking-tight text-indigo-950 dark:text-indigo-100">
          India Interview Prep Planner
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Get interview-ready fast without textbook deep dives. Every day is structured around the top commonly asked questions, cross-questions, and live-coding patterns from Indian L1/L2 technical rounds for your experience band.
        </p>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-6 py-4 dark:border-indigo-900/60 dark:bg-indigo-950/45">
          <h2 className="text-base font-semibold text-indigo-900 dark:text-indigo-200">
            Interview Sprint Parameters
          </h2>
          <span className="font-mono text-xs text-indigo-800/80 dark:text-indigo-300/80">
            India Pattern · {selectedProvider}/{selectedModel}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="planner-topic">
                Target Interview Topic
              </label>
              <input
                id="planner-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Spring Boot, Java Multithreading, React Machine Coding, SQL"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="planner-experience">
                Experience Level (India Bands)
              </label>
              <select
                id="planner-experience"
                value={experienceYears}
                onChange={(e) => handleBandChange(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
              >
                {EXPERIENCE_BANDS.map((band) => (
                  <option key={band.value} value={band.value}>
                    {band.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="planner-days">
                Prep Timeframe (Days)
              </label>
              <input
                id="planner-days"
                type="number"
                min={1}
                max={30}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="planner-hours">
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
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="planner-start">
                Start Date
              </label>
              <input
                id="planner-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Sprint commitment:{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{totalHours} hours</span> across{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{days || 0} days</span>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {generating && <Loader2 className="h-4 w-4 animate-spin" />}
              {generating
                ? `Curating ${days}-Day Question Plan...`
                : 'Generate Interview Prep Plan'}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-sky-100 bg-sky-50/70 px-6 py-3.5 dark:border-sky-900/60 dark:bg-sky-950/45">
          <h3 className="text-xs font-semibold text-sky-900 dark:text-sky-200">
            High-Demand India Interview Sprints
          </h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {QUICK_EXAMPLES.map((preset) => (
            <div
              key={preset.topic}
              className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
            >
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {preset.topic}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {preset.days} days
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  {preset.hours}h/day
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span>{preset.experienceYears}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTopic(preset.topic);
                  setDays(String(preset.days));
                  setHoursPerDay(String(preset.hours));
                  setLevel(preset.level);
                  setExperienceYears(preset.experienceYears);
                }}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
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
