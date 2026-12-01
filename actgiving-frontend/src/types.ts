export type CampaignMode = 'dana' | 'relawan' | 'keduanya';

export type Category = 
  | 'Bencana Alam' 
  | 'Pendidikan' 
  | 'Lingkungan Hidup' 
  | 'Kesehatan' 
  | 'Panti Asuhan' 
  | 'Sosial & Kemanusiaan'
  | (string & {});

export interface LpjBudgetItem {
  name: string;
  amount: number;
}

export interface LpjItem {
  id: string;
  title: string;
  judul_kegiatan?: string;
  date: string;
  realizedAmount: number;
  total_realisasi?: number;
  description: string;
  photoUrl?: string;
  activityPhotos?: string[];
  activity_photos?: string[];
  documentationPhotos?: string[];
  documentation_photos?: string[];
  receiptPhotos?: string[];
  receipt_photos?: string[];
  budgetItems?: LpjBudgetItem[];
  beneficiariesCount?: number;
  penerima_manfaat?: number;
  volunteersInvolved?: number;
  relawan_terlibat?: number;
  fieldLocation?: string;
  lokasi_aksi?: string;
  digitalRegNumber?: string;
  receiptUrl?: string;
  status?: 'pending' | 'pending_audit' | 'needs_review' | 'verified' | 'sah' | 'rejected';
  rejectionReason?: string | null;
  rejection_reason?: string | null;
  isFinal?: boolean;
  reportType?: 'progress' | 'final';
  createdAt?: string;
}

export interface AdminPendingSummary {
  pending_campaigns: number;
  pending_disbursements: number;
  pending_lpjs: number;
  pending_deadline_extensions: number;
  pending_reports?: number;
  unverified_initiators?: number;
}

export type UserRole = 'guest' | 'relawan' | 'inisiator' | 'admin';

export type ActiveView = 'public' | 'relawan_dashboard' | 'inisiator_dashboard' | 'admin_dashboard';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  city?: string;
  skills?: string[];
  avatarUrl?: string;
  joinedCampaignIds?: string[]; // IDs of campaigns applied to as volunteer
  managedCampaignIds?: string[]; // IDs of campaigns created/managed as initiator
}

export const DEFAULT_GUEST_USER: UserProfile = {
  id: 'guest',
  name: 'Tamu / Donatur',
  email: '',
  role: 'guest',
  city: 'Indonesia',
  skills: [],
  joinedCampaignIds: [],
  managedCampaignIds: [],
};

export interface DisbursementRecord {
  id: number | string;
  campaign_id: number | string;
  user_id?: number | string;
  amount: number | string;
  bank_name: string;
  account_number: string;
  bank_account?: string;
  account_name: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string;
  created_at?: string;
  updated_at?: string;
  campaign?: {
    id: number | string;
    title: string;
    target_amount?: number;
    current_amount?: number;
    user?: {
      id?: number | string;
      name: string;
      email: string;
    };
  };
  user?: {
    id: number | string;
    name: string;
    email: string;
    phone_whatsapp?: string;
    city_domicile?: string;
  };
}

export interface CampaignSchedule {
  id: number | string;
  campaign_id: number | string;
  event_date: string;
  start_time?: string;
  end_time?: string;
  title: string;
  description_tasks?: string;
  created_at?: string;
  updated_at?: string;
  campaign?: any;
}

export interface VolunteerAttendanceRecord {
  id?: number | string;
  campaign_id: number | string;
  campaign_schedule_id?: number | string | null;
  checked_in_at?: string;
  schedule?: CampaignSchedule | null;
}

export type VolunteerRegistrationStatus = 'pending' | 'accepted' | 'approved' | 'rejected' | 'completed';

export interface VolunteerRegistrationEntry {
  id: number | string;
  campaign_id: number | string;
  status: VolunteerRegistrationStatus;
  skills?: string;
  created_at?: string;
  campaign: Campaign;
  has_schedule_conflict?: boolean;
  conflict_reason?: string | null;
}

export interface VolunteerStats {
  scheduledMissionsCount: number;
  joinedActionsCount: number;
  contributionHours: number;
  certificatesCount: number;
  reputationPoints: number;
  availableMissionsCount: number;
}

export interface Campaign {
  id: string;
  user_id?: number | string;
  title: string;
  initiatorName: string;
  initiatorRole?: string;
  isInitiatorVerified?: boolean;
  creator?: {
    id?: number | string;
    name?: string;
    email?: string;
    role?: string;
    avatar_url?: string | null;
    is_verified: boolean;
    verified_at?: string | null;
  };
  category: Category;
  mode?: CampaignMode;
  campaignMode?: string;
  locationCity: string;
  distanceKm?: number;
  imageUrl?: string;
  description: string;
  initiatorAvatar?: string;
  status?: 'draft' | 'active' | 'pending' | 'pending_approval' | 'rejected' | 'completed' | 'closed' | 'suspended' | 'stopped';
  rejectionReason?: string | null;
  stopReason?: string | null;
  adminNote?: string | null;
  stoppedAt?: string | null;
  // Mode Dana
  targetFunds?: number;
  collectedFunds?: number;
  deadlineDays?: number;
  daysLeft?: number;
  startDate?: string;
  // Mode Relawan
  targetVolunteers?: number;
  filledVolunteers?: number;
  eventDate?: string;
  rawActivityDate?: string;
  eventTime?: string;
  initiatorPhone?: string;
  taskCriteria?: string[];
  // LPJ
  lpjReports?: LpjItem[];
  canUploadLpj?: boolean;
  lpjRequired?: boolean;
  lpjLockReason?: string | null;
  // Batas Akhir Donasi, Perpanjangan Tenggat & Transparansi Saldo
  donationDeadline?: string | null;
  isDonationClosed?: boolean;
  isDonationOpen?: boolean;
  isTargetExceeded?: boolean;
  deadlineExtensionCount?: number;
  deadlineExtensionLogs?: DeadlineExtensionLog[];
  deadlineExtensions?: CampaignDeadlineExtensionRecord[];
  disbursedAmount?: number;
  remainingDisbursableAmount?: number;
  canMarkCompleted?: boolean;
  completionLockReason?: string | null;
  // Jadwal & Misi Harian
  schedules?: CampaignSchedule[];
  // Deteksi Bentrok Jadwal Relawan (dari Backend)
  has_schedule_conflict?: boolean;
  conflict_reason?: string | null;
  same_day_warning?: boolean;
  same_day_missions?: any[];
  // Pencairan Dana (Disbursements)
  disbursements?: DisbursementRecord[];
}

export interface DeadlineExtensionLog {
  extension_number?: number;
  old_deadline?: string | null;
  new_deadline: string;
  reason: string;
  approved_by?: string;
  approved_at?: string;
  type?: 'auto_first_extension' | 'admin_approved_extension' | string;
  admin_note?: string | null;
}

export interface CampaignDeadlineExtensionRecord {
  id: number | string;
  campaign_id: number | string;
  user_id?: number | string;
  old_deadline?: string | null;
  new_deadline: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note?: string | null;
  reviewed_by?: number | string | null;
  reviewed_at?: string | null;
  created_at?: string;
  campaign?: {
    id: number | string;
    title: string;
    donation_deadline?: string | null;
    deadline_extension_count?: number;
    status?: string;
    campaign_mode?: string;
  };
  user?: {
    id?: number | string;
    name: string;
    email: string;
  };
  reviewer?: {
    id?: number | string;
    name: string;
  } | null;
}

export interface DonationFormState {
  campaignId: string;
  amount: number;
  customAmount: string;
  isAnonymous: boolean;
  donorName: string;
  donorEmail: string;
  paymentChannel: 'QRIS' | 'VA_BCA' | 'VA_MANDIRI' | 'VA_BRI' | 'VA_BNI';
}

export interface DigitalInvoice {
  referenceCode: string;
  campaignTitle: string;
  amount: number;
  paymentChannel: string;
  donorName: string;
  donorEmail: string;
  isAnonymous: boolean;
  status: 'PAID' | 'EXPIRED';
  paidAt: string;
  vaNumber?: string;
}

export interface CampaignReportRecord {
  id: number | string;
  campaign_id: number | string;
  user_id?: number | string | null;
  reporter_name: string;
  reporter_email: string;
  category: string;
  reason_category?: string;
  description: string;
  evidence_path?: string | null;
  evidence_url?: string | null;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  created_at?: string;
  updated_at?: string;
  campaign?: {
    id: number | string;
    title: string;
    user_id?: number | string;
    status?: string;
    location?: string;
    image_url?: string;
    user?: {
      id?: number | string;
      name: string;
      email: string;
    };
  };
  user?: {
    id: number | string;
    name: string;
    email: string;
  } | null;
}

export interface PublicDonationLog {
  id: number | string;
  campaign_id: number | string;
  campaign_title: string;
  donor_name: string;
  amount: number;
  payment_channel: string;
  created_at?: string;
}

export interface PublicLpjLog {
  id: number | string;
  campaign_id: number | string;
  campaign_title: string;
  title: string;
  amount_spent: number;
  beneficiaries_count: number;
  volunteers_involved: number;
  field_location: string;
  is_final: boolean;
  verified_at?: string;
}

export interface PublicDisbursementLog {
  id: number | string;
  campaign_id: number | string;
  campaign_title: string;
  amount: number;
  bank_name: string;
  status: string;
  created_at?: string;
}

export interface PublicStats {
  total_donations_rp: number;
  total_beneficiaries: number;
  total_active_volunteers: number;
  verified_lpj_count: number;
  total_lpj_count: number;
  verified_lpj_percentage: number;
  completed_programs_count: number;
  active_campaigns_count: number;
  total_paid_donations_count: number;
  updated_at?: string;
  recent_donations?: PublicDonationLog[];
  recent_verified_lpjs?: PublicLpjLog[];
  recent_disbursements?: PublicDisbursementLog[];
}
