import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  InterviewQA,
  InterviewQuestionItem,
  InterviewReport,
  LLMProviderId,
  StudyPlan,
} from '../types/mentor';

interface InterviewerViewProps {
  plan: StudyPlan | null;
  selectedProvider: LLMProviderId;
  selectedModel: string;
  onPlanUpdated: (plan: StudyPlan) => void;
  onGoToPlanner: () => void;
}

export default function InterviewerView({
  plan,
  selectedProvider,
  selectedModel,
  onPlanUpdated,
  onGoToPlanner,
}: InterviewerViewProps) {
  const [numQuestions, setNumQuestions] = useState(4);
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [transcript, setTranscript] = useState<InterviewQA[]>([]);
  const [lastEvaluation, setLastEvaluation] = useState<InterviewQA | null>(null);
  const [activeReport, setActiveReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [error, setError] = useState('');

  if (!plan) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Select a study plan to start interviewing
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Once you create and study a plan, the Interviewer Agent tests your mastery with conceptual and scenario-based technical questions.
        </p>
        <button
          type="button"
          onClick={onGoToPlanner}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Create Study Plan
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const startInterview = async () => {
    setLoading(true);
    setLoadingLabel('Generating tailored interview questions...');
    setError('');
    setActiveReport(null);
    setTranscript([]);
    setLastEvaluation(null);
    setCurrentIndex(0);
    setAnswer('');

    try {
      const res = await api.startInterview(plan.id, {
        num_questions: numQuestions,
        provider: selectedProvider,
        model: selectedModel,
      });
      setQuestions(res.questions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start interview.');
    } finally {
      setLoading(false);
      setLoadingLabel('');
    }
  };

  const handleSubmitAnswer = async (e: FormEvent) => {
    e.preventDefault();
    const currentQ = questions[currentIndex];
    if (!currentQ || !answer.trim()) return;

    setLoading(true);
    setLoadingLabel('Evaluating your response...');
    setError('');

    try {
      const evalRes = await api.evaluateAnswer(plan.id, {
        question: currentQ.question,
        concept: currentQ.concept,
        difficulty: currentQ.difficulty,
        user_answer: answer.trim(),
        provider: selectedProvider,
        model: selectedModel,
      });

      const updatedTranscript = [...transcript, evalRes.qa];
      setTranscript(updatedTranscript);
      setLastEvaluation(evalRes.qa);
      setAnswer('');

      if (currentIndex + 1 >= questions.length) {
        setLoadingLabel('Compiling final readiness assessment...');
        const finalRes = await api.finishInterview(plan.id, {
          transcript: updatedTranscript,
          provider: selectedProvider,
          model: selectedModel,
        });
        setActiveReport(finalRes.report);
        setQuestions([]);
        onPlanUpdated(finalRes.plan);
      } else {
        setCurrentIndex(currentIndex + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate answer.');
    } finally {
      setLoading(false);
      setLoadingLabel('');
    }
  };

  const pastInterviews = [...(plan.interviews || [])].reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-amber-950 dark:text-amber-200">
            Mock Technical Panel — {plan.topic}
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums dark:text-slate-400">
            <span>Prep progress: {plan.overall_progress}%</span>
            <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span>{plan.experience_years || plan.level}</span>
            {plan.interview_region && (
              <>
                <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <span>{plan.interview_region} Pattern</span>
              </>
            )}
            <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="font-mono">{selectedProvider}/{selectedModel}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Main Interview Console */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-amber-100 bg-amber-50/70 px-6 py-4 dark:border-amber-900/60 dark:bg-amber-950/45">
            <h2 className="text-base font-semibold text-amber-900 dark:text-amber-200">
              {questions.length > 0
                ? `Live Technical Interview · Question ${currentIndex + 1} of ${questions.length}`
                : activeReport
                  ? 'Interview Assessment Report'
                  : 'Prepare Mock Interview'}
            </h2>
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
                {error}
              </div>
            )}

            {/* Idle / Setup State */}
            {questions.length === 0 && !activeReport && (
              <div className="space-y-5">
                {!plan.is_completed && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/45 dark:text-amber-200">
                    This study plan is currently{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {plan.overall_progress}%
                    </span>{' '}
                    complete. You can still run a practice interview now or finish all modules first.
                  </div>
                )}

                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Simulates an Indian L1/L2 technical round for{' '}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">{plan.topic}</strong>{' '}
                  calibrated to your experience band—probing high-frequency concepts, edge-case traps, and practical cross-questions with a hiring-bar score out of 10.
                </p>

                <div className="flex flex-wrap items-end gap-4 pt-1">
                  <div>
                    <label
                      htmlFor="interview-count"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Number of Questions
                    </label>
                    <select
                      id="interview-count"
                      value={numQuestions}
                      onChange={(e) => setNumQuestions(Number(e.target.value))}
                      className="mt-1.5 h-10 w-36 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400"
                    >
                      <option value={3}>3 questions</option>
                      <option value={4}>4 questions</option>
                      <option value={5}>5 questions</option>
                      <option value={6}>6 questions</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={startInterview}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {loading ? loadingLabel : 'Start Mock Interview'}
                  </button>
                </div>
              </div>
            )}

            {/* Active Interview Question State */}
            {questions.length > 0 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Concept:{' '}
                    <strong className="font-medium text-slate-800 dark:text-slate-200">
                      {questions[currentIndex].concept}
                    </strong>
                  </span>
                  <span className="capitalize">
                    {questions[currentIndex].difficulty} difficulty
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/70">
                  <p className="text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                    {questions[currentIndex].question}
                  </p>
                </div>

                {lastEvaluation && (
                  <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Previous Response Feedback
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          lastEvaluation.score >= 7
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        Score: {lastEvaluation.score}/10
                      </span>
                    </div>
                    <p className="mt-1.5 text-slate-600 dark:text-slate-300">{lastEvaluation.feedback}</p>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <strong className="font-medium text-slate-700 dark:text-slate-200">Ideal points:</strong>{' '}
                      {lastEvaluation.ideal_answer_summary}
                    </p>
                  </div>
                )}

                <form onSubmit={handleSubmitAnswer} className="space-y-4">
                  <div>
                    <label
                      htmlFor="candidate-answer"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Your Answer
                    </label>
                    <textarea
                      id="candidate-answer"
                      rows={5}
                      required
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Answer as you would in a live Indian L1/L2 round—lead with the direct answer, key terms, and production trade-offs..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {transcript.length} of {questions.length} answered
                    </span>
                    <button
                      type="submit"
                      disabled={loading || !answer.trim()}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {loading
                        ? loadingLabel
                        : currentIndex + 1 === questions.length
                          ? 'Submit Final Answer'
                          : 'Submit & Next Question'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Final Report View */}
            {activeReport && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span>{new Date(activeReport.conducted_at).toLocaleString()}</span>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span className="font-mono">
                        {activeReport.provider}/{activeReport.model}
                      </span>
                    </div>
                    <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                      {activeReport.readiness_level}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Overall Score</div>
                    <div
                      className={`font-mono text-3xl font-bold tabular-nums ${
                        activeReport.overall_score >= 7
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {activeReport.overall_score}
                      <span className="text-base font-normal text-slate-400 dark:text-slate-500">/10</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  <div>
                    <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Strengths</h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {activeReport.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-400">Knowledge Gaps</h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {activeReport.gaps.map((g, i) => (
                        <li key={i}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-blue-700 dark:text-blue-400">Next Steps</h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {activeReport.recommendations.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Question-by-Question Transcript
                  </h3>
                  <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                    {activeReport.transcript.map((qa, i) => (
                      <div key={i} className="space-y-2 py-4 first:pt-2 last:pb-0">
                        <div className="flex items-start justify-between gap-4">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Q{i + 1}. {qa.question}
                          </div>
                          <span
                            className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                              qa.score >= 7
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {qa.score}/10
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Concept: {qa.concept}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          <strong className="font-medium text-slate-900 dark:text-slate-100">Your answer:</strong>{' '}
                          {qa.user_answer}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          <strong className="font-medium text-slate-900 dark:text-slate-100">Evaluation:</strong>{' '}
                          {qa.feedback}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          <strong className="font-medium text-slate-800 dark:text-slate-200">Ideal key points:</strong>{' '}
                          {qa.ideal_answer_summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveReport(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                  >
                    Start Another Interview
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interview History Sidebar */}
        <aside className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-indigo-100 bg-indigo-50/70 px-5 py-4 dark:border-indigo-900/60 dark:bg-indigo-950/45">
            <h2 className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">
              Interview History ({pastInterviews.length})
            </h2>
            <p className="text-xs text-indigo-800/75 dark:text-indigo-300/80">
              Select a past report to review full transcript and feedback.
            </p>
          </div>
          {pastInterviews.length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400">
              No completed interviews for {plan.topic} yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {pastInterviews.map((iv) => {
                const isSelected = activeReport?.id === iv.id;
                return (
                  <li key={iv.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestions([]);
                        setActiveReport(iv);
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/45'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {iv.readiness_level}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          <span>{new Date(iv.conducted_at).toLocaleDateString()}</span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                          <span className="font-mono">{iv.model}</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                          iv.overall_score >= 7
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {iv.overall_score}/10
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
