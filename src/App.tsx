import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  LayoutDashboard,
  Menu,
  Mic,
  Moon,
  Plus,
  Sparkles,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { api } from './lib/api';
import {
  createLocalWorkspace,
  getActiveWorkspaceId,
  hasSnapshotData,
  listLocalWorkspaces,
  loadLocalSnapshot,
  removeLocalWorkspace,
  saveLocalSnapshot,
  switchLocalWorkspace,
  updateLocalWorkspaceMeta,
} from './lib/workspace';
import DashboardView from './components/DashboardView';
import ProfileAgentView from './components/ProfileAgentView';
import PlannerView, { type PlannerPrefill } from './components/PlannerView';
import TopicWorkspaceView from './components/TopicWorkspaceView';
import CalendarView from './components/CalendarView';
import InterviewerView from './components/InterviewerView';
import WorkspaceSwitcherModal from './components/WorkspaceSwitcherModal';
import {
  SUPPORTED_INDUSTRIES,
  type DashboardPayload,
  type ExperienceLevel,
  type LLMModelOption,
  type LLMProviderId,
  type LocalWorkspaceMeta,
  type StudyPlan,
  type WorkspaceSnapshot,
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

const TAB_HEADER_STYLES: Record<NavTab, { bar: string; title: string }> = {
  dashboard: {
    bar: 'bg-blue-50/80 border-blue-200/80 dark:bg-blue-950/55 dark:border-blue-800/70',
    title: 'text-blue-900 dark:text-blue-200',
  },
  profile: {
    bar: 'bg-violet-50/80 border-violet-200/80 dark:bg-violet-950/55 dark:border-violet-800/70',
    title: 'text-violet-900 dark:text-violet-200',
  },
  planner: {
    bar: 'bg-indigo-50/80 border-indigo-200/80 dark:bg-indigo-950/55 dark:border-indigo-800/70',
    title: 'text-indigo-900 dark:text-indigo-200',
  },
  workspace: {
    bar: 'bg-teal-50/80 border-teal-200/80 dark:bg-teal-950/55 dark:border-teal-800/70',
    title: 'text-teal-900 dark:text-teal-200',
  },
  calendar: {
    bar: 'bg-emerald-50/80 border-emerald-200/80 dark:bg-emerald-950/55 dark:border-emerald-800/70',
    title: 'text-emerald-900 dark:text-emerald-200',
  },
  interview: {
    bar: 'bg-amber-50/80 border-amber-200/80 dark:bg-amber-950/55 dark:border-amber-800/70',
    title: 'text-amber-900 dark:text-amber-200',
  },
};

const THEME_STORAGE_KEY = 'ai_mentor_theme';
type ThemeMode = 'light' | 'dark';

function getInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // Default to light
  }
  return 'light';
}

function getInitials(name?: string): string {
  if (!name) return 'AM';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AM';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() =>
    getActiveWorkspaceId()
  );
  const [workspaces, setWorkspaces] = useState<LocalWorkspaceMeta[]>(() =>
    listLocalWorkspaces()
  );
  const [switcherOpen, setSwitcherOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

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

  const mirrorWorkspaceToLocalStorage = useCallback(
    async (wsId: string, dashData?: DashboardPayload) => {
      try {
        const snapRes = await api.getWorkspaceSnapshot(wsId);
        saveLocalSnapshot(wsId, snapRes.snapshot);
      } catch {
        // Non-blocking background sync
      }

      if (dashData) {
        const currentMeta = listLocalWorkspaces().find((w) => w.id === wsId);
        const updatedList = updateLocalWorkspaceMeta(wsId, {
          label: dashData.profile?.name || currentMeta?.label || 'My Profile',
          role: dashData.profile?.current_role || currentMeta?.role,
          industry: dashData.profile?.industry || currentMeta?.industry,
          planCount: dashData.stats.total_plans,
        });
        setWorkspaces(updatedList);
      }
    },
    []
  );

  const refreshDashboard = useCallback(async () => {
    const dashRes = await api.getDashboard();
    setDashboard(dashRes);
    void mirrorWorkspaceToLocalStorage(activeWorkspaceId, dashRes);
    return dashRes;
  }, [activeWorkspaceId, mirrorWorkspaceToLocalStorage]);

  const loadWorkspaceData = useCallback(
    async (wsId: string, loadProvidersToo: boolean) => {
      setLoading(true);
      setLoadError('');
      try {
        const [provRes, initialDash] = await Promise.all([
          loadProvidersToo ? api.getProviders() : Promise.resolve(null),
          api.getDashboard(),
        ]);

        if (provRes?.models?.length) {
          setModels(provRes.models);
          const firstReady =
            provRes.models.find((m) => m.available) || provRes.models[0];
          setSelectedProvider(firstReady.provider);
          setSelectedModel(firstReady.model);
        }
        if (provRes?.industries?.length) {
          setIndustries(provRes.industries);
        }

        let dashRes = initialDash;
        const serverIsEmpty =
          !dashRes.profile && dashRes.stats.total_plans === 0;

        if (serverIsEmpty) {
          const localSnap = loadLocalSnapshot(wsId);
          if (hasSnapshotData(localSnap) && localSnap) {
            await api.restoreWorkspaceSnapshot(localSnap, wsId);
            dashRes = await api.getDashboard();
          }
        }

        setDashboard(dashRes);
        if (dashRes.active_plan_id) {
          const planRes = await api.getPlan(dashRes.active_plan_id);
          setActivePlan(planRes.plan);
        } else {
          setActivePlan(null);
        }

        await mirrorWorkspaceToLocalStorage(wsId, dashRes);
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to connect to AI Mentor server.'
        );
      } finally {
        setLoading(false);
      }
    },
    [mirrorWorkspaceToLocalStorage]
  );

  useEffect(() => {
    void loadWorkspaceData(activeWorkspaceId, true);
    // Only run initial providers + active workspace bootstrap once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchWorkspace = async (nextId: string) => {
    const switched = switchLocalWorkspace(nextId);
    setActiveWorkspaceId(switched);
    setWorkspaces(listLocalWorkspaces());
    setWorkspaceTaskId(null);
    setPlannerPrefill(null);
    setActiveTab('dashboard');
    await loadWorkspaceData(switched, false);
  };

  const handleCreateWorkspace = async (label: string) => {
    const created = createLocalWorkspace(label);
    setActiveWorkspaceId(created.id);
    setWorkspaces(listLocalWorkspaces());
    setWorkspaceTaskId(null);
    setPlannerPrefill(null);
    setActivePlan(null);
    setActiveTab('profile');
    await loadWorkspaceData(created.id, false);
  };

  const handleConnectSyncCode = async (code: string) => {
    const switched = switchLocalWorkspace(code);
    setActiveWorkspaceId(switched);
    setWorkspaces(listLocalWorkspaces());
    setWorkspaceTaskId(null);
    setPlannerPrefill(null);
    setActiveTab('dashboard');
    await loadWorkspaceData(switched, false);
  };

  const handleDeleteWorkspace = async (targetId: string) => {
    try {
      await api.deleteWorkspace(targetId);
    } catch {
      // Proceed with local removal even if server file did not exist yet
    }
    const { nextActiveId, workspaces: updatedList } =
      removeLocalWorkspace(targetId);
    setWorkspaces(updatedList);
    if (targetId === activeWorkspaceId) {
      setActiveWorkspaceId(nextActiveId);
      setWorkspaceTaskId(null);
      setPlannerPrefill(null);
      setActiveTab('dashboard');
      await loadWorkspaceData(nextActiveId, false);
    }
  };

  const handleExportBackup = async () => {
    const { snapshot } = await api.getWorkspaceSnapshot(activeWorkspaceId);
    saveLocalSnapshot(activeWorkspaceId, snapshot);
    const activeMeta = workspaces.find((w) => w.id === activeWorkspaceId);
    const safeName = (snapshot.profile?.name || activeMeta?.label || activeWorkspaceId)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'workspace';
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-mentor-${safeName}-backup.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (snapshot: Partial<WorkspaceSnapshot>) => {
    const res = await api.restoreWorkspaceSnapshot(snapshot, activeWorkspaceId);
    saveLocalSnapshot(activeWorkspaceId, res.snapshot);
    await loadWorkspaceData(activeWorkspaceId, false);
  };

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
  const activeWorkspaceMeta = workspaces.find((w) => w.id === activeWorkspaceId);
  const displayUserName =
    dashboard?.profile?.name || activeWorkspaceMeta?.label || 'Guest Profile';
  const displayUserSubtitle =
    dashboard?.profile?.industry ||
    activeWorkspaceMeta?.role ||
    'Local profile · No login';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900">
      <div className="flex-1 overflow-y-auto">
        <div className="flex h-16 items-center justify-between border-b border-blue-200/70 bg-blue-50/60 px-5 dark:border-blue-800/60 dark:bg-blue-950/45">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-blue-950 dark:text-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI Mentor
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:hidden cursor-pointer"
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
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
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
          <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-800">
            <div className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Interview Prep Plans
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
                          ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="truncate">{item.topic}</span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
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

      {/* Multi-LLM Selector & Login-Free Multi-User Profile Switcher */}
      <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-800">
        <div>
          <label
            htmlFor="llm-model-select"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Active LLM Model
          </label>
          <select
            id="llm-model-select"
            value={`${selectedProvider}::${selectedModel}`}
            onChange={(e) => handleModelChange(e.target.value)}
            className="mt-1.5 h-9 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-900"
          >
            {models.map((m) => (
              <option key={`${m.provider}::${m.model}`} value={`${m.provider}::${m.model}`}>
                {m.label} {!m.available ? '(Key not set)' : ''}
              </option>
            ))}
          </select>
          {selectedModelMeta && (
            <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {selectedModelMeta.description}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85 cursor-pointer"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-900 font-mono text-xs font-semibold text-white dark:bg-blue-600">
                {getInitials(displayUserName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {displayUserName}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {displayUserSubtitle}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              title="Switch or add user profile"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="h-3 w-3" />
              Switch
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const showPlanBreadcrumb =
    activePlan &&
    (activeTab === 'workspace' ||
      activeTab === 'calendar' ||
      activeTab === 'interview');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 dark:bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
        {sidebarContent}
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Bar: Breadcrumb on left, Theme Toggle + Primary CTA on right */}
        <header
          className={`sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b px-4 backdrop-blur-xs transition-colors sm:px-6 lg:px-8 ${TAB_HEADER_STYLES[activeTab].bar}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span
                className={`font-semibold whitespace-nowrap shrink-0 ${TAB_HEADER_STYLES[activeTab].title}`}
              >
                {TAB_TITLES[activeTab]}
              </span>
              {showPlanBreadcrumb && (
                <>
                  <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">/</span>
                  <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {activePlan.topic}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-600" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setPlannerPrefill(null);
                handleNavigate('planner');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Prep Plan
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {loadError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="h-8 w-64 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  key={activeWorkspaceId}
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
                  key={activeWorkspaceId}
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
                  key={activeWorkspaceId}
                  prefill={plannerPrefill}
                  profile={dashboard?.profile ?? null}
                  selectedProvider={selectedProvider}
                  selectedModel={selectedModel}
                  onPlanCreated={handlePlanCreated}
                />
              )}

              {activeTab === 'workspace' && (
                <TopicWorkspaceView
                  key={activeWorkspaceId}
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
                  key={activeWorkspaceId}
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
                  key={activeWorkspaceId}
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

      <WorkspaceSwitcherModal
        open={switcherOpen}
        activeWorkspaceId={activeWorkspaceId}
        workspaces={workspaces}
        onClose={() => setSwitcherOpen(false)}
        onSwitchWorkspace={handleSwitchWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onDeleteWorkspace={handleDeleteWorkspace}
        onConnectSyncCode={handleConnectSyncCode}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />
    </div>
  );
}
