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

function defaultExperienceBand(level: ExperienceLevel): string {
  if (level === 'beginner') return '0-2 years (Fresher / Junior / SDE-1)';
  if (level === 'advanced') return '5+ years (Senior / Tech Lead / Architect)';
  return '2-5 years (Mid-Level / SDE-2)';
}

export async function runStudyPlannerAgent(
  selection: LLMSelection,
  input: {
    topic: string;
    total_days: number;
    hours_per_day: number;
    level: ExperienceLevel;
    experience_years?: string;
    start_date: string;
    profile?: UserProfile | null;
  }
): Promise<StudyPlan> {
  const experienceBand = input.experience_years?.trim() || defaultExperienceBand(input.level);
  const profileHint = input.profile
    ? `Candidate background: ${input.profile.current_role} in ${input.profile.industry} who already knows ${input.profile.known_skills.join(', ') || 'core fundamentals'}.`
    : '';

  const generated = await generateStructuredJSON<{
    summary: string;
    days: Array<{
      day_number: number;
      focus_theme: string;
      tasks: Array<{
        title: string;
        interview_question: string;
        frequency: 'Very High' | 'High' | 'Medium';
        company_tier: string;
        follow_up_questions: string[];
        description: string;
        estimated_hours: number;
        key_concepts: string[];
        practice_exercise: string;
      }>;
    }>;
  }>({
    selection,
    systemInstruction:
      'You are a Principal Technical Interviewer and Hiring Panelist specializing in Indian software engineering interviews (product companies like Amazon India, Microsoft India, Google India; Indian unicorns like Flipkart, Razorpay, Swiggy, Zomato, PhonePe, Paytm; and major IT enterprises like TCS, Infosys, Cognizant, Wipro, Accenture). Your sole focus is making candidates interview-ready fast using the 80/20 rule: prioritize the highest-frequency real interview questions, cross-questions, and machine-coding patterns asked in India—avoid academic or textbook deep dives.',
    userPrompt: `Create an interview-readiness ${input.total_days}-day prep schedule built around the actual top questions asked in Indian technical interviews (focus on cracking interviews fast, NOT textbook deep dives):

Topic: ${input.topic}
Experience Level: ${input.level} (${experienceBand})
Target Pattern: India Tech Interviews (L1 Screening, L2 Scenario/Machine Coding, Hiring Manager Cross-Questions)
Duration: ${input.total_days} days
Prep Hours per Day: ${input.hours_per_day}
${profileHint}

Requirements:
1. Return exactly ${input.total_days} day objects numbered 1 through ${input.total_days}.
2. Frame each day's focus_theme around real Indian interview rounds (e.g., "Round 1 (L1): High-Frequency Screening & Tricky Fundamentals", "Round 2 (L2): Scenario-Based Debugging, Machine Coding & Cross-Questions").
3. Break each day into 3 to 5 high-yield tasks where EVERY task is a top repeatedly asked interview question in India for "${experienceBand}", with estimated_hours summing closely to ${input.hours_per_day}. Skip niche textbook theory that interviewers rarely ask.
4. For every task provide:
   - title: Short question headline (6-12 words) identifying the exact interview question
   - interview_question: The exact verbatim question as an Indian interviewer asks it in a live round
   - frequency: "Very High", "High", or "Medium" based on how often it appears in Indian tech interviews
   - company_tier: Typical Indian interview tier where this is asked (e.g., "All Indian IT & Product L1", "Product Startups & Unicorns L2", "MAANG & Senior India Rounds")
   - follow_up_questions: 2-3 sharp follow-up / cross-questions Indian panelists immediately ask to test real-world exposure
   - description: Concise interviewer intent + crisp answer strategy (what gets a Strong Hire vs rejection—keep it practical, not a textbook lecture)
   - key_concepts: 3-4 exact buzzwords/mechanisms interviewers listen for
   - practice_exercise: A quick, realistic Indian interview live-coding, output-prediction, or whiteboard prompt paired with this question`,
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
                    interview_question: { type: Type.STRING },
                    frequency: { type: Type.STRING },
                    company_tier: { type: Type.STRING },
                    follow_up_questions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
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
                    'interview_question',
                    'frequency',
                    'company_tier',
                    'follow_up_questions',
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

  const validFrequencies = ['Very High', 'High', 'Medium'] as const;

  const days: DaySchedule[] = (generated.days || [])
    .slice(0, input.total_days)
    .map((gDay, idx) => {
      const tasks: StudyTask[] = (gDay.tasks || []).map((t) => {
        const freq = validFrequencies.includes(
          t.frequency as (typeof validFrequencies)[number]
        )
          ? (t.frequency as 'Very High' | 'High' | 'Medium')
          : 'High';

        return {
          id: shortId(),
          title: t.title,
          interview_question: t.interview_question || t.title,
          frequency: freq,
          company_tier: t.company_tier || 'Indian Product & IT Rounds',
          follow_up_questions: (t.follow_up_questions || []).slice(0, 4),
          description: t.description,
          estimated_hours: Math.max(
            0.5,
            Math.round((Number(t.estimated_hours) || 1) * 10) / 10
          ),
          key_concepts: t.key_concepts || [],
          practice_exercise: t.practice_exercise || '',
          status: 'pending',
          notes: '',
          lesson_markdown: '',
        };
      });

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
    experience_years: experienceBand,
    interview_region: 'India',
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
  const questionText = task.interview_question || task.title;
  const followUps = task.follow_up_questions?.length
    ? task.follow_up_questions.map((q, idx) => `${idx + 1}. ${q}`).join('\n')
    : 'Include the 2 most common interviewer cross-questions.';

  return generateText({
    selection,
    systemInstruction:
      'You are a Principal Engineer and seasoned Indian tech interview panelist. Write concise, high-yield, interview-ready answer sheets—NOT lengthy textbook deep dives. Focus on exact spoken talking points, crisp trade-offs, short interview-ready fenced code snippets (with accurate language tags like ```java, ```python, ```typescript, ```yaml, ```sql, ```bash), and direct answers to cross-questions. Do not wrap the entire response in a markdown code block.',
    userPrompt: `Write a crisp, high-yield interview-ready model answer for this commonly asked Indian technical interview question (prioritize clarity and speed of recall over textbook verbosity):

Topic: ${plan.topic}
Experience Band: ${plan.experience_years || defaultExperienceBand(plan.level)}
Interview Question: ${questionText}
What Interviewers Look For: ${task.description}
Company Tier: ${task.company_tier || 'Indian Product & IT Rounds'}
Keywords Interviewers Listen For: ${task.key_concepts.join(', ') || plan.topic}
Common Follow-Up Cross-Questions:
${followUps}
Live Coding / Whiteboard Prompt: ${task.practice_exercise}

Format using these exact concise Markdown sections:
## 1. 30-Second Spoken Answer
A sharp, structured 3-4 sentence answer the candidate can say out loud immediately to sound confident and senior.

## 2. Key Talking Points Interviewers Expect
4-6 crisp bullet points covering only the high-yield mechanics, defaults, and production trade-offs expected at the ${plan.experience_years || defaultExperienceBand(plan.level)} level. No textbook filler.

## 3. Interview-Ready Code / Config Snippet
Provide 1 short, clean, idiomatic fenced code block (with language tag) that directly demonstrates the concept or solves the live-coding/whiteboard prompt in under 35 lines.

## 4. Handling Follow-Up Cross-Questions & Rejection Traps
Give direct 2-3 sentence answers to each listed follow-up cross-question, plus 2 common mistakes Indian candidates make that trigger follow-up traps.

## 5. 60-Second Rapid Revision Sheet
A tight 4-5 bullet checklist for quick revision right before joining the interview call.`,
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

  const experienceBand = plan.experience_years || defaultExperienceBand(plan.level);
  const studiedQuestions = plan.days
    .flatMap((d) =>
      d.tasks.map((t) => t.interview_question || t.title)
    )
    .slice(0, 14);

  const result = await generateStructuredJSON<{
    questions: Array<{
      question: string;
      concept: string;
      difficulty: 'foundational' | 'intermediate' | 'advanced';
    }>;
  }>({
    selection,
    systemInstruction:
      'You are a Principal Engineer conducting a realistic Indian technical interview panel (L1 screening + L2 scenario/cross-question round across Indian product startups, unicorns, and IT enterprises). Ask sharp, practical, real-world interview questions—including tricky edge cases, debugging scenarios, and "what happens under the hood" cross-questions—never textbook definitions.',
    userPrompt: `Generate ${numQuestions} realistic Indian technical interview questions calibrated to test interview readiness for this prep plan:
Topic: ${plan.topic}
Experience Band: ${experienceBand} (${plan.level})
Top Questions Covered in Prep Plan: ${studiedQuestions.join(' | ')}
Key Concepts Covered: ${concepts.join(', ') || plan.topic}

Mirror actual Indian L1 -> L2 interview flow:
- Start with a sharp L1 conceptual or tricky behavior question commonly used as a filter in Indian rounds.
- Progress into practical L2 scenario, production debugging, and trade-off cross-questions matching ${experienceBand}.
- Avoid academic trivia; ask questions panelists actually ask in 45-minute technical rounds in India.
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
      'You are a fair, rigorous Indian tech interview panelist. Score candidate answers from 0 to 10 against real L1/L2 hiring bars based on crispness, technical accuracy, expected keywords, and trade-off clarity.',
    userPrompt: `Evaluate the candidate's mock interview answer:
Topic: ${topic}
Concept Tested: ${questionItem.concept} (${questionItem.difficulty})
Question: ${questionItem.question}
Candidate Answer: ${userAnswer}

Return:
- score: integer 0 to 10 (7+ means clears standard Indian L1/L2 round)
- feedback: 2-3 crisp sentences stating what sounded interview-ready, what keywords/edge cases were missed, and what a panelist would cross-question next
- ideal_answer_summary: concise bullet-like summary of the exact key points that earn a 9-10/10 in an Indian technical round`,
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
      'You are an Indian tech hiring panel lead compiling a final interview-readiness verdict. Be direct, practical, and focused on cracking real technical rounds.',
    userPrompt: `Compile a final India interview-readiness assessment for this mock round:
Topic: ${plan.topic} (${plan.experience_years || defaultExperienceBand(plan.level)})
Average Score: ${avgScore}/10
Question Results:
${transcriptSummary}

Return:
- readiness_level: Short hiring-bar verdict (e.g., "Strong Hire — Interview Ready", "Hire — Ready for L1/L2", "Borderline — Revise Cross-Questions", "Needs Targeted Prep")
- strengths: 2-3 specific strengths that will stand out in Indian tech rounds
- gaps: 2-3 specific gaps or missed talking points likely to trigger rejection
- recommendations: 3 fast, high-yield actions to become interview-ready before the next round`,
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
