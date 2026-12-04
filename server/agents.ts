import crypto from 'crypto';
import { Type } from '@google/genai';
import type {
  DaySchedule,
  ExperienceLevel,
  InterviewQA,
  InterviewQuestionItem,
  InterviewReport,
  StudyPlan,
  StudyTask,
  TrendingTopic,
  UserProfile,
} from '../src/types/mentor.ts';
import {
  generateStructuredJSON,
  generateText,
  type LLMSelection,
} from './llm.ts';

function shortId(): string {
  return crypto.randomBytes(4).toString('hex');
}

function addDaysIso(startDateIso: string, offsetDays: number): string {
  const [y, m, d] = startDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function runProfileAgent(
  selection: LLMSelection,
  input: {
    name: string;
    industry: string;
    current_role: string;
    experience_level: ExperienceLevel;
    known_skills: string[];
    goals: string;
    preferred_hours_per_day: number;
    bio_notes: string;
  }
): Promise<UserProfile> {
  const result = await generateStructuredJSON<{
    ai_summary: string;
    learning_style: string;
    recommended_focus_areas: string[];
    skill_gaps: string[];
  }>({
    selection,
    systemInstruction:
      'You are an executive technical mentor and career coach. Analyze the learner profile and return sharp, realistic, actionable guidance tailored to their industry and goals.',
    userPrompt: `Create an actionable learner assessment for:
Name: ${input.name}
Industry: ${input.industry}
Current Role: ${input.current_role}
Experience Level: ${input.experience_level}
Known Skills: ${input.known_skills.length ? input.known_skills.join(', ') : 'None specified'}
Preferred Study Pace: ${input.preferred_hours_per_day} hours/day
Learning Goals: ${input.goals}
Additional Background: ${input.bio_notes || 'None'}

Return:
- ai_summary: 2-3 clear sentences assessing strengths and strategic trajectory.
- learning_style: Concise recommended study methodology (under 8 words).
- recommended_focus_areas: 4 specific, learnable technical topics (e.g., "Spring Boot 3 Microservices", "Kubernetes Production Security").
- skill_gaps: 3 concrete skill gaps to close to achieve their goals.`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        ai_summary: { type: Type.STRING },
        learning_style: { type: Type.STRING },
        recommended_focus_areas: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        skill_gaps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'ai_summary',
        'learning_style',
        'recommended_focus_areas',
        'skill_gaps',
      ],
    },
  });

  return {
    name: input.name,
    industry: input.industry,
    current_role: input.current_role,
    experience_level: input.experience_level,
    known_skills: input.known_skills,
    goals: input.goals,
    preferred_hours_per_day: input.preferred_hours_per_day,
    bio_notes: input.bio_notes,
    ai_summary: result.ai_summary,
    learning_style: result.learning_style,
    recommended_focus_areas: (result.recommended_focus_areas || []).slice(0, 6),
    skill_gaps: (result.skill_gaps || []).slice(0, 5),
    llm_provider: selection.provider,
    llm_model: selection.model,
    updated_at: new Date().toISOString(),
  };
}

export async function runTrendingTopicsAgent(
  selection: LLMSelection,
  industry: string,
  profile: UserProfile | null,
  count = 6
): Promise<TrendingTopic[]> {
  const context = profile
    ? `Learner Role: ${profile.current_role}, Level: ${profile.experience_level}, Known Skills: ${profile.known_skills.join(', ')}, Goals: ${profile.goals}`
    : 'Practitioner seeking high-leverage modern industry skills';

  const result = await generateStructuredJSON<{
    topics: Array<{
      title: string;
      relevance_reason: string;
      recommended_days: number;
      difficulty: ExperienceLevel;
      key_tags: string[];
    }>;
  }>({
    selection,
    systemInstruction:
      'You are an industry technology analyst. Identify the highest-impact, currently in-demand technical topics and practical engineering skills for the requested industry.',
    userPrompt: `List ${count} currently trending, practical study topics for the "${industry}" industry.
Learner Context: ${context}

Each topic must include:
- title: Clear, specific technical topic name (3-7 words)
- relevance_reason: 1 concise sentence explaining why it matters right now
- recommended_days: Realistic intensive study duration (integer between 2 and 7)
- difficulty: "beginner", "intermediate", or "advanced"
- key_tags: 3 short technical keywords`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        topics: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              relevance_reason: { type: Type.STRING },
              recommended_days: { type: Type.INTEGER },
              difficulty: { type: Type.STRING },
              key_tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'title',
              'relevance_reason',
              'recommended_days',
              'difficulty',
              'key_tags',
            ],
          },
        },
      },
      required: ['topics'],
    },
  });

  const validLevels: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
  return (result.topics || []).slice(0, count).map((t) => ({
    title: t.title,
    industry,
    relevance_reason: t.relevance_reason,
    recommended_days: Math.max(1, Math.min(14, Math.round(Number(t.recommended_days) || 3))),
    difficulty: validLevels.includes(t.difficulty) ? t.difficulty : 'intermediate',
    key_tags: (t.key_tags || []).slice(0, 4),
  }));
}

export async function runStudyPlannerAgent(
  selection: LLMSelection,
  input: {
    topic: string;
    total_days: number;
    hours_per_day: number;
    level: ExperienceLevel;
    start_date: string;
    profile?: UserProfile | null;
  }
): Promise<StudyPlan> {
  const profileHint = input.profile
    ? `Tailor pacing and analogies to a ${input.profile.experience_level} ${input.profile.current_role} in ${input.profile.industry} who already knows: ${input.profile.known_skills.join(', ') || 'general fundamentals'}.`
    : '';

  const generated = await generateStructuredJSON<{
    summary: string;
    days: Array<{
      day_number: number;
      focus_theme: string;
      tasks: Array<{
        title: string;
        description: string;
        estimated_hours: number;
        key_concepts: string[];
        practice_exercise: string;
      }>;
    }>;
  }>({
    selection,
    systemInstruction:
      'You are an expert technical curriculum designer. Design rigorous, practical, hands-on study schedules that fit accurately within the user timeframe.',
    userPrompt: `Create a structured ${input.total_days}-day study schedule for:
Topic: ${input.topic}
Target Level: ${input.level}
Duration: ${input.total_days} days
Study Hours per Day: ${input.hours_per_day}
${profileHint}

Requirements:
1. Return exactly ${input.total_days} day objects numbered 1 through ${input.total_days}.
2. Break each day into 2 to 4 actionable study modules whose estimated_hours sum closely to ${input.hours_per_day}.
3. Progress logically from core architecture and setup to practical implementation, edge cases, testing, and production readiness.
4. Provide 3-4 concrete key_concepts and 1 specific hands-on practice_exercise for every task.`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        days: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              day_number: { type: Type.INTEGER },
              focus_theme: { type: Type.STRING },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    estimated_hours: { type: Type.NUMBER },
                    key_concepts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    practice_exercise: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'description',
                    'estimated_hours',
                    'key_concepts',
                    'practice_exercise',
                  ],
                },
              },
            },
            required: ['day_number', 'focus_theme', 'tasks'],
          },
        },
      },
      required: ['summary', 'days'],
    },
  });

  const days: DaySchedule[] = (generated.days || [])
    .slice(0, input.total_days)
    .map((gDay, idx) => {
      const tasks: StudyTask[] = (gDay.tasks || []).map((t) => ({
        id: shortId(),
        title: t.title,
        description: t.description,
        estimated_hours: Math.max(0.5, Math.round((Number(t.estimated_hours) || 1) * 10) / 10),
        key_concepts: t.key_concepts || [],
        practice_exercise: t.practice_exercise || '',
        status: 'pending',
        notes: '',
        lesson_markdown: '',
      }));

      return {
        day_number: idx + 1,
        scheduled_date: addDaysIso(input.start_date, idx),
        focus_theme: gDay.focus_theme,
        tasks,
      };
    });

  return {
    id: shortId(),
    topic: input.topic,
    level: input.level,
    total_days: input.total_days,
    hours_per_day: input.hours_per_day,
    start_date: input.start_date,
    created_at: new Date().toISOString(),
    llm_provider: selection.provider,
    llm_model: selection.model,
    summary: generated.summary,
    days,
    interviews: [],
    overall_progress: 0,
    is_completed: false,
  };
}

export async function runLessonGeneratorAgent(
  selection: LLMSelection,
  plan: StudyPlan,
  task: StudyTask
): Promise<string> {
  return generateText({
    selection,
    systemInstruction:
      'You are a principal software engineer and technical instructor. Write thorough, cleanly structured Markdown study guides with crystal-clear explanations, real-world architecture notes, and complete, idiomatic syntax-highlighted fenced code blocks using accurate language tags (such as ```java, ```python, ```typescript, ```yaml, ```sql, ```bash). Do not wrap the entire response in a markdown code block.',
    userPrompt: `Write a structured technical lesson for this study module:

Topic: ${plan.topic}
Difficulty Level: ${plan.level}
Module Title: ${task.title}
Module Description: ${task.description}
Key Concepts: ${task.key_concepts.join(', ') || plan.topic}
Practice Exercise: ${task.practice_exercise}

Format using clean Markdown headings:
## 1. Concept Overview
Concise explanation of what this is, why it exists, and how it works under the hood.

## 2. Architecture & Mental Model
Bullet points covering core lifecycle, abstractions, and trade-offs.

## 3. Annotated Code Walkthrough
Provide 1 to 2 realistic, idiomatic fenced code examples with language tags and brief explanations of key lines. Include configuration snippets if applicable (e.g., application.yml, pom.xml, Dockerfile, or SQL).

## 4. Common Pitfalls & Production Best Practices
Concrete mistakes engineers make and how to prevent them.

## 5. Hands-On Verification Checklist
A short actionable markdown checklist matching the practice exercise.`,
  });
}

export async function runInterviewQuestionsAgent(
  selection: LLMSelection,
  plan: StudyPlan,
  numQuestions = 4
): Promise<InterviewQuestionItem[]> {
  const concepts = Array.from(
    new Set(plan.days.flatMap((d) => d.tasks.flatMap((t) => t.key_concepts)))
  ).slice(0, 20);

  const taskTitles = plan.days
    .flatMap((d) => d.tasks.map((t) => t.title))
    .slice(0, 12);

  const result = await generateStructuredJSON<{
    questions: Array<{
      question: string;
      concept: string;
      difficulty: 'foundational' | 'intermediate' | 'advanced';
    }>;
  }>({
    selection,
    systemInstruction:
      'You are a senior staff engineer conducting a post-study technical interview. Ask probing conceptual, architectural, and debugging scenario questions—never trivial yes/no trivia.',
    userPrompt: `Generate ${numQuestions} technical interview questions to test mastery of this completed study plan:
Topic: ${plan.topic}
Level: ${plan.level}
Modules Studied: ${taskTitles.join('; ')}
Key Concepts Covered: ${concepts.join(', ') || plan.topic}

Progress smoothly from foundational understanding to applied production scenarios.
Each difficulty must be one of: "foundational", "intermediate", "advanced".`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              concept: { type: Type.STRING },
              difficulty: { type: Type.STRING },
            },
            required: ['question', 'concept', 'difficulty'],
          },
        },
      },
      required: ['questions'],
    },
  });

  const validDiffs = ['foundational', 'intermediate', 'advanced'] as const;
  return (result.questions || []).slice(0, numQuestions).map((q) => ({
    question: q.question,
    concept: q.concept,
    difficulty: validDiffs.includes(q.difficulty) ? q.difficulty : 'intermediate',
  }));
}

export async function runEvaluateAnswerAgent(
  selection: LLMSelection,
  topic: string,
  questionItem: InterviewQuestionItem,
  userAnswer: string
): Promise<InterviewQA> {
  const result = await generateStructuredJSON<{
    score: number;
    feedback: string;
    ideal_answer_summary: string;
  }>({
    selection,
    systemInstruction:
      'You are a fair, rigorous technical interviewer. Score answers objectively from 0 to 10 based on technical accuracy, depth, trade-off awareness, and clarity.',
    userPrompt: `Evaluate the candidate's interview answer:
Topic: ${topic}
Concept Tested: ${questionItem.concept} (${questionItem.difficulty})
Question: ${questionItem.question}
Candidate Answer: ${userAnswer}

Return:
- score: integer 0 to 10
- feedback: 2-3 sentences of specific, constructive feedback pointing out what was accurate and what was missed
- ideal_answer_summary: concise summary of the key points an exemplary answer covers`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        score: { type: Type.INTEGER },
        feedback: { type: Type.STRING },
        ideal_answer_summary: { type: Type.STRING },
      },
      required: ['score', 'feedback', 'ideal_answer_summary'],
    },
  });

  return {
    question: questionItem.question,
    concept: questionItem.concept,
    user_answer: userAnswer,
    score: Math.max(0, Math.min(10, Math.round(Number(result.score) || 0))),
    feedback: result.feedback,
    ideal_answer_summary: result.ideal_answer_summary,
  };
}

export async function runCompileInterviewReportAgent(
  selection: LLMSelection,
  plan: StudyPlan,
  transcript: InterviewQA[]
): Promise<InterviewReport> {
  const avgScore =
    transcript.length > 0
      ? Math.round(
          (transcript.reduce((acc, q) => acc + q.score, 0) / transcript.length) * 10
        ) / 10
      : 0;

  const transcriptSummary = transcript
    .map(
      (qa, idx) =>
        `Q${idx + 1} (${qa.concept}) - Score: ${qa.score}/10\nFeedback: ${qa.feedback}`
    )
    .join('\n\n');

  const result = await generateStructuredJSON<{
    readiness_level: string;
    strengths: string[];
    gaps: string[];
    recommendations: string[];
  }>({
    selection,
    systemInstruction:
      'You are a technical mentor compiling a final post-study interview assessment. Be honest, encouraging, and concrete.',
    userPrompt: `Compile a final assessment for this mock interview:
Topic: ${plan.topic} (${plan.level})
Average Score: ${avgScore}/10
Question Results:
${transcriptSummary}

Return:
- readiness_level: Short label (e.g., "Production Ready", "Strong Foundation", "Needs Focused Review", "Foundational Stage")
- strengths: 2-3 specific strengths demonstrated
- gaps: 2-3 specific conceptual or practical gaps observed
- recommendations: 3 concrete next steps to master weak areas`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        readiness_level: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
        recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['readiness_level', 'strengths', 'gaps', 'recommendations'],
    },
  });

  return {
    id: shortId(),
    conducted_at: new Date().toISOString(),
    provider: selection.provider,
    model: selection.model,
    overall_score: avgScore,
    readiness_level: result.readiness_level,
    strengths: result.strengths || [],
    gaps: result.gaps || [],
    recommendations: result.recommendations || [],
    transcript,
  };
}
