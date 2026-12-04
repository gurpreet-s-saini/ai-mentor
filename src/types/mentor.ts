export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type LLMProviderId = 'gemini' | 'openai' | 'anthropic';

export interface LLMModelOption {
  provider: LLMProviderId;
  model: string;
  label: string;
  description: string;
  available: boolean;
}

export type QuestionFrequency = 'Very High' | 'High' | 'Medium';

export interface StudyTask {
  id: string;
  title: string;
  interview_question?: string;
  frequency?: QuestionFrequency;
  company_tier?: string;
  follow_up_questions?: string[];
  description: string;
  estimated_hours: number;
  key_concepts: string[];
  practice_exercise: string;
  status: TaskStatus;
  notes: string;
  lesson_markdown: string;
}

export interface DaySchedule {
  day_number: number;
  scheduled_date: string;
  focus_theme: string;
  tasks: StudyTask[];
}

export interface InterviewQuestionItem {
  question: string;
  concept: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
}

export interface InterviewQA {
  question: string;
  concept: string;
  user_answer: string;
  score: number;
  feedback: string;
  ideal_answer_summary: string;
}

export interface InterviewReport {
  id: string;
  conducted_at: string;
  provider: string;
  model: string;
  overall_score: number;
  readiness_level: string;
  strengths: string[];
  gaps: string[];
  recommendations: string[];
  transcript: InterviewQA[];
}

export interface StudyPlan {
  id: string;
  topic: string;
  level: ExperienceLevel;
  experience_years?: string;
  interview_region?: string;
  total_days: number;
  hours_per_day: number;
  start_date: string;
  created_at: string;
  llm_provider: string;
  llm_model: string;
  summary: string;
  days: DaySchedule[];
  interviews: InterviewReport[];
  overall_progress: number;
  is_completed: boolean;
}

export interface UserProfile {
  name: string;
  industry: string;
  current_role: string;
  experience_level: ExperienceLevel;
  known_skills: string[];
  goals: string;
  preferred_hours_per_day: number;
  bio_notes: string;
  ai_summary: string;
  learning_style: string;
  recommended_focus_areas: string[];
  skill_gaps: string[];
  llm_provider: string;
  llm_model: string;
  updated_at: string;
}

export interface TrendingTopic {
  title: string;
  industry: string;
  relevance_reason: string;
  recommended_days: number;
  difficulty: ExperienceLevel;
  key_tags: string[];
}

export interface TopicLearnedSummary {
  plan_id: string;
  topic: string;
  level: ExperienceLevel;
  progress: number;
  is_completed: boolean;
  total_days: number;
  start_date: string;
  llm: string;
  latest_interview_score: number | null;
}

export interface RecentInterviewSummary {
  id: string;
  plan_id: string;
  topic: string;
  conducted_at: string;
  overall_score: number;
  readiness_level: string;
  provider: string;
  model: string;
}

export interface DashboardStats {
  total_plans: number;
  completed_plans: number;
  active_plans: number;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  total_hours_planned: number;
  hours_completed: number;
  average_interview_score: number;
  total_interviews: number;
  topics_learned: TopicLearnedSummary[];
  recent_interviews: RecentInterviewSummary[];
}

export interface DashboardPayload {
  stats: DashboardStats;
  active_plan_id: string | null;
  profile: UserProfile | null;
}

export interface TrendingCacheEntry {
  updated_at: string;
  provider: string;
  model: string;
  topics: TrendingTopic[];
}

export interface WorkspaceSnapshot {
  active_plan_id: string | null;
  profile: UserProfile | null;
  plans: Record<string, StudyPlan>;
  trending_cache: Record<string, TrendingCacheEntry>;
}

export interface LocalWorkspaceMeta {
  id: string;
  label: string;
  role?: string;
  industry?: string;
  planCount?: number;
  createdAt: string;
  lastUsedAt: string;
}

export const SUPPORTED_INDUSTRIES = [
  'IT & Software Engineering',
  'Data Science & AI',
  'Cloud & DevOps',
  'Cybersecurity',
  'FinTech',
  'Healthcare Tech',
  'Product & Design Engineering',
] as const;
