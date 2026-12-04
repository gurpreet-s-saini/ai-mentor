import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  LayoutDashboard,
  Menu,
  Mic,
  Plus,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import { api } from './lib/api';
import DashboardView from './components/DashboardView';
import ProfileAgentView from './components/ProfileAgentView';
import PlannerView, { type PlannerPrefill } from './components/PlannerView';
import TopicWorkspaceView from './components/TopicWorkspaceView';
import CalendarView from './components/CalendarView';
import InterviewerView from './components/InterviewerView';
import {
  SUPPORTED_INDUSTRIES,
  type DashboardPayload,
  type ExperienceLevel,
  type LLMModelOption,
  type LLMProviderId,
  type StudyPlan,
} from './types/mentor';

type NavTab =
  | 'dashboard'
  | 'profile'
  | 'planner'
  | 'workspace'
  | 'calendar'
  | 'interview';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'Profile Agent', icon: UserCircle },
  { id: 'planner', label: 'Study Planner', icon: Sparkles },
  { id: 'workspace', label: 'Topic Workspace', icon: BookOpen },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'interview', label: 'Interviewer', icon: Mic },
];

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  profile: 'Profile Agent',
  planner: 'Study Planner',
  workspace: 'Topic Workspace',
  calendar: 'Progress Calendar',
  interview: 'Interviewer Agent',
};

function getInitials(name?: string): string {
  if (!name) return 'AM';
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [models, setModels] = useState<LLMModelOption[]>([
    {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      label: 'Gemini 4 Flash',
      description: 'Balanced speed and reasoning',
      available: true,
    },
  ]);
  const [industries, setIndustries] = useState<string[]>([...SUPPORTED_INDUSTRIES]);
  const [selectedProvider, setSelectedProvider] = useState<LLMProviderId>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen');

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [activePlan, setActivePlan] = useState<StudyPlan | null>(null);
  const [workspaceTaskId, setWorkspaceTaskId] = useState<string | null>(null);
  const [plannerPrefill, setPlannerPrefill] = useState<PlannerPrefill | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshDashboard = async () => {
    const dashRes = await api.getDashboard();
    setDashboard(dashRes);
    return dashRes;
  };

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const [provRes, dashRes] = await Promise.all([
          api.getProviders(),
          api.getDashboard(),
        ]);
        if (cancelled) return;

        if (provRes.models?.length) {
          setModels(provRes.models);
          const firstReady =
            provRes.models.find((m) => m.available) || provRes.models[0];
          setSelectedProvider(firstReady.provider);
          setSelectedModel(firstReady.model);
        }
        if (provRes.industries?.length) {
          setIndustries(provRes.industries);
        }

        setDashboard(dashRes);
        if (dashRes.active_plan_id) {
          const planRes = await api.getPlan(dashRes.active_plan_id);
          if (!cancelled) {
            setActivePlan(planRes.plan);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to connect to AI Mentor server.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleModelChange = (compositeValue: string) => {
    const [prov, ...rest] = compositeValue.split('::');
    const mod = rest.join('::');
    if (prov === 'gemini' || prov === 'openai' || prov === 'anthropic') {
      setSelectedProvider(prov);
      setSelectedModel(mod);
    }
  };

  const handleOpenPlan = async (planId: string) => {
    try {
      const res = await api.activatePlan(planId);
      setActivePlan(res.plan);
      setWorkspaceTaskId(null);
      await refreshDashboard();
      setActiveTab('workspace');
      setMobileMenuOpen(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to open plan.');
    }
  };

  const handleDeletePlan = async (planId: string) => {
    await api.deletePlan(planId);
    const dashRes = await refreshDashboard();
    if (dashRes.active_plan_id) {
      const planRes = await api.getPlan(dashRes.active_plan_id);
      setActivePlan(planRes.plan);
    } else {
      setActivePlan(null);
    }
  };

  const handleLaunchTopicPlan = (
    topic: string,
    days: number,
    level: ExperienceLevel
  ) => {
    setPlannerPrefill({ topic, days, level });
    setActiveTab('planner');
    setMobileMenuOpen(false);
  };

  const handlePlanCreated = async (plan: StudyPlan) => {
    setActivePlan(plan);
    setWorkspaceTaskId(null);
    await refreshDashboard();
    setActiveTab('workspace');
  };

  const handlePlanUpdated = async (updatedPlan: StudyPlan) => {
    setActivePlan(updatedPlan);
    await refreshDashboard();
  };

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const selectedModelMeta = models.find(
    (m) => m.provider === selectedProvider && m.model === selectedModel
  );
  const recentPlans = (dashboard?.stats.topics_learned || []).slice(0, 5);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="flex-1 overflow-y-auto">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI Mentor
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Study Plans Quick Switcher */}
        {recentPlans.length > 0 && (
          <div className="border-t border-slate-200 px-4 py-4">
            <div className="px-1 text-xs font-semibold text-slate-500">
              Study Plans
            </div>
            <ul className="mt-2 space-y-1">
              {recentPlans.map((item) => {
                const isCurrent = activePlan?.id === item.plan_id;
                return (
                  <li key={item.plan_id}>
                    <button
                      type="button"
                      onClick={() => handleOpenPlan(item.plan_id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-slate-100 font-semibold text-slate-900'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="truncate">{item.topic}</span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.progress}%
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Multi-LLM Selector & Profile Footer */}
      <div className="space-y-4 border-t border-slate-200 p-4">
        <div>
          <label
            htmlFor="llm-model-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Active LLM Model
          </label>
          <select
            id="llm-model-select"
            value={`${selectedProvider}::${selectedModel}`}
            onChange={(e) => handleModelChange(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          >
            {models.map((m) => (
              <option key={`${m.provider}::${m.model}`} value={`${m.provider}::${m.model}`}>
                {m.label} {!m.available ? '(Key not set)' : ''}
              </option>
            ))}
          </select>
          {selectedModelMeta && (
            <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
              {selectedModelMeta.description}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleNavigate('profile')}
          className="flex w-full items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-900 font-mono text-xs font-semibold text-white">
            {getInitials(dashboard?.profile?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-900">
              {dashboard?.profile?.name || 'Create Learner Profile'}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {dashboard?.profile?.industry || 'Set role & industry'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  const showPlanBreadcrumb =
    activePlan &&
    (activeTab === 'workspace' ||
      activeTab === 'calendar' ||
      activeTab === 'interview');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw] border-r border-slate-200 bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-medium text-slate-500 whitespace-nowrap shrink-0">
                {TAB_TITLES[activeTab]}
              </span>
              {showPlanBreadcrumb && (
                <>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <span className="truncate font-semibold text-slate-900">
                    {activePlan.topic}
                  </span>
                </>
              )}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => {
              setPlannerPrefill(null);
              handleNavigate('planner');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Study Plan
          </button>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {loadError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  dashboard={dashboard}
                  industries={industries}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onOpenPlan={handleOpenPlan}
                  onDeletePlan={handleDeletePlan}
                  onLaunchTopicPlan={handleLaunchTopicPlan}
                  onGoToProfile={() => handleNavigate('profile')}
                  onGoToPlanner={() => {
                    setPlannerPrefill(null);
                    handleNavigate('planner');
                  }}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileAgentView
                  profile={dashboard?.profile ?? null}
                  industries={industries}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onProfileSaved={async () => {
                    await refreshDashboard();
                  }}
                  onStartTopic={handleLaunchTopicPlan}
                />
              )}

              {activeTab === 'planner' && (
                <PlannerView
                  prefill={plannerPrefill}
                  profile={dashboard?.profile ?? null}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onPlanCreated={handlePlanCreated}
                />
              )}

              {activeTab === 'workspace' && (
                <TopicWorkspaceView
                  plan={activePlan}
                  initialTaskId={workspaceTaskId}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onPlanUpdated={handlePlanUpdated}
                  onGoToCalendar={() => handleNavigate('calendar')}
                  onGoToInterview={() => handleNavigate('interview')}
                  onGoToPlanner={() => {
                    setPlannerPrefill(null);
                    handleNavigate('planner');
                  }}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarView
                  plan={activePlan}
                  onOpenTaskInWorkspace={(taskId) => {
                    setWorkspaceTaskId(taskId ?? null);
                    handleNavigate('workspace');
                  }}
                  onGoToPlanner={() => {
                    setPlannerPrefill(null);
                    handleNavigate('planner');
                  }}
                />
              )}

              {activeTab === 'interview' && (
                <InterviewerView
                  plan={activePlan}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onPlanUpdated={handlePlanUpdated}
                  onGoToPlanner={() => {
                    setPlannerPrefill(null);
                    handleNavigate('planner');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
