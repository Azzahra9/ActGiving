import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import api from './lib/axios';
import campaignService, { isDummyImageUrl, mapBackendCampaignToFrontend } from './services/campaignService';
import { Campaign, DigitalInvoice, UserProfile, LpjItem, ActiveView, DEFAULT_GUEST_USER, VolunteerStats, PublicStats, VolunteerRegistrationStatus, VolunteerRegistrationEntry, AdminPendingSummary } from './types';
import { DEFAULT_VOLUNTEER_STATS } from './utils/volunteerStats';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { HowItWorks } from './components/HowItWorks';
import { CampaignCatalog } from './components/CampaignCatalog';
import { TransparencyBanner } from './components/TransparencyBanner';
import { ActivityPhotoGallery } from './components/ActivityPhotoGallery';
import { Sidebar } from './components/Sidebar';
import { RelawanDashboardView } from './components/dashboards/RelawanDashboardView';
import { InisiatorDashboardView } from './components/dashboards/InisiatorDashboardView';
import { AdminDashboardView } from './components/dashboards/AdminDashboardView';
import { GuestCheckoutModal } from './components/GuestCheckoutModal';
import { RegisterModal } from './components/RegisterModal';
import { LpjModal } from './components/LpjModal';
import { CreateCampaignModal } from './components/CreateCampaignModal';
import { AuthModal } from './components/AuthModal';
import { ForgotPasswordModal } from './components/ForgotPasswordModal';
import { ResetPasswordModal } from './components/ResetPasswordModal';
import { StandaloneHtmlModal } from './components/StandaloneHtmlModal';
import { WireframeHtmlModal } from './components/WireframeHtmlModal';
import { AdminModerationModal } from './components/AdminModerationModal';
import { RelawanActivityModal } from './components/RelawanActivityModal';
import { InisiatorDashboardModal } from './components/InisiatorDashboardModal';
import { VolunteerModal } from './components/VolunteerModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { CampaignDetailModal } from './components/CampaignDetailModal';
import { ReportCampaignModal } from './components/ReportCampaignModal';
import { ProfilePhotoModal } from './components/ProfilePhotoModal';
import { formatRupiah } from './utils/format';
import {
  AdminTab,
  InisiatorTab,
  RelawanTab,
  WorkspaceRole,
  activeViewToWorkspaceRole,
  getLastWorkspaceForUser,
  normalizeTabForRole,
  readStoredNavState,
  readUrlNavigationState,
  saveLastWorkspaceForUser,
  workspaceRoleToActiveView,
  writeNavStateToUrlAndStorage,
} from './utils/navigationPersistence';
import { HeartHandshake, ShieldCheck, CheckCircle2, ArrowUpRight, LayoutDashboard, X } from 'lucide-react';

export default function App() {
  const { user: authUser, setUser: setAuthUser, isLoading: isAuthLoading } = useAuth();
  
  // Current Active Actor Session (SRS Dual-Role & Multi-Actor Architecture)
  const [currentUser, setCurrentUser] = useState<UserProfile>(authUser || DEFAULT_GUEST_USER);

  // Sync state if authUser changes
  useEffect(() => {
    if (authUser) {
      setCurrentUser(authUser);
    }
  }, [authUser]);
  
  // Dedicated Role-Based Dashboard View Mode
  const [activeView, setActiveView] = useState<ActiveView>('public');
  const hasHydratedNavRef = useRef(false);

  // Responsive Sidebar States
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCollapsedDesktop, setIsCollapsedDesktop] = useState(false);

  // Active sub-tab states for each role (controlled via Role-Specific Sidebar)
  const [relawanTab, setRelawanTab] = useState<RelawanTab>('jadwal');
  const [inisiatorTab, setInisiatorTab] = useState<InisiatorTab>('kampanye');
  const [adminTab, setAdminTab] = useState<AdminTab>('moderasi');

  const applyTabForRole = useCallback((role: WorkspaceRole, tab?: string | null) => {
    const cleanTab = normalizeTabForRole(role, tab);
    if (role === 'inisiator') {
      setInisiatorTab(cleanTab as InisiatorTab);
    } else if (role === 'relawan') {
      setRelawanTab(cleanTab as RelawanTab);
    } else {
      setAdminTab(cleanTab as AdminTab);
    }
  }, []);

  const getCurrentTabForView = useCallback(
    (view: ActiveView): string | undefined => {
      if (view === 'inisiator_dashboard') return inisiatorTab;
      if (view === 'relawan_dashboard') return relawanTab;
      if (view === 'admin_dashboard') return adminTab;
      return undefined;
    },
    [inisiatorTab, relawanTab, adminTab]
  );
  const [volunteerStats, setVolunteerStats] = useState<VolunteerStats>(DEFAULT_VOLUNTEER_STATS);
  const [volunteerStatusMap, setVolunteerStatusMap] = useState<Record<string, VolunteerRegistrationStatus>>({});
  const [volunteerRegistrations, setVolunteerRegistrations] = useState<VolunteerRegistrationEntry[]>([]);
  const [volunteerSuccessToast, setVolunteerSuccessToast] = useState<string | null>(null);
  const [pendingVolunteersCount, setPendingVolunteersCount] = useState<number>(0);
  const [pendingLpjCount, setPendingLpjCount] = useState<number>(0);
  const [adminSummary, setAdminSummary] = useState<AdminPendingSummary | undefined>(undefined);
  const [isProfilePhotoOpen, setIsProfilePhotoOpen] = useState<boolean>(false);

  const handleUpdateUserAvatar = useCallback(
    (newAvatarUrl: string | undefined) => {
      setCurrentUser((prev) => {
        const updated = { ...prev, avatarUrl: newAvatarUrl };
        setAuthUser(updated);
        return updated;
      });
    },
    [setAuthUser]
  );

  const fetchAdminSummary = useCallback(async () => {
    try {
      const res = await api.get('/admin/summary');
      const d = res?.data?.data;
      if (d && typeof d === 'object') {
        setAdminSummary({
          pending_campaigns: Number(d.pending_campaigns ?? 0),
          pending_disbursements: Number(d.pending_disbursements ?? 0),
          pending_lpjs: Number(d.pending_lpjs ?? 0),
          pending_deadline_extensions: Number(d.pending_deadline_extensions ?? 0),
          pending_reports: Number(d.pending_reports ?? 0),
        });
      }
    } catch {
      // Abaikan jika bukan admin atau belum terautentikasi
    }
  }, []);

  const fetchMyVolunteerRegistrations = useCallback(async () => {
    try {
      const regRes = await api.get('/my-volunteer-registrations', { params: { per_page: 50 } });
      const regItems = regRes?.data?.data?.data || regRes?.data?.data || [];
      if (Array.isArray(regItems)) {
        const nextMap: Record<string, VolunteerRegistrationStatus> = {};
        const mappedEntries: VolunteerRegistrationEntry[] = [];
        regItems.forEach((r: any) => {
          const cid = r?.campaign_id ?? r?.campaign?.id;
          const st = String(r.status || 'pending').toLowerCase() as VolunteerRegistrationStatus;
          if (cid != null) {
            nextMap[String(cid)] = st;
          }
          if (r && r.campaign) {
            mappedEntries.push({
              id: r.id,
              campaign_id: r.campaign_id ?? r.campaign.id,
              status: st,
              skills: r.skills,
              created_at: r.created_at,
              campaign: mapBackendCampaignToFrontend(r.campaign),
            });
          }
        });
        setVolunteerStatusMap(nextMap);
        setVolunteerRegistrations(mappedEntries);
      }
    } catch {
      // Abaikan jika belum terautentikasi
    }
  }, []);

  useEffect(() => {
    if (currentUser.role === 'guest') {
      setVolunteerStats(DEFAULT_VOLUNTEER_STATS);
      setVolunteerStatusMap({});
      setVolunteerRegistrations([]);
      setPendingVolunteersCount(0);
      setPendingLpjCount(0);
      setAdminSummary(undefined);
    } else {
      fetchMyVolunteerRegistrations();
      if (currentUser.role === 'admin') {
        fetchAdminSummary();
      } else {
        setAdminSummary(undefined);
      }
    }
  }, [currentUser.id, currentUser.role, fetchMyVolunteerRegistrations, fetchAdminSummary]);

  // Global Application State (REST API & Real Data)
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState<boolean>(true);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [totalDonationRp, setTotalDonationRp] = useState<number>(0);
  const [totalVolunteers, setTotalVolunteers] = useState<number>(0);
  const [completedPrograms, setCompletedPrograms] = useState<number>(0);
  const [publicStats, setPublicStats] = useState<PublicStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
  const [isCatalogExpanded, setIsCatalogExpanded] = useState<boolean>(false);
  const [isLiveTransparencyOpen, setIsLiveTransparencyOpen] = useState<boolean>(false);

  const fetchPublicStats = useCallback(async () => {
    setIsLoadingStats(true);
    try {
      const stats = await campaignService.getPublicStats();
      if (stats) {
        setPublicStats(stats);
        setTotalDonationRp(stats.total_donations_rp ?? 0);
        setTotalVolunteers(stats.total_active_volunteers ?? 0);
        setCompletedPrograms(stats.completed_programs_count ?? 0);
      }
    } catch (err) {
      console.warn('Gagal memuat statistik publik dari backend API:', err);
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  // Fetch real campaigns from Laravel REST API (GET /api/campaigns)
  const fetchCampaigns = useCallback(async () => {
    setIsLoadingCampaigns(true);
    setCampaignError(null);
    try {
      const data = await campaignService.getCampaigns();
      const validCampaigns = Array.isArray(data) ? data : [];

      setCampaigns((prev) => {
        // Pertahankan kampanye baru yang masih berstatus pending dari sesi lokal jika belum masuk di response active
        const pendingLocal = prev.filter(
          (c) => c.status === 'pending_approval' || c.status === 'pending'
        );
        const validIds = new Set(validCampaigns.map((c) => c.id));
        const retained = pendingLocal.filter((c) => !validIds.has(c.id));
        const merged = [...retained, ...validCampaigns];
        // Filter unik agar tidak ada duplikasi ID kampanye
        return merged.filter((item, index, self) => index === self.findIndex((t) => t.id === item.id));
      });
      const dynamicDonations = validCampaigns.reduce((acc, c) => acc + (c.collectedFunds || 0), 0);
      const dynamicVolunteers = validCampaigns.reduce((acc, c) => acc + (c.filledVolunteers || 0), 0);
      const dynamicCompleted = validCampaigns.filter(c => c.status === 'completed' || c.status === 'closed').length;
      setTotalDonationRp((prev) => Math.max(prev, dynamicDonations));
      setTotalVolunteers((prev) => Math.max(prev, dynamicVolunteers));
      setCompletedPrograms((prev) => Math.max(prev, dynamicCompleted));
    } catch (err: any) {
      console.warn('Gagal memuat kampanye dari backend API:', err);
      setCampaignError('Tidak dapat terhubung ke server ActGiving saat ini. Silakan coba muat ulang beberapa saat lagi.');
      setCampaigns([]);
      setTotalDonationRp(0);
      setTotalVolunteers(0);
      setCompletedPrograms(0);
    } finally {
      setIsLoadingCampaigns(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaigns();
    fetchPublicStats();
  }, [fetchCampaigns, fetchPublicStats]);

  // Multi-Filter Search States (SRS Subbab 2.3 Point 2)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('Semua Kota');
  const [selectedCategory, setSelectedCategory] = useState('Semua Kategori');
  const [selectedMode, setSelectedMode] = useState('all');

  // Modal Context States
  const [checkoutCampaign, setCheckoutCampaign] = useState<Campaign | null>(null);
  const [volunteerCampaign, setVolunteerCampaign] = useState<Campaign | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [lpjCampaign, setLpjCampaign] = useState<Campaign | null>(null);
  const [detailCampaign, setDetailCampaign] = useState<Campaign | null>(null);
  const [reportCampaign, setReportCampaign] = useState<Campaign | null>(null);
  const [reportSuccessToast, setReportSuccessToast] = useState<string | null>(null);
  const [campaignSuccessToast, setCampaignSuccessToast] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [campaignToEdit, setCampaignToEdit] = useState<Campaign | null>(null);

  const handleReportSuccess = useCallback((message: string) => {
    setReportSuccessToast(message);
    setTimeout(() => {
      setReportSuccessToast((prev) => (prev === message ? null : prev));
    }, 6000);
  }, []);

  const handleCampaignSuccess = useCallback((message: string) => {
    setCampaignSuccessToast(message);
    setTimeout(() => {
      setCampaignSuccessToast((prev) => (prev === message ? null : prev));
    }, 8000);
  }, []);

  const handleOpenCreateCampaign = () => {
    setCampaignToEdit(null);
    setIsCreateOpen(true);
  };

  const handleOpenEditCampaign = (camp: Campaign) => {
    setCampaignToEdit(camp);
    setIsCreateOpen(true);
  };

  const handleUpdateCampaign = (updated: Campaign) => {
    const cleanUpdated =
      updated.imageUrl && isDummyImageUrl(updated.imageUrl)
        ? { ...updated, imageUrl: undefined }
        : updated;
    setCampaigns((prev) => {
      const exists = prev.some((c) => c.id === cleanUpdated.id);
      return exists
        ? prev.map((c) => (c.id === cleanUpdated.id ? cleanUpdated : c))
        : [cleanUpdated, ...prev];
    });
    fetchCampaigns();
  };

  const handleDeleteCampaign = (campaignId: string) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
  };
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [resetPasswordData, setResetPasswordData] = useState<{ token: string; email: string }>({ token: '', email: '' });

  // Auto-detect link reset kata sandi dari parameter URL (AUTH-03 / FR-05)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token') || urlParams.get('reset_token');
    const email = urlParams.get('email');
    const action = urlParams.get('action');

    if (token || action === 'reset-password') {
      setResetPasswordData({
        token: token || '',
        email: email || '',
      });
      setIsResetPasswordOpen(true);
    }
  }, []);

  // Hydrate posisi halaman, role, & tab aktif setelah autentikasi selesai dimuat (tahan refresh F5)
  useEffect(() => {
    if (isAuthLoading || hasHydratedNavRef.current) return;

    const effectiveUser = authUser || currentUser;
    if (!effectiveUser || effectiveUser.role === 'guest') {
      setActiveView('public');
      hasHydratedNavRef.current = true;
      return;
    }

    const urlNav = readUrlNavigationState();
    const storedNav = readStoredNavState();
    const targetNav = urlNav ?? storedNav;
    const savedWorkspace = getLastWorkspaceForUser(effectiveUser.id);
    const defaultRole: WorkspaceRole =
      effectiveUser.role === 'admin'
        ? 'admin'
        : effectiveUser.role === 'relawan'
          ? 'relawan'
          : 'inisiator';

    if (savedWorkspace && (savedWorkspace.role !== 'admin' || effectiveUser.role === 'admin')) {
      applyTabForRole(savedWorkspace.role, savedWorkspace.tab);
    }

    if (targetNav?.view === 'public') {
      setActiveView('public');
    } else if (targetNav?.view === 'workspace' && targetNav.role) {
      let targetRole = targetNav.role;
      if (targetRole === 'admin' && effectiveUser.role !== 'admin') {
        targetRole = savedWorkspace && savedWorkspace.role !== 'admin' ? savedWorkspace.role : defaultRole;
      }

      if (effectiveUser.role !== 'admin' && effectiveUser.role !== targetRole) {
        const syncedUser: UserProfile = { ...effectiveUser, role: targetRole };
        setCurrentUser(syncedUser);
        setAuthUser(syncedUser);
      }

      applyTabForRole(targetRole, targetNav.tab ?? (savedWorkspace?.role === targetRole ? savedWorkspace.tab : undefined));
      setActiveView(workspaceRoleToActiveView(targetRole));
    } else {
      setActiveView('public');
    }

    hasHydratedNavRef.current = true;
  }, [isAuthLoading, authUser, currentUser, applyTabForRole, setAuthUser]);

  // Sinkronkan activeView, role, dan tab aktif ke URL query params & localStorage
  useEffect(() => {
    if (isAuthLoading || !hasHydratedNavRef.current) return;

    if (currentUser.role === 'guest') {
      if (activeView !== 'public') {
        setActiveView('public');
        return;
      }
      writeNavStateToUrlAndStorage('public');
      return;
    }

    const currentTab = getCurrentTabForView(activeView);
    writeNavStateToUrlAndStorage(activeView, currentTab);

    const workspaceRole = activeViewToWorkspaceRole(activeView);
    if (workspaceRole) {
      saveLastWorkspaceForUser(currentUser.id, workspaceRole, currentTab || '');
    }
  }, [
    isAuthLoading,
    activeView,
    inisiatorTab,
    relawanTab,
    adminTab,
    currentUser.id,
    currentUser.role,
    getCurrentTabForView,
  ]);
  const [isSourceOpen, setIsSourceOpen] = useState(false);
  const [sourceModalMode, setSourceModalMode] = useState<'hifi' | 'wireframe'>('hifi');

  const handleOpenSourceModal = (mode: 'hifi' | 'wireframe' = 'hifi') => {
    setSourceModalMode(mode);
    setIsSourceOpen(true);
  };
  const [isWireframeOpen, setIsWireframeOpen] = useState(false);

  // Dedicated Actor Dashboard Modals (as fallback or popup inspection)
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isRelawanOpen, setIsRelawanOpen] = useState(false);
  const [isInisiatorOpen, setIsInisiatorOpen] = useState(false);

  // Actor Switching with Automatic Dashboard Transition & Last Workspace Tab Restoration
  const handleSelectUser = (user: UserProfile) => {
    setCurrentUser(user);
    setAuthUser(user);
    if (user.role === 'guest') {
      setActiveView('public');
      return;
    }

    const targetRole: WorkspaceRole =
      user.role === 'admin' ? 'admin' : user.role === 'relawan' ? 'relawan' : 'inisiator';
    const savedWorkspace = getLastWorkspaceForUser(user.id);
    const restoredTab =
      savedWorkspace && savedWorkspace.role === targetRole
        ? savedWorkspace.tab
        : targetRole === 'inisiator'
          ? inisiatorTab
          : targetRole === 'relawan'
            ? relawanTab
            : adminTab;

    applyTabForRole(targetRole, restoredTab);
    setActiveView(workspaceRoleToActiveView(targetRole));
    saveLastWorkspaceForUser(user.id, targetRole, restoredTab);
  };

  // Kembalikan pengguna dari Katalog Publik ke Workspace & Tab terakhirnya (tanpa mengubah role Inisiator ke Relawan)
  const handleReturnToWorkspace = useCallback(() => {
    if (currentUser.role === 'guest') {
      setIsAuthOpen(true);
      return;
    }

    const fallbackRole: WorkspaceRole =
      currentUser.role === 'admin' ? 'admin' : currentUser.role === 'relawan' ? 'relawan' : 'inisiator';
    const savedWorkspace = getLastWorkspaceForUser(currentUser.id);
    let targetRole: WorkspaceRole = savedWorkspace?.role ?? fallbackRole;

    if (targetRole === 'admin' && currentUser.role !== 'admin') {
      targetRole = fallbackRole;
    }

    if (currentUser.role !== targetRole && currentUser.role !== 'admin') {
      const updatedUser: UserProfile = { ...currentUser, role: targetRole };
      setCurrentUser(updatedUser);
      setAuthUser(updatedUser);
    }

    if (savedWorkspace && savedWorkspace.role === targetRole) {
      applyTabForRole(targetRole, savedWorkspace.tab);
    }
    setActiveView(workspaceRoleToActiveView(targetRole));
  }, [currentUser, setAuthUser, applyTabForRole]);

  // Filter calculation (Catalog strictly displays approved 'active' campaigns only)
  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      // Lapis pengaman: Hanya kampanye berstatus 'active' yang boleh tampil di katalog publik
      if (c.status !== 'active') {
        return false;
      }

      // Keyword
      const matchKeyword = !searchQuery.trim() || 
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.initiatorName.toLowerCase().includes(searchQuery.toLowerCase());

      // City
      const matchCity = selectedCity === 'Semua Kota' || c.locationCity.toLowerCase() === selectedCity.toLowerCase();

      // Category
      const matchCategory = selectedCategory === 'Semua Kategori' || c.category === selectedCategory;

      // Mode
      const matchMode = selectedMode === 'all' || c.mode === selectedMode;

      return matchKeyword && matchCity && matchCategory && matchMode;
    }).filter((item, index, self) => index === self.findIndex((t) => t.id === item.id));
  }, [campaigns, searchQuery, selectedCity, selectedCategory, selectedMode]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim() !== '') count++;
    if (selectedCity !== 'Semua Kota') count++;
    if (selectedCategory !== 'Semua Kategori') count++;
    if (selectedMode !== 'all') count++;
    return count;
  }, [searchQuery, selectedCity, selectedCategory, selectedMode]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCity('Semua Kota');
    setSelectedCategory('Semua Kategori');
    setSelectedMode('all');
  };

  // Atomic State Mutation for Donations (UC-01 Happy Path Langkah 9 & NFR-04)
  const handleDonationSuccess = (campaignId: string, amount: number, invoice: DigitalInvoice) => {
    // 1. Mutate Campaign target & collected funds
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === campaignId) {
          return {
            ...c,
            collectedFunds: (c.collectedFunds || 0) + amount,
          };
        }
        return c;
      })
    );

    // 2. Mutate Global Live Counter & PublicStats
    setTotalDonationRp((prev) => prev + amount);
    setPublicStats((prev) =>
      prev
        ? {
            ...prev,
            total_donations_rp: (prev.total_donations_rp || 0) + amount,
          }
        : prev
    );
    fetchPublicStats();
  };

  // Atomic State Mutation for Volunteer Registration (UC-02)
  const handleVolunteerSuccess = (campaignId: string, status: VolunteerRegistrationStatus = 'pending') => {
    setVolunteerStatusMap((prev) => ({
      ...prev,
      [String(campaignId)]: status,
    }));

    if (status === 'accepted' || status === 'approved') {
      setCampaigns((prev) =>
        prev.map((c) => {
          if (c.id === campaignId) {
            return {
              ...c,
              filledVolunteers: (c.filledVolunteers || 0) + 1,
            };
          }
          return c;
        })
      );
      setTotalVolunteers((prev) => prev + 1);
      setPublicStats((prev) =>
        prev
          ? {
              ...prev,
              total_active_volunteers: (prev.total_active_volunteers || 0) + 1,
            }
          : prev
      );
    }

    fetchPublicStats();
    fetchMyVolunteerRegistrations();

    setCurrentUser((prev) => ({
      ...prev,
      joinedCampaignIds: Array.from(new Set([...(prev.joinedCampaignIds || []), campaignId]))
    }));

    const notice =
      'Pendaftaran misi berhasil dikirim! Status kamu saat ini: Menunggu Persetujuan Inisiator. Kamu akan mendapat akses jadwal & QR presensi setelah disetujui.';
    setVolunteerSuccessToast(notice);
    setTimeout(() => {
      setVolunteerSuccessToast((prev) => (prev === notice ? null : prev));
    }, 7000);
  };

  // Inisiasi Kampanye Baru (FR-06)
  const handleAddCampaign = (newCamp: Campaign) => {
    const cleanCamp =
      newCamp.imageUrl && isDummyImageUrl(newCamp.imageUrl)
        ? { ...newCamp, imageUrl: undefined }
        : newCamp;

    setCampaigns((prev) => [cleanCamp, ...prev]);
    setCurrentUser((prev) => ({
      ...prev,
      managedCampaignIds: Array.from(new Set([...(prev.managedCampaignIds || []), newCamp.id]))
    }));
    // Re-fetch backend list to keep in sync
    fetchCampaigns();
  };

  // Admin Moderasi (UC-03 / FR-07)
  const handleApproveCampaign = (campaignId: string) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, status: 'active' } : c))
    );
  };

  const handleRejectCampaign = (campaignId: string) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, status: 'rejected' } : c))
    );
  };

  // Inisiator Upload LPJ Baru (FR-12)
  const handleAddLpj = (campaignId: string, newLpj: LpjItem) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === campaignId) {
          const filtered = (c.lpjReports || []).filter((r) => r.id !== newLpj.id);
          return {
            ...c,
            lpjReports: [newLpj, ...filtered]
          };
        }
        return c;
      })
    );
  };

  // Inisiator Update LPJ
  const handleUpdateLpj = (campaignId: string, updatedLpj: LpjItem) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === campaignId) {
          return {
            ...c,
            lpjReports: (c.lpjReports || []).map((r) => (r.id === updatedLpj.id ? updatedLpj : r))
          };
        }
        return c;
      })
    );
  };

  // Inisiator Delete LPJ
  const handleDeleteLpj = (campaignId: string, lpjId: string) => {
    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === campaignId) {
          return {
            ...c,
            lpjReports: (c.lpjReports || []).filter((r) => r.id !== lpjId)
          };
        }
        return c;
      })
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-blue-100 selection:text-blue-900 flex flex-col lg:flex-row">
      
      {/* 0. Responsive Role-Specific Sidebar Navigation (Only on Role Dashboards, Not on Public Landing Page) */}
      {activeView !== 'public' && (
        <Sidebar
          currentUser={currentUser}
          activeView={activeView}
          onNavigateView={(view, anchorId) => {
            setActiveView(view);
            if (anchorId && view === 'public') {
              setTimeout(() => {
                const el = document.getElementById(anchorId);
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }
          }}
          relawanTab={relawanTab}
          onSelectRelawanTab={(tab) => {
            setRelawanTab(tab);
            setActiveView('relawan_dashboard');
          }}
          inisiatorTab={inisiatorTab}
          onSelectInisiatorTab={(tab) => {
            setInisiatorTab(tab);
            setActiveView('inisiator_dashboard');
          }}
          adminTab={adminTab}
          onSelectAdminTab={(tab) => {
            setAdminTab(tab);
            setActiveView('admin_dashboard');
          }}
          campaigns={campaigns}
          volunteerStats={volunteerStats}
          pendingVolunteersCount={pendingVolunteersCount}
          pendingLpjCount={pendingLpjCount}
          adminSummary={adminSummary}
          onOpenCreateCampaign={handleOpenCreateCampaign}
          onOpenAuth={() => setIsAuthOpen(true)}
          onOpenSourceModal={() => setIsSourceOpen(true)}
          onSelectUser={handleSelectUser}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          isCollapsedDesktop={isCollapsedDesktop}
          onToggleCollapseDesktop={() => setIsCollapsedDesktop((prev) => !prev)}
        />
      )}

      {/* Main App Workspace (Full Width on Landing Page, Padded on Dashboard Views) */}
      <div 
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          activeView === 'public'
            ? 'w-full'
            : (isCollapsedDesktop ? 'lg:pl-20' : 'lg:pl-68')
        }`}
      >
        {/* 1. Header Navigasi Terpadu Multi-Aktor with Sidebar Trigger */}
        <Header
          currentUser={currentUser}
          activeView={activeView}
          onNavigateView={setActiveView}
          onOpenCreateCampaign={handleOpenCreateCampaign}
          onOpenAuth={() => setIsAuthOpen(true)}
          onOpenSourceModal={() => handleOpenSourceModal('hifi')}
          onOpenWireframeModal={() => handleOpenSourceModal('wireframe')}
          onOpenAdminPanel={() => setActiveView('admin_dashboard')}
          onOpenRelawanActivity={() => setActiveView('relawan_dashboard')}
          onOpenInisiatorDashboard={() => setActiveView('inisiator_dashboard')}
          onReturnToWorkspace={handleReturnToWorkspace}
          onExploreCatalog={() => {
            setActiveView('public');
            setIsCatalogExpanded(true);
            setTimeout(() => {
              const el = document.getElementById('katalog-aksi');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }, 80);
          }}
          onOpenLiveTransparency={() => setIsLiveTransparencyOpen(true)}
          onSelectUser={handleSelectUser}
          onOpenProfilePhotoModal={() => setIsProfilePhotoOpen(true)}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          isCollapsedDesktop={isCollapsedDesktop}
          onToggleCollapseDesktop={() => setIsCollapsedDesktop((prev) => !prev)}
        />

        {/* Dynamic View Content */}
        <main className="flex-1 min-w-0">
          {/* VIEW CONDITIONAL: DEDICATED ROLE DASHBOARD OR PUBLIC PORTAL */}
          {activeView === 'relawan_dashboard' && (
            <RelawanDashboardView
              currentUser={currentUser}
              campaigns={campaigns}
              onExplorePublic={() => setActiveView('public')}
              onOpenVolunteerModal={(camp) => setVolunteerCampaign(camp)}
              onOpenLpjModal={(camp) => setLpjCampaign(camp)}
              onRegistrationUpdated={fetchMyVolunteerRegistrations}
              activeTab={relawanTab}
              onTabChange={setRelawanTab}
              onStatsChange={setVolunteerStats}
              onAvatarUpdated={handleUpdateUserAvatar}
            />
          )}

          {activeView === 'inisiator_dashboard' && (
            <ErrorBoundary fallbackTitle="Kendala pada Dashboard Inisiator">
              <InisiatorDashboardView
                currentUser={currentUser}
                campaigns={campaigns}
                onExplorePublic={() => setActiveView('public')}
                onOpenCreateCampaign={handleOpenCreateCampaign}
                onEditCampaign={handleOpenEditCampaign}
                onDeleteCampaign={handleDeleteCampaign}
                onAddLpj={handleAddLpj}
                onUpdateLpj={handleUpdateLpj}
                onDeleteLpj={handleDeleteLpj}
                onOpenLpjModal={(camp) => setLpjCampaign(camp)}
                activeTab={inisiatorTab}
                onTabChange={setInisiatorTab}
                onPendingVolunteersCountChange={setPendingVolunteersCount}
                onPendingLpjCountChange={setPendingLpjCount}
              />
            </ErrorBoundary>
          )}

          {activeView === 'admin_dashboard' && (
            <AdminDashboardView
              currentUser={currentUser}
              campaigns={campaigns}
              onExplorePublic={() => setActiveView('public')}
              onApproveCampaign={handleApproveCampaign}
              onRejectCampaign={handleRejectCampaign}
              onOpenLpjModal={(camp) => setLpjCampaign(camp)}
              onRefreshCampaigns={fetchCampaigns}
              adminSummary={adminSummary}
              onRefreshAdminSummary={fetchAdminSummary}
              activeTab={adminTab}
              onTabChange={setAdminTab}
            />
          )}

          {activeView === 'public' && (
            <>
              {/* Notification Banner when browsing public catalog with a logged-in actor */}
              {currentUser.role !== 'guest' && (
                <div className="bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#112B63] border-b border-blue-800/60 text-white py-2.5 px-4">
                  <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-sky-400"></span>
                      <span>
                        Masuk sebagai: <strong>{currentUser.name}</strong> ({currentUser.role.toUpperCase()})
                      </span>
                      <span className="text-blue-300/60">•</span>
                      <span className="text-blue-200">Anda sedang melihat Beranda & Katalog Publik</span>
                    </div>

                    <button
                      onClick={handleReturnToWorkspace}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1D63ED] hover:bg-blue-500 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Kembali ke Workspace {currentUser.role.toUpperCase()} ➔</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Hero Section Asimetris + 4 Kartu Metrik Mengambang */}
              <HeroSection
                campaigns={campaigns}
                publicStats={publicStats}
                totalDonationRp={totalDonationRp}
                totalVolunteers={totalVolunteers}
                isLoadingStats={isLoadingStats}
                onViewLpj={(camp) => setLpjCampaign(camp)}
                onDetailClick={(camp) => setDetailCampaign(camp)}
                onOpenLiveTransparency={() => setIsLiveTransparencyOpen(true)}
              />

              {/* 3. Section Kampanye Terbaru & Eksplorasi Katalog */}
              <CampaignCatalog
                campaigns={filteredCampaigns}
                volunteerStatusMap={volunteerStatusMap}
                volunteerRegistrations={volunteerRegistrations}
                isLoading={isLoadingCampaigns}
                error={campaignError}
                onRetry={() => {
                  fetchCampaigns();
                  fetchPublicStats();
                }}
                onDonateClick={(camp) => setCheckoutCampaign(camp)}
                onVolunteerClick={(camp) => setVolunteerCampaign(camp)}
                onGoToVolunteerSchedule={() => {
                  setActiveView('relawan_dashboard');
                  setRelawanTab('jadwal');
                }}
                onViewLpjClick={(camp) => setLpjCampaign(camp)}
                onDetailClick={(camp) => setDetailCampaign(camp)}
                onReportClick={(camp) => setReportCampaign(camp)}
                onResetFilters={handleResetFilters}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                selectedCity={selectedCity}
                onSelectCity={setSelectedCity}
                selectedMode={selectedMode}
                onSelectMode={setSelectedMode}
                isExpanded={isCatalogExpanded}
                onToggleExpanded={setIsCatalogExpanded}
              />

              {/* 4. Banner Gelap Transparansi Terpadu & Modal Transparansi Live */}
              <TransparencyBanner
                publicStats={publicStats}
                campaigns={campaigns}
                onViewLpj={(camp) => setLpjCampaign(camp)}
                isLiveModalOpen={isLiveTransparencyOpen}
                onOpenLiveModal={() => setIsLiveTransparencyOpen(true)}
                onCloseLiveModal={() => setIsLiveTransparencyOpen(false)}
              />

              {/* 5. Dokumentasi Foto Kegiatan Lapangan & LPJ Digital Terhubung */}
              <ActivityPhotoGallery
                campaigns={campaigns}
                onViewLpj={(camp) => setLpjCampaign(camp)}
              />

              {/* 6. Seksi Cara Kerja ActGiving (3 Tab Peran & 4 Langkah Interaktif) */}
              <HowItWorks
                onOpenCreateCampaign={() => setIsCreateOpen(true)}
                onOpenAuth={() => setIsAuthOpen(true)}
                onTryDonate={() => {
                  const openFundCamp = campaigns.find(
                    (c) =>
                      c.status === 'active' &&
                      (c.mode === 'dana' || c.mode === 'keduanya') &&
                      c.isDonationOpen !== false &&
                      !c.isDonationClosed
                  );
                  if (openFundCamp) {
                    setCheckoutCampaign(openFundCamp);
                  } else {
                    setSelectedMode('dana');
                    setIsCatalogExpanded(true);
                    const el = document.getElementById('katalog-aksi');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                onExploreVolunteer={() => {
                  setSelectedMode('relawan');
                  setIsCatalogExpanded(true);
                  const el = document.getElementById('katalog-aksi');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            </>
          )}
        </main>

        {/* ========================================================= */}
        {/* FOOTER: HANYA TAMPIL DI HOMEPAGE PUBLIC VIEW              */}
        {/* ========================================================= */}
        {activeView === 'public' && (
          <Footer
            currentUser={currentUser}
            totalDonationRp={totalDonationRp}
            totalVolunteers={totalVolunteers}
            formatRupiah={formatRupiah}
            onOpenCreateCampaign={() => setIsCreateOpen(true)}
            onOpenAuth={() => setIsAuthOpen(true)}
            onNavigateView={setActiveView}
            onExploreCatalog={() => {
              setSelectedCategory('Semua Kategori');
              setSelectedMode('all');
              setIsCatalogExpanded(true);
              setTimeout(() => {
                const el = document.getElementById('katalog-aksi');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }, 60);
            }}
            onFilterCategory={(keywords) => {
              const matched = campaigns.find((c) =>
                c.status === 'active' &&
                keywords.some((kw) => (c.category || '').toLowerCase().includes(kw.toLowerCase()))
              );
              setSelectedCategory(matched ? matched.category : keywords[0]);
              setIsCatalogExpanded(true);
              setTimeout(() => {
                const el = document.getElementById('katalog-aksi');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }, 60);
            }}
            onExploreVolunteer={() => {
              setSelectedMode('relawan');
              setIsCatalogExpanded(true);
              setTimeout(() => {
                const el = document.getElementById('katalog-aksi');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }, 60);
            }}
            onOpenLiveTransparency={() => setIsLiveTransparencyOpen(true)}
          />
        )}
      </div>

      {/* MODAL 1: Guest Checkout (SRS Subbab 4.1 UC-01 & FR-01, FR-02, FR-03, E1, E2) */}
      <GuestCheckoutModal
        campaign={checkoutCampaign}
        isOpen={!!checkoutCampaign}
        onClose={() => setCheckoutCampaign(null)}
        onDonationSuccess={handleDonationSuccess}
        currentUser={currentUser}
      />

      {/* MODAL 2: Modal Registrasi Akun Umum / Dual-Role (RegisterModal) */}
      <RegisterModal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        currentUser={currentUser}
        initialTab="register"
        initialRole="relawan"
        onSelectUser={(user) => {
          setCurrentUser(user);
          setIsRegisterOpen(false);
        }}
      />

      {/* MODAL 3: LPJ Transparency Timeline (SRS Subbab 4.3 & FR-12) */}
      <ErrorBoundary fallbackTitle="Kendala pada Linimasa LPJ">
        <LpjModal
          campaign={lpjCampaign}
          isOpen={!!lpjCampaign}
          onClose={() => setLpjCampaign(null)}
        />
      </ErrorBoundary>

      {/* MODAL 4: Create Campaign Multi-Option (SRS Subbab 2.2 & FR-06) */}
      <CreateCampaignModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setCampaignToEdit(null);
        }}
        onAddCampaign={handleAddCampaign}
        onUpdateCampaign={handleUpdateCampaign}
        onCampaignSuccess={handleCampaignSuccess}
        campaignToEdit={campaignToEdit}
        currentUser={currentUser}
        onSwitchToInisiator={() => setIsAuthOpen(true)}
      />

      {/* MODAL 5: Dual-Role Authentication (SRS Subbab 2.1 & FR-04) */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        currentUser={currentUser}
        onSelectUser={handleSelectUser}
        onOpenForgotPassword={() => {
          setIsAuthOpen(false);
          setIsForgotPasswordOpen(true);
        }}
      />

      {/* MODAL AUTH-03: Lupa Kata Sandi (FR-05) */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        onOpenLogin={() => {
          setIsForgotPasswordOpen(false);
          setIsAuthOpen(true);
        }}
        onOpenResetPassword={(email, token) => {
          setIsForgotPasswordOpen(false);
          setResetPasswordData({ email, token });
          setIsResetPasswordOpen(true);
        }}
      />

      {/* MODAL AUTH-03: Reset Kata Sandi Baru (FR-05) */}
      <ResetPasswordModal
        isOpen={isResetPasswordOpen}
        onClose={() => setIsResetPasswordOpen(false)}
        initialToken={resetPasswordData.token}
        initialEmail={resetPasswordData.email}
        onSuccess={() => {
          setIsResetPasswordOpen(false);
          setIsAuthOpen(true);
        }}
      />

      {/* MODAL 6: Standalone HTML Code Modal (Desain Berwarna Hi-Fi) */}
      <StandaloneHtmlModal
        isOpen={isSourceOpen}
        onClose={() => setIsSourceOpen(false)}
      />

      {/* MODAL 6B: Wireframe HTML Code Modal (Sketsa Kasar Lo-Fi Tanpa Warna) */}
      <WireframeHtmlModal
        isOpen={isWireframeOpen}
        onClose={() => setIsWireframeOpen(false)}
      />

      {/* MODAL 7: Panel Moderasi Admin (SRS Subbab 4.3 UC-03 & FR-07) */}
      <AdminModerationModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        campaigns={campaigns}
        onApproveCampaign={handleApproveCampaign}
        onRejectCampaign={handleRejectCampaign}
      />

      {/* MODAL 8: Aktivitas Relawan Saya (SRS UC-02 / FR-09) */}
      <RelawanActivityModal
        isOpen={isRelawanOpen}
        onClose={() => setIsRelawanOpen(false)}
        currentUser={currentUser}
        campaigns={campaigns}
        onExploreCampaigns={() => {
          setActiveView('public');
          setTimeout(() => {
            const el = document.getElementById('katalog-aksi');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }, 100);
        }}
      />

      {/* MODAL 9: Dashboard Inisiator & Upload LPJ (SRS FR-06 / FR-12) */}
      <ErrorBoundary fallbackTitle="Kendala pada Dashboard Inisiator & Form Upload LPJ">
        <InisiatorDashboardModal
          isOpen={isInisiatorOpen}
          onClose={() => setIsInisiatorOpen(false)}
          currentUser={currentUser}
          campaigns={campaigns}
          onCreateNewCampaign={() => setIsCreateOpen(true)}
          onAddLpj={handleAddLpj}
        />
      </ErrorBoundary>

      {/* MODAL 10: Detail Kampanye Publik (termasuk Bagikan & Laporkan Kampanye Ini) */}
      <CampaignDetailModal
        campaign={detailCampaign}
        isOpen={!!detailCampaign}
        onClose={() => setDetailCampaign(null)}
        volunteerStatus={detailCampaign ? volunteerStatusMap[detailCampaign.id] : null}
        volunteerRegistrations={volunteerRegistrations}
        onDonateClick={(camp) => setCheckoutCampaign(camp)}
        onVolunteerClick={(camp) => setVolunteerCampaign(camp)}
        onGoToVolunteerSchedule={() => {
          setActiveView('relawan_dashboard');
          setRelawanTab('jadwal');
        }}
        onViewLpjClick={(camp) => setLpjCampaign(camp)}
        onReportClick={(camp) => setReportCampaign(camp)}
      />

      {/* MODAL PENDAFTARAN RELAWAN KAMPANYE (VOLUNTEER MODAL) */}
      <VolunteerModal
        campaign={volunteerCampaign}
        isOpen={!!volunteerCampaign}
        onClose={() => setVolunteerCampaign(null)}
        onVolunteerSuccess={handleVolunteerSuccess}
        currentUser={currentUser}
        volunteerRegistrations={volunteerRegistrations}
        onNavigateToDashboard={() => {
          setVolunteerCampaign(null);
          setActiveView('relawan_dashboard');
          setRelawanTab('jadwal');
        }}
      />

      {/* MODAL 11: Laporan Pengaduan Kampanye Publik (REP-01) */}
      <ReportCampaignModal
        campaign={reportCampaign}
        isOpen={!!reportCampaign}
        onClose={() => setReportCampaign(null)}
        currentUser={currentUser}
        onReportSuccess={handleReportSuccess}
      />

      {/* Global Toast Sukses Pengajuan Kampanye Inisiator */}
      {campaignSuccessToast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-[70] max-w-md bg-[#0B1E45] text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-amber-400/70 flex items-start gap-3 animate-in fade-in slide-in-from-top-2"
        >
          <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs font-medium leading-relaxed flex-1">
            {campaignSuccessToast}
          </div>
          <button
            type="button"
            onClick={() => setCampaignSuccessToast(null)}
            aria-label="Tutup Notifikasi"
            className="p-1 text-amber-300 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Modal Pengaturan Foto Profil (Semua Role) */}
      <ProfilePhotoModal
        isOpen={isProfilePhotoOpen}
        user={currentUser}
        onClose={() => setIsProfilePhotoOpen(false)}
        onAvatarUpdated={handleUpdateUserAvatar}
      />

      {/* Global Toast Sukses Pendaftaran Relawan */}
      {volunteerSuccessToast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-[70] max-w-md bg-amber-950 text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-amber-400/70 flex items-start gap-3 animate-in fade-in slide-in-from-top-2"
        >
          <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs font-medium leading-relaxed flex-1">
            {volunteerSuccessToast}
          </div>
          <button
            type="button"
            onClick={() => setVolunteerSuccessToast(null)}
            aria-label="Tutup Notifikasi"
            className="p-1 text-amber-300 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Toast Sukses Pengaduan Kampanye (REP-01) */}
      {reportSuccessToast && (
        <div
          role="alert"
          className="fixed top-20 right-4 z-[70] max-w-md bg-emerald-950 text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-emerald-500/70 flex items-start gap-3 animate-in fade-in slide-in-from-top-2"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs font-medium leading-relaxed flex-1">
            {reportSuccessToast}
          </div>
          <button
            type="button"
            onClick={() => setReportSuccessToast(null)}
            aria-label="Tutup Notifikasi"
            className="p-1 text-emerald-300 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

    </div>
  );
}
