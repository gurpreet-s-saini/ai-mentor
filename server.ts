import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  SUPPORTED_INDUSTRIES,
  type ExperienceLevel,
  type InterviewQA,
  type TaskStatus,
} from './src/types/mentor.ts';
import { getAvailableModels, resolveLLMSelection } from './server/llm.ts';
import {
  deletePlan,
  deleteWorkspace,
  getCachedTrending,
  getDashboardStats,
  getPlan,
  getProfile,
  isValidWorkspaceId,
  listPlans,
  loadDatabase,
  restoreWorkspaceSnapshot,
  saveCachedTrending,
  savePlan,
  saveProfile,
  setActivePlan,
} from './server/storage.ts';
import {
  runCompileInterviewReportAgent,
  runEvaluateAnswerAgent,
  runInterviewQuestionsAgent,
  runLessonGeneratorAgent,
  runProfileAgent,
  runStudyPlannerAgent,
  runTrendingTopicsAgent,
} from './server/agents.ts';
import { buildIcsCalendar, sanitizeFilename } from './server/ics.ts';

const VALID_LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
const VALID_STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed'];

function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function requireWorkspaceId(req: Request, res: Response): string | null {
  const headerVal = req.header('x-workspace-id');
  const queryVal =
    typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
  const candidate = (headerVal || queryVal || '').trim();
  if (!isValidWorkspaceId(candidate)) {
    res.status(400).json({ error: 'Missing or invalid workspace ID.' });
    return null;
  }
  return candidate;
}

function handleApiError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
  const status = message.includes('not configured')
    ? 400
    : message.includes('rate limit') || message.includes('quota')
      ? 429
      : message.includes('authentication failed')
        ? 403
        : 500;
  res.status(status).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/providers', (_req: Request, res: Response) => {
    res.json({
      models: getAvailableModels(),
      industries: [...SUPPORTED_INDUSTRIES],
    });
  });

  app.get('/api/workspace/snapshot', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    res.json({ workspace_id: workspaceId, snapshot: loadDatabase(workspaceId) });
  });

  app.post('/api/workspace/restore', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const body = req.body ?? {};
    const incoming = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : body;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid workspace backup payload.' });
      return;
    }
    const restored = restoreWorkspaceSnapshot(workspaceId, incoming);
    res.json({ workspace_id: workspaceId, snapshot: restored });
  });

  app.delete('/api/workspace', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    deleteWorkspace(workspaceId);
    res.json({ deleted: workspaceId });
  });

  app.get('/api/dashboard', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const { active_plan_id } = listPlans(workspaceId);
    res.json({
      stats: getDashboardStats(workspaceId),
      active_plan_id,
      profile: getProfile(workspaceId),
    });
  });

  app.get('/api/profile', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    res.json({ profile: getProfile(workspaceId) });
  });

  app.post('/api/profile', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const body = req.body ?? {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const goals = typeof body.goals === 'string' ? body.goals.trim() : '';
      if (!name || name.length > 100) {
        res.status(400).json({ error: 'Please provide a valid name (1-100 characters).' });
        return;
      }
      if (!goals || goals.length > 1000) {
        res.status(400).json({ error: 'Please describe your learning goals.' });
        return;
      }

      const industry =
        typeof body.industry === 'string' && body.industry.trim()
          ? body.industry.trim().slice(0, 80)
          : SUPPORTED_INDUSTRIES[0];
      const current_role =
        typeof body.current_role === 'string' && body.current_role.trim()
          ? body.current_role.trim().slice(0, 100)
          : 'Software Engineer';
      const experience_level: ExperienceLevel = VALID_LEVELS.includes(body.experience_level)
        ? body.experience_level
        : 'intermediate';
      const known_skills: string[] = Array.isArray(body.known_skills)
        ? body.known_skills
            .filter((s: unknown): s is string => typeof s === 'string')
            .map((s: string) => s.trim())
            .filter(Boolean)
            .slice(0, 25)
        : [];
      const preferred_hours_per_day = Math.max(
        0.5,
        Math.min(12, Number(body.preferred_hours_per_day) || 2)
      );
      const bio_notes =
        typeof body.bio_notes === 'string' ? body.bio_notes.trim().slice(0, 1000) : '';

      const selection = resolveLLMSelection(body.provider, body.model);
      const profile = await runProfileAgent(selection, {
        name,
        industry,
        current_role,
        experience_level,
        known_skills,
        goals,
        preferred_hours_per_day,
        bio_notes,
      });

      saveProfile(workspaceId, profile);
      res.json({ profile });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/trending', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const profile = getProfile(workspaceId);
      const rawIndustry =
        typeof req.query.industry === 'string' && req.query.industry.trim()
          ? req.query.industry.trim().slice(0, 80)
          : profile?.industry || SUPPORTED_INDUSTRIES[0];
      const refresh = req.query.refresh === 'true';
      const provider = typeof req.query.provider === 'string' ? req.query.provider : undefined;
      const model = typeof req.query.model === 'string' ? req.query.model : undefined;

      if (!refresh) {
        const cached = getCachedTrending(workspaceId, rawIndustry);
        if (cached && cached.topics.length > 0) {
          res.json({
            industry: rawIndustry,
            topics: cached.topics,
            cached: true,
            updated_at: cached.updated_at,
          });
          return;
        }
      }

      const selection = resolveLLMSelection(provider, model);
      const topics = await runTrendingTopicsAgent(selection, rawIndustry, profile, 6);
      const updatedAt = new Date().toISOString();
      saveCachedTrending(workspaceId, rawIndustry, {
        updated_at: updatedAt,
        provider: selection.provider,
        model: selection.model,
        topics,
      });

      res.json({
        industry: rawIndustry,
        topics,
        cached: false,
        updated_at: updatedAt,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/plans', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    res.json(listPlans(workspaceId));
  });

  app.post('/api/plans', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const body = req.body ?? {};
      const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
      if (!topic || topic.length > 140) {
        res.status(400).json({ error: 'Please enter a study topic (1-140 characters).' });
        return;
      }

      const total_days = Math.max(1, Math.min(30, Math.round(Number(body.days) || 2)));
      const hours_per_day = Math.max(0.5, Math.min(14, Number(body.hours_per_day) || 3));
      const level: ExperienceLevel = VALID_LEVELS.includes(body.level)
        ? body.level
        : 'intermediate';
      const experience_years =
        typeof body.experience_years === 'string' && body.experience_years.trim()
          ? body.experience_years.trim().slice(0, 60)
          : undefined;
      const start_date = isValidIsoDate(body.start_date) ? body.start_date : todayIso();
      const selection = resolveLLMSelection(body.provider, body.model);
      const profile = getProfile(workspaceId);

      const plan = await runStudyPlannerAgent(selection, {
        topic,
        total_days,
        hours_per_day,
        level,
        experience_years,
        start_date,
        profile,
      });

      const saved = savePlan(workspaceId, plan, true);
      res.json({ plan: saved });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/plans/:planId', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const plan = getPlan(workspaceId, String(req.params.planId));
    if (!plan) {
      res.status(404).json({ error: 'Study plan not found.' });
      return;
    }
    res.json({ plan });
  });

  app.post('/api/plans/:planId/activate', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const plan = setActivePlan(workspaceId, String(req.params.planId));
    if (!plan) {
      res.status(404).json({ error: 'Study plan not found.' });
      return;
    }
    res.json({ active_plan_id: plan.id, plan });
  });

  app.delete('/api/plans/:planId', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const ok = deletePlan(workspaceId, String(req.params.planId));
    if (!ok) {
      res.status(404).json({ error: 'Study plan not found.' });
      return;
    }
    res.json({ deleted: req.params.planId });
  });

  app.get('/api/plans/:planId/ics', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const plan = getPlan(workspaceId, String(req.params.planId));
    if (!plan) {
      res.status(404).json({ error: 'Study plan not found.' });
      return;
    }
    const icsContent = buildIcsCalendar(plan);
    const filename = sanitizeFilename(plan.topic, plan.id);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(icsContent);
  });

  app.patch('/api/plans/:planId/tasks/:taskId', (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    const plan = getPlan(workspaceId, String(req.params.planId));
    if (!plan) {
      res.status(404).json({ error: 'Study plan not found.' });
      return;
    }

    const taskId = String(req.params.taskId);
    const task = plan.days.flatMap((d) => d.tasks).find((t) => t.id === taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found in this study plan.' });
      return;
    }

    const body = req.body ?? {};
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) {
        res.status(400).json({ error: 'Invalid task status.' });
        return;
      }
      task.status = body.status;
    }
    if (typeof body.notes === 'string') {
      task.notes = body.notes.slice(0, 4000);
    }

    const updated = savePlan(workspaceId, plan, false);
    res.json({ task, plan: updated });
  });

  app.post('/api/plans/:planId/tasks/:taskId/lesson', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const plan = getPlan(workspaceId, String(req.params.planId));
      if (!plan) {
        res.status(404).json({ error: 'Study plan not found.' });
        return;
      }
      const taskId = String(req.params.taskId);
      const task = plan.days.flatMap((d) => d.tasks).find((t) => t.id === taskId);
      if (!task) {
        res.status(404).json({ error: 'Task not found in this study plan.' });
        return;
      }

      const body = req.body ?? {};
      const regenerate = Boolean(body.regenerate);
      if (task.lesson_markdown && !regenerate) {
        res.json({ lesson_markdown: task.lesson_markdown, cached: true, plan });
        return;
      }

      const selection = resolveLLMSelection(
        body.provider || plan.llm_provider,
        body.model || plan.llm_model
      );
      const lessonMarkdown = await runLessonGeneratorAgent(selection, plan, task);
      task.lesson_markdown = lessonMarkdown;
      const updated = savePlan(workspaceId, plan, false);

      res.json({
        lesson_markdown: lessonMarkdown,
        cached: false,
        plan: updated,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/plans/:planId/interview/start', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const plan = getPlan(workspaceId, String(req.params.planId));
      if (!plan) {
        res.status(404).json({ error: 'Study plan not found.' });
        return;
      }
      const body = req.body ?? {};
      const numQuestions = Math.max(1, Math.min(8, Math.round(Number(body.num_questions) || 4)));
      const selection = resolveLLMSelection(
        body.provider || plan.llm_provider,
        body.model || plan.llm_model
      );
      const questions = await runInterviewQuestionsAgent(selection, plan, numQuestions);

      res.json({
        provider: selection.provider,
        model: selection.model,
        questions,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/plans/:planId/interview/evaluate', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const plan = getPlan(workspaceId, String(req.params.planId));
      if (!plan) {
        res.status(404).json({ error: 'Study plan not found.' });
        return;
      }
      const body = req.body ?? {};
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const concept = typeof body.concept === 'string' ? body.concept.trim() : plan.topic;
      const userAnswer = typeof body.user_answer === 'string' ? body.user_answer.trim() : '';
      const difficulty =
        body.difficulty === 'foundational' || body.difficulty === 'advanced'
          ? body.difficulty
          : 'intermediate';

      if (!question || !userAnswer) {
        res.status(400).json({ error: 'Question and answer are required.' });
        return;
      }

      const selection = resolveLLMSelection(
        body.provider || plan.llm_provider,
        body.model || plan.llm_model
      );
      const qa = await runEvaluateAnswerAgent(
        selection,
        plan.topic,
        { question, concept, difficulty },
        userAnswer.slice(0, 6000)
      );

      res.json({ qa });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/plans/:planId/interview/finish', async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId(req, res);
    if (!workspaceId) return;
    try {
      const plan = getPlan(workspaceId, String(req.params.planId));
      if (!plan) {
        res.status(404).json({ error: 'Study plan not found.' });
        return;
      }
      const body = req.body ?? {};
      const transcript: InterviewQA[] = Array.isArray(body.transcript) ? body.transcript : [];
      if (transcript.length === 0) {
        res.status(400).json({ error: 'Interview transcript cannot be empty.' });
        return;
      }

      const selection = resolveLLMSelection(
        body.provider || plan.llm_provider,
        body.model || plan.llm_model
      );
      const report = await runCompileInterviewReportAgent(selection, plan, transcript);
      plan.interviews = [...(plan.interviews || []), report];
      const updated = savePlan(workspaceId, plan, false);

      res.json({ report, plan: updated });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Mentor server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
