import type { LocalWorkspaceMeta, WorkspaceSnapshot } from '../types/mentor';

const ACTIVE_ID_KEY = 'ai_mentor_active_workspace_id';
const WORKSPACES_LIST_KEY = 'ai_mentor_workspaces';
const SNAPSHOT_PREFIX = 'ai_mentor_snapshot_';
const WORKSPACE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function isValidWorkspaceCode(code: string): boolean {
  return WORKSPACE_ID_REGEX.test(code.trim());
}

export function generateWorkspaceId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `usr_${hex}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted-mode errors gracefully
  }
}

function saveWorkspacesList(list: LocalWorkspaceMeta[]): void {
  writeJson(WORKSPACES_LIST_KEY, list);
}

export function listLocalWorkspaces(): LocalWorkspaceMeta[] {
  const list = readJson<LocalWorkspaceMeta[]>(WORKSPACES_LIST_KEY, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((w) => w && typeof w.id === 'string' && isValidWorkspaceCode(w.id))
    .sort((a, b) => new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime());
}

export function getActiveWorkspaceId(): string {
  try {
    const existing = window.localStorage.getItem(ACTIVE_ID_KEY);
    if (existing && isValidWorkspaceCode(existing)) {
      const list = listLocalWorkspaces();
      if (!list.some((w) => w.id === existing)) {
        const now = new Date().toISOString();
        saveWorkspacesList([
          ...list,
          { id: existing, label: 'My Profile', createdAt: now, lastUsedAt: now },
        ]);
      }
      return existing;
    }
  } catch {
    // Fall through to creating an ID
  }

  const list = listLocalWorkspaces();
  if (list.length > 0) {
    const first = list[0];
    try {
      window.localStorage.setItem(ACTIVE_ID_KEY, first.id);
    } catch {
      // Ignore
    }
    return first.id;
  }

  const freshId = generateWorkspaceId();
  const now = new Date().toISOString();
  const meta: LocalWorkspaceMeta = {
    id: freshId,
    label: 'My Profile',
    createdAt: now,
    lastUsedAt: now,
  };
  saveWorkspacesList([meta]);
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, freshId);
  } catch {
    // Ignore
  }
  return freshId;
}

export function switchLocalWorkspace(workspaceId: string): string {
  const trimmed = workspaceId.trim();
  if (!isValidWorkspaceCode(trimmed)) {
    throw new Error('Workspace code must be 8-64 letters, numbers, hyphens, or underscores.');
  }
  const now = new Date().toISOString();
  const list = listLocalWorkspaces();
  const idx = list.findIndex((w) => w.id === trimmed);
  if (idx >= 0) {
    list[idx] = { ...list[idx], lastUsedAt: now };
  } else {
    list.unshift({
      id: trimmed,
      label: `Synced Profile`,
      createdAt: now,
      lastUsedAt: now,
    });
  }
  saveWorkspacesList(list);
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, trimmed);
  } catch {
    // Ignore
  }
  return trimmed;
}

export function createLocalWorkspace(label?: string): LocalWorkspaceMeta {
  const id = generateWorkspaceId();
  const now = new Date().toISOString();
  const existing = listLocalWorkspaces();
  const cleanLabel = label?.trim() || `User ${existing.length + 1}`;
  const meta: LocalWorkspaceMeta = {
    id,
    label: cleanLabel.slice(0, 60),
    createdAt: now,
    lastUsedAt: now,
  };
  saveWorkspacesList([meta, ...existing]);
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, id);
  } catch {
    // Ignore
  }
  return meta;
}

export function updateLocalWorkspaceMeta(
  workspaceId: string,
  updates: Partial<Pick<LocalWorkspaceMeta, 'label' | 'role' | 'industry' | 'planCount'>>
): LocalWorkspaceMeta[] {
  const list = listLocalWorkspaces();
  const now = new Date().toISOString();
  const idx = list.findIndex((w) => w.id === workspaceId);
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      ...updates,
      lastUsedAt: now,
    };
  } else if (isValidWorkspaceCode(workspaceId)) {
    list.unshift({
      id: workspaceId,
      label: updates.label || 'My Profile',
      role: updates.role,
      industry: updates.industry,
      planCount: updates.planCount,
      createdAt: now,
      lastUsedAt: now,
    });
  }
  saveWorkspacesList(list);
  return listLocalWorkspaces();
}

export function removeLocalWorkspace(workspaceId: string): {
  nextActiveId: string;
  workspaces: LocalWorkspaceMeta[];
} {
  const remaining = listLocalWorkspaces().filter((w) => w.id !== workspaceId);
  try {
    window.localStorage.removeItem(`${SNAPSHOT_PREFIX}${workspaceId}`);
  } catch {
    // Ignore
  }

  if (remaining.length === 0) {
    const fresh = createLocalWorkspace('My Profile');
    return { nextActiveId: fresh.id, workspaces: [fresh] };
  }

  saveWorkspacesList(remaining);
  const activeId = getActiveWorkspaceId();
  const nextActiveId =
    activeId === workspaceId ? remaining[0].id : activeId;
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, nextActiveId);
  } catch {
    // Ignore
  }
  return { nextActiveId, workspaces: listLocalWorkspaces() };
}

export function saveLocalSnapshot(
  workspaceId: string,
  snapshot: WorkspaceSnapshot
): void {
  if (!isValidWorkspaceCode(workspaceId)) return;
  writeJson(`${SNAPSHOT_PREFIX}${workspaceId}`, snapshot);
}

export function loadLocalSnapshot(workspaceId: string): WorkspaceSnapshot | null {
  if (!isValidWorkspaceCode(workspaceId)) return null;
  const parsed = readJson<WorkspaceSnapshot | null>(
    `${SNAPSHOT_PREFIX}${workspaceId}`,
    null
  );
  if (!parsed || typeof parsed !== 'object') return null;
  return parsed;
}

export function hasSnapshotData(snapshot: WorkspaceSnapshot | null): boolean {
  if (!snapshot) return false;
  if (snapshot.profile) return true;
  if (snapshot.plans && Object.keys(snapshot.plans).length > 0) return true;
  return false;
}
