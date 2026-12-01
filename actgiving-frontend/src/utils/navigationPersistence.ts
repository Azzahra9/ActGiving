import { ActiveView, UserRole } from '../types';

export type RelawanTab = 'jadwal' | 'riwayat' | 'cari' | 'profil';
export type InisiatorTab = 'kampanye' | 'lpj' | 'relawan' | 'panduan';
export type AdminTab =
  | 'moderasi'
  | 'initiators'
  | 'audit_lpj'
  | 'transaksi'
  | 'sistem'
  | 'users'
  | 'disbursements'
  | 'reports'
  | 'deadline_extensions';

export type WorkspaceRole = 'inisiator' | 'relawan' | 'admin';

export interface SavedWorkspaceState {
  role: WorkspaceRole;
  tab: string;
}

export interface PersistedNavState {
  view: 'public' | 'workspace';
  role?: WorkspaceRole;
  tab?: string;
}

const NAV_STORAGE_KEY = 'actgiving_nav_state';
const LAST_WORKSPACE_PREFIX = 'actgiving_last_workspace_';

export const toUrlTabParam = (role: WorkspaceRole, tab: string): string => {
  if (role === 'inisiator') {
    if (tab === 'kampanye') return 'campaigns';
    if (tab === 'relawan') return 'volunteers';
    if (tab === 'panduan') return 'accountability';
    return 'lpj';
  }
  if (role === 'relawan') {
    if (tab === 'jadwal') return 'my-missions';
    if (tab === 'cari') return 'explore';
    if (tab === 'riwayat') return 'history';
    return 'profile';
  }
  if (tab === 'deadline_extensions') return 'deadline-extensions';
  return tab;
};

export const normalizeTabForRole = (role: WorkspaceRole, rawTab?: string | null): string => {
  const t = String(rawTab || '').trim().toLowerCase();
  if (role === 'inisiator') {
    if (t === 'lpj') return 'lpj';
    if (t === 'volunteers' || t === 'relawan') return 'relawan';
    if (t === 'accountability' || t === 'panduan') return 'panduan';
    return 'kampanye';
  }
  if (role === 'relawan') {
    if (t === 'explore' || t === 'cari') return 'cari';
    if (t === 'history' || t === 'riwayat') return 'riwayat';
    if (t === 'profile' || t === 'profil') return 'profil';
    return 'jadwal';
  }
  if (t === 'deadline-extensions' || t === 'deadline_extensions') return 'deadline_extensions';
  if (
    t === 'initiators' ||
    t === 'audit_lpj' ||
    t === 'transaksi' ||
    t === 'sistem' ||
    t === 'users' ||
    t === 'disbursements' ||
    t === 'reports' ||
    t === 'moderasi'
  ) {
    return t;
  }
  return 'moderasi';
};

export const activeViewToWorkspaceRole = (view: ActiveView): WorkspaceRole | null => {
  if (view === 'inisiator_dashboard') return 'inisiator';
  if (view === 'relawan_dashboard') return 'relawan';
  if (view === 'admin_dashboard') return 'admin';
  return null;
};

export const workspaceRoleToActiveView = (role: WorkspaceRole): ActiveView => {
  if (role === 'admin') return 'admin_dashboard';
  if (role === 'relawan') return 'relawan_dashboard';
  return 'inisiator_dashboard';
};

export const readUrlNavigationState = (): PersistedNavState | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawView = (params.get('view') || '').toLowerCase();
  const rawRole = (params.get('role') || '').toLowerCase();
  const rawTab = params.get('tab');

  if (!rawView && !rawRole) return null;

  if (rawView === 'public') {
    return { view: 'public' };
  }

  let resolvedRole: WorkspaceRole | undefined;
  if (rawRole === 'admin' || rawView === 'admin' || rawView === 'admin_dashboard') {
    resolvedRole = 'admin';
  } else if (rawRole === 'inisiator' || rawView === 'inisiator' || rawView === 'inisiator_dashboard') {
    resolvedRole = 'inisiator';
  } else if (rawRole === 'relawan' || rawView === 'relawan' || rawView === 'relawan_dashboard') {
    resolvedRole = 'relawan';
  }

  if (rawView === 'workspace' || resolvedRole) {
    const finalRole = resolvedRole || 'inisiator';
    return {
      view: 'workspace',
      role: finalRole,
      tab: normalizeTabForRole(finalRole, rawTab),
    };
  }

  return null;
};

export const readStoredNavState = (): PersistedNavState | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.view === 'public') {
      return { view: 'public' };
    }
    if (parsed?.view === 'workspace' && parsed?.role) {
      const role = parsed.role as WorkspaceRole;
      return {
        view: 'workspace',
        role,
        tab: normalizeTabForRole(role, parsed.tab),
      };
    }
  } catch {
    // Abaikan error storage
  }
  return null;
};

export const writeNavStateToUrlAndStorage = (
  activeView: ActiveView,
  tabForView?: string
): void => {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);

  // Jangan mengganggu URL reset password jika sedang ada token reset
  if (params.get('action') === 'reset-password' || params.get('reset_token')) {
    return;
  }

  const workspaceRole = activeViewToWorkspaceRole(activeView);
  let stateToStore: PersistedNavState;

  if (!workspaceRole) {
    params.set('view', 'public');
    params.delete('role');
    params.delete('tab');
    stateToStore = { view: 'public' };
  } else {
    const cleanTab = normalizeTabForRole(workspaceRole, tabForView);
    params.set('view', 'workspace');
    params.set('role', workspaceRole);
    params.set('tab', toUrlTabParam(workspaceRole, cleanTab));
    stateToStore = {
      view: 'workspace',
      role: workspaceRole,
      tab: cleanTab,
    };
  }

  const newSearch = params.toString();
  const nextUrl = `${window.location.pathname}${newSearch ? `?${newSearch}` : ''}${window.location.hash}`;
  window.history.replaceState({}, document.title, nextUrl);

  try {
    localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(stateToStore));
  } catch {
    // Abaikan jika storage penuh/diblokir
  }
};

export const saveLastWorkspaceForUser = (
  userId: string | number | undefined,
  role: UserRole,
  tab: string
): void => {
  if (typeof window === 'undefined' || !userId || role === 'guest') return;
  const workspaceRole: WorkspaceRole =
    role === 'admin' ? 'admin' : role === 'relawan' ? 'relawan' : 'inisiator';
  const normalizedTab = normalizeTabForRole(workspaceRole, tab);

  try {
    localStorage.setItem(
      `${LAST_WORKSPACE_PREFIX}${userId}`,
      JSON.stringify({ role: workspaceRole, tab: normalizedTab })
    );
    if (workspaceRole === 'inisiator' || workspaceRole === 'relawan') {
      localStorage.setItem('actgiving_preferred_role', workspaceRole);
    }
  } catch {
    // Abaikan jika storage diblokir
  }
};

export const getLastWorkspaceForUser = (
  userId: string | number | undefined
): SavedWorkspaceState | null => {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(`${LAST_WORKSPACE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.role === 'admin' || parsed?.role === 'inisiator' || parsed?.role === 'relawan') {
      return {
        role: parsed.role,
        tab: normalizeTabForRole(parsed.role, parsed.tab),
      };
    }
  } catch {
    // Abaikan error JSON/storage
  }
  return null;
};

export const clearNavStorage = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(NAV_STORAGE_KEY);
  } catch {
    // Abaikan
  }
};
