import type {
  DashboardPayload,
  ExperienceLevel,
  InterviewQA,
  InterviewQuestionItem,
  InterviewReport,
  LLMModelOption,
  LLMProviderId,
  StudyPlan,
  StudyTask,
  TaskStatus,
  TrendingTopic,
  UserProfile,
} from '../types/mentor';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  getProviders: () =>
    request<{ models: LLMModelOption[]; industries: string[] }>('/providers'),

  getDashboard: () => request<DashboardPayload>('/dashboard'),

  getProfile: () => request<{ profile: UserProfile | null }>('/profile'),

  saveProfile: (payload: {
    name: string;
    industry: string;
    current_role: string;
    experience_level: ExperienceLevel;
    known_skills: string[];
    goals: string;
    preferred_hours_per_day: number;
    bio_notes: string;
    provider: LLMProviderId;
    model: string;
  }) =>
    request<{ profile: UserProfile }>('/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTrending: (params: {
    industry: string;
    provider: LLMProviderId;
    model: string;
    refresh?: boolean;
  }) => {
    const query = new URLSearchParams({
      industry: params.industry,
      provider: params.provider,
      model: params.model,
    });
    if (params.refresh) {
      query.set('refresh', 'true');
    }
    return request<{
      industry: string;
      topics: TrendingTopic[];
      cached: boolean;
      updated_at: string;
    }>(`/trending?${query.toString()}`);
  },

  listPlans: () =>
    request<{ active_plan_id: string | null; plans: StudyPlan[] }>('/plans'),

  createPlan: (payload: {
    topic: string;
    days: number;
    hours_per_day: number;
    level: ExperienceLevel;
    start_date: string;
    provider: LLMProviderId;
    model: string;
  }) =>
    request<{ plan: StudyPlan }>('/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPlan: (planId: string) => request<{ plan: StudyPlan }>(`/plans/${planId}`),

  activatePlan: (planId: string) =>
    request<{ active_plan_id: string; plan: StudyPlan }>(
      `/plans/${planId}/activate`,
      { method: 'POST' }
    ),

  deletePlan: (planId: string) =>
    request<{ deleted: string }>(`/plans/${planId}`, { method: 'DELETE' }),

  updateTask: (
    planId: string,
    taskId: string,
    payload: { status?: TaskStatus; notes?: string }
  ) =>
    request<{ task: StudyTask; plan: StudyPlan }>(
      `/plans/${planId}/tasks/${taskId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  generateLesson: (
    planId: string,
    taskId: string,
    payload: { provider: LLMProviderId; model: string; regenerate?: boolean }
  ) =>
    request<{ lesson_markdown: string; cached: boolean; plan: StudyPlan }>(
      `/plans/${planId}/tasks/${taskId}/lesson`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  startInterview: (
    planId: string,
    payload: { num_questions: number; provider: LLMProviderId; model: string }
  ) =>
    request<{
      provider: string;
      model: string;
      questions: InterviewQuestionItem[];
    }>(`/plans/${planId}/interview/start`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  evaluateAnswer: (
    planId: string,
    payload: {
      question: string;
      concept: string;
      difficulty: 'foundational' | 'intermediate' | 'advanced';
      user_answer: string;
      provider: LLMProviderId;
      model: string;
    }
  ) =>
    request<{ qa: InterviewQA }>(`/plans/${planId}/interview/evaluate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  finishInterview: (
    planId: string,
    payload: {
      transcript: InterviewQA[];
      provider: LLMProviderId;
      model: string;
    }
  ) =>
    request<{ report: InterviewReport; plan: StudyPlan }>(
      `/plans/${planId}/interview/finish`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
