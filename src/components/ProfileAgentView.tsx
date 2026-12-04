import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  ExperienceLevel,
  LLMProviderId,
  UserProfile,
} from '../types/mentor';

interface ProfileAgentViewProps {
  profile: UserProfile | null;
  industries: string[];
  selectedProvider: LLMProviderId;
  selectedModel: string;
  onProfileSaved: (profile: UserProfile) => void;
  onStartTopic: (topic: string, days: number, level: ExperienceLevel) => void;
}

export default function ProfileAgentView({
  profile,
  industries,
  selectedProvider,
  selectedModel,
  onProfileSaved,
  onStartTopic,
}: ProfileAgentViewProps) {
  const [name, setName] = useState(profile?.name || '');
  const [industry, setIndustry] = useState(
    profile?.industry || industries[0] || 'IT & Software Engineering'
  );
  const [currentRole, setCurrentRole] = useState(
    profile?.current_role || 'Software Engineer'
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    profile?.experience_level || 'intermediate'
  );
  const [knownSkills, setKnownSkills] = useState(
    (profile?.known_skills || []).join(', ')
  );
  const [goals, setGoals] = useState(profile?.goals || '');
  const [hoursPerDay, setHoursPerDay] = useState(
    String(profile?.preferred_hours_per_day ?? 2)
  );
  const [bioNotes, setBioNotes] = useState(profile?.bio_notes || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSavedNotice(false);
    try {
      const res = await api.saveProfile({
        name: name.trim(),
        industry,
        current_role: currentRole.trim(),
        experience_level: experienceLevel,
        known_skills: knownSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        goals: goals.trim(),
        preferred_hours_per_day: Number(hoursPerDay) || 2,
        bio_notes: bioNotes.trim(),
        provider: selectedProvider,
        model: selectedModel,
      });
      onProfileSaved(res.profile);
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-violet-950 dark:text-violet-100">
          Profile Creation Agent
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Define your role, industry, current skills, and career objectives. The agent evaluates skill gaps and customizes trending topics and study schedules.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="border-b border-violet-100 bg-violet-50/70 px-6 py-4 dark:border-violet-900/60 dark:bg-violet-950/45">
            <h2 className="text-base font-semibold text-violet-900 dark:text-violet-200">
              Learner Background
            </h2>
            <p className="text-xs text-violet-800/75 dark:text-violet-300/80">
              Active model: <span className="font-mono">{selectedProvider}/{selectedModel}</span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 p-6">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
                {error}
              </div>
            )}
            {savedNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                Profile updated and analyzed. Trending topics and new study schedules will now adapt to your profile.
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-name">
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-industry">
                  Industry
                </label>
                <select
                  id="profile-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
                >
                  {industries.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-role">
                  Current Role
                </label>
                <input
                  id="profile-role"
                  type="text"
                  required
                  value={currentRole}
                  onChange={(e) => setCurrentRole(e.target.value)}
                  placeholder="Backend Engineer"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-level">
                  Experience Level
                </label>
                <select
                  id="profile-level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-hours">
                  Daily Pace (Hours)
                </label>
                <input
                  id="profile-hours"
                  type="number"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={hoursPerDay}
                  onChange={(e) => setHoursPerDay(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-skills">
                Known Skills (comma-separated)
              </label>
              <input
                id="profile-skills"
                type="text"
                value={knownSkills}
                onChange={(e) => setKnownSkills(e.target.value)}
                placeholder="Java, PostgreSQL, REST APIs, Docker, Git"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-goals">
                Learning &amp; Career Goals
              </label>
              <textarea
                id="profile-goals"
                rows={3}
                required
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="Build production Spring Boot microservices, strengthen system design fundamentals, and prepare for senior backend engineering interviews."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="profile-bio">
                Additional Notes (Optional)
              </label>
              <textarea
                id="profile-bio"
                rows={2}
                value={bioNotes}
                onChange={(e) => setBioNotes(e.target.value)}
                placeholder="Prefer code-first explanations, architecture diagrams, and real debugging scenarios."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
              />
            </div>

            <div className="flex items-center justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Analyzing Profile...' : 'Build Learner Profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="border-b border-indigo-100 bg-indigo-50/70 px-6 py-4 dark:border-indigo-900/60 dark:bg-indigo-950/45">
            <h2 className="text-base font-semibold text-indigo-900 dark:text-indigo-200">
              Mentor Assessment
            </h2>
            <p className="text-xs text-indigo-800/75 dark:text-indigo-300/80">
              Personalized learning strategy and recommended study topics.
            </p>
          </div>

          {!profile ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No learner profile yet</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Complete the form on the left to generate your assessment, identify key skill gaps, and unlock curated topic recommendations.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              <div className="p-6">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span>{profile.industry}</span>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span>{profile.learning_style}</span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {profile.ai_summary}
                </p>
                <div className="mt-3 font-mono text-xs text-slate-400 dark:text-slate-500">
                  Evaluated by {profile.llm_provider}/{profile.llm_model}
                </div>
              </div>

              <div className="p-6">
                <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Identified Skill Gaps
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {profile.skill_gaps.map((gap, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-0.5 font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                        0{i + 1}
                      </span>
                      <span>{gap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-6">
                <h3 className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                  Recommended Focus Topics
                </h3>
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {profile.recommended_focus_areas.map((area, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{area}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onStartTopic(area, 3, profile.experience_level)
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 transition-colors hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Plan topic
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
