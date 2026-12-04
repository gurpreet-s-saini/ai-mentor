import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { LocalWorkspaceMeta, WorkspaceSnapshot } from '../types/mentor';
import { isValidWorkspaceCode } from '../lib/workspace';

interface WorkspaceSwitcherModalProps {
  open: boolean;
  activeWorkspaceId: string;
  workspaces: LocalWorkspaceMeta[];
  onClose: () => void;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onCreateWorkspace: (label: string) => Promise<void>;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onConnectSyncCode: (code: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (snapshot: Partial<WorkspaceSnapshot>) => Promise<void>;
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function WorkspaceSwitcherModal({
  open,
  activeWorkspaceId,
  workspaces,
  onClose,
  onSwitchWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onConnectSyncCode,
  onExportBackup,
  onImportBackup,
}: WorkspaceSwitcherModalProps) {
  const [newProfileName, setNewProfileName] = useState('');
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeWorkspaceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Unable to copy automatically — please select and copy the code manually.');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onCreateWorkspace(newProfileName.trim());
      setNewProfileName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectSync = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = syncCodeInput.trim();
    if (!isValidWorkspaceCode(cleaned)) {
      setError('Enter a valid workspace code (8-64 letters, numbers, hyphens, or underscores).');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onConnectSyncCode(cleaned);
      setSyncCodeInput('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace code.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitch = async (id: string) => {
    if (id === activeWorkspaceId) {
      onClose();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSwitchWorkspace(id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await onDeleteWorkspace(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onExportBackup();
      setNotice('Backup JSON downloaded to your device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<WorkspaceSnapshot>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Selected file is not a valid AI Mentor backup.');
      }
      await onImportBackup(parsed);
      setNotice('Backup restored into the active profile.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read backup file. Make sure it is valid JSON.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-switcher-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-violet-100 bg-violet-50/75 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-violet-800" />
            <div>
              <h2
                id="workspace-switcher-title"
                className="text-base font-semibold text-violet-950"
              >
                User Profiles (No Login Required)
              </h2>
              <p className="text-xs text-violet-800/80">
                Each user keeps an isolated profile, interview plans, calendar, and mock scores in local storage.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile switcher"
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {(error || notice) && (
            <div className="px-6 py-3">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  {notice}
                </div>
              )}
            </div>
          )}

          {/* Local Profiles List */}
          <div className="p-6">
            <div className="text-xs font-semibold text-slate-700">
              Profiles on This Browser ({workspaces.length})
            </div>

            <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <li
                    key={ws.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      isActive ? 'bg-blue-50/50' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSwitch(ws.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                          isActive
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {getInitials(ws.label)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {ws.label}
                          </span>
                          {isActive && (
                            <span className="text-xs font-medium text-blue-700">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-500 tabular-nums">
                          {ws.role ? (
                            <>
                              <span>{ws.role}</span>
                              <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                            </>
                          ) : null}
                          <span>{ws.planCount ?? 0} plans</span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono">{ws.id}</span>
                        </div>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isActive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSwitch(ws.id)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Switch
                        </button>
                      )}
                      {workspaces.length > 1 && (
                        confirmDeleteId === ws.id ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDelete(ws.id)}
                              className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remove ${ws.label}`}
                            onClick={() => setConfirmDeleteId(ws.id)}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Create New Local Profile */}
            <form onSubmit={handleCreate} className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="New user name (e.g., Priya, Rahul)"
                aria-label="New user profile name"
                className="h-10 min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add User Profile
              </button>
            </form>
          </div>

          {/* Cross-Device Sync Code */}
          <div className="space-y-3 p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-700" />
              <div className="text-xs font-semibold text-slate-800">
                Resume on Another Browser or Device (Sync Code)
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              No login needed. Copy your private workspace code below to open your exact profile and prep plans on another browser.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 min-w-[200px] flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs font-medium text-slate-800 select-all">
                {activeWorkspaceId}
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Code
                  </>
                )}
              </button>
            </div>

            <form onSubmit={handleConnectSync} className="flex flex-wrap gap-2 pt-1">
              <input
                type="text"
                value={syncCodeInput}
                onChange={(e) => setSyncCodeInput(e.target.value)}
                placeholder="Paste an existing code (e.g., usr_9f3a8c...)"
                aria-label="Workspace sync code"
                className="h-10 min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !syncCodeInput.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load Code
              </button>
            </form>
          </div>

          {/* Local JSON Backup */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-6 py-4">
            <div className="text-xs text-slate-600">
              Back up or transfer your personal data as a JSON file.
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
