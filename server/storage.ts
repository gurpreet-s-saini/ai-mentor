import fs from 'fs';
import path from 'path';
import type {
  DashboardStats,
  StudyPlan,
  TrendingTopic,
  UserProfile,
} from '../src/types/mentor.ts';

interface TrendingCacheEntry {
  updated_at: string;
  provider: string;
  model: string;
  topics: TrendingTopic[];
}

interface MentorDatabase {
  active_plan_id: string | null;
  profile: UserProfile | null;
  plans: Record<string, StudyPlan>;
  trending_cache: Record<string, TrendingCacheEntry>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'ai_mentor_data.json');

function ensureSafeDbPath(): string {
  if (!DB_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path.');
  }
  return DB_PATH;
}

export function computePlanMetrics(plan: StudyPlan): StudyPlan {
  const allTasks = plan.days.flatMap((d) => d.tasks);
  if (allTasks.length === 0) {
    return { ...plan, overall_progress: 0, is_completed: false };
  }
  const done = allTasks.filter((t) => t.status === 'completed').length;
  const progress = Math.round((done / allTasks.length) * 1000) / 10;
  return {
    ...plan,
    overall_progress: progress,
    is_completed: done === allTasks.length,
  };
}

function defaultDb(): MentorDatabase {
  return {
    active_plan_id: null,
    profile: null,
    plans: {},
    trending_cache: {},
  };
}

export function loadDatabase(): MentorDatabase {
  const dbPath = ensureSafeDbPath();
  if (!fs.existsSync(dbPath)) {
    return defaultDb();
  }
  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MentorDatabase>;
    const plans: Record<string, StudyPlan> = {};
    for (const [id, plan] of Object.entries(parsed.plans || {})) {
      plans[id] = computePlanMetrics(plan);
    }
    return {
      active_plan_id: parsed.active_plan_id ?? null,
      profile: parsed.profile ?? null,
      plans,
      trending_cache: parsed.trending_cache ?? {},
    };
  } catch {
    return defaultDb();
  }
}

export function saveDatabase(db: MentorDatabase): void {
  const dbPath = ensureSafeDbPath();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = path.resolve(DATA_DIR, 'ai_mentor_data.tmp.json');
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempPath, dbPath);
}

export function savePlan(plan: StudyPlan, setActive = true): StudyPlan {
  const db = loadDatabase();
  const normalized = computePlanMetrics(plan);
  db.plans[normalized.id] = normalized;
  if (setActive || !db.active_plan_id) {
    db.active_plan_id = normalized.id;
  }
  saveDatabase(db);
  return normalized;
}

export function getPlan(planId?: string | null): StudyPlan | null {
  const db = loadDatabase();
  const targetId = planId || db.active_plan_id;
  if (!targetId) return null;
  const plan = db.plans[targetId];
  return plan ? computePlanMetrics(plan) : null;
}

export function listPlans(): { active_plan_id: string | null; plans: StudyPlan[] } {
  const db = loadDatabase();
  const plans = Object.values(db.plans)
    .map(computePlanMetrics)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return { active_plan_id: db.active_plan_id, plans };
}

export function setActivePlan(planId: string): StudyPlan | null {
  const db = loadDatabase();
  if (!db.plans[planId]) return null;
  db.active_plan_id = planId;
  saveDatabase(db);
  return computePlanMetrics(db.plans[planId]);
}

export function deletePlan(planId: string): boolean {
  const db = loadDatabase();
  if (!db.plans[planId]) return false;
  delete db.plans[planId];
  if (db.active_plan_id === planId) {
    const remaining = Object.keys(db.plans);
    db.active_plan_id = remaining[0] ?? null;
  }
  saveDatabase(db);
  return true;
}

export function getProfile(): UserProfile | null {
  return loadDatabase().profile;
}

export function saveProfile(profile: UserProfile): UserProfile {
  const db = loadDatabase();
  db.profile = profile;
  saveDatabase(db);
  return profile;
}

export function getCachedTrending(industry: string): TrendingCacheEntry | null {
  const db = loadDatabase();
  return db.trending_cache[industry] ?? null;
}

export function saveCachedTrending(
  industry: string,
  entry: TrendingCacheEntry
): void {
  const db = loadDatabase();
  db.trending_cache[industry] = entry;
  saveDatabase(db);
}

export function getDashboardStats(): DashboardStats {
  const { plans } = listPlans();
  const allTasks = plans.flatMap((p) => p.days.flatMap((d) => d.tasks));
  const completedTasks = allTasks.filter((t) => t.status === 'completed');
  const inProgressTasks = allTasks.filter((t) => t.status === 'in_progress');

  const totalHours = Math.round(
    allTasks.reduce((acc, t) => acc + (Number(t.estimated_hours) || 0), 0) * 10
  ) / 10;
  const hoursCompleted = Math.round(
    completedTasks.reduce((acc, t) => acc + (Number(t.estimated_hours) || 0), 0) * 10
  ) / 10;

  const completedPlans = plans.filter((p) => p.is_completed).length;

  const allInterviews = plans.flatMap((p) =>
    (p.interviews || []).map((iv) => ({ plan: p, iv }))
  );

  const avgScore =
    allInterviews.length > 0
      ? Math.round(
          (allInterviews.reduce((acc, item) => acc + item.iv.overall_score, 0) /
            allInterviews.length) *
            10
        ) / 10
      : 0;

  const topicsLearned = plans.map((p) => ({
    plan_id: p.id,
    topic: p.topic,
    level: p.level,
    progress: p.overall_progress,
    is_completed: p.is_completed,
    total_days: p.total_days,
    start_date: p.start_date,
    llm: `${p.llm_provider}/${p.llm_model}`,
    latest_interview_score:
      p.interviews && p.interviews.length > 0
        ? p.interviews[p.interviews.length - 1].overall_score
        : null,
  }));

  const recentInterviews = allInterviews
    .map(({ plan, iv }) => ({
      id: iv.id,
      plan_id: plan.id,
      topic: plan.topic,
      conducted_at: iv.conducted_at,
      overall_score: iv.overall_score,
      readiness_level: iv.readiness_level,
      provider: iv.provider,
      model: iv.model,
    }))
    .sort(
      (a, b) =>
        new Date(b.conducted_at).getTime() - new Date(a.conducted_at).getTime()
    )
    .slice(0, 10);

  return {
    total_plans: plans.length,
    completed_plans: completedPlans,
    active_plans: plans.length - completedPlans,
    total_tasks: allTasks.length,
    completed_tasks: completedTasks.length,
    in_progress_tasks: inProgressTasks.length,
    total_hours_planned: totalHours,
    hours_completed: hoursCompleted,
    average_interview_score: avgScore,
    total_interviews: allInterviews.length,
    topics_learned: topicsLearned,
    recent_interviews: recentInterviews,
  };
}
