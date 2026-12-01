import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, CheckCircle2, XCircle, AlertTriangle, FileText, 
  Eye, Check, ExternalLink, Building2, MapPin, ArrowLeft, 
  Search, Users, DollarSign, Activity, Lock, Database, RefreshCw, Sparkles, Layers,
  Ban, Calendar, Clock, X, Info, UserCheck, BadgeCheck, Phone, Mail, Award, CheckCircle,
  Flag, Download, Trash2, PauseCircle, PlayCircle
} from 'lucide-react';
import { Campaign, UserProfile, LpjItem, DisbursementRecord, CampaignReportRecord, CampaignDeadlineExtensionRecord, AdminPendingSummary, CampaignMode } from '../../types';
import api, { BACKEND_ROOT_URL } from '../../lib/axios';
import { mapBackendCampaignToFrontend, mapBackendModeToFrontend, resolveImageUrl } from '../../services/campaignService';
import { formatRupiah } from '../../utils/format';
import { ConfirmModal, ConfirmModalVariant } from '../ConfirmModal';
import { DisbursementDetailModal } from '../DisbursementDetailModal';
import { LpjReportDetailModal, FormalLpjDetailData } from '../LpjReportDetailModal';

export interface AdminUserRecord {
  id: number;
  name: string;
  email: string;
  phone?: string;
  phone_whatsapp?: string;
  is_verified: boolean;
  is_suspended?: boolean;
  suspension_reason?: string | null;
  role: string;
  created_at: string;
}

export interface AdminInitiatorRecord {
  id: number;
  name: string;
  email: string;
  role: string;
  phone_whatsapp?: string | null;
  city_domicile?: string | null;
  avatar_url?: string | null;
  campaigns_count: number;
  is_verified: boolean;
  verified_at?: string | null;
  is_suspended?: boolean;
  created_at?: string;
}

interface AdminDonationRecord {
  id: number;
  campaign_id: number;
  amount: number | string;
  payment_channel?: string;
  payment_method?: string;
  reference_code: string;
  donor_name?: string;
  donor_email?: string;
  is_anonymous?: boolean;
  status: string;
  created_at: string;
  campaign?: {
    id: number;
    title: string;
    location?: string;
  };
}

interface AdminLpjRecord {
  id: number | string;
  campaign_id: number | string;
  title?: string;
  description?: string;
  amount_spent?: number | string;
  realized_amount?: number | string;
  status?: string;
  proof_image_url?: string;
  receipt_image_url?: string;
  activity_photos?: string[];
  documentation_photos?: string[];
  receipt_photos?: string[];
  rejection_reason?: string | null;
  budget_items?: { name: string; amount: number }[];
  beneficiaries_count?: number;
  volunteers_involved?: number;
  field_location?: string;
  report_date?: string;
  created_at?: string;
  is_final?: boolean;
  report_type?: 'progress' | 'final';
  campaign?: {
    id: number | string;
    title: string;
    status?: string;
    campaign_mode?: string;
    location?: string;
    user?: {
      name: string;
      email: string;
    };
  };
}

interface AdminDashboardViewProps {
  currentUser: UserProfile;
  campaigns: Campaign[];
  onExplorePublic: () => void;
  onApproveCampaign: (campaignId: string) => void;
  onRejectCampaign: (campaignId: string) => void;
  onOpenLpjModal: (campaign: Campaign) => void;
  onRefreshCampaigns?: () => void;
  adminSummary?: AdminPendingSummary;
  onRefreshAdminSummary?: () => void;
  activeTab?: 'moderasi' | 'initiators' | 'audit_lpj' | 'transaksi' | 'sistem' | 'users' | 'disbursements' | 'reports' | 'deadline_extensions';
  onTabChange?: (tab: 'moderasi' | 'initiators' | 'audit_lpj' | 'transaksi' | 'sistem' | 'users' | 'disbursements' | 'reports' | 'deadline_extensions') => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  campaigns,
  onExplorePublic,
  onApproveCampaign,
  onRejectCampaign,
  onOpenLpjModal,
  onRefreshCampaigns,
  adminSummary,
  onRefreshAdminSummary,
  activeTab: propActiveTab,
  onTabChange
}) => {
  const [internalTab, setInternalTab] = useState<'moderasi' | 'initiators' | 'audit_lpj' | 'transaksi' | 'sistem' | 'users' | 'disbursements' | 'reports' | 'deadline_extensions'>('moderasi');
  const activeTab = propActiveTab || internalTab;
  const setActiveTab = (tab: 'moderasi' | 'initiators' | 'audit_lpj' | 'transaksi' | 'sistem' | 'users' | 'disbursements' | 'reports' | 'deadline_extensions') => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [detailModalCampaign, setDetailModalCampaign] = useState<Campaign | null>(null);
  const [suspendTargetCampaign, setSuspendTargetCampaign] = useState<Campaign | null>(null);
  const [suspendReason, setSuspendReason] = useState<string>('');
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [isSubmittingSuspend, setIsSubmittingSuspend] = useState<boolean>(false);
  const [rejectTargetCampaign, setRejectTargetCampaign] = useState<Campaign | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isSubmittingReject, setIsSubmittingReject] = useState<boolean>(false);
  const [monitoredFilter, setMonitoredFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [monitoredSearch, setMonitoredSearch] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [verifiedLpjIds, setVerifiedLpjIds] = useState<string[]>([]);
  const [adminCampaigns, setAdminCampaigns] = useState<Campaign[]>(campaigns);
  const [adminDonations, setAdminDonations] = useState<AdminDonationRecord[]>([]);
  const [isLoadingDonations, setIsLoadingDonations] = useState<boolean>(false);
  const [adminLpjReports, setAdminLpjReports] = useState<AdminLpjRecord[]>([]);
  const [isLoadingLpj, setIsLoadingLpj] = useState<boolean>(false);
  const [failedImgMap, setFailedImgMap] = useState<Record<string, boolean>>({});
  
  // States untuk Verifikasi Inisiator
  const [adminInitiators, setAdminInitiators] = useState<AdminInitiatorRecord[]>([]);
  const [isLoadingInitiators, setIsLoadingInitiators] = useState<boolean>(false);
  const [initiatorSearch, setInitiatorSearch] = useState<string>('');
  const [initiatorFilter, setInitiatorFilter] = useState<'all' | 'unverified' | 'verified'>('all');
  const [togglingVerifyInitiatorId, setTogglingVerifyInitiatorId] = useState<number | null>(null);

  // States untuk Pengelola Pengguna
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);
  const [userSearch, setUserSearch] = useState<string>('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [suspendingUserId, setSuspendingUserId] = useState<number | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);
  const [suspendUserTarget, setSuspendUserTarget] = useState<AdminUserRecord | null>(null);
  const [userSuspendReason, setUserSuspendReason] = useState<string>('');
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: React.ReactNode;
    confirmText: string;
    variant: ConfirmModalVariant;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState<boolean>(false);

  // States untuk Detail & Penolakan LPJ
  const [selectedLpjDetail, setSelectedLpjDetail] = useState<FormalLpjDetailData | null>(null);
  const [rejectLpjTargetId, setRejectLpjTargetId] = useState<string | null>(null);
  const [lpjRejectReason, setLpjRejectReason] = useState<string>('');
  const [lpjRejectError, setLpjRejectError] = useState<string | null>(null);
  const [isProcessingLpj, setIsProcessingLpj] = useState<boolean>(false);

  // States untuk Modul DIS-02: Pencairan Dana (Disbursement)
  const [adminDisbursements, setAdminDisbursements] = useState<DisbursementRecord[]>([]);
  const [isLoadingDisbursements, setIsLoadingDisbursements] = useState<boolean>(false);
  const [disbursementLoadError, setDisbursementLoadError] = useState<string | null>(null);
  const [disbursementSearch, setDisbursementSearch] = useState<string>('');
  const [disbursementFilter, setDisbursementFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [processingDisbursementId, setProcessingDisbursementId] = useState<number | string | null>(null);
  const [selectedDisbursementDetail, setSelectedDisbursementDetail] = useState<DisbursementRecord | null>(null);

  // States untuk Modul REP-02: Aduan / Laporan Kampanye Publik
  const [adminReports, setAdminReports] = useState<CampaignReportRecord[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState<boolean>(false);
  const [reportSearch, setReportSearch] = useState<string>('');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'investigating' | 'resolved' | 'dismissed'>('all');
  const [processingReportId, setProcessingReportId] = useState<number | string | null>(null);
  const [selectedReportDetail, setSelectedReportDetail] = useState<CampaignReportRecord | null>(null);

  // States untuk Moderasi Perpanjangan Tenggat Donasi
  const [adminDeadlineExtensions, setAdminDeadlineExtensions] = useState<CampaignDeadlineExtensionRecord[]>([]);
  const [autoExtensionLogs, setAutoExtensionLogs] = useState<any[]>([]);
  const [isLoadingExtensions, setIsLoadingExtensions] = useState<boolean>(false);
  const [processingExtensionId, setProcessingExtensionId] = useState<number | string | null>(null);
  const [extensionNoteMap, setExtensionNoteMap] = useState<Record<string, string>>({});

  const fetchAdminCampaigns = async () => {
    try {
      const res = await api.get('/admin/campaigns');
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminCampaigns(items.map(mapBackendCampaignToFrontend));
      }
    } catch (err) {
      console.warn('Gagal memuat kampanye admin dari REST API:', err);
    }
  };

  const fetchAdminDonations = async () => {
    setIsLoadingDonations(true);
    try {
      const res = await api.get('/admin/donations').catch(() => api.get('/donations'));
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminDonations(items);
      }
    } catch (err) {
      console.warn('Gagal memuat log transaksi admin dari REST API:', err);
    } finally {
      setIsLoadingDonations(false);
    }
  };

  const fetchAdminLpj = async () => {
    setIsLoadingLpj(true);
    try {
      const res = await api.get('/admin/lpj').catch(() => api.get('/lpj/audit'));
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminLpjReports(items);
      }
    } catch (err) {
      console.warn('Gagal memuat LPJ admin dari REST API:', err);
    } finally {
      setIsLoadingLpj(false);
    }
  };

  const fetchAdminInitiators = async () => {
    setIsLoadingInitiators(true);
    try {
      const res = await api.get('/admin/initiators');
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminInitiators(items);
      }
    } catch (err) {
      console.warn('Gagal memuat daftar inisiator admin dari REST API:', err);
    } finally {
      setIsLoadingInitiators(false);
    }
  };

  const fetchAdminUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const res = await api.get('/admin/users');
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminUsers(items);
      }
    } catch (err) {
      console.warn('Gagal memuat daftar pengguna admin dari REST API:', err);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const fetchAdminDisbursements = async () => {
    setIsLoadingDisbursements(true);
    setDisbursementLoadError(null);
    try {
      const res = await api.get('/admin/disbursements');
      const items = res.data?.data?.data || res.data?.data;
      if (!Array.isArray(items)) {
        throw new Error('Format data pengajuan pencairan dari server tidak valid.');
      }
      setAdminDisbursements(items);
    } catch (err: unknown) {
      console.warn('Gagal memuat daftar pencairan admin dari REST API:', err);
      setDisbursementLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar pengajuan pencairan dana.'
      );
    } finally {
      setIsLoadingDisbursements(false);
    }
  };

  const handleUpdateDisbursementStatus = async (
    disbursementId: number | string,
    status: 'approved' | 'rejected'
  ) => {
    setProcessingDisbursementId(disbursementId);
    // Optimistic UI Update: seketika ubah status baris di state tabel
    const previousDisbursements = [...adminDisbursements];
    setAdminDisbursements((prev) =>
      prev.map((d) => (d.id === disbursementId ? { ...d, status } : d))
    );

    try {
      await api.patch(`/admin/disbursements/${disbursementId}/status`, {
        status,
        admin_notes:
          status === 'approved'
            ? 'Pengajuan pencairan dana disetujui oleh Administrator.'
            : 'Pengajuan pencairan dana ditolak oleh Administrator.'
      });
      showToast('Status pencairan berhasil diperbarui');
      await fetchAdminDisbursements();
      await fetchAdminCampaigns();
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
      if (selectedDisbursementDetail && String(selectedDisbursementDetail.id) === String(disbursementId)) {
        setSelectedDisbursementDetail((prev) =>
          prev
            ? {
                ...prev,
                status,
                admin_notes:
                  status === 'approved'
                    ? 'Pengajuan pencairan dana disetujui oleh Administrator.'
                    : 'Pengajuan pencairan dana ditolak oleh Administrator.',
              }
            : null
        );
      }
    } catch (err: any) {
      console.warn('Gagal update status pencairan di backend:', err);
      if (err?.response?.status && err.response.status !== 404) {
        setAdminDisbursements(previousDisbursements);
        const errMsg = err?.response?.data?.message || 'Gagal memperbarui status pencairan.';
        showToast(`Error: ${errMsg}`);
      } else {
        showToast('Status pencairan berhasil diperbarui');
      }
    } finally {
      setProcessingDisbursementId(null);
    }
  };

  const fetchAdminReports = async () => {
    setIsLoadingReports(true);
    try {
      const res = await api.get('/admin/reports');
      const items = res.data?.data?.data || res.data?.data;
      if (Array.isArray(items)) {
        setAdminReports(items);
      }
    } catch (err) {
      console.warn('Gagal memuat laporan aduan kampanye dari REST API:', err);
    } finally {
      setIsLoadingReports(false);
    }
  };

  const handleUpdateReportStatus = async (
    reportId: number | string,
    status: 'investigating' | 'resolved' | 'dismissed'
  ) => {
    setProcessingReportId(reportId);
    const previousReports = [...adminReports];
    const previousDetail = selectedReportDetail;

    // Optimistic UI Update
    setAdminReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status } : r))
    );
    if (selectedReportDetail?.id === reportId) {
      setSelectedReportDetail((prev) => (prev ? { ...prev, status } : null));
    }

    try {
      await api.patch(`/admin/reports/${reportId}/status`, { status });
      const label =
        status === 'investigating'
          ? 'Laporan ditandai Sedang Diinvestigasi.'
          : status === 'dismissed'
          ? 'Laporan aduan ditolak / diabaikan.'
          : 'Laporan aduan ditandai Selesai.';
      showToast(label);
      await fetchAdminReports();
    } catch (err: any) {
      console.error('Gagal memperbarui status laporan:', err);
      setAdminReports(previousReports);
      setSelectedReportDetail(previousDetail);
      const errMsg = err?.response?.data?.message || 'Gagal memperbarui status laporan aduan.';
      showToast(`Error: ${errMsg}`);
    } finally {
      setProcessingReportId(null);
    }
  };

  const handleSuspendFromReport = async (report: CampaignReportRecord) => {
    setProcessingReportId(report.id);
    const previousReports = [...adminReports];
    const previousCampaigns = [...adminCampaigns];
    const previousDetail = selectedReportDetail;

    // Optimistic UI Update: ubah status laporan menjadi resolved & kampanye menjadi suspended
    setAdminReports((prev) =>
      prev.map((r) => {
        if (r.id === report.id) {
          return {
            ...r,
            status: 'resolved',
            campaign: r.campaign ? { ...r.campaign, status: 'suspended' } : r.campaign,
          };
        }
        if (String(r.campaign_id) === String(report.campaign_id) && r.campaign) {
          return { ...r, campaign: { ...r.campaign, status: 'suspended' } };
        }
        return r;
      })
    );
    setAdminCampaigns((prev) =>
      prev.map((c) => (String(c.id) === String(report.campaign_id) ? { ...c, status: 'suspended' } : c))
    );
    if (selectedReportDetail?.id === report.id) {
      setSelectedReportDetail((prev) =>
        prev
          ? {
              ...prev,
              status: 'resolved',
              campaign: prev.campaign ? { ...prev.campaign, status: 'suspended' } : prev.campaign,
            }
          : null
      );
    }

    try {
      await api.patch(`/admin/campaigns/${report.campaign_id}/suspend`, {
        reason: `Dibekukan berdasarkan tindak lanjut aduan publik #${report.id} (${report.category})`,
      });
      await api.patch(`/admin/reports/${report.id}/status`, {
        status: 'resolved',
      });

      showToast('Kampanye berhasil dibekukan dan laporan ditutup');
      setSelectedReportDetail(null);

      await Promise.all([fetchAdminReports(), fetchAdminCampaigns()]);
      onRefreshCampaigns?.();
    } catch (err: any) {
      console.error('Gagal membekukan kampanye dari laporan:', err);
      setAdminReports(previousReports);
      setAdminCampaigns(previousCampaigns);
      setSelectedReportDetail(previousDetail);
      const errMsg = err?.response?.data?.message || 'Gagal membekukan kampanye dan menutup laporan.';
      showToast(`Error: ${errMsg}`);
    } finally {
      setProcessingReportId(null);
    }
  };

  const fetchAdminDeadlineExtensions = async () => {
    setIsLoadingExtensions(true);
    try {
      const res = await api.get('/admin/deadline-extensions');
      const items = res.data?.data;
      const autoLogs = res.data?.auto_logs;
      if (Array.isArray(items)) {
        setAdminDeadlineExtensions(items);
      }
      if (Array.isArray(autoLogs)) {
        setAutoExtensionLogs(autoLogs);
      }
    } catch (err) {
      console.warn('Gagal memuat daftar perpanjangan tenggat admin:', err);
    } finally {
      setIsLoadingExtensions(false);
    }
  };

  const handleModerateDeadlineExtension = async (
    extensionId: number | string,
    action: 'approve' | 'reject'
  ) => {
    setProcessingExtensionId(extensionId);
    const note = (extensionNoteMap[String(extensionId)] || '').trim();
    try {
      const res = await api.post(`/admin/deadline-extensions/${extensionId}/${action}`, {
        admin_note: note || undefined,
      });
      showToast(
        res.data?.message ||
          (action === 'approve'
            ? 'Perpanjangan tenggat donasi berhasil disetujui.'
            : 'Permohonan perpanjangan tenggat donasi ditolak.')
      );
      await Promise.all([fetchAdminDeadlineExtensions(), fetchAdminCampaigns()]);
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      showToast(`Error: ${err?.response?.data?.message || 'Gagal memproses permohonan perpanjangan tenggat.'}`);
    } finally {
      setProcessingExtensionId(null);
    }
  };

  useEffect(() => {
    fetchAdminCampaigns();
    fetchAdminDonations();
    fetchAdminLpj();
    fetchAdminInitiators();
    fetchAdminUsers();
    fetchAdminDisbursements();
    fetchAdminReports();
    fetchAdminDeadlineExtensions();
  }, []);

  const pendingExtensionsCount = adminDeadlineExtensions.filter((e) => e.status === 'pending').length;

  const displayCampaigns = adminCampaigns.length > 0 ? adminCampaigns : campaigns;
  const pendingCampaigns = displayCampaigns.filter((c) => c.status === 'pending_approval' || c.status === 'pending');
  const activeCampaigns = displayCampaigns.filter(
    (c) =>
      c.status !== 'pending_approval' &&
      c.status !== 'pending' &&
      c.status !== 'rejected' &&
      c.status !== 'draft'
  );
  const rejectedCampaigns = displayCampaigns.filter((c) => c.status === 'rejected');
  const runningActiveCampaigns = activeCampaigns.filter((c) => c.status !== 'suspended' && c.status !== 'stopped');
  const suspendedCampaigns = activeCampaigns.filter((c) => c.status === 'suspended' || c.status === 'stopped');

  const filteredMonitoredCampaigns = activeCampaigns.filter((camp) => {
    if (monitoredFilter === 'active' && (camp.status === 'suspended' || camp.status === 'stopped')) {
      return false;
    }
    if (monitoredFilter === 'suspended' && camp.status !== 'suspended' && camp.status !== 'stopped') {
      return false;
    }
    if (monitoredSearch.trim()) {
      const q = monitoredSearch.toLowerCase();
      const matchTitle = camp.title?.toLowerCase().includes(q);
      const matchInit = camp.initiatorName?.toLowerCase().includes(q);
      const matchLoc = camp.locationCity?.toLowerCase().includes(q);
      return matchTitle || matchInit || matchLoc;
    }
    return true;
  });

  const pendingDisbursementsCount = adminDisbursements.filter((d) => d.status === 'pending').length;
  const approvedDisbursementsCount = adminDisbursements.filter((d) => d.status === 'approved').length;
  const rejectedDisbursementsCount = adminDisbursements.filter((d) => d.status === 'rejected').length;
  const totalDisbursedAmount = adminDisbursements
    .filter((d) => d.status === 'approved')
    .reduce((acc, d) => acc + Number(d.amount || 0), 0);

  const filteredDisbursements = adminDisbursements.filter((item) => {
    if (disbursementFilter === 'pending' && item.status !== 'pending') return false;
    if (disbursementFilter === 'approved' && item.status !== 'approved') return false;
    if (disbursementFilter === 'rejected' && item.status !== 'rejected') return false;
    if (disbursementSearch.trim()) {
      const q = disbursementSearch.toLowerCase();
      const matchCampaign = item.campaign?.title?.toLowerCase().includes(q);
      const matchUser =
        item.user?.name?.toLowerCase().includes(q) ||
        item.campaign?.user?.name?.toLowerCase().includes(q);
      const matchBank = item.bank_name?.toLowerCase().includes(q);
      const matchAccount = (item.account_number || item.bank_account || '').toLowerCase().includes(q);
      const matchName = item.account_name?.toLowerCase().includes(q);
      const matchReason = item.reason?.toLowerCase().includes(q);
      return matchCampaign || matchUser || matchBank || matchAccount || matchName || matchReason;
    }
    return true;
  });

  const pendingReportsCount = adminReports.filter((r) => r.status === 'pending').length;
  const investigatingReportsCount = adminReports.filter((r) => r.status === 'investigating').length;
  const resolvedReportsCount = adminReports.filter((r) => r.status === 'resolved').length;
  const dismissedReportsCount = adminReports.filter((r) => r.status === 'dismissed').length;

  const getReportCategoryLabel = (category?: string): string => {
    switch ((category || '').toLowerCase()) {
      case 'penipuan':
        return 'Dugaan Penipuan';
      case 'fiktif':
        return 'Kampanye Fiktif';
      case 'spam':
        return 'Spam / Duplikat';
      case 'konten_tidak_pantas':
        return 'Konten Tidak Pantas';
      case 'lainnya':
        return 'Pelanggaran Lainnya';
      default:
        return category || 'Lainnya';
    }
  };

  const getReportEvidenceUrl = (report: CampaignReportRecord): string | null => {
    if (report.evidence_url) return resolveImageUrl(report.evidence_url) || null;
    if (!report.evidence_path) return null;
    const cleanPath = String(report.evidence_path).replace(/^\/+/, '');
    if (cleanPath.startsWith('http://') || cleanPath.startsWith('https://')) {
      return resolveImageUrl(cleanPath) || null;
    }
    return `${BACKEND_ROOT_URL}/api/media/${cleanPath}`;
  };

  const filteredReports = adminReports.filter((item) => {
    if (reportFilter !== 'all' && item.status !== reportFilter) return false;
    if (reportSearch.trim()) {
      const q = reportSearch.toLowerCase();
      const matchReporter = item.reporter_name?.toLowerCase().includes(q) || item.reporter_email?.toLowerCase().includes(q);
      const matchCategory = item.category?.toLowerCase().includes(q) || getReportCategoryLabel(item.category).toLowerCase().includes(q);
      const matchCampaign = item.campaign?.title?.toLowerCase().includes(q);
      const matchDesc = item.description?.toLowerCase().includes(q);
      return matchReporter || matchCategory || matchCampaign || matchDesc;
    }
    return true;
  });

  const totalFundsFromDonations = adminDonations.reduce((acc, d) => acc + Number(d.amount || 0), 0);
  const totalFundsCollected = campaigns.reduce((acc, c) => acc + (c.collectedFunds || 0), 0);
  const displayTotalFunds = totalFundsFromDonations > 0 ? totalFundsFromDonations : totalFundsCollected;
  const totalVolunteers = campaigns.reduce((acc, c) => acc + (c.filledVolunteers || 0), 0);

  const normalizeUrlArray = (raw: any): string[] => {
    let arr: string[] = [];
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      try {
        const parsed = JSON.parse(raw);
        arr = Array.isArray(parsed) ? parsed : [raw];
      } catch {
        arr = [raw];
      }
    }
    return Array.from(
      new Set(arr.map((u) => resolveImageUrl(u)).filter((u): u is string => Boolean(u)))
    );
  };

  const displayLpjList: (FormalLpjDetailData & { campaignStatus?: string; campaignId?: number | string })[] =
    adminLpjReports.length > 0
      ? adminLpjReports.map((r) => {
          const recPhotos = normalizeUrlArray(r.receipt_photos);
          const recSet = new Set(recPhotos);
          const docPhotos = normalizeUrlArray(r.documentation_photos ?? r.activity_photos).filter(
            (u) => !recSet.has(u)
          );
          const legacyProof = resolveImageUrl(r.receipt_image_url || r.proof_image_url);
          const campaignMode: CampaignMode | undefined = r.campaign?.campaign_mode
            ? mapBackendModeToFrontend(r.campaign.campaign_mode)
            : undefined;
          const finalRecPhotos =
            recPhotos.length > 0
              ? recPhotos
              : legacyProof && campaignMode !== 'relawan' && !docPhotos.includes(legacyProof)
                ? [legacyProof]
                : [];
          return {
            id: String(r.id),
            title: r.title || 'Laporan Realisasi Penyaluran',
            description: r.description || 'Tanpa catatan pengeluaran.',
            realizedAmount: Number(r.amount_spent || r.realized_amount || 0),
            date: r.report_date
              ? new Date(r.report_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
              : r.created_at
              ? new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
              : 'Baru Diajukan',
            campaignTitle: r.campaign?.title || 'Program Kampanye',
            campaignMode,
            fieldLocation: r.field_location || r.campaign?.location || undefined,
            beneficiariesCount: r.beneficiaries_count ?? 0,
            volunteersInvolved: r.volunteers_involved ?? 0,
            budgetItems: Array.isArray(r.budget_items) ? r.budget_items : [],
            documentationPhotos: docPhotos,
            receiptPhotos: finalRecPhotos,
            rejectionReason: r.rejection_reason ?? null,
            initiatorName: r.campaign?.user?.name,
            status: r.status || 'pending_audit',
            isFinal: Boolean(r.is_final || r.report_type === 'final'),
            reportType: (r.report_type as 'progress' | 'final') || (r.is_final ? 'final' : 'progress'),
            campaignStatus: r.campaign?.status,
            campaignId: r.campaign_id,
          };
        })
      : (campaigns || []).flatMap((c) =>
          (Array.isArray(c?.lpjReports) ? c.lpjReports : []).map((lpj) => {
            const recPhotos = normalizeUrlArray(lpj.receiptPhotos ?? lpj.receipt_photos);
            const recSet = new Set(recPhotos);
            const docPhotos = normalizeUrlArray(
              lpj.documentationPhotos ?? lpj.documentation_photos ?? lpj.activityPhotos ?? lpj.activity_photos
            ).filter((u) => !recSet.has(u));
            return {
              id: String(lpj.id),
              title: lpj.title || 'Laporan Realisasi Penyaluran',
              description: lpj.description || 'Tanpa catatan pengeluaran.',
              realizedAmount: Number(lpj.realizedAmount || 0),
              date: lpj.date || '-',
              campaignTitle: c?.title || 'Program Kampanye',
              campaignMode: c?.mode,
              fieldLocation: lpj.fieldLocation || c?.locationCity,
              beneficiariesCount: lpj.beneficiariesCount ?? 0,
              volunteersInvolved: lpj.volunteersInvolved ?? 0,
              budgetItems: lpj.budgetItems || [],
              documentationPhotos: docPhotos,
              receiptPhotos: recPhotos,
              rejectionReason: lpj.rejectionReason ?? lpj.rejection_reason ?? null,
              initiatorName: c?.initiatorName,
              digitalRegNumber: lpj.digitalRegNumber,
              status: lpj.status || 'pending',
              isFinal: Boolean(lpj.isFinal || lpj.reportType === 'final'),
              reportType: lpj.reportType || (lpj.isFinal ? 'final' : 'progress'),
              campaignStatus: c?.status,
              campaignId: c?.id,
            };
          })
        );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleOpenSuspendUserModal = (user: AdminUserRecord | AdminInitiatorRecord) => {
    if (String(user.id) === String(currentUser.id)) {
      showToast('Anda tidak dapat menghentikan akun Anda sendiri.');
      return;
    }

    if (user.is_suspended) {
      setConfirmDialog({
        title: 'Aktifkan Kembali Pengguna?',
        description: (
          <span>
            Apakah Anda yakin ingin mengaktifkan kembali akun <strong>{user.name}</strong> ({user.email}) agar dapat login dan menggunakan platform kembali?
          </span>
        ),
        confirmText: 'Ya, Aktifkan Kembali',
        variant: 'primary',
        onConfirm: async () => {
          await executeToggleSuspendUser(user.id, '');
        },
      });
      return;
    }

    setSuspendUserTarget({
      ...user,
      phone_whatsapp: user.phone_whatsapp || undefined,
      created_at: user.created_at || '',
    });
    setUserSuspendReason('');
  };

  const executeToggleSuspendUser = async (userId: number, reason: string) => {
    setSuspendingUserId(userId);
    const previousUsers = [...adminUsers];
    const previousInitiators = [...adminInitiators];
    const targetUser = adminUsers.find((u) => u.id === userId) || adminInitiators.find((u) => u.id === userId);
    const nextSuspended = !(targetUser?.is_suspended ?? false);

    setAdminUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              is_suspended: nextSuspended,
              suspension_reason: nextSuspended ? (reason.trim() || null) : null,
            }
          : u
      )
    );
    setAdminInitiators((prev) =>
      prev.map((i) =>
        i.id === userId
          ? {
              ...i,
              is_suspended: nextSuspended,
            }
          : i
      )
    );

    try {
      const res = await api.post(`/admin/users/${userId}/toggle-suspend`, {
        reason: reason.trim() || undefined,
      });
      showToast(
        res.data?.message ||
          (nextSuspended
            ? `Pengguna "${targetUser?.name || `#${userId}`}" berhasil dihentikan.`
            : `Pengguna "${targetUser?.name || `#${userId}`}" berhasil diaktifkan kembali.`)
      );
      setSuspendUserTarget(null);
      setUserSuspendReason('');
      await Promise.all([fetchAdminUsers(), fetchAdminInitiators()]);
    } catch (err: any) {
      setAdminUsers(previousUsers);
      setAdminInitiators(previousInitiators);
      showToast(err?.response?.data?.message || 'Gagal mengubah status akun pengguna.');
    } finally {
      setSuspendingUserId(null);
    }
  };

  const handleRequestDeleteUser = (user: AdminUserRecord | AdminInitiatorRecord) => {
    if (String(user.id) === String(currentUser.id)) {
      showToast('Anda tidak dapat menghapus akun Anda sendiri.');
      return;
    }
    setConfirmDialog({
      title: 'Hapus Pengguna Secara Permanen?',
      description: (
        <span>
          Apakah Anda yakin ingin menghapus akun <strong>{user.name}</strong> ({user.email}) dari sistem? Tindakan ini tidak dapat dibatalkan.
        </span>
      ),
      confirmText: 'Ya, Hapus Pengguna',
      variant: 'danger',
      onConfirm: async () => {
        setDeletingUserId(user.id);
        try {
          const res = await api.delete(`/admin/users/${user.id}`);
          showToast(res.data?.message || `Pengguna "${user.name}" berhasil dihapus.`);
          setAdminUsers((prev) => prev.filter((u) => u.id !== user.id));
          setAdminInitiators((prev) => prev.filter((i) => i.id !== user.id));
          onRefreshAdminSummary?.();
        } catch (err: any) {
          showToast(err?.response?.data?.message || 'Gagal menghapus pengguna.');
        } finally {
          setDeletingUserId(null);
        }
      },
    });
  };

  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);

  const handleUpdateUserRole = async (userId: number, newRole: 'admin' | 'user') => {
    setUpdatingRoleId(userId);
    const previousUsers = [...adminUsers];
    setAdminUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: newRole, is_verified: newRole === 'admin' ? true : u.is_verified } : u))
    );

    try {
      const res = await api.patch(`/admin/users/${userId}/role`, { role: newRole });
      const targetUser = adminUsers.find((u) => u.id === userId);
      const name = targetUser?.name || `Pengguna #${userId}`;
      const msg = res.data?.message || (newRole === 'admin'
        ? `Pengguna "${name}" berhasil diangkat menjadi Administrator.`
        : `Hak akses Admin untuk "${name}" berhasil dicabut.`);
      showToast(msg);
      await fetchAdminUsers();
    } catch (err: any) {
      console.error('Gagal mengubah role pengguna:', err);
      setAdminUsers(previousUsers);
      const errMsg = err?.response?.data?.message || 'Gagal memperbarui peran pengguna.';
      showToast(`Error: ${errMsg}`);
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const executeToggleVerifyInitiator = async (initiator: AdminInitiatorRecord, nextVerified: boolean) => {
    setTogglingVerifyInitiatorId(initiator.id);
    try {
      const res = await api.post(`/admin/users/${initiator.id}/toggle-verify`, {
        is_verified: nextVerified,
      });
      const updated = res.data?.data;
      setAdminInitiators((prev) =>
        prev.map((item) =>
          item.id === initiator.id
            ? {
                ...item,
                is_verified: Boolean(updated?.is_verified ?? nextVerified),
                verified_at: updated?.verified_at ?? (nextVerified ? new Date().toISOString() : null),
                role: updated?.role ?? 'inisiator',
              }
            : item
        )
      );
      showToast(
        res.data?.message ||
          (nextVerified
            ? `Akun "${initiator.name}" berhasil diverifikasi sebagai Inisiator Terverifikasi.`
            : `Verifikasi inisiator "${initiator.name}" berhasil dibatalkan.`)
      );
      onRefreshAdminSummary?.();
      onRefreshCampaigns?.();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal memperbarui status verifikasi inisiator.');
    } finally {
      setTogglingVerifyInitiatorId(null);
    }
  };

  const handleRequestToggleVerifyInitiator = (initiator: AdminInitiatorRecord) => {
    if (initiator.is_verified) {
      setConfirmDialog({
        title: 'Batalkan Verifikasi Inisiator?',
        description: (
          <span>
            Apakah Anda yakin ingin membatalkan status <strong>Inisiator Terverifikasi</strong> untuk akun{' '}
            <strong>{initiator.name}</strong>? Lencana centang biru pada kartu dan detail kampanyenya akan dicabut.
          </span>
        ),
        confirmText: 'Ya, Batalkan Verifikasi',
        variant: 'warning',
        onConfirm: async () => {
          await executeToggleVerifyInitiator(initiator, false);
        },
      });
      return;
    }

    void executeToggleVerifyInitiator(initiator, true);
  };

  const unverifiedInitiatorsCount = adminInitiators.filter((i) => !i.is_verified).length;
  const verifiedInitiatorsCount = adminInitiators.filter((i) => i.is_verified).length;
  const filteredAdminInitiators = adminInitiators.filter((item) => {
    if (initiatorFilter === 'unverified' && item.is_verified) return false;
    if (initiatorFilter === 'verified' && !item.is_verified) return false;
    if (initiatorSearch.trim()) {
      const q = initiatorSearch.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.city_domicile || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeUsersCount = adminUsers.filter((u) => !u.is_suspended).length;
  const suspendedUsersCount = adminUsers.filter((u) => Boolean(u.is_suspended)).length;

  const filteredUsers = adminUsers.filter((user) => {
    if (userFilter === 'active' && user.is_suspended) return false;
    if (userFilter === 'suspended' && !user.is_suspended) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      const matchName = user.name?.toLowerCase().includes(q);
      const matchEmail = user.email?.toLowerCase().includes(q);
      const matchPhone = (user.phone || user.phone_whatsapp || '').toLowerCase().includes(q);
      return matchName || matchEmail || matchPhone;
    }
    return true;
  });

  const handleApprove = async (camp: Campaign) => {
    try {
      await api.patch(`/admin/campaigns/${camp.id}/status`, { status: 'active' });
      onApproveCampaign(camp.id);
      showToast(`Kampanye "${camp.title}" berhasil disetujui & langsung tayang di katalog publik!`);
      await fetchAdminCampaigns();
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
      if (selectedCampaign?.id === camp.id) {
        setSelectedCampaign(null);
      }
    } catch (err: any) {
      console.error('API error saat approve kampanye:', err);
      showToast(err?.response?.data?.message || 'Gagal menyetujui kampanye pada server.');
    }
  };

  const handleOpenRejectModal = (camp: Campaign) => {
    setRejectTargetCampaign(camp);
    setRejectReason('');
  };

  const handleReject = async () => {
    if (!rejectTargetCampaign) return;
    setIsSubmittingReject(true);
    const trimmedReason = rejectReason.trim();
    try {
      await api.patch(`/admin/campaigns/${rejectTargetCampaign.id}/status`, {
        status: 'rejected',
        rejection_reason: trimmedReason || undefined,
      });
      onRejectCampaign(rejectTargetCampaign.id);
      showToast(`Kampanye "${rejectTargetCampaign.title}" telah ditolak.`);
      if (selectedCampaign?.id === rejectTargetCampaign.id) {
        setSelectedCampaign(null);
      }
      setRejectTargetCampaign(null);
      setRejectReason('');
      await fetchAdminCampaigns();
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      console.error('API error saat reject kampanye:', err);
      showToast(err?.response?.data?.message || 'Gagal menolak kampanye pada server.');
    } finally {
      setIsSubmittingReject(false);
    }
  };

  const handleOpenSuspendModal = (camp: Campaign) => {
    setSuspendTargetCampaign(camp);
    setSuspendReason('');
    setSuspendError(null);
  };

  const handleSuspendCampaign = async () => {
    if (!suspendTargetCampaign) return;
    const trimmedReason = suspendReason.trim();
    if (trimmedReason.length < 5) {
      setSuspendError('Alasan Penghentian Kampanye wajib diisi minimal 5 karakter.');
      return;
    }
    setSuspendError(null);
    setIsSubmittingSuspend(true);
    try {
      await api.patch(`/admin/campaigns/${suspendTargetCampaign.id}/suspend`, {
        reason: trimmedReason,
        stop_reason: trimmedReason,
      });

      // Optimistic update pada state admin lokal
      setAdminCampaigns((prev) =>
        prev.map((c) =>
          c.id === suspendTargetCampaign.id
            ? { ...c, status: 'suspended', stopReason: trimmedReason, adminNote: trimmedReason }
            : c
        )
      );

      showToast(`Kampanye "${suspendTargetCampaign.title}" berhasil dihentikan oleh Admin.`);
      setSuspendTargetCampaign(null);
      setSuspendReason('');
      if (detailModalCampaign?.id === suspendTargetCampaign.id) {
        setDetailModalCampaign((prev) =>
          prev ? { ...prev, status: 'suspended', stopReason: trimmedReason, adminNote: trimmedReason } : null
        );
      }

      await fetchAdminCampaigns();
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      console.error('Gagal menghentikan kampanye:', err);
      const errMsg =
        err?.response?.data?.errors?.reason?.[0] ||
        err?.response?.data?.message ||
        'Gagal menghentikan kampanye di server.';
      setSuspendError(errMsg);
      showToast(errMsg);
    } finally {
      setIsSubmittingSuspend(false);
    }
  };

  const handleApproveLpj = async (lpjId: string) => {
    setIsProcessingLpj(true);
    try {
      const res = await api.post(`/admin/lpj/${lpjId}/approve`).catch(() =>
        api.patch(`/admin/lpj/${lpjId}/verify`)
      );
      setVerifiedLpjIds((prev) => Array.from(new Set([...prev, lpjId])));
      showToast(res?.data?.message || 'LPJ berhasil diverifikasi SAH dan Terverifikasi.');
      if (selectedLpjDetail?.id === lpjId) {
        setSelectedLpjDetail((prev) =>
          prev ? { ...prev, status: 'verified', rejectionReason: null } : null
        );
      }
      await Promise.all([fetchAdminLpj(), fetchAdminCampaigns()]);
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal memverifikasi LPJ.');
    } finally {
      setIsProcessingLpj(false);
    }
  };

  const handleUnverifyLpj = async (lpjId: string) => {
    setIsProcessingLpj(true);
    try {
      const res = await api.patch(`/admin/lpj/${lpjId}/unverify`).catch(() =>
        api.patch(`/admin/lpj/${lpjId}/status`, { status: 'pending_audit' })
      );
      setVerifiedLpjIds((prev) => prev.filter((id) => id !== lpjId));
      showToast(res?.data?.message || 'Status verifikasi LPJ dibatalkan untuk peninjauan ulang.');
      if (selectedLpjDetail?.id === lpjId) {
        setSelectedLpjDetail((prev) => (prev ? { ...prev, status: 'pending_audit' } : null));
      }
      await Promise.all([fetchAdminLpj(), fetchAdminCampaigns()]);
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal membatalkan verifikasi LPJ.');
    } finally {
      setIsProcessingLpj(false);
    }
  };

  const handleOpenRejectLpjModal = (lpjId: string) => {
    setRejectLpjTargetId(lpjId);
    setLpjRejectReason('');
    setLpjRejectError(null);
  };

  const handleSubmitRejectLpj = async () => {
    if (!rejectLpjTargetId) return;
    const trimmed = lpjRejectReason.trim();
    if (trimmed.length < 5) {
      setLpjRejectError('Alasan penolakan LPJ wajib diisi minimal 5 karakter.');
      return;
    }
    setLpjRejectError(null);
    setIsProcessingLpj(true);
    try {
      const res = await api.post(`/admin/lpj/${rejectLpjTargetId}/reject`, {
        rejection_reason: trimmed,
      });
      setVerifiedLpjIds((prev) => prev.filter((id) => id !== rejectLpjTargetId));
      showToast(res?.data?.message || 'LPJ ditolak dan catatan perbaikan telah dikirim ke Inisiator.');
      if (selectedLpjDetail?.id === rejectLpjTargetId) {
        setSelectedLpjDetail((prev) =>
          prev ? { ...prev, status: 'rejected', rejectionReason: trimmed } : null
        );
      }
      setRejectLpjTargetId(null);
      setLpjRejectReason('');
      await Promise.all([fetchAdminLpj(), fetchAdminCampaigns()]);
      onRefreshCampaigns?.();
      onRefreshAdminSummary?.();
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.errors?.rejection_reason?.[0] ||
        err?.response?.data?.message ||
        'Gagal menolak LPJ.';
      setLpjRejectError(errMsg);
      showToast(errMsg);
    } finally {
      setIsProcessingLpj(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-[70] bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-blue-600 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Breadcrumb & Return to Public Portal */}
      <div className="bg-slate-950 text-slate-300 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping"></span>
            <span className="font-semibold text-white">Panel Utama Administrator & Auditor Platform</span>
            <span className="text-slate-500">|</span>
            <span>Pusat Moderasi & Integritas Platform</span>
          </div>

          <button
            onClick={onExplorePublic}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors border border-slate-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Lihat Beranda & Katalog Publik</span>
          </button>
        </div>
      </div>

      {/* Hero Admin Profile Banner */}
      <div className="bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-600 border-2 border-blue-400 flex items-center justify-center text-white shadow-lg shrink-0">
              <ShieldCheck className="w-9 h-9" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl sm:text-2xl font-bold font-sans text-white">
                  {currentUser.name}
                </h1>
                <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Super Administrator & Auditor Kepatuhan
                </span>
              </div>
              <p className="text-slate-400 text-xs sm:text-sm mb-2">
                Otoritas: <span className="text-white font-medium">Pengawasan Kampanye, Verifikasi LPJ, Audit ACID</span> • Email: <span className="text-white font-medium">{currentUser.email}</span>
              </p>
              <div className="flex items-center gap-4 text-xs text-slate-400">
                <span className="flex items-center gap-1">
                  <Lock className="w-4 h-4 text-blue-400" />
                  Sesi Terenkripsi TLS 1.3
                </span>
                <span className="flex items-center gap-1">
                  <Database className="w-4 h-4 text-sky-400" />
                  Database ACID Lock: <strong className="text-white">Sehat & Konsisten</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full xl:w-auto">
            <div className="flex-1 min-w-[160px] w-auto bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-400 font-sans truncate">
                {pendingCampaigns.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">Menunggu Review</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-sky-400 font-sans truncate">
                {activeCampaigns.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">Kampanye Aktif</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-white font-sans truncate" title={formatRupiah(displayTotalFunds)}>
                {formatRupiah(displayTotalFunds)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">Total Donasi Platform</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-sky-300 font-sans truncate">
                {totalVolunteers}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">Total Relawan</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        
        {/* Active Section Header Bar (Controlled via Sidebar) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              {activeTab === 'moderasi' && (
                <>
                  <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Antrean Moderasi Kampanye Baru</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {pendingCampaigns.length} Perlu Review
                  </span>
                </>
              )}
              {activeTab === 'initiators' && (
                <>
                  <BadgeCheck className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Verifikasi Akun Inisiator</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {adminSummary?.unverified_initiators ?? unverifiedInitiatorsCount} Menunggu Verifikasi
                  </span>
                </>
              )}
              {activeTab === 'audit_lpj' && (
                <>
                  <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Audit Laporan Pertanggungjawaban (LPJ) & Kuitansi</span>
                </>
              )}
              {activeTab === 'transaksi' && (
                <>
                  <Activity className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Audit Transaksi Payment Gateway Sandbox</span>
                </>
              )}
              {activeTab === 'sistem' && (
                <>
                  <Database className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Integritas ACID, Log Mutasi & Keamanan Sistem</span>
                </>
              )}
              {activeTab === 'users' && (
                <>
                  <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Pengelola Pengguna</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold">
                    {adminUsers.length} Akun Terdaftar
                  </span>
                </>
              )}
              {activeTab === 'disbursements' && (
                <>
                  <DollarSign className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Pencairan Dana</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    {pendingDisbursementsCount} Menunggu Validasi
                  </span>
                </>
              )}
              {activeTab === 'reports' && (
                <>
                  <Flag className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>Aduan Kampanye</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                    {pendingReportsCount} Laporan Baru
                  </span>
                </>
              )}
              {activeTab === 'deadline_extensions' && (
                <>
                  <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                  <span>Pengajuan Perpanjangan Tenggat Donasi</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    {pendingExtensionsCount} Menunggu Review
                  </span>
                </>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Panel administrasi dan audit dapat diakses melalui tombol tab di bawah maupun <strong>Sidebar Admin</strong> di sebelah kiri.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 bg-blue-50 text-blue-800 rounded-lg border border-blue-200 capitalize">
              Mode Super Admin
            </span>
          </div>
        </div>

        {/* Quick Tab Switcher Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pt-4 pb-2 scrollbar-none">
          <button
            onClick={() => setActiveTab('moderasi')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'moderasi'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verifikasi Kampanye</span>
            {(adminSummary?.pending_campaigns ?? pendingCampaigns.length) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'moderasi' ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'}`}>
                {adminSummary?.pending_campaigns ?? pendingCampaigns.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('initiators')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'initiators'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <BadgeCheck className="w-4 h-4" />
            <span>Verifikasi Inisiator</span>
            {(adminSummary?.unverified_initiators ?? unverifiedInitiatorsCount) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'initiators' ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'}`}>
                {adminSummary?.unverified_initiators ?? unverifiedInitiatorsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('audit_lpj')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'audit_lpj'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Verifikasi LPJ</span>
            {(adminSummary?.pending_lpjs ?? displayLpjList.filter((l) => l.status === 'pending').length) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'audit_lpj' ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'}`}>
                {adminSummary?.pending_lpjs ?? displayLpjList.filter((l) => l.status === 'pending').length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('disbursements')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'disbursements'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <DollarSign className={`w-4 h-4 ${activeTab === 'disbursements' ? 'text-white' : 'text-emerald-500'}`} />
            <span>Pencairan Dana</span>
            {(adminSummary?.pending_disbursements ?? pendingDisbursementsCount) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'disbursements' ? 'bg-emerald-800 text-white' : 'bg-amber-500 text-slate-950'}`}>
                {adminSummary?.pending_disbursements ?? pendingDisbursementsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('deadline_extensions')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'deadline_extensions'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Clock className={`w-4 h-4 ${activeTab === 'deadline_extensions' ? 'text-slate-950' : 'text-amber-500'}`} />
            <span>Perpanjangan Tenggat</span>
            {(adminSummary?.pending_deadline_extensions ?? pendingExtensionsCount) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'deadline_extensions' ? 'bg-slate-950 text-white' : 'bg-amber-500 text-slate-950'}`}>
                {adminSummary?.pending_deadline_extensions ?? pendingExtensionsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'users'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <UserCheck className={`w-4 h-4 ${activeTab === 'users' ? 'text-white' : 'text-emerald-500'}`} />
            <span>Pengelola Pengguna</span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Flag className={`w-4 h-4 ${activeTab === 'reports' ? 'text-white' : 'text-rose-500'}`} />
            <span>Aduan Kampanye</span>
            {(adminSummary?.pending_reports ?? pendingReportsCount) > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'reports' ? 'bg-rose-800 text-white' : 'bg-rose-500 text-white'}`}>
                {adminSummary?.pending_reports ?? pendingReportsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('transaksi')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'transaksi'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Audit Transaksi</span>
          </button>

          <button
            onClick={() => setActiveTab('sistem')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'sistem'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Integritas Data &amp; Log</span>
          </button>
        </div>

        {/* TAB 1: MODERASI KAMPANYE */}
        {activeTab === 'moderasi' && (
          <div className="mt-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Antrean Proposal Kampanye Baru
                </h2>
                <p className="text-xs text-slate-500">
                  Audit latar belakang inisiator, target dana wajar, dan kriteria tugas relawan sebelum disetujui tayang.
                </p>
              </div>
            </div>

            {pendingCampaigns.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200">
                <CheckCircle2 className="w-12 h-12 text-blue-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-900">
                  Semua Proposal Telah Diperiksa!
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  Tidak ada kampanye berstatus menunggu verifikasi saat ini. Anda dapat mengaudit kampanye aktif di bawah ini.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {pendingCampaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="bg-white rounded-3xl border-2 border-blue-200 shadow-xs p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <div className="w-24 h-24 rounded-2xl bg-slate-100 border border-slate-200 shrink-0 overflow-hidden">
                        {resolveImageUrl(camp.imageUrl) && !failedImgMap[`pending-${camp.id}`] && (
                          <img
                            src={resolveImageUrl(camp.imageUrl)}
                            alt={camp.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImgMap((prev) => ({ ...prev, [`pending-${camp.id}`]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-900 border border-blue-200 px-2 py-0.5 rounded-full">
                            Menunggu Verifikasi (Pending)
                          </span>
                          <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                            Kategori: {camp.category}
                          </span>
                          <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                            Mode: {camp.mode.toUpperCase()}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{camp.title}</h3>
                        <p className="text-xs text-slate-600 line-clamp-2 max-w-2xl">
                          {camp.description}
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1">
                          <span>Inisiator: <strong>{camp.initiatorName}</strong></span>
                          <span>•</span>
                          <span>Lokasi: {camp.locationCity}</span>
                          <span>•</span>
                          <span>Target: {camp.targetFunds ? formatRupiah(camp.targetFunds) : 'Hanya Relawan'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto justify-end">
                      <button
                        onClick={() => setSelectedCampaign(camp)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-4 h-4 text-slate-500" />
                        <span>Detail Dokumen</span>
                      </button>

                      <button
                        onClick={() => handleOpenRejectModal(camp)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-red-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <XCircle className="w-4 h-4 text-slate-500 hover:text-red-600" />
                        <span>Tolak</span>
                      </button>

                      <button
                        onClick={() => handleApprove(camp)}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Setujui &amp; Tayangkan</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Existing Active Campaigns under Audit */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs mt-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <span>Daftar Kampanye Aktif yang Sedang Diawasi</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
                      {filteredMonitoredCampaigns.length} Program
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monitoring kampanye aktif publik, peninjauan kelayakan profil, audit LPJ, dan kewenangan penangguhan (suspend).
                  </p>
                </div>

                {/* Filter Tabs & Search Bar */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari kampanye / inisiator..."
                      value={monitoredSearch}
                      onChange={(e) => setMonitoredSearch(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 w-44 sm:w-56"
                    />
                    {monitoredSearch && (
                      <button
                        onClick={() => setMonitoredSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold">
                    <button
                      onClick={() => setMonitoredFilter('all')}
                      className={`px-3 py-1 rounded-lg transition-colors ${
                        monitoredFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Semua ({activeCampaigns.length})
                    </button>
                    <button
                      onClick={() => setMonitoredFilter('active')}
                      className={`px-3 py-1 rounded-lg transition-colors ${
                        monitoredFilter === 'active'
                          ? 'bg-white text-blue-700 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Aktif ({runningActiveCampaigns.length})
                    </button>
                    <button
                      onClick={() => setMonitoredFilter('suspended')}
                      className={`px-3 py-1 rounded-lg transition-colors ${
                        monitoredFilter === 'suspended'
                          ? 'bg-white text-red-700 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dihentikan ({suspendedCampaigns.length})
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                      <th className="p-3 rounded-l-xl">Kampanye</th>
                      <th className="p-3">Inisiator</th>
                      <th className="p-3">Perolehan Donasi</th>
                      <th className="p-3">Relawan</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 rounded-r-xl text-right">Aksi Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMonitoredCampaigns.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-10 text-slate-400">
                          <Info className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <p className="font-semibold text-slate-600">Tidak ada kampanye yang sesuai dengan filter.</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Ubah kata kunci pencarian atau tab filter di atas.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredMonitoredCampaigns.map((camp) => (
                        <tr key={camp.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3 font-semibold text-slate-900 max-w-xs">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 shrink-0 overflow-hidden">
                                {resolveImageUrl(camp.imageUrl) && !failedImgMap[`row-${camp.id}`] && (
                                  <img
                                    src={resolveImageUrl(camp.imageUrl)}
                                    alt={camp.title}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedImgMap((prev) => ({ ...prev, [`row-${camp.id}`]: true }))
                                    }
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="truncate">
                                <span className="font-semibold text-slate-900 block truncate" title={camp.title}>
                                  {camp.title}
                                </span>
                                <span className="text-[10px] text-slate-400 block truncate">
                                  {camp.category} • {camp.locationCity}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-slate-600 font-medium">
                            <div className="truncate max-w-[150px]">
                              <span>{camp.initiatorName}</span>
                              <span className="block text-[10px] text-slate-400 truncate">
                                {camp.initiatorRole}
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-slate-800 font-bold">
                            <div>{formatRupiah(camp.collectedFunds || 0)}</div>
                            {camp.targetFunds ? (
                              <span className="text-[10px] font-normal text-slate-400 block">
                                Target: {formatRupiah(camp.targetFunds)}
                              </span>
                            ) : null}
                          </td>
                          <td className="p-3 text-slate-800">
                            {camp.filledVolunteers || 0} / {camp.targetVolunteers || 0}
                          </td>
                          <td className="p-3">
                            {camp.status === 'suspended' || camp.status === 'stopped' ? (
                              <span className="bg-red-100 text-red-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 border border-red-200">
                                <Ban className="w-3 h-3 text-red-600" />
                                Dihentikan
                              </span>
                            ) : camp.status === 'closed' || camp.status === 'completed' ? (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Selesai (Ditutup)
                              </span>
                            ) : (
                              <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-blue-600" />
                                Aktif & Sah
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap sm:flex-nowrap">
                              {/* Tombol Detail Profil Kampanye Utuh */}
                              <button
                                onClick={() => setDetailModalCampaign(camp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-semibold transition-colors text-xs"
                                title="Lihat Profil & Kelayakan Kampanye Utuh"
                              >
                                <Eye className="w-3.5 h-3.5 text-blue-600" />
                                <span>Detail</span>
                              </button>

                              {/* Tombol Audit LPJ */}
                              <button
                                onClick={() => onOpenLpjModal(camp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg font-semibold transition-colors text-xs"
                                title="Audit Laporan Pertanggungjawaban (LPJ)"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-500" />
                                <span>Audit LPJ</span>
                              </button>

                              {/* Tombol Hentikan (Suspend / Stop) */}
                              {camp.status === 'suspended' || camp.status === 'stopped' ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg font-semibold text-xs cursor-not-allowed opacity-75"
                                  title="Kampanye ini sudah dihentikan secara paksa"
                                >
                                  <Ban className="w-3.5 h-3.5 text-slate-400" />
                                  <span>Dihentikan</span>
                                </span>
                              ) : (
                                <button
                                  onClick={() => handleOpenSuspendModal(camp)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-600 hover:text-white text-red-700 border border-red-200 rounded-lg font-semibold transition-colors text-xs shadow-2xs cursor-pointer"
                                  title="Hentikan / Tangguhkan Kampanye Secara Paksa"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Hentikan Kampanye</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* TAB 2: AUDIT LPJ */}
        {activeTab === 'audit_lpj' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pusat Audit Transparansi LPJ & Bukti Kuitansi Penyaluran Dana
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setiap laporan belanja wajib diperiksa kesesuaiannya dengan kuitansi fisik toko dan dokumentasi serah terima di lapangan.
                </p>
              </div>
              <button
                onClick={fetchAdminLpj}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors self-start sm:self-auto cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLpj ? 'animate-spin' : ''}`} />
                <span>Muat Ulang LPJ</span>
              </button>
            </div>

            <div className="space-y-4">
              {displayLpjList.length === 0 ? (
                <div className="p-8 text-center text-slate-500 font-sans border border-slate-200 rounded-2xl bg-slate-50/50">
                  <FileText className="w-8 h-8 text-blue-500 mx-auto mb-2 opacity-60" />
                  <div className="font-bold text-slate-800 text-sm">Belum Ada LPJ Menunggu Audit</div>
                  <div className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Seluruh laporan pertanggungjawaban yang diunggah oleh inisiator akan masuk ke antrean ini untuk diverifikasi keaslian notanya.
                  </div>
                </div>
              ) : (
                displayLpjList.map((lpj) => {
                  const isVerified = verifiedLpjIds.includes(lpj.id) || lpj.status === 'verified' || lpj.status === 'sah';
                  const isRejectedLpj = lpj.status === 'rejected';
                  return (
                    <div
                      key={lpj.id}
                      className={`border rounded-2xl p-5 transition-colors flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 ${
                        isRejectedLpj
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">{lpj.title}</span>

                          {/* Badge Indikator Jenis LPJ: Akhir vs Progress */}
                          {lpj.isFinal ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-purple-100 text-purple-900 px-2.5 py-0.5 rounded-full border border-purple-300 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-purple-600" />
                              LPJ Akhir (Final)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-sky-100 text-sky-800 px-2.5 py-0.5 rounded-full border border-sky-300">
                              <Layers className="w-3 h-3 text-sky-600" />
                              LPJ Progress (Tahapan)
                            </span>
                          )}

                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Terverifikasi Sah
                            </span>
                          ) : isRejectedLpj ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full border border-rose-300">
                              <XCircle className="w-3 h-3 text-rose-600" />
                              Ditolak Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              Menunggu Verifikasi
                            </span>
                          )}

                          {lpj.campaignStatus === 'closed' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full border border-slate-300">
                              <Lock className="w-3 h-3 text-slate-600" />
                              Kampanye Ditutup
                            </span>
                          )}
                        </div>

                        {/* Notice Otomatisasi Penutupan Kampanye */}
                        {lpj.isFinal && !isVerified && !isRejectedLpj && (
                          <div className="bg-purple-50 border border-purple-200 text-purple-900 rounded-xl px-3 py-1.5 text-[11px] flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                            <span>
                              <strong>LPJ Akhir:</strong> Menyetujui laporan ini akan <strong>secara otomatis menutup status kampanye</strong> menjadi Selesai (Closed).
                            </span>
                          </div>
                        )}

                        {isRejectedLpj && lpj.rejectionReason && (
                          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-3 py-2 text-[11px] flex items-start gap-2">
                            <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                            <div>
                              <strong>Alasan Penolakan:</strong> {lpj.rejectionReason}
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{lpj.description}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                          {lpj.campaignMode !== 'relawan' && (
                            <>
                              <span>Nominal Realisasi: <strong className="text-blue-700 font-bold">{formatRupiah(lpj.realizedAmount)}</strong></span>
                              <span>•</span>
                            </>
                          )}
                          <span>Tanggal: {lpj.date}</span>
                          <span>•</span>
                          <span>Kampanye: <strong className="text-slate-800">{lpj.campaignTitle}</strong></span>
                          <span>•</span>
                          <span>Foto Kegiatan: <strong>{lpj.documentationPhotos.length}</strong></span>
                          {lpj.campaignMode !== 'relawan' && (
                            <>
                              <span>•</span>
                              <span>Bukti Kuitansi: <strong>{lpj.receiptPhotos.length}</strong></span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedLpjDetail(lpj)}
                          className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          <span>Detail</span>
                        </button>

                        {isVerified ? (
                          <button
                            type="button"
                            disabled={isProcessingLpj}
                            onClick={() => handleUnverifyLpj(lpj.id)}
                            className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Batalkan Sah</span>
                          </button>
                        ) : isRejectedLpj ? (
                          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            Menunggu Revisi Inisiator
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isProcessingLpj}
                              onClick={() => handleApproveLpj(lpj.id)}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Terima &amp; Verifikasi LPJ</span>
                            </button>
                            <button
                              type="button"
                              disabled={isProcessingLpj}
                              onClick={() => handleOpenRejectLpjModal(lpj.id)}
                              className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Tolak LPJ</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: AUDIT TRANSAKSI SANDBOX */}
        {activeTab === 'transaksi' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Log Transaksi Moneter Sandbox & Live PostgreSQL
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pengawasan transaksi gateway QRIS dan Virtual Account tanpa peredaran uang riil, dijamin oleh prinsip ACID.
                </p>
              </div>
              <button
                onClick={fetchAdminDonations}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors self-start sm:self-auto cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDonations ? 'animate-spin' : ''}`} />
                <span>Muat Ulang Transaksi</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                    <th className="p-3 rounded-l-xl">Kode Referensi</th>
                    <th className="p-3">Waktu Transaksi</th>
                    <th className="p-3">Metode Gateway</th>
                    <th className="p-3">Nominal (Rp)</th>
                    <th className="p-3">Donatur & Kampanye</th>
                    <th className="p-3 rounded-r-xl text-right">Integritas ACID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminDonations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500 font-sans">
                        <CheckCircle2 className="w-8 h-8 text-blue-500 mx-auto mb-2 opacity-60" />
                        <div className="font-bold text-slate-800 text-sm">Belum Ada Transaksi Moneter di Database</div>
                        <div className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                          Transaksi donasi via QRIS dan Virtual Account yang berhasil diverifikasi di gateway akan tercatat secara otomatis di sini dengan jaminan ACID.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    adminDonations.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                            <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                              {d.reference_code || `INV-${d.id}`}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-slate-600">
                          {d.created_at ? new Date(d.created_at).toLocaleString('id-ID') : 'Baru saja'}
                        </td>
                        <td className="p-3">
                          <span className="bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-md font-bold uppercase text-[10px]">
                            {d.payment_channel || d.payment_method || 'QRIS'}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          {formatRupiah(Number(d.amount))}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{d.donor_name || 'Hamba Allah'}</span>
                            {d.is_anonymous && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                Anonim
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {d.campaign?.title || `Kampanye ID #${d.campaign_id}`}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200 text-[10px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ACID Committed ({d.status ? d.status.toUpperCase() : 'PAID'})
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: SISTEM & INTEGRITAS ACID */}
        {activeTab === 'sistem' && (
          <div className="mt-6 max-w-3xl bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Laporan Keamanan & Standar Integritas Sistem (ACID)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verifikasi integritas transaksi moneter ACID dan perlindungan race condition saat pencatatan donasi bersamaan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900">Atomicity (A)</span>
                <p className="text-slate-600 text-[11px]">
                  Pencatatan saldo kampanye dan histori donasi dieksekusi dalam satu transaksi tunggal. Tidak ada status gantung.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900">Consistency (C)</span>
                <p className="text-slate-600 text-[11px]">
                  Total donasi agregat pada live counter selalu presisi dan seimbang dengan jumlah seluruh invoice PAID.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900">Isolation (I)</span>
                <p className="text-slate-600 text-[11px]">
                  Dukungan multithread concurrent checkout tanpa risiko race condition pada kuota relawan atau dana.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900">Durability (D)</span>
                <p className="text-slate-600 text-[11px]">
                  Setiap mutasi donasi langsung dicatat permanen dalam ledger digital dengan nomor referensi unik anti-duplikasi.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1B: VERIFIKASI INISIATOR */}
        {activeTab === 'initiators' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BadgeCheck className="w-5 h-5 text-blue-600" />
                  <span>Verifikasi Akun Inisiator</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verifikasi pengguna yang menggalang aksi agar mendapatkan label resmi <strong>Inisiator Terverifikasi</strong> pada katalog publik.
                </p>
              </div>

              <button
                type="button"
                onClick={fetchAdminInitiators}
                disabled={isLoadingInitiators}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInitiators ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>

            {/* Filter & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={initiatorSearch}
                  onChange={(e) => setInitiatorSearch(e.target.value)}
                  placeholder="Cari nama, email, atau domisili inisiator..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setInitiatorFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    initiatorFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({adminInitiators.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInitiatorFilter('unverified')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    initiatorFilter === 'unverified' ? 'bg-amber-500 text-slate-950 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Menunggu Verifikasi</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${initiatorFilter === 'unverified' ? 'bg-slate-950/15 text-slate-950' : 'bg-amber-100 text-amber-800'}`}>
                    {unverifiedInitiatorsCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setInitiatorFilter('verified')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    initiatorFilter === 'verified' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Terverifikasi</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${initiatorFilter === 'verified' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'}`}>
                    {verifiedInitiatorsCount}
                  </span>
                </button>
              </div>
            </div>

            {isLoadingInitiators && adminInitiators.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Memuat daftar akun inisiator...
              </div>
            ) : filteredAdminInitiators.length === 0 ? (
              <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                Tidak ada akun inisiator yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Inisiator</th>
                      <th className="py-3 px-4">Domisili &amp; Kontak</th>
                      <th className="py-3 px-4 text-center">Kampanye</th>
                      <th className="py-3 px-4">Status Verifikasi</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAdminInitiators.map((initiator) => {
                      const isToggling = togglingVerifyInitiatorId === initiator.id;
                      const isSuspending = suspendingUserId === initiator.id;
                      const isDeleting = deletingUserId === initiator.id;
                      const isSelf = String(initiator.id) === String(currentUser.id);
                      const isRowBusy = isToggling || isSuspending || isDeleting;
                      return (
                        <tr key={initiator.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{initiator.name}</span>
                              {initiator.is_verified && (
                                <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">{initiator.email}</div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <div>{initiator.city_domicile || 'Indonesia'}</div>
                            {initiator.phone_whatsapp && (
                              <div className="text-[11px] text-slate-400">{initiator.phone_whatsapp}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold">
                              {initiator.campaigns_count} Aksi
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {initiator.is_verified ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]">
                                  <BadgeCheck className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Inisiator Terverifikasi</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px]">
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Menunggu Verifikasi</span>
                                </span>
                              )}
                              {initiator.is_suspended && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[10px]">
                                  <Ban className="w-3 h-3" />
                                  <span>Akun Dihentikan</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2 flex-nowrap">
                              {initiator.is_verified ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleRequestToggleVerifyInitiator(initiator)}
                                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {isToggling ? 'Memproses...' : 'Batalkan Verifikasi'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleRequestToggleVerifyInitiator(initiator)}
                                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  {isToggling ? 'Memproses...' : 'Verifikasi Inisiator'}
                                </button>
                              )}

                              {!isSelf && (
                                <>
                                  {initiator.is_suspended ? (
                                    <button
                                      type="button"
                                      disabled={isRowBusy}
                                      onClick={() => handleOpenSuspendUserModal(initiator)}
                                      className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      <span>{isSuspending ? 'Memproses...' : 'Aktifkan'}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isRowBusy}
                                      onClick={() => handleOpenSuspendUserModal(initiator)}
                                      className="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      <span>{isSuspending ? 'Memproses...' : 'Hentikan'}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isRowBusy}
                                    onClick={() => handleRequestDeleteUser(initiator)}
                                    title="Hapus Pengguna"
                                    aria-label={`Hapus ${initiator.name}`}
                                    className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: VERIFIKASI AKUN INISIATOR (AUTH-04) */}
        {/* TAB 5: PENGELOLA PENGGUNA */}
        {activeTab === 'users' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-600" />
                  <span>Pengelola Pengguna</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola seluruh akun pengguna platform, ubah hak akses Administrator, hentikan sementara akun yang melanggar ketentuan, atau hapus akun.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={fetchAdminUsers}
                  disabled={isLoadingUsers}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                  <span>Segarkan Data</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama, email, atau nomor telepon..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setUserFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    userFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({adminUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUserFilter('active')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    userFilter === 'active'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Aktif</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${userFilter === 'active' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                    {activeUsersCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setUserFilter('suspended')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    userFilter === 'suspended'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Dihentikan</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${userFilter === 'suspended' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
                    {suspendedUsersCount}
                  </span>
                </button>
              </div>
            </div>

            {/* Users Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4">Nama &amp; Email</th>
                      <th className="py-3 px-4">Kontak</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoadingUsers ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-500">
                          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                          <span>Memuat daftar pengguna...</span>
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-500">
                          <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                          <p className="font-semibold text-slate-700">Tidak ada data pengguna yang cocok</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau filter status akun.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((user) => {
                        const isSelf = String(user.id) === String(currentUser.id);
                        const isSuspending = suspendingUserId === user.id;
                        const isDeleting = deletingUserId === user.id;
                        const isSuspended = Boolean(user.is_suspended);
                        return (
                          <tr key={user.id} className={`transition-colors ${isSuspended ? 'bg-rose-50/40' : 'hover:bg-slate-50/80'}`}>
                            {/* User Info */}
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <div className={`w-9 h-9 rounded-xl text-white font-bold flex items-center justify-center shrink-0 shadow-xs text-xs ${isSuspended ? 'bg-rose-600' : 'bg-gradient-to-tr from-blue-600 to-emerald-500'}`}>
                                  {user.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                    <span>{user.name}</span>
                                    {isSelf && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-blue-800 font-bold">
                                        Akun Anda
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                    <Mail className="w-3 h-3 text-slate-400" />
                                    <span>{user.email}</span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Contact */}
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-1 text-slate-700">
                                <Phone className="w-3 h-3 text-slate-400" />
                                <span>{user.phone || user.phone_whatsapp || 'Belum diisi'}</span>
                              </div>
                            </td>

                            {/* Role */}
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                  user.role === 'admin'
                                    ? 'bg-blue-100 text-blue-800 border-blue-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {user.role === 'admin' ? 'Administrator' : 'Pengguna'}
                              </span>
                            </td>

                            {/* Account Status */}
                            <td className="py-3.5 px-4">
                              {isSuspended ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                    <Ban className="w-3.5 h-3.5 text-rose-600" />
                                    <span>Dihentikan</span>
                                  </span>
                                  {user.suspension_reason && (
                                    <p className="text-[10px] text-rose-700 max-w-[200px] line-clamp-2" title={user.suspension_reason}>
                                      {user.suspension_reason}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Aktif</span>
                                </span>
                              )}
                            </td>

                            {/* Action Buttons */}
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-2 flex-wrap">
                                {/* Role Switcher: Admin / User */}
                                {!isSelf && (
                                  user.role === 'admin' ? (
                                    <button
                                      type="button"
                                      disabled={updatingRoleId === user.id}
                                      onClick={() => handleUpdateUserRole(user.id, 'user')}
                                      className="px-2.5 py-1.5 text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold transition-colors border border-slate-200 flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                      title="Cabut peran Administrator"
                                    >
                                      {updatingRoleId === user.id ? (
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                                      )}
                                      <span>Cabut Admin</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={updatingRoleId === user.id}
                                      onClick={() => handleUpdateUserRole(user.id, 'admin')}
                                      className="px-2.5 py-1.5 text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-xl text-xs font-semibold transition-colors border border-blue-200 flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                      title="Tetapkan sebagai Administrator platform"
                                    >
                                      {updatingRoleId === user.id ? (
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                                      )}
                                      <span>Jadikan Admin</span>
                                    </button>
                                  )
                                )}

                                {/* Suspend / Activate Button */}
                                {!isSelf && (
                                  <button
                                    type="button"
                                    disabled={isSuspending || isDeleting}
                                    onClick={() => handleOpenSuspendUserModal(user)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer border ${
                                      isSuspended
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                    }`}
                                  >
                                    {isSuspending ? (
                                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : isSuspended ? (
                                      <PlayCircle className="w-3.5 h-3.5" />
                                    ) : (
                                      <PauseCircle className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isSuspended ? 'Aktifkan Kembali' : 'Hentikan Pengguna'}</span>
                                  </button>
                                )}

                                {/* Delete User Button */}
                                {!isSelf && (
                                  <button
                                    type="button"
                                    disabled={isDeleting || isSuspending}
                                    onClick={() => handleRequestDeleteUser(user)}
                                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isDeleting ? (
                                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                    <span>Hapus Pengguna</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: PENCAIRAN DANA (DIS-02) */}
        {activeTab === 'disbursements' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-600" />
                  <span>Antrean Validasi Pencairan Dana</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verifikasi pengajuan pencairan dana kampanye oleh Inisiator dengan validasi ACID mutasi saldo dompet program.
                </p>
              </div>

              <button
                onClick={fetchAdminDisbursements}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors self-start sm:self-auto shadow-xs"
                title="Muat ulang data pencairan"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDisbursements ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>

            {/* Quick KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                <div className="text-xs text-slate-500">Total Pengajuan</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{adminDisbursements.length}</div>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl">
                <div className="text-xs text-amber-800 font-medium">Menunggu Validasi</div>
                <div className="text-xl font-bold text-amber-700 mt-1">{pendingDisbursementsCount}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-2xl">
                <div className="text-xs text-emerald-800 font-medium">Telah Disetujui</div>
                <div className="text-xl font-bold text-emerald-700 mt-1">{approvedDisbursementsCount}</div>
              </div>
              <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-2xl">
                <div className="text-xs text-blue-800 font-medium">Total Dana Cair</div>
                <div className="text-lg sm:text-xl font-bold text-blue-700 mt-1 truncate" title={formatRupiah(totalDisbursedAmount)}>
                  {formatRupiah(totalDisbursedAmount)}
                </div>
              </div>
            </div>

            {disbursementLoadError && (
              <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                <span>Data pengajuan pencairan tidak dapat dimuat: {disbursementLoadError}</span>
                <button
                  onClick={fetchAdminDisbursements}
                  className="font-semibold underline underline-offset-2 self-start sm:self-auto"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {/* Search & Status Filters */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={disbursementSearch}
                  onChange={(e) => setDisbursementSearch(e.target.value)}
                  placeholder="Cari kampanye, inisiator, bank, rekening..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setDisbursementFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                    disbursementFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua ({adminDisbursements.length})
                </button>
                <button
                  onClick={() => setDisbursementFilter('pending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 ${
                    disbursementFilter === 'pending'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Pending ({pendingDisbursementsCount})</span>
                </button>
                <button
                  onClick={() => setDisbursementFilter('approved')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 ${
                    disbursementFilter === 'approved'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Disetujui ({approvedDisbursementsCount})</span>
                </button>
                <button
                  onClick={() => setDisbursementFilter('rejected')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5 ${
                    disbursementFilter === 'rejected'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                  }`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Ditolak ({rejectedDisbursementsCount})</span>
                </button>
              </div>
            </div>

            {/* Table of Disbursements */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Nama Kampanye & Inisiator</th>
                    <th className="py-3 px-4">Nominal Pencairan</th>
                    <th className="py-3 px-4">Bank, Nomor & Nama Rekening</th>
                    <th className="py-3 px-4">Alasan Pencairan</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Aksi Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {isLoadingDisbursements && adminDisbursements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Memuat data pengajuan pencairan...
                      </td>
                    </tr>
                  ) : disbursementLoadError && adminDisbursements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Data pengajuan belum tersedia karena gagal dimuat.
                      </td>
                    </tr>
                  ) : filteredDisbursements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <DollarSign className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-600 text-sm">
                          {adminDisbursements.length === 0
                            ? 'Belum ada pengajuan pencairan dana.'
                            : 'Tidak ada pengajuan yang sesuai dengan filter.'}
                        </p>
                        {adminDisbursements.length > 0 && (
                          <p className="text-[11px] mt-0.5">Ubah filter status atau kata kunci pencarian di atas.</p>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredDisbursements.map((d) => {
                      const campaignTitle = d.campaign?.title || `Kampanye ID #${d.campaign_id}`;
                      const initiatorName = d.user?.name || d.campaign?.user?.name || d.account_name || 'Inisiator Kampanye';
                      const initiatorEmail = d.user?.email || d.campaign?.user?.email;
                      const accountNumber = d.account_number || d.bank_account || '-';
                      const isProcessing = processingDisbursementId === d.id;

                      return (
                        <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* 1. Nama Kampanye & Inisiator */}
                          <td className="py-3.5 px-4 align-top max-w-[240px]">
                            <div className="font-bold text-slate-900 line-clamp-2" title={campaignTitle}>
                              {campaignTitle}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 text-slate-600">
                              <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px] shrink-0">
                                {initiatorName.charAt(0).toUpperCase()}
                              </span>
                              <span className="font-medium text-[11px] truncate" title={initiatorName}>
                                {initiatorName}
                              </span>
                            </div>
                            {initiatorEmail && (
                              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                                {initiatorEmail}
                              </div>
                            )}
                          </td>

                          {/* 2. Nominal Pencairan (format Rupiah) */}
                          <td className="py-3.5 px-4 align-top whitespace-nowrap">
                            <span className="text-emerald-700 font-bold font-mono text-sm block">
                              {formatRupiah(Number(d.amount))}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              ID: #{d.id}
                            </span>
                          </td>

                          {/* 3. Bank, Nomor Rekening, & Nama Rekening */}
                          <td className="py-3.5 px-4 align-top max-w-[200px]">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold text-[10px] uppercase border border-blue-200">
                                {d.bank_name}
                              </span>
                              <span className="font-mono font-bold text-slate-900 tracking-wide text-xs">
                                {accountNumber}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-700 mt-1 font-medium">
                              A.N: <strong className="text-slate-900">{d.account_name}</strong>
                            </div>
                          </td>

                          {/* 4. Alasan Pencairan */}
                          <td className="py-3.5 px-4 align-top max-w-[220px]">
                            <p className="text-slate-700 text-xs line-clamp-3" title={d.reason || '-'}>
                              {d.reason || 'Tidak ada alasan khusus yang dicantumkan.'}
                            </p>
                            {d.admin_notes && (
                              <div className="mt-1.5 text-[10px] text-slate-600 bg-slate-50 p-1.5 rounded-md border border-slate-200">
                                <strong>Catatan Admin:</strong> {d.admin_notes}
                              </div>
                            )}
                          </td>

                          {/* 5. Status (Pending/Approved/Rejected) */}
                          <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                            {d.status === 'pending' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shadow-2xs">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Menunggu (Pending)</span>
                              </span>
                            )}
                            {d.status === 'approved' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-2xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Disetujui (Approved)</span>
                              </span>
                            )}
                            {d.status === 'rejected' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200 shadow-2xs">
                                <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                <span>Ditolak (Rejected)</span>
                              </span>
                            )}
                          </td>

                          {/* 6. Tombol Aksi */}
                          <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedDisbursementDetail(d)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold transition-colors cursor-pointer"
                                title="Lihat detail lengkap pencairan dana"
                              >
                                <Eye className="w-3.5 h-3.5 text-blue-600" />
                                <span>Detail</span>
                              </button>

                              {d.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateDisbursementStatus(d.id, 'approved')}
                                    disabled={isProcessing}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-md hover:shadow-emerald-600/20 cursor-pointer"
                                    title="Setujui permohonan pencairan dana"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Setujui</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateDisbursementStatus(d.id, 'rejected')}
                                    disabled={isProcessing}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-md hover:shadow-rose-600/20 cursor-pointer"
                                    title="Tolak permohonan pencairan dana"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Tolak</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 7: ADUAN KAMPANYE PUBLIK (REP-02) */}
        {activeTab === 'reports' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Flag className="w-5 h-5 text-rose-600" />
                  <span>Antrean Aduan & Laporan Kampanye Fiktif</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tinjau laporan kejanggalan dari masyarakat, periksa bukti pendukung, dan bekukan kampanye yang terbukti melanggar.
                </p>
              </div>

              <button
                type="button"
                onClick={fetchAdminReports}
                disabled={isLoadingReports}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors self-start sm:self-auto shadow-xs cursor-pointer"
                title="Muat ulang daftar aduan kampanye"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReports ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>

            {/* Quick KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                <div className="text-xs text-slate-500">Total Aduan</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{adminReports.length}</div>
              </div>
              <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-2xl">
                <div className="text-xs text-rose-800 font-medium">Menunggu (Pending)</div>
                <div className="text-xl font-bold text-rose-700 mt-1">{pendingReportsCount}</div>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl">
                <div className="text-xs text-amber-800 font-medium">Sedang Diinvestigasi</div>
                <div className="text-xl font-bold text-amber-700 mt-1">{investigatingReportsCount}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-2xl">
                <div className="text-xs text-emerald-800 font-medium">Selesai / Ditutup</div>
                <div className="text-xl font-bold text-emerald-700 mt-1">{resolvedReportsCount + dismissedReportsCount}</div>
              </div>
            </div>

            {/* Search & Status Filters */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Cari pelapor, email, kategori, atau judul kampanye..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setReportFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    reportFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua ({adminReports.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReportFilter('pending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    reportFilter === 'pending'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                  }`}
                >
                  Pending ({pendingReportsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setReportFilter('investigating')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    reportFilter === 'investigating'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  Investigasi ({investigatingReportsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setReportFilter('resolved')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    reportFilter === 'resolved'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  }`}
                >
                  Resolved ({resolvedReportsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setReportFilter('dismissed')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    reportFilter === 'dismissed'
                      ? 'bg-slate-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  Dismissed ({dismissedReportsCount})
                </button>
              </div>
            </div>

            {/* Tabel Laporan Aduan */}
            <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Nama Pelapor</th>
                    <th className="py-3 px-4">Kategori Aduan</th>
                    <th className="py-3 px-4">Kampanye yang Dilaporkan</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Aksi Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {isLoadingReports ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-600" />
                        <span>Memuat daftar laporan aduan kampanye...</span>
                      </td>
                    </tr>
                  ) : filteredReports.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Flag className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-600 text-sm">
                          Tidak ada laporan aduan kampanye ditemukan.
                        </p>
                        <p className="text-[11px] mt-0.5">
                          Belum ada laporan masuk dari publik atau tidak cocok dengan filter pencarian.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredReports.map((rep) => {
                      const isProcessing = processingReportId === rep.id;
                      const isCampaignSuspended = rep.campaign?.status === 'suspended';
                      const evidenceUrl = getReportEvidenceUrl(rep);
                      const formattedDate = rep.created_at
                        ? new Date(rep.created_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Baru saja';

                      return (
                        <tr key={rep.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* 1. Nama Pelapor */}
                          <td className="py-3.5 px-4 align-top">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                              <span>{rep.reporter_name || rep.user?.name || 'Pelapor Publik'}</span>
                              {rep.user_id && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 font-semibold">
                                  Akun Terdaftar
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {rep.reporter_email}
                            </div>
                          </td>

                          {/* 2. Kategori Aduan */}
                          <td className="py-3.5 px-4 align-top max-w-[220px]">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px] uppercase">
                              {getReportCategoryLabel(rep.category || rep.reason_category)}
                            </span>
                            <p className="text-[11px] text-slate-600 line-clamp-2 mt-1">
                              {rep.description}
                            </p>
                            {evidenceUrl && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 font-semibold mt-1">
                                <FileText className="w-3 h-3" />
                                Ada Lampiran Bukti
                              </span>
                            )}
                          </td>

                          {/* 3. Kampanye yang Dilaporkan */}
                          <td className="py-3.5 px-4 align-top max-w-[240px]">
                            <div className="font-bold text-slate-900 line-clamp-2">
                              {rep.campaign?.title || `Kampanye ID #${rep.campaign_id}`}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className="text-[10px] text-slate-400">
                                ID #{rep.campaign_id}
                              </span>
                              {isCampaignSuspended ? (
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 font-bold border border-red-200">
                                  SUSPENDED
                                </span>
                              ) : (
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-semibold uppercase">
                                  {rep.campaign?.status || 'active'}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 4. Tanggal */}
                          <td className="py-3.5 px-4 align-top whitespace-nowrap text-slate-600">
                            {formattedDate}
                          </td>

                          {/* 5. Status */}
                          <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                            {rep.status === 'pending' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                <Clock className="w-3.5 h-3.5 text-rose-600" />
                                <span>Pending</span>
                              </span>
                            )}
                            {rep.status === 'investigating' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                <span>Investigasi</span>
                              </span>
                            )}
                            {rep.status === 'resolved' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Resolved</span>
                              </span>
                            )}
                            {rep.status === 'dismissed' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                                <XCircle className="w-3.5 h-3.5 text-slate-500" />
                                <span>Dismissed</span>
                              </span>
                            )}
                          </td>

                          {/* 6. Tombol Detail & Aksi Cepat */}
                          <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedReportDetail(rep)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Lihat Detail</span>
                              </button>

                              {rep.status !== 'investigating' && rep.status !== 'resolved' && rep.status !== 'dismissed' && (
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleUpdateReportStatus(rep.id, 'investigating')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
                                  title="Tandai laporan sedang diinvestigasi"
                                >
                                  <span>Investigasi</span>
                                </button>
                              )}

                              {rep.status !== 'resolved' && rep.status !== 'dismissed' && (
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleUpdateReportStatus(rep.id, 'dismissed')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-500 hover:bg-slate-600 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
                                  title="Abaikan atau tolak laporan"
                                >
                                  <span>Abaikan/Tolak Laporan</span>
                                </button>
                              )}

                              {!isCampaignSuspended && rep.status !== 'resolved' && (
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleSuspendFromReport(rep)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                                  title="Bekukan kampanye dan tutup laporan sebagai resolved"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Suspend Kampanye</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 8: PENGAJUAN PERPANJANGAN TENGGAT DONASI & LOG AUDIT */}
        {activeTab === 'deadline_extensions' && (
          <div className="mt-6 space-y-6">
            {/* 1. Antrean Permohonan Perpanjangan Ke-2+ */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-amber-600" />
                    <span>Moderasi Pengajuan Perpanjangan Tenggat (Ke-2 dst.)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perpanjangan tenggat ke-2 dan seterusnya memerlukan persetujuan Admin. Tinjau alasan inisiator sebelum menyetujui atau menolak.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchAdminDeadlineExtensions}
                  disabled={isLoadingExtensions}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingExtensions ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
              </div>

              {adminDeadlineExtensions.length === 0 ? (
                <div className="p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 text-xs">
                  <Clock className="w-8 h-8 text-amber-400 mx-auto mb-2 opacity-70" />
                  <p className="font-bold text-slate-700">Belum ada pengajuan perpanjangan tenggat ke-2+</p>
                  <p className="text-slate-400 mt-0.5">
                    Permohonan perpanjangan lanjutan dari inisiator akan muncul di antrean ini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {adminDeadlineExtensions.map((ext) => {
                    const isProcessing = processingExtensionId === ext.id;
                    return (
                      <div
                        key={ext.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">
                              {ext.campaign?.title || `Kampanye #${ext.campaign_id}`}
                            </span>
                            {ext.status === 'pending' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                Menunggu Persetujuan
                              </span>
                            )}
                            {ext.status === 'approved' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Disetujui
                              </span>
                            )}
                            {ext.status === 'rejected' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Ditolak
                              </span>
                            )}
                          </div>
                          <div className="text-slate-600">
                            Inisiator: <strong>{ext.user?.name || 'Inisiator'}</strong> ({ext.user?.email || '-'})
                          </div>
                          <div className="text-slate-700 font-medium">
                            Perubahan Tenggat: <span className="text-slate-500">{ext.old_deadline || '-'}</span> →{' '}
                            <strong className="text-blue-700">{ext.new_deadline}</strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-slate-700">
                            <span className="font-semibold text-slate-500 block text-[10px]">Alasan Inisiator:</span>
                            {ext.reason}
                          </div>
                          {ext.admin_note && (
                            <div className="text-[11px] text-slate-500">
                              Catatan Admin: <strong>{ext.admin_note}</strong>
                            </div>
                          )}
                        </div>

                        {ext.status === 'pending' && (
                          <div className="flex flex-col gap-2 w-full lg:w-72 shrink-0">
                            <input
                              type="text"
                              placeholder="Catatan moderasi Admin (opsional)..."
                              value={extensionNoteMap[String(ext.id)] || ''}
                              onChange={(e) =>
                                setExtensionNoteMap((prev) => ({ ...prev, [String(ext.id)]: e.target.value }))
                              }
                              className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleModerateDeadlineExtension(ext.id, 'approve')}
                                className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Setujui</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleModerateDeadlineExtension(ext.id, 'reject')}
                                className="flex-1 px-3 py-2 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 font-bold rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Tolak</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Log Audit Perpanjangan Tenggat (Otomatis Ke-1 & Disetujui) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Log Audit Riwayat Perpanjangan Tenggat (Termasuk Otomatis Ke-1)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Seluruh perpanjangan ke-1 yang disetujui otomatis sistem tetap terekam di sini untuk keterbukaan audit Admin.
                </p>
              </div>

              {autoExtensionLogs.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  Belum ada riwayat perpanjangan tenggat yang tercatat.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                        <th className="p-3 rounded-l-xl">Kampanye</th>
                        <th className="p-3">Inisiator</th>
                        <th className="p-3">Tahap</th>
                        <th className="p-3">Perubahan Tanggal</th>
                        <th className="p-3">Alasan</th>
                        <th className="p-3 rounded-r-xl">Persetujuan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {autoExtensionLogs.map((log, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-3 font-semibold text-slate-900">{log.campaign_title}</td>
                          <td className="p-3 text-slate-600">{log.initiator_name}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              Ke-{log.extension_number || 1}
                            </span>
                          </td>
                          <td className="p-3 text-slate-700 whitespace-nowrap">
                            {log.old_deadline || '-'} → <strong>{log.new_deadline}</strong>
                          </td>
                          <td className="p-3 text-slate-600 max-w-xs">{log.reason}</td>
                          <td className="p-3 text-slate-700">{log.approved_by}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Detail Modal for Selected Campaign */}
      {selectedCampaign && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 min-w-0 flex-1">
                Dokumen Proposal: {selectedCampaign.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                aria-label="Tutup dokumen proposal"
                className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
            {resolveImageUrl(selectedCampaign.imageUrl) && !failedImgMap[`sel-${selectedCampaign.id}`] && (
              <img
                src={resolveImageUrl(selectedCampaign.imageUrl)}
                alt={selectedCampaign.title}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImgMap((prev) => ({ ...prev, [`sel-${selectedCampaign.id}`]: true }))
                }
                className="w-full h-44 object-cover rounded-2xl border border-slate-200"
              />
            )}
            <div className="text-xs space-y-2 text-slate-700">
              <p><strong>Inisiator:</strong> {selectedCampaign.initiatorName} ({selectedCampaign.initiatorRole})</p>
              <p><strong>Lokasi:</strong> {selectedCampaign.locationCity}</p>
              <p><strong>Mode:</strong> {selectedCampaign.mode.toUpperCase()}</p>
              <p><strong>Uraian Aksi:</strong> {selectedCampaign.description}</p>
              {selectedCampaign.targetFunds && (
                <p><strong>Target Dana:</strong> {formatRupiah(selectedCampaign.targetFunds)}</p>
              )}
              {selectedCampaign.targetVolunteers && (
                <p><strong>Target Relawan:</strong> {selectedCampaign.targetVolunteers} Orang</p>
              )}
            </div>

            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => handleOpenRejectModal(selectedCampaign)}
                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-red-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Tolak Proposal
              </button>
              <button
                type="button"
                onClick={() => handleApprove(selectedCampaign)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Setujui &amp; Tayangkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Kampanye Utuh (Untuk Peninjauan Kelayakan Admin) */}
      {detailModalCampaign && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Detail Profil Kampanye
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    ID #{detailModalCampaign.id} • Audit Kelayakan &amp; Pengawasan Platform
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {detailModalCampaign.status === 'suspended' || detailModalCampaign.status === 'stopped' ? (
                  <span className="bg-red-100 text-red-800 text-[11px] font-bold px-2.5 py-1 rounded-full hidden sm:inline-flex items-center gap-1 border border-red-200">
                    <Ban className="w-3 h-3 text-red-600" />
                    Dihentikan
                  </span>
                ) : detailModalCampaign.status === 'closed' || detailModalCampaign.status === 'completed' ? (
                  <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-full hidden sm:inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Selesai
                  </span>
                ) : detailModalCampaign.status === 'active' ? (
                  <span className="bg-blue-100 text-blue-800 text-[11px] font-bold px-2.5 py-1 rounded-full hidden sm:inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-blue-600" />
                    Aktif &amp; Sah
                  </span>
                ) : (
                  <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-1 rounded-full hidden sm:inline-flex">
                    Menunggu Verifikasi
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setDetailModalCampaign(null)}
                  aria-label="Tutup detail profil kampanye"
                  className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5 text-xs text-slate-700">
              {/* Image & Quick Badges */}
              <div
                className={`relative rounded-2xl overflow-hidden border border-slate-200 ${
                  resolveImageUrl(detailModalCampaign.imageUrl) && !failedImgMap[`detail-${detailModalCampaign.id}`]
                    ? ''
                    : 'pt-14 pb-3 bg-slate-800'
                }`}
              >
                {resolveImageUrl(detailModalCampaign.imageUrl) && !failedImgMap[`detail-${detailModalCampaign.id}`] && (
                  <img
                    src={resolveImageUrl(detailModalCampaign.imageUrl)}
                    alt={detailModalCampaign.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImgMap((prev) => ({ ...prev, [`detail-${detailModalCampaign.id}`]: true }))
                    }
                    className="w-full h-48 sm:h-56 object-cover"
                  />
                )}
                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                  <span className="bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full border border-white/20">
                    {detailModalCampaign.category}
                  </span>
                  <span className="bg-blue-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full border border-blue-400/30">
                    MODE: {detailModalCampaign.mode.toUpperCase()}
                  </span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 bg-gradient-to-t from-slate-950/90 to-slate-950/40 text-white p-3 rounded-xl backdrop-blur-xs">
                  <h4 className="text-sm sm:text-base font-bold line-clamp-2">
                    {detailModalCampaign.title}
                  </h4>
                </div>
              </div>

              {/* Grid Metadata Inisiator & Lokasi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Inisiator / Penanggung Jawab</span>
                  </div>
                  <div className="font-bold text-slate-900 text-sm">
                    {detailModalCampaign.initiatorName}
                  </div>
                  <div className="text-[11px] text-blue-700 font-medium">
                    {detailModalCampaign.initiatorRole}
                  </div>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-rose-600" />
                    <span>Lokasi Kegiatan</span>
                  </div>
                  <div className="font-bold text-slate-900 text-sm">
                    {detailModalCampaign.locationCity}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Cakupan Aksi Kemanusiaan Wilayah
                  </div>
                </div>
              </div>

              {/* Progress Finansial (Jika Mode Dana / Keduanya) */}
              {(detailModalCampaign.mode === 'dana' || detailModalCampaign.mode === 'keduanya') && (
                <div className="bg-blue-50/60 p-4 rounded-2xl border border-blue-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-blue-900 flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-blue-600" />
                      Realisasi & Target Penggalangan Dana
                    </span>
                    <span className="font-bold text-blue-700">
                      {Math.min(100, Math.round(((detailModalCampaign.collectedFunds || 0) / (detailModalCampaign.targetFunds || 1)) * 100))}%
                    </span>
                  </div>

                  <div className="w-full bg-blue-200/60 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-600 h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, ((detailModalCampaign.collectedFunds || 0) / (detailModalCampaign.targetFunds || 1)) * 100)}%`
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <div>
                      <span className="text-slate-500 block">Terkumpul:</span>
                      <strong className="text-slate-900 font-bold text-xs">
                        {formatRupiah(detailModalCampaign.collectedFunds || 0)}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 block">Target Total:</span>
                      <strong className="text-slate-900 font-bold text-xs">
                        {formatRupiah(detailModalCampaign.targetFunds || 0)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Kebutuhan Relawan (Jika Mode Relawan / Keduanya) */}
              {(detailModalCampaign.mode === 'relawan' || detailModalCampaign.mode === 'keduanya') && (
                <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-emerald-600" />
                      Kebutuhan Relawan Lapangan
                    </span>
                    <span className="font-bold text-emerald-700">
                      {detailModalCampaign.filledVolunteers || 0} / {detailModalCampaign.targetVolunteers || 0} Relawan
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{detailModalCampaign.eventDate || 'Jadwal Segera Dikonfirmasi'}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{detailModalCampaign.eventTime || '08:00 - 17:00 WIB'}</span>
                    </div>
                  </div>

                  {detailModalCampaign.taskCriteria && detailModalCampaign.taskCriteria.length > 0 && (
                    <div className="pt-2 border-t border-emerald-200/60">
                      <span className="text-[10px] font-bold text-emerald-900 uppercase block mb-1.5">
                        Kriteria / Tugas Relawan:
                      </span>
                      <ul className="space-y-1">
                        {detailModalCampaign.taskCriteria.map((crit, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{crit}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Deskripsi Lengkap Kampanye */}
              <div className="space-y-1.5">
                <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>Deskripsi & Latar Belakang Lengkap</span>
                </h5>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line text-xs">
                  {detailModalCampaign.description || 'Tidak ada uraian deskripsi detail untuk kampanye ini.'}
                </div>
              </div>

              {/* Informasi Laporan LPJ */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block">Laporan Pertanggungjawaban (LPJ)</span>
                  <span className="text-[11px] text-slate-500">
                    {detailModalCampaign.lpjReports?.length || 0} Laporan LPJ tercatat dalam sistem
                  </span>
                </div>
                <button
                  onClick={() => {
                    onOpenLpjModal(detailModalCampaign);
                    setDetailModalCampaign(null);
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-semibold text-xs transition-colors flex items-center gap-1 shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>Audit LPJ</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <button
                onClick={() => setDetailModalCampaign(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
              >
                Tutup
              </button>

              <div className="flex items-center gap-2">
                {detailModalCampaign.status !== 'suspended' && detailModalCampaign.status !== 'stopped' && (
                  <button
                    onClick={() => handleOpenSuspendModal(detailModalCampaign)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                    <span>Hentikan Kampanye</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog Konfirmasi Penolakan Kampanye (Reject + Alasan) */}
      {rejectTargetCampaign && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-md bg-white rounded-2xl sm:rounded-3xl border-2 border-rose-200 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="shrink-0 flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Tolak Pengajuan Kampanye?
                </h3>
                <p className="text-xs text-slate-500">
                  Inisiator dapat melihat catatan ini untuk memperbaiki pengajuan kampanyenya.
                </p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-xs text-rose-950">
              <span className="font-bold block line-clamp-2">{rejectTargetCampaign.title}</span>
              <span className="text-[11px] text-rose-700">Inisiator: {rejectTargetCampaign.initiatorName}</span>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-bold text-slate-700 block">
                Catatan / Alasan Penolakan (Ditampilkan ke Inisiator):
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Mohon lengkapi rincian anggaran, dokumen pendukung, atau deskripsi lokasi posko..."
                rows={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 bg-slate-50"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingReject}
                onClick={() => {
                  setRejectTargetCampaign(null);
                  setRejectReason('');
                }}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingReject}
                onClick={handleReject}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingReject ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Menolak...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Tolak Kampanye</span>
                  </>
                )}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog Konfirmasi Penghentian / Suspend Kampanye */}
      {suspendTargetCampaign && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-md bg-white rounded-2xl sm:rounded-3xl border-2 border-red-200 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-100 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Hentikan Kampanye Paksa?
                </h3>
                <p className="text-xs text-slate-500">
                  Tindakan moderasi administrator berwenang penuh.
                </p>
              </div>
            </div>

            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 space-y-1.5 text-xs text-red-900">
              <p className="font-semibold">
                Apakah Anda yakin ingin menghentikan kampanye ini secara paksa?
              </p>
              <p className="font-bold text-slate-900">
                "{suspendTargetCampaign.title}"
              </p>
              <p className="text-[11px] text-red-700 pt-1 leading-relaxed">
                • Kampanye akan berstatus <strong>Dihentikan (Suspended)</strong>.
                <br />
                • Kampanye <strong>otomatis hilang</strong> dari landing page donasi publik.
                <br />
                • Pembayaran donasi baru dan pendaftaran relawan langsung <strong>diblokir</strong>.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-bold text-slate-700 block">
                Alasan Penghentian Kampanye <span className="text-red-600">*</span>
              </label>
              <textarea
                value={suspendReason}
                onChange={(e) => {
                  setSuspendReason(e.target.value);
                  if (suspendError && e.target.value.trim().length >= 5) {
                    setSuspendError(null);
                  }
                }}
                placeholder="Contoh: Indikasi pelanggaran ketentuan, perubahan kondisi lapangan, atau permintaan audit dokumen ulang..."
                rows={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 bg-slate-50"
              />
              {suspendError && (
                <p className="text-[11px] font-semibold text-red-600">{suspendError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingSuspend}
                onClick={() => {
                  setSuspendTargetCampaign(null);
                  setSuspendError(null);
                }}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingSuspend}
                onClick={handleSuspendCampaign}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
              >
                {isSubmittingSuspend ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    <span>Ya, Hentikan Kampanye</span>
                  </>
                )}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Pencairan Dana */}
      <DisbursementDetailModal
        isOpen={!!selectedDisbursementDetail}
        disbursement={selectedDisbursementDetail}
        isAdmin
        isProcessing={processingDisbursementId === selectedDisbursementDetail?.id}
        onClose={() => setSelectedDisbursementDetail(null)}
        onApprove={(id) => handleUpdateDisbursementStatus(id, 'approved')}
        onReject={(id) => handleUpdateDisbursementStatus(id, 'rejected')}
      />

      {/* Modal Detail Laporan LPJ Lengkap (Read-Only) */}
      <LpjReportDetailModal
        isOpen={!!selectedLpjDetail}
        report={selectedLpjDetail}
        isAdmin
        isProcessing={isProcessingLpj}
        onClose={() => setSelectedLpjDetail(null)}
        onApprove={handleApproveLpj}
        onRequestReject={(lpjId) => handleOpenRejectLpjModal(lpjId)}
        onUnverify={handleUnverifyLpj}
      />

      {/* Modal Input Wajib Alasan Penolakan LPJ */}
      {rejectLpjTargetId && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isProcessingLpj) setRejectLpjTargetId(null);
          }}
          className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6"
        >
          <div className="relative w-full max-w-[95vw] sm:max-w-lg bg-white rounded-2xl sm:rounded-3xl border border-rose-200 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 truncate">Alasan Penolakan LPJ</h3>
                  <p className="text-[11px] text-slate-500">
                    Catatan ini wajib diisi dan akan ditampilkan langsung kepada Inisiator agar dapat diperbaiki.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isProcessingLpj}
                onClick={() => setRejectLpjTargetId(null)}
                aria-label="Tutup modal alasan penolakan LPJ"
                className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">

            {lpjRejectError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {lpjRejectError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Alasan Penolakan LPJ <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={4}
                value={lpjRejectReason}
                onChange={(e) => setLpjRejectReason(e.target.value)}
                placeholder="Contoh: Foto bukti kuitansi tidak terbaca jelas atau nominal belanja tidak sesuai dengan rincian pos..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
              />
            </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isProcessingLpj}
                onClick={() => setRejectLpjTargetId(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isProcessingLpj}
                onClick={handleSubmitRejectLpj}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isProcessingLpj ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>Kirim Penolakan LPJ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hentikan Pengguna (dengan alasan opsional) */}
      {suspendUserTarget && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && suspendingUserId === null) setSuspendUserTarget(null);
          }}
          className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6"
        >
          <div className="relative w-full max-w-[95vw] sm:max-w-md bg-white rounded-2xl sm:rounded-3xl border border-amber-200 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <PauseCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 truncate">Hentikan Pengguna</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {suspendUserTarget.name} ({suspendUserTarget.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={suspendingUserId !== null}
                onClick={() => setSuspendUserTarget(null)}
                aria-label="Tutup modal hentikan pengguna"
                className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">

            <p className="text-xs text-slate-600 leading-relaxed">
              Akun yang dihentikan tidak akan dapat masuk atau mengakses fitur platform sampai diaktifkan kembali oleh Admin.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Alasan Penghentian (Opsional)
              </label>
              <textarea
                rows={3}
                value={userSuspendReason}
                onChange={(e) => setUserSuspendReason(e.target.value)}
                placeholder="Contoh: Pelanggaran ketentuan komunitas atau aktivitas mencurigakan..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={suspendingUserId !== null}
                onClick={() => setSuspendUserTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={suspendingUserId !== null}
                onClick={() => executeToggleSuspendUser(suspendUserTarget.id, userSuspendReason)}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {suspendingUserId !== null ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <PauseCircle className="w-3.5 h-3.5" />
                )}
                <span>Ya, Hentikan Pengguna</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Umum Pengelola Pengguna */}
      <ConfirmModal
        isOpen={!!confirmDialog}
        onClose={() => {
          if (!isConfirmLoading) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog) return;
          setIsConfirmLoading(true);
          try {
            await confirmDialog.onConfirm();
            setConfirmDialog(null);
          } finally {
            setIsConfirmLoading(false);
          }
        }}
        title={confirmDialog?.title || 'Konfirmasi Aksi'}
        description={confirmDialog?.description || ''}
        confirmText={confirmDialog?.confirmText || 'Ya, Lanjutkan'}
        variant={confirmDialog?.variant || 'primary'}
        isLoading={isConfirmLoading}
      />

      {/* Modal Detail Laporan Aduan & Bukti (REP-02) */}
      {selectedReportDetail && (() => {
        const evidenceUrl = getReportEvidenceUrl(selectedReportDetail);
        const isPdfEvidence = Boolean(
          evidenceUrl && evidenceUrl.toLowerCase().split('?')[0].endsWith('.pdf')
        );
        const isProcessingDetail = processingReportId === selectedReportDetail.id;
        const isCampaignSuspended = selectedReportDetail.campaign?.status === 'suspended';

        return (
          <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
            <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
              {/* Header */}
              <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-rose-500/20 bg-gradient-to-r from-rose-600 to-slate-900 text-white">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Flag className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-200 truncate">
                      Detail Aduan Publik #{selectedReportDetail.id}
                    </div>
                    <h3 className="text-base font-bold text-white truncate">
                      {selectedReportDetail.campaign?.title || `Kampanye ID #${selectedReportDetail.campaign_id}`}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedReportDetail(null)}
                  className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-white/80 hover:text-white hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                  aria-label="Tutup Detail Aduan"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5 text-xs text-slate-700">
                {/* Metadata Pelapor & Kampanye */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Identitas Pelapor</div>
                    <div className="font-bold text-slate-900 text-sm">
                      {selectedReportDetail.reporter_name || selectedReportDetail.user?.name || 'Pelapor Publik'}
                    </div>
                    <div className="text-[11px] text-slate-600">{selectedReportDetail.reporter_email}</div>
                    {selectedReportDetail.user && (
                      <div className="text-[10px] text-blue-700 font-semibold pt-0.5">
                        Akun Terdaftar: {selectedReportDetail.user.name} (ID #{selectedReportDetail.user.id})
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-1">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Kategori & Status Laporan</div>
                    <div className="flex items-center gap-2 flex-wrap pt-0.5">
                      <span className="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[11px]">
                        {getReportCategoryLabel(selectedReportDetail.category || selectedReportDetail.reason_category)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800 font-bold text-[11px] uppercase">
                        {selectedReportDetail.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 pt-1">
                      Status Kampanye:{' '}
                      <strong className={isCampaignSuspended ? 'text-red-600' : 'text-slate-800'}>
                        {(selectedReportDetail.campaign?.status || 'active').toUpperCase()}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Kronologi Lengkap */}
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-rose-600" />
                    <span>Kronologi & Detail Kejanggalan</span>
                  </h4>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-slate-800 leading-relaxed whitespace-pre-line">
                    {selectedReportDetail.description}
                  </div>
                </div>

                {/* Bukti Pendukung (evidence_path) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">Bukti Pendukung Pelapor</h4>
                    {evidenceUrl && (
                      <div className="flex items-center gap-2">
                        <a
                          href={evidenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] border border-blue-200 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Tab Baru</span>
                        </a>
                        <a
                          href={evidenceUrl}
                          download
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] border border-slate-300 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh Bukti</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {!evidenceUrl ? (
                    <div className="p-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-center text-slate-500 text-xs">
                      Pelapor tidak melampirkan berkas bukti foto atau PDF.
                    </div>
                  ) : isPdfEvidence ? (
                    <a
                      href={evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">Dokumen Bukti (PDF)</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {selectedReportDetail.evidence_path}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-500" />
                    </a>
                  ) : (
                    <a
                      href={evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 hover:opacity-95 transition-opacity"
                      title="Klik untuk membuka ukuran penuh"
                    >
                      <img
                        src={evidenceUrl}
                        alt="Bukti Laporan Aduan"
                        className="w-full max-h-72 object-contain mx-auto"
                      />
                    </a>
                  )}
                </div>
              </div>

              {/* Footer Tombol Tindak Lanjut Admin */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedReportDetail(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Tutup
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isProcessingDetail || selectedReportDetail.status === 'investigating'}
                    onClick={() => handleUpdateReportStatus(selectedReportDetail.id, 'investigating')}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    Investigasi
                  </button>

                  <button
                    type="button"
                    disabled={isProcessingDetail || selectedReportDetail.status === 'dismissed'}
                    onClick={() => handleUpdateReportStatus(selectedReportDetail.id, 'dismissed')}
                    className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    Abaikan/Tolak Laporan
                  </button>

                  <button
                    type="button"
                    disabled={isProcessingDetail || (isCampaignSuspended && selectedReportDetail.status === 'resolved')}
                    onClick={() => handleSuspendFromReport(selectedReportDetail)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-sm flex items-center gap-1.5"
                  >
                    <Ban className="w-4 h-4" />
                    <span>Suspend Kampanye</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
