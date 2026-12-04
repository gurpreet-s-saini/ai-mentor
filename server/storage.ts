import fs from 'fs';
import path from 'path';
import type {
  DashboardStats,
  StudyPlan,
  TrendingCacheEntry,
  UserProfile,
  WorkspaceSnapshot,
} from '../src/types/mentor.ts';

const WORKSPACE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const WORKSPACES_DIR = path.resolve(DATA_DIR, 'workspaces');

export function isValidWorkspaceId(value: unknown): value is string {
  return typeof value === 'string' && WORKSPACE_ID_REGEX.test(value);
}

function ensureSafeWorkspacePath(workspaceId: string): string {
  if (!isValidWorkspaceId(workspaceId)) {
    throw new Error('Invalid workspace ID.');
  }
  const filePath = path.resolve(WORKSPACES_DIR, `${workspaceId}.json`);
  if (!filePath.startsWith(WORKSPACES_DIR + path.sep)) {
    throw new Error('Invalid workspace storage path.');
  }
  return filePath;
}

export function computePlanMetrics(plan: StudyPlan): StudyPlan {
  const days = Array.isArray(plan.days) ? plan.days : [];
  const allTasks = days.flatMap((d) => (Array.isArray(d.tasks) ? d.tasks : []));
  if (allTasks.length === 0) {
    return { ...plan, days, overall_progress: 0, is_completed: false };
  }
  const done = allTasks.filter((t) => t.status === 'completed').length;
  const progress = Math.round((done / allTasks.length) * 1000) / 10;
  return {
    ...plan,
    days,
    overall_progress: progress,
    is_completed: done === allTasks.length,
  };
}

function defaultDb(): WorkspaceSnapshot {
  return {
    active_plan_id: null,
    profile: null,
    plans: {},
    trending_cache: {},
  };
}

export function normalizeSnapshot(
  raw: Partial<WorkspaceSnapshot> | null | undefined
): WorkspaceSnapshot {
  if (!raw || typeof raw !== 'object') {
    return defaultDb();
  }
  const plans: Record<string, StudyPlan> = {};
  if (raw.plans && typeof raw.plans === 'object' && !Array.isArray(raw.plans)) {
    for (const [id, plan] of Object.entries(raw.plans)) {
      if (plan && typeof plan === 'object' && typeof plan.id === 'string') {
        plans[id] = computePlanMetrics(plan);
      }
    }
  }

  const rawActiveId =
    typeof raw.active_plan_id === 'string' && plans[raw.active_plan_id]
      ? raw.active_plan_id
      : Object.keys(plans)[0] ?? null;

  const trendingCache: Record<string, TrendingCacheEntry> = {};
  if (
    raw.trending_cache &&
    typeof raw.trending_cache === 'object' &&
    !Array.isArray(raw.trending_cache)
  ) {
    for (const [industry, entry] of Object.entries(raw.trending_cache)) {
      if (entry && typeof entry === 'object' && Array.isArray(entry.topics)) {
        trendingCache[industry] = entry;
      }
    }
  }

  const profile =
    raw.profile && typeof raw.profile === 'object' && typeof raw.profile.name === 'string'
      ? raw.profile
      : null;

  return {
    active_plan_id: rawActiveId,
    profile,
    plans,
    trending_cache: trendingCache,
  };
}

export function loadDatabase(workspaceId: string): WorkspaceSnapshot {
  const dbPath = ensureSafeWorkspacePath(workspaceId);
  if (!fs.existsSync(dbPath)) {
    return defaultDb();
  }
  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    return normalizeSnapshot(parsed);
  } catch {
    return defaultDb();
  }
}

export function saveDatabase(workspaceId: string, db: WorkspaceSnapshot): void {
  const dbPath = ensureSafeWorkspacePath(workspaceId);
  fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
  const tempPath = path.resolve(
    WORKSPACES_DIR,
    `${workspaceId}.${process.pid}.${Date.now()}.tmp.json`
  );
  if (!tempPath.startsWith(WORKSPACES_DIR + path.sep)) {
    throw new Error('Invalid temporary workspace path.');
  }
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempPath, dbPath);
}

export function restoreWorkspaceSnapshot(
  workspaceId: string,
  snapshot: Partial<WorkspaceSnapshot>
): WorkspaceSnapshot {
  const normalized = normalizeSnapshot(snapshot);
  saveDatabase(workspaceId, normalized);
  return normalized;
}

export function deleteWorkspace(workspaceId: string): boolean {
  const dbPath = ensureSafeWorkspacePath(workspaceId);
  if (!fs.existsSync(dbPath)) {
    return false;
  }
  fs.unlinkSync(dbPath);
  return true;
}

export function savePlan(
  workspaceId: string,
  plan: StudyPlan,
  setActive = true
): StudyPlan {
  const db = loadDatabase(workspaceId);
  const normalized = computePlanMetrics(plan);
  db.plans[normalized.id] = normalized;
  if (setActive || !db.active_plan_id) {
    db.active_plan_id = normalized.id;
  }
  saveDatabase(workspaceId, db);
  return normalized;
}

export function getPlan(
  workspaceId: string,
  planId?: string | null
): StudyPlan | null {
  const db = loadDatabase(workspaceId);
  const targetId = planId || db.active_plan_id;
  if (!targetId) return null;
  const plan = db.plans[targetId];
  return plan ? computePlanMetrics(plan) : null;
}

export function listPlans(
  workspaceId: string
): { active_plan_id: string | null; plans: StudyPlan[] } {
  const db = loadDatabase(workspaceId);
  const plans = Object.values(db.plans)
    .map(computePlanMetrics)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return { active_plan_id: db.active_plan_id, plans };
}

export function setActivePlan(
  workspaceId: string,
  planId: string
): StudyPlan | null {
  const db = loadDatabase(workspaceId);
  if (!db.plans[planId]) return null;
  db.active_plan_id = planId;
  saveDatabase(workspaceId, db);
  return computePlanMetrics(db.plans[planId]);
}

export function deletePlan(workspaceId: string, planId: string): boolean {
  const db = loadDatabase(workspaceId);
  if (!db.plans[planId]) return false;
  delete db.plans[planId];
  if (db.active_plan_id === planId) {
    const remaining = Object.keys(db.plans);
    db.active_plan_id = remaining[0] ?? null;
  }
  saveDatabase(workspaceId, db);
  return true;
}

export function getProfile(workspaceId: string): UserProfile | null {
  return loadDatabase(workspaceId).profile;
}

export function saveProfile(
  workspaceId: string,
  profile: UserProfile
): UserProfile {
  const db = loadDatabase(workspaceId);
  db.profile = profile;
  saveDatabase(workspaceId, db);
  return profile;
}

export function getCachedTrending(
  workspaceId: string,
  industry: string
): TrendingCacheEntry | null {
  const db = loadDatabase(workspaceId);
  return db.trending_cache[industry] ?? null;
}

export function saveCachedTrending(
  workspaceId: string,
  industry: string,
  entry: TrendingCacheEntry
): void {
  const db = loadDatabase(workspaceId);
  db.trending_cache[industry] = entry;
  saveDatabase(workspaceId, db);
}

export function getDashboardStats(workspaceId: string): DashboardStats {
  const { plans } = listPlans(workspaceId);
  const allTasks = plans.flatMap((p) => p.days.flatMap((d) => d.tasks));
  const completedTasks = allTasks.filter((t) => t.status === 'completed');
  const inProgressTasks = allTasks.filter((t) => t.status === 'in_progress');

  const totalHours =
    Math.round(
      allTasks.reduce((acc, t) => acc + (Number(t.estimated_hours) || 0), 0) * 10
    ) / 10;
  const hoursCompleted =
    Math.round(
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
