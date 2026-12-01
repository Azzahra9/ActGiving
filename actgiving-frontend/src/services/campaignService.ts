import api, { API_BASE_URL } from '../lib/axios';
import { Campaign, CampaignMode, CampaignSchedule, Category, LpjItem, PublicStats } from '../types';

export interface CampaignQueryParams {
  category_id?: number;
  campaign_mode?: 'fund_only' | 'volunteer_only' | 'both';
  search?: string;
  page?: number;
  per_page?: number;
}

export interface CreateCampaignPayload {
  status?: 'draft' | 'pending' | 'active';
  category_id?: number | string;
  category_name?: string;
  title: string;
  description?: string;
  campaign_mode: 'fund_only' | 'volunteer_only' | 'both';
  target_amount?: number;
  target_volunteers?: number;
  location?: string;
  activity_date?: string;
  donation_deadline?: string;
  image?: File | null;
  image_url?: string | null;
  first_mission_title?: string;
  first_mission_date?: string;
  first_mission_start_time?: string;
  first_mission_end_time?: string;
  first_mission_description?: string;
}

// URL root backend (tanpa /api)
const BACKEND_ROOT = API_BASE_URL.replace(/\/api\/?$/, '');

const DUMMY_IMAGE_HOSTS = [
  'images.unsplash.com',
  'unsplash.com',
  'picsum.photos',
  'via.placeholder.com',
  'placehold.co',
  'placeholder.com',
  'loremflickr.com',
  'dummyimage.com',
];

export const isDummyImageUrl = (url?: string | null): boolean => {
  if (!url) return false;
  const normalized = url.trim().toLowerCase();
  return DUMMY_IMAGE_HOSTS.some((host) => normalized.includes(host));
};

/**
 * Normalisasi URL gambar dari backend.
 * Jika URL gambar merupakan path relatif (misal: "/api/media/campaigns/xxx.jpg"),
 * ubah menjadi URL absolut menggunakan BACKEND_ROOT.
 * URL gambar dummy/stok dikembalikan sebagai undefined (tanpa fallback dummy).
 */
export const resolveImageUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || isDummyImageUrl(trimmed)) return undefined;

  // Jika URL mengarah ke localhost atau 127.0.0.1 tetapi aplikasi sedang berjalan di domain produksi
  if (
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('https://localhost')
  ) {
    if (BACKEND_ROOT && !BACKEND_ROOT.includes('localhost') && !BACKEND_ROOT.includes('127.0.0.1')) {
      const pathOnly = trimmed.replace(/^https?:\/\/[^/]+/, '');
      return `${BACKEND_ROOT}${pathOnly.startsWith('/') ? '' : '/'}${pathOnly}`;
    }
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  // Path relatif – tambahkan domain backend
  return `${BACKEND_ROOT}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

// Konversi backend campaign_mode enum ke tipe CampaignMode frontend
export const mapBackendModeToFrontend = (mode?: string): CampaignMode => {
  switch (mode) {
    case 'fund_only':
      return 'dana';
    case 'volunteer_only':
      return 'relawan';
    case 'both':
    default:
      return 'keduanya';
  }
};

// Konversi LPJ Report dari backend
export const mapBackendLpjToFrontend = (lpj: any): LpjItem => {
  const realizedAmount = Number(
    lpj.total_realisasi || lpj.amount_spent || lpj.realized_amount || lpj.realizedAmount || 0
  );
  const title = lpj.title || lpj.judul_kegiatan || 'Laporan Penggunaan Dana';
  const fieldLocation = lpj.field_location || lpj.fieldLocation || lpj.lokasi_aksi || lpj.location || undefined;
  const beneficiariesCount = lpj.beneficiaries_count || lpj.beneficiariesCount || lpj.penerima_manfaat || undefined;
  const volunteersInvolved = lpj.volunteers_involved || lpj.volunteersInvolved || lpj.relawan_terlibat || undefined;
  const parsePhotoList = (rawSource: any): string[] => {
    let parsed: string[] = [];
    if (Array.isArray(rawSource)) {
      parsed = rawSource;
    } else if (typeof rawSource === 'string' && rawSource.trim() !== '') {
      try {
        const decoded = JSON.parse(rawSource);
        parsed = Array.isArray(decoded) ? decoded : [rawSource];
      } catch {
        parsed = [rawSource];
      }
    }
    return Array.from(
      new Set(parsed.map((p) => resolveImageUrl(p)).filter((p): p is string => Boolean(p)))
    );
  };

  const receiptPhotos = parsePhotoList(lpj.receipt_photos ?? lpj.receiptPhotos);
  const receiptSet = new Set(receiptPhotos);
  const documentationPhotos = parsePhotoList(
    lpj.documentation_photos ??
      lpj.documentationPhotos ??
      lpj.activity_photos ??
      lpj.activityPhotos ??
      lpj.photos
  ).filter((url) => !receiptSet.has(url));

  const primaryPhoto =
    documentationPhotos[0] ||
    resolveImageUrl(lpj.receipt_image_url || lpj.proof_image_url || lpj.photo_url || lpj.photoUrl) ||
    receiptPhotos[0] ||
    undefined;

  return {
    id: String(lpj.id),
    title,
    judul_kegiatan: title,
    date: lpj.report_date
      ? new Date(lpj.report_date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : lpj.created_at
      ? new Date(lpj.created_at).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }),
    createdAt: lpj.created_at || lpj.createdAt || undefined,
    realizedAmount,
    total_realisasi: realizedAmount,
    description: lpj.description || '',
    photoUrl: primaryPhoto,
    activityPhotos: documentationPhotos,
    activity_photos: documentationPhotos,
    documentationPhotos,
    documentation_photos: documentationPhotos,
    receiptPhotos,
    receipt_photos: receiptPhotos,
    budgetItems: lpj.budget_items || lpj.budgetItems || [],
    beneficiariesCount,
    penerima_manfaat: beneficiariesCount,
    volunteersInvolved,
    relawan_terlibat: volunteersInvolved,
    fieldLocation,
    lokasi_aksi: fieldLocation,
    digitalRegNumber: lpj.digital_reg_number || lpj.digitalRegNumber || undefined,
    receiptUrl: resolveImageUrl(lpj.receipt_image_url || lpj.proof_image_url || lpj.receiptUrl) || receiptPhotos[0],
    status: (lpj.status as 'pending' | 'verified' | 'sah' | 'rejected') || 'pending',
    rejectionReason: lpj.rejection_reason ?? lpj.rejectionReason ?? null,
    rejection_reason: lpj.rejection_reason ?? lpj.rejectionReason ?? null,
    isFinal: Boolean(lpj.is_final || lpj.isFinal || lpj.report_type === 'final' || lpj.reportType === 'final'),
    reportType: (lpj.report_type as 'progress' | 'final') || (lpj.reportType as 'progress' | 'final') || (lpj.is_final ? 'final' : 'progress'),
  };
};

/**
 * Mapper: Mentransformasikan data JSON Kampanye dari Laravel API
 * menjadi struktur model frontend Campaign.
 */
export const mapBackendCampaignToFrontend = (item: any): Campaign => {
  const categoryName = item.category?.category_name || (typeof item.category === 'string' ? item.category : 'Bencana Alam');
  const targetFunds = Number(item.target_amount || 0);
  const collectedFunds = Number(item.current_amount || 0);
  const targetVolunteers = Number(item.target_volunteers || 0);
  const filledVolunteers = Number(item.current_volunteers || 0);
  const mode = mapBackendModeToFrontend(item.campaign_mode);
  const isInitiatorVerified = Boolean(item.user?.is_verified ?? item.creator?.is_verified ?? false);
  const creator = {
    id: item.user?.id ?? item.creator?.id ?? item.user_id,
    name: item.user?.name ?? item.creator?.name ?? 'Inisiator Kemanusiaan',
    email: item.user?.email ?? item.creator?.email,
    role: item.user?.role ?? item.creator?.role ?? 'inisiator',
    avatar_url: item.user?.avatar_url ?? item.creator?.avatar_url ?? null,
    is_verified: isInitiatorVerified,
    verified_at: item.user?.verified_at ?? item.creator?.verified_at ?? null,
  };

  return {
    id: String(item.id),
    user_id: item.user_id ?? item.user?.id,
    title: item.title || 'Tanpa Judul Kampanye',
    initiatorName: creator.name || 'Inisiator Kemanusiaan',
    initiatorRole: isInitiatorVerified ? 'Inisiator Terverifikasi' : 'Inisiator',
    isInitiatorVerified,
    creator,
    initiatorPhone: item.user?.phone_whatsapp || item.initiator_phone || undefined,
    category: categoryName as Category,
    mode: mode,
    locationCity: item.location || 'Indonesia',
    distanceKm: item.distance_km || 3.5,
    imageUrl: resolveImageUrl(item.image_url || item.imageUrl),
    description: item.description || '',
    status: item.status === 'active' 
      ? 'active' 
      : item.status === 'draft'
      ? 'draft'
      : item.status === 'rejected' 
      ? 'rejected' 
      : item.status === 'suspended'
      ? 'suspended'
      : item.status === 'stopped'
      ? 'stopped'
      : item.status === 'completed'
      ? 'completed'
      : item.status === 'closed'
      ? 'closed'
      : 'pending_approval',
    rejectionReason: item.rejection_reason ?? item.admin_notes ?? null,
    stopReason: item.stop_reason ?? item.admin_note ?? null,
    adminNote: item.admin_note ?? item.stop_reason ?? null,
    stoppedAt: item.stopped_at ?? null,
    targetFunds: targetFunds,
    collectedFunds: collectedFunds,
    deadlineDays: item.deadline_days || 14,
    targetVolunteers: targetVolunteers,
    filledVolunteers: filledVolunteers,
    eventDate: item.activity_date
      ? new Date(item.activity_date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : 'Jadwal Segera Dimulai',
    rawActivityDate: item.activity_date || undefined,
    eventTime: item.event_time || '08:00 - 17:00 WIB',
    taskCriteria: item.task_criteria || [
      'Bersedia hadir langsung di lokasi kegiatan',
      'Kondisi fisik sehat dan prima',
      'Mengikuti instruksi koordinator lapangan',
    ],
    lpjReports: Array.isArray(item.lpj_reports)
      ? item.lpj_reports.map(mapBackendLpjToFrontend)
      : Array.isArray(item.lpjReports)
      ? item.lpjReports.map(mapBackendLpjToFrontend)
      : [],
    canUploadLpj: typeof item.can_upload_lpj === 'boolean' ? item.can_upload_lpj : undefined,
    lpjRequired: typeof item.lpj_required === 'boolean' ? item.lpj_required : undefined,
    lpjLockReason: item.lpj_lock_reason ?? null,
    donationDeadline: item.donation_deadline ? String(item.donation_deadline).slice(0, 10) : null,
    isDonationClosed: Boolean(item.is_donation_closed),
    isDonationOpen: typeof item.is_donation_open === 'boolean' ? item.is_donation_open : undefined,
    isTargetExceeded: typeof item.is_target_exceeded === 'boolean' ? item.is_target_exceeded : undefined,
    deadlineExtensionCount: Number(item.deadline_extension_count || 0),
    deadlineExtensionLogs: Array.isArray(item.deadline_extension_logs) ? item.deadline_extension_logs : [],
    deadlineExtensions: Array.isArray(item.deadline_extensions) ? item.deadline_extensions : [],
    disbursedAmount: item.disbursed_amount != null ? Number(item.disbursed_amount) : undefined,
    remainingDisbursableAmount:
      item.remaining_disbursable_amount != null ? Number(item.remaining_disbursable_amount) : undefined,
    canMarkCompleted: typeof item.can_mark_completed === 'boolean' ? item.can_mark_completed : undefined,
    completionLockReason: item.completion_lock_reason ?? null,
    schedules: Array.isArray(item.schedules) ? item.schedules : [],
    has_schedule_conflict: Boolean(item.has_schedule_conflict),
    conflict_reason: item.conflict_reason ?? null,
    same_day_warning: Boolean(item.same_day_warning),
    same_day_missions: Array.isArray(item.same_day_missions) ? item.same_day_missions : [],
    disbursements: Array.isArray(item.disbursements) ? item.disbursements : [],
  };
};

export interface DonationDeadlineSummary {
  isOpen: boolean;
  isClosedManually: boolean;
  isExpired: boolean;
  daysLeft: number | null;
  formattedDate: string | null;
  statusLabel: string;
  isTargetExceeded: boolean;
  disbursedAmount: number;
  remainingDisbursableAmount: number;
  approvedDisbursementsCount: number;
}

/**
 * Evaluasi status batas akhir donasi, ketercapaian target (>100%), dan rincian saldo dicairkan.
 */
export const getDonationDeadlineSummary = (camp: Campaign): DonationDeadlineSummary => {
  const status = camp.status || 'pending_approval';
  const isClosedManually = Boolean(camp.isDonationClosed);
  const rawDeadline = camp.donationDeadline ? String(camp.donationDeadline).slice(0, 10) : null;

  let isExpired = false;
  let daysLeft: number | null = null;
  let formattedDate: string | null = null;

  if (rawDeadline) {
    const endOfDeadline = new Date(`${rawDeadline}T23:59:59+07:00`);
    if (!Number.isNaN(endOfDeadline.getTime())) {
      const diffMs = endOfDeadline.getTime() - Date.now();
      isExpired = diffMs < 0;
      daysLeft = Math.max(0, Math.ceil(diffMs / 86400000));
      formattedDate = new Date(`${rawDeadline}T00:00:00+07:00`).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  }

  const fallbackOpen =
    status === 'active' &&
    camp.mode !== 'relawan' &&
    !isClosedManually &&
    !isExpired;

  const isOpen = typeof camp.isDonationOpen === 'boolean' ? camp.isDonationOpen : fallbackOpen;

  const collected = Number(camp.collectedFunds || 0);
  const target = Number(camp.targetFunds || 0);
  const isTargetExceeded =
    typeof camp.isTargetExceeded === 'boolean'
      ? camp.isTargetExceeded
      : target > 0 && collected > target;

  const approvedDisbursements = Array.isArray(camp.disbursements)
    ? camp.disbursements.filter((d) => ['approved', 'disbursed'].includes(String(d?.status || '').toLowerCase()))
    : [];

  const fallbackDisbursed = approvedDisbursements.reduce((sum, d) => sum + Number(d?.amount || 0), 0);
  const disbursedAmount = typeof camp.disbursedAmount === 'number' ? camp.disbursedAmount : fallbackDisbursed;
  const remainingDisbursableAmount =
    typeof camp.remainingDisbursableAmount === 'number'
      ? camp.remainingDisbursableAmount
      : Math.max(0, collected - disbursedAmount);

  let statusLabel = 'Donasi Dibuka';
  if (status === 'draft') {
    statusLabel = 'Draft (Belum Diajukan)';
  } else if (status === 'pending' || status === 'pending_approval') {
    statusLabel = 'Belum Tayang (Menunggu Admin)';
  } else if (status === 'rejected') {
    statusLabel = 'Ditolak Admin';
  } else if (status === 'suspended' || status === 'stopped') {
    statusLabel = 'Dihentikan Admin';
  } else if (status === 'closed' || status === 'completed') {
    statusLabel = 'Kampanye Selesai';
  } else if (isClosedManually) {
    statusLabel = 'Donasi Ditutup';
  } else if (isExpired) {
    statusLabel = 'Masa Donasi Berakhir';
  } else if (daysLeft !== null) {
    statusLabel = daysLeft === 0 ? 'Hari Terakhir Donasi' : `Sisa ${daysLeft} Hari Donasi`;
  }

  return {
    isOpen,
    isClosedManually,
    isExpired,
    daysLeft,
    formattedDate,
    statusLabel,
    isTargetExceeded,
    disbursedAmount,
    remainingDisbursableAmount,
    approvedDisbursementsCount: approvedDisbursements.length,
  };
};

export type CampaignLpjWorkflowState = 'draft' | 'locked' | 'required' | 'done';

export interface CampaignLpjEvaluation {
  state: CampaignLpjWorkflowState;
  canUpload: boolean;
  lpjRequired: boolean;
  lockReason: string;
  lpjCount: number;
  disbursementLockedByLpj: boolean;
}

/**
 * Evaluasi status kelayakan & kewajiban Unggah LPJ untuk 1 kampanye (3-State UI + Draft + Pencairan Lock).
 */
export const evaluateCampaignLpjStatus = (camp: Campaign): CampaignLpjEvaluation => {
  const lpjCount = Array.isArray(camp.lpjReports) ? camp.lpjReports.length : 0;

  if (camp.status === 'draft') {
    return {
      state: 'draft',
      canUpload: false,
      lpjRequired: false,
      lockReason: 'Kampanye masih berstatus draft.',
      lpjCount,
      disbursementLockedByLpj: false,
    };
  }

  if (camp.status === 'pending' || camp.status === 'pending_approval') {
    return {
      state: 'locked',
      canUpload: false,
      lpjRequired: false,
      lockReason: 'Menunggu persetujuan Admin sebelum kampanye tayang ke publik.',
      lpjCount,
      disbursementLockedByLpj: false,
    };
  }

  if (camp.status === 'rejected') {
    return {
      state: 'locked',
      canUpload: false,
      lpjRequired: false,
      lockReason: 'Kampanye berstatus ditolak Admin.',
      lpjCount,
      disbursementLockedByLpj: false,
    };
  }

  const hasApprovedDisbursement =
    Array.isArray(camp.disbursements) &&
    camp.disbursements.some((d) => ['approved', 'disbursed'].includes(String(d?.status || '').toLowerCase()));

  const nowMs = Date.now();
  const hasCompletedSchedule =
    Array.isArray(camp.schedules) &&
    camp.schedules.some((s) => {
      if (!s?.event_date) return false;
      const dPart = String(s.event_date).slice(0, 10);
      const tPart = (s.end_time || '23:59:59').trim();
      const normalizedTime = /^\d{1,2}:\d{2}$/.test(tPart) ? `${tPart}:00` : tPart;
      const dt = new Date(`${dPart}T${normalizedTime}+07:00`);
      return !Number.isNaN(dt.getTime()) && dt.getTime() <= nowMs;
    });

  let fallbackCanUpload = false;
  let fallbackReason = 'Tersedia setelah pencairan dana disetujui atau jadwal misi selesai.';

  if (camp.mode === 'dana') {
    fallbackCanUpload = hasApprovedDisbursement;
    fallbackReason = 'Tersedia setelah pencairan dana disetujui';
  } else if (camp.mode === 'relawan') {
    fallbackCanUpload = hasCompletedSchedule;
    fallbackReason = 'Tersedia setelah jadwal misi selesai';
  } else {
    fallbackCanUpload = hasApprovedDisbursement || hasCompletedSchedule;
    fallbackReason = 'Tersedia setelah pencairan dana atau jadwal misi selesai';
  }

  const canUpload = typeof camp.canUploadLpj === 'boolean' ? camp.canUploadLpj : fallbackCanUpload;
  const lockReason = camp.lpjLockReason || fallbackReason;
  const disbursementLockedByLpj = hasApprovedDisbursement && lpjCount === 0;

  if (lpjCount > 0) {
    return {
      state: 'done',
      canUpload,
      lpjRequired: false,
      lockReason,
      lpjCount,
      disbursementLockedByLpj: false,
    };
  }

  if (!canUpload) {
    return {
      state: 'locked',
      canUpload: false,
      lpjRequired: false,
      lockReason,
      lpjCount: 0,
      disbursementLockedByLpj,
    };
  }

  return {
    state: 'required',
    canUpload: true,
    lpjRequired: camp.lpjRequired !== false,
    lockReason,
    lpjCount: 0,
    disbursementLockedByLpj,
  };
};

/**
 * Service API Kampanye
 */
export const campaignService = {
  /**
   * Mengambil daftar kampanye aktif dari backend Laravel
   * Endpoint: GET /api/campaigns
   */
  async getCampaigns(params?: CampaignQueryParams): Promise<Campaign[]> {
    const response = await api.get('/campaigns', {
      params: { per_page: 50, ...params },
    });
    const responseData = response.data;

    let items: any[] = [];

    if (responseData?.data) {
      if (Array.isArray(responseData.data)) {
        items = responseData.data;
      } else if (Array.isArray(responseData.data.data)) {
        // Laravel Pagination Object
        items = responseData.data.data;
      }
    }

    return items.map(mapBackendCampaignToFrontend);
  },

  /**
   * Mengambil ringkasan statistik publik & log transparansi live dari database asli
   * Endpoint: GET /api/public-stats
   */
  async getPublicStats(): Promise<PublicStats> {
    const response = await api.get('/public-stats');
    return response.data?.data;
  },

  /**
   * Mengambil detail kampanye publik berdasarkan ID
   * Endpoint: GET /api/campaigns/{id}
   */
  async getCampaignDetail(id: string | number): Promise<Campaign> {
    const response = await api.get(`/campaigns/${id}`);
    const campaignData = response.data?.data;
    if (!campaignData) {
      throw new Error('Data kampanye tidak ditemukan.');
    }
    return mapBackendCampaignToFrontend(campaignData);
  },

  /**
   * Membuat kampanye baru (mendukung FormData multipart termasuk atribut misi pertama)
   * Endpoint: POST /api/campaigns
   */
  async createCampaign(payload: FormData | CreateCampaignPayload): Promise<any> {
    let body: FormData;

    if (payload instanceof FormData) {
      body = payload;
    } else {
      body = new FormData();
      if (payload.status) body.append('status', payload.status);
      if (payload.category_id != null) body.append('category_id', String(payload.category_id));
      if (payload.category_name) body.append('category_name', payload.category_name);
      body.append('title', payload.title);
      if (payload.description != null) body.append('description', payload.description);
      body.append('campaign_mode', payload.campaign_mode);
      body.append('target_amount', String(payload.target_amount ?? 0));
      body.append('target_volunteers', String(payload.target_volunteers ?? 0));
      if (payload.location != null) body.append('location', payload.location);
      if (payload.activity_date) body.append('activity_date', payload.activity_date);
      if (payload.image) body.append('image', payload.image);
      if (payload.image_url) body.append('image_url', payload.image_url);

      if (payload.campaign_mode !== 'fund_only') {
        if (payload.first_mission_title) {
          body.append('first_mission_title', payload.first_mission_title);
        }
        if (payload.first_mission_date) {
          body.append('first_mission_date', payload.first_mission_date);
        }
        if (payload.first_mission_start_time) {
          body.append('first_mission_start_time', payload.first_mission_start_time);
        }
        if (payload.first_mission_end_time) {
          body.append('first_mission_end_time', payload.first_mission_end_time);
        }
        if (payload.first_mission_description) {
          body.append('first_mission_description', payload.first_mission_description);
        }
      }
    }

    const response = await api.post('/campaigns', body, {
      headers: {
        'Content-Type': undefined as any,
      },
    });
    return response.data;
  },

  /**
   * Mengambil daftar kategori kampanye
   * Endpoint: GET /api/categories
   */
  async getCategories(): Promise<any[]> {
    const response = await api.get('/categories');
    return response.data?.data || [];
  },

  /**
   * Menambahkan kategori kampanye baru (atau mengambil yang sudah ada)
   * Endpoint: POST /api/categories
   */
  async createCategory(category_name: string): Promise<{ id: number; category_name: string }> {
    const response = await api.post('/categories', { category_name: category_name.trim() });
    return response.data?.data;
  },

  /**
   * Mengambil daftar jadwal harian untuk kampanye tertentu
   * Endpoint: GET /api/campaigns/{campaignId}/schedules
   */
  async getCampaignSchedules(campaignId: string | number): Promise<CampaignSchedule[]> {
    const response = await api.get(`/campaigns/${campaignId}/schedules`);
    return response.data?.data || [];
  },

  /**
   * Menambahkan jadwal harian baru (Inisiator)
   * Endpoint: POST /api/campaigns/{campaignId}/schedules
   */
  async createCampaignSchedule(
    campaignId: string | number,
    data: {
      event_date: string;
      start_time?: string;
      end_time?: string;
      title: string;
      description_tasks?: string;
    }
  ): Promise<CampaignSchedule> {
    const response = await api.post(`/campaigns/${campaignId}/schedules`, data);
    return response.data?.data;
  },

  /**
   * Memperbarui jadwal harian kampanye (Inisiator)
   * Endpoint: PUT /api/campaigns/{campaignId}/schedules/{scheduleId}
   */
  async updateCampaignSchedule(
    campaignId: string | number,
    scheduleId: string | number,
    data: {
      event_date?: string;
      start_time?: string;
      end_time?: string;
      title?: string;
      description_tasks?: string;
    }
  ): Promise<CampaignSchedule> {
    const response = await api.put(`/campaigns/${campaignId}/schedules/${scheduleId}`, data);
    return response.data?.data;
  },

  /**
   * Menghapus jadwal harian kampanye (Inisiator)
   * Endpoint: DELETE /api/campaigns/{campaignId}/schedules/{scheduleId}
   */
  async deleteCampaignSchedule(
    campaignId: string | number,
    scheduleId: string | number
  ): Promise<void> {
    await api.delete(`/campaigns/${campaignId}/schedules/${scheduleId}`);
  },

  /**
   * Mengambil jadwal relawan untuk kampanye yang pendaftarannya berstatus 'accepted'
   * Endpoint: GET /api/my-volunteer-schedules
   */
  async getMyVolunteerSchedules(): Promise<CampaignSchedule[]> {
    const response = await api.get('/my-volunteer-schedules');
    return response.data?.data || [];
  },
};

export default campaignService;
