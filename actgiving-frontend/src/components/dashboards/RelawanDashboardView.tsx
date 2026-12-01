import React, { useState, useEffect, useRef } from 'react';
import { 
  RefreshCw, HeartHandshake, Calendar, Clock, MapPin, MessageSquare, Award, 
  CheckCircle2, ExternalLink, Compass, QrCode, ShieldCheck, 
  Users, AlertCircle, ArrowLeft, Download, Eye, Sparkles, Check, Phone,
  Plus, X, Loader2, Save, Pencil, Camera, Trash2
} from 'lucide-react';
import {
  Campaign,
  CampaignSchedule,
  UserProfile,
  VolunteerAttendanceRecord,
  VolunteerRegistrationEntry,
  VolunteerRegistrationStatus,
  VolunteerStats,
} from '../../types';
import api from '../../lib/axios';
import { useAuth } from '../../context/AuthContext';
import { mapBackendCampaignToFrontend, resolveImageUrl } from '../../services/campaignService';
import {
  AcceptedRegistrationEntry,
  computeVolunteerDashboardData,
  getScheduleTimeStatus,
  isScheduleAttended,
} from '../../utils/volunteerStats';
import { evaluateCampaignScheduleConflict } from '../../utils/volunteerScheduleConflict';
import { ConfirmModal } from '../ConfirmModal';
import { UserAvatar } from '../UserAvatar';

const STANDARD_VOLUNTEER_SKILLS = [
  'Pertolongan Pertama (P3K)',
  'Logistik Bencana',
  'Manajemen Dapur Umum',
  'Psikososial Anak',
  'SIM B1 (Truk Operasional)',
];

interface RelawanDashboardViewProps {
  currentUser: UserProfile;
  campaigns: Campaign[];
  onExplorePublic: () => void;
  onOpenVolunteerModal?: (campaign: Campaign) => void;
  onOpenLpjModal: (campaign: Campaign) => void;
  onRegistrationUpdated?: () => void;
  activeTab?: 'jadwal' | 'riwayat' | 'cari' | 'profil';
  onTabChange?: (tab: 'jadwal' | 'riwayat' | 'cari' | 'profil') => void;
  onStatsChange?: (stats: VolunteerStats) => void;
  onAvatarUpdated?: (avatarUrl: string | undefined) => void;
}

export const RelawanDashboardView: React.FC<RelawanDashboardViewProps> = ({
  currentUser,
  campaigns,
  onExplorePublic,
  onOpenVolunteerModal,
  onOpenLpjModal,
  onRegistrationUpdated,
  activeTab: propActiveTab,
  onTabChange,
  onStatsChange,
  onAvatarUpdated
}) => {
  const { user: authUser, updateProfile } = useAuth();
  const activeUser = authUser && authUser.role !== 'guest' ? authUser : currentUser;

  const [internalTab, setInternalTab] = useState<'jadwal' | 'riwayat' | 'cari' | 'profil'>('jadwal');
  const activeTab = propActiveTab || internalTab;
  const setActiveTab = (tab: 'jadwal' | 'riwayat' | 'cari' | 'profil') => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [selectedCertCamp, setSelectedCertCamp] = useState<Campaign | null>(null);
  const [showQrModal, setShowQrModal] = useState<{
    campaign: Campaign;
    schedule?: CampaignSchedule;
  } | null>(null);
  const [attendances, setAttendances] = useState<VolunteerAttendanceRecord[]>([]);
  const [toastState, setToastState] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [failedCampImgMap, setFailedCampImgMap] = useState<Record<string, boolean>>({});

  // State form Keahlian & Kontak Darurat (Data Kesiapan Operasional Relawan)
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [profileName, setProfileName] = useState<string>(activeUser.name || '');
  const [profilePhone, setProfilePhone] = useState<string>(activeUser.phone || '');
  const [profileCity, setProfileCity] = useState<string>(activeUser.city || '');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    Array.isArray(activeUser.skills) ? activeUser.skills : []
  );
  const [customSkillInput, setCustomSkillInput] = useState<string>('');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [cancelTargetReg, setCancelTargetReg] = useState<VolunteerRegistrationEntry | null>(null);
  const [isCancellingReg, setIsCancellingReg] = useState<boolean>(false);

  useEffect(() => {
    setProfileName(activeUser.name || '');
    setProfilePhone(activeUser.phone || '');
    setProfileCity(activeUser.city || '');
    setSelectedSkills(Array.isArray(activeUser.skills) ? activeUser.skills : []);
  }, [activeUser.id, activeUser.name, activeUser.phone, activeUser.city, activeUser.skills]);

  useEffect(() => {
    setIsEditing(false);
    setProfileFeedback(null);
  }, [activeUser.id]);

  const [registeredCampaigns, setRegisteredCampaigns] = useState<Campaign[]>([]);
  const [allRegistrations, setAllRegistrations] = useState<VolunteerRegistrationEntry[]>([]);
  const [registeringCampId, setRegisteringCampId] = useState<string | null>(null);
  const [registerErrorBanner, setRegisterErrorBanner] = useState<string | null>(null);
  const [registerSuccessBanner, setRegisterSuccessBanner] = useState<{
    campaignTitle: string;
    message: string;
  } | null>(null);
  const [acceptedCampaigns, setAcceptedCampaigns] = useState<Campaign[]>([]);
  const [acceptedRegistrations, setAcceptedRegistrations] = useState<
    AcceptedRegistrationEntry[]
  >([]);
  const [volunteerSchedules, setVolunteerSchedules] = useState<CampaignSchedule[]>([]);
  const [isLoadingSchedules, setIsLoadingSchedules] = useState<boolean>(true);

  const formatIndoDate = (dateStr?: string) => {
    if (!dateStr) return 'Tanggal belum ditentukan';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const handleRegisterVolunteerMission = async (camp: Campaign) => {
    if (registeringCampId) return;
    setRegisterErrorBanner(null);
    setRegisteringCampId(camp.id);
    try {
      const res = await api.post(`/campaigns/${camp.id}/volunteer-register`, {
        skills:
          activeUser.skills && activeUser.skills.length > 0
            ? activeUser.skills.join(', ')
            : 'Relawan aktif terverifikasi ActGiving siap diterjunkan ke lapangan.',
      });
      const regData = res?.data?.data?.registration || res?.data?.data;
      const regStatus: VolunteerRegistrationStatus =
        (regData?.status as VolunteerRegistrationStatus) || 'pending';
      const hasSameDayWarning = Boolean(res?.data?.same_day_warning || res?.data?.data?.same_day_warning);
      const baseSuccessMessage =
        'Pendaftaran misi berhasil dikirim! Status kamu saat ini: Menunggu Persetujuan Inisiator. Kamu akan mendapat akses jadwal & QR presensi setelah disetujui.';
      const successMessage = hasSameDayWarning
        ? `${baseSuccessMessage} (ℹ Catatan: Anda memiliki misi lain di tanggal yang sama pada jam berbeda.)`
        : baseSuccessMessage;

      setRegisterSuccessBanner({
        campaignTitle: camp.title,
        message: successMessage,
      });
      showToast(successMessage, 'success');

      setRegisteredCampaigns((prev) => [camp, ...prev.filter((c) => c.id !== camp.id)]);
      setAllRegistrations((prev) => {
        const filtered = prev.filter((r) => String(r.campaign_id) !== String(camp.id));
        return [
          {
            id: regData?.id || `local-${camp.id}`,
            campaign_id: camp.id,
            status: regStatus,
            skills: regData?.skills,
            created_at: regData?.created_at || new Date().toISOString(),
            campaign: camp,
          },
          ...filtered,
        ];
      });
      onRegistrationUpdated?.();
      fetchVolunteerData();
    } catch (err: any) {
      const statusCode = err?.response?.status;
      if (statusCode === 409) {
        const msg =
          err?.response?.data?.message ||
          'Anda sudah terdaftar pada misi ini. Memperbarui status pendaftaran Anda...';
        showToast(msg, 'success');
        fetchVolunteerData();
        onRegistrationUpdated?.();
      } else if (statusCode === 422) {
        const msg =
          err?.response?.data?.message ||
          'Pendaftaran ditolak karena bentrok jadwal atau kampanye tidak memenuhi syarat.';
        setRegisterErrorBanner(msg);
        showToast(msg, 'error');
        fetchVolunteerData();
      } else if (onOpenVolunteerModal && statusCode === 401) {
        onOpenVolunteerModal(camp);
      } else {
        const msg =
          err?.response?.data?.message ||
          'Gagal mengirim pendaftaran misi. Silakan coba beberapa saat lagi.';
        setRegisterErrorBanner(msg);
        showToast(msg, 'error');
      }
    } finally {
      setRegisteringCampId(null);
    }
  };

  // Fetch real volunteer registrations & accepted schedules from Laravel REST API
  const fetchVolunteerData = React.useCallback(async () => {
    setIsLoadingSchedules(true);
    try {
      // 1. Ambil riwayat pendaftaran relawan
      const regRes = await api
        .get('/my-volunteer-registrations', { params: { per_page: 50 } })
        .catch(() => null);
      const regItems = regRes?.data?.data?.data || regRes?.data?.data || [];

      let approved: Campaign[] = [];
      if (Array.isArray(regItems)) {
        const normalizedRegs: VolunteerRegistrationEntry[] = regItems
          .filter((r: any) => r && r.campaign)
          .map((r: any) => ({
            id: r.id,
            campaign_id: r.campaign_id ?? r.campaign?.id,
            status: (String(r.status || 'pending').toLowerCase() as VolunteerRegistrationStatus),
            skills: r.skills,
            created_at: r.created_at,
            campaign: mapBackendCampaignToFrontend(r.campaign),
          }));
        setAllRegistrations(normalizedRegs);

        const approvedStatuses = new Set(['accepted', 'approved', 'completed']);
        const acceptedRegs = normalizedRegs.filter((r) =>
          approvedStatuses.has(r.status)
        );
        const mappedAcceptedEntries = acceptedRegs.map((r) => ({
          status: r.status,
          campaign: r.campaign,
        }));
        setAcceptedRegistrations(mappedAcceptedEntries);
        approved = mappedAcceptedEntries.map((entry) => entry.campaign);
        setAcceptedCampaigns(approved);

        setRegisteredCampaigns(normalizedRegs.map((r) => r.campaign));
      } else {
        setAllRegistrations([]);
        setAcceptedRegistrations([]);
        setAcceptedCampaigns([]);
      }

      // 1b. Ambil catatan kehadiran yang sudah tersimpan di server (per campaign_schedule_id)
      const attRes = await api.get('/my-attendances').catch(() => null);
      const attItems = attRes?.data?.data || [];
      if (Array.isArray(attItems)) {
        setAttendances(attItems);
      } else {
        setAttendances([]);
      }

      // 2. Ambil data CampaignSchedule riil dari kampanye yang status relawannya 'accepted'
      const schedRes = await api.get('/my-volunteer-schedules').catch(() => null);
      const schedItems = schedRes?.data?.data || [];

      if (Array.isArray(schedItems) && schedItems.length > 0) {
        setVolunteerSchedules(schedItems);
      } else if (approved.length > 0) {
        // Fallback jika /my-volunteer-schedules kosong, periksa schedules tertanam di campaign
        const aggregated: CampaignSchedule[] = [];
        approved.forEach((camp) => {
          if (Array.isArray(camp.schedules) && camp.schedules.length > 0) {
            camp.schedules.forEach((s) => aggregated.push({ ...s, campaign: camp }));
          }
        });
        setVolunteerSchedules(aggregated);
      } else {
        setVolunteerSchedules([]);
      }
    } catch (err) {
      console.warn('Gagal memuat jadwal lapangan relawan:', err);
    } finally {
      setIsLoadingSchedules(false);
    }
  }, []);

  useEffect(() => {
    fetchVolunteerData();
  }, [fetchVolunteerData]);

  const {
    joinedCampaigns,
    availableVolunteerCampaigns,
    eligibleCertificateCampaigns,
    stats,
    getCampaignContributionHours,
  } = React.useMemo(
    () =>
      computeVolunteerDashboardData({
        campaigns,
        currentUser: activeUser,
        acceptedRegistrations,
        registeredCampaigns,
        volunteerSchedules,
        attendances,
      }),
    [
      campaigns,
      activeUser,
      acceptedRegistrations,
      registeredCampaigns,
      volunteerSchedules,
      attendances,
    ]
  );

  const registrationStatusMap = React.useMemo(() => {
    const map: Record<string, VolunteerRegistrationStatus> = {};
    allRegistrations.forEach((reg) => {
      if (reg && reg.campaign_id != null && String(reg.status).toLowerCase() !== 'cancelled') {
        map[String(reg.campaign_id)] = reg.status;
      }
    });
    return map;
  }, [allRegistrations]);

  const handleConfirmCancelRegistration = async () => {
    if (!cancelTargetReg) return;
    setIsCancellingReg(true);
    try {
      const res = await api.post(`/volunteer-registrations/${cancelTargetReg.id}/cancel`);
      showToast(
        res?.data?.message ||
          `Pengajuan pada misi "${cancelTargetReg.campaign?.title}" berhasil dibatalkan.`,
        'success'
      );
      setCancelTargetReg(null);
      await fetchVolunteerData();
      onRegistrationUpdated?.();
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || 'Gagal membatalkan pengajuan pendaftaran.',
        'error'
      );
    } finally {
      setIsCancellingReg(false);
    }
  };

  useEffect(() => {
    onStatsChange?.(stats);
  }, [stats, onStatsChange]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastState({ message, type });
    setTimeout(() => setToastState(null), 5000);
  };

  const handleToggleSkill = (skill: string) => {
    setProfileFeedback(null);
    setSelectedSkills((prev) => {
      const exists = prev.some((item) => item.toLowerCase() === skill.toLowerCase());
      if (exists) {
        return prev.filter((item) => item.toLowerCase() !== skill.toLowerCase());
      }
      return [...prev, skill];
    });
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkillInput.trim();
    if (!trimmed) return;
    setProfileFeedback(null);

    const matchedStandard = STANDARD_VOLUNTEER_SKILLS.find(
      (std) => std.toLowerCase() === trimmed.toLowerCase()
    );
    const skillToAdd = matchedStandard || trimmed;

    setSelectedSkills((prev) => {
      if (prev.some((item) => item.toLowerCase() === skillToAdd.toLowerCase())) {
        return prev;
      }
      return [...prev, skillToAdd];
    });
    setCustomSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setProfileFeedback(null);
    setSelectedSkills((prev) =>
      prev.filter((item) => item.toLowerCase() !== skillToRemove.toLowerCase())
    );
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setToastState({ message: 'Format foto profil harus JPG, PNG, atau WEBP.', type: 'error' });
      setTimeout(() => setToastState(null), 4000);
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setToastState({ message: 'Ukuran foto profil maksimal 2 MB.', type: 'error' });
      setTimeout(() => setToastState(null), 4000);
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await api.post('/profile/photo', formData, {
        headers: { 'Content-Type': undefined as any },
      });
      const nextUrl: string | undefined =
        res?.data?.data?.avatar_url || res?.data?.data?.user?.avatar_url || undefined;
      onAvatarUpdated?.(nextUrl);
      setToastState({ message: 'Foto profil berhasil diperbarui!', type: 'success' });
      setTimeout(() => setToastState(null), 3500);
    } catch (err: any) {
      const msg =
        err?.response?.data?.errors?.photo?.[0] ||
        err?.response?.data?.message ||
        'Gagal mengunggah foto profil.';
      setToastState({ message: msg, type: 'error' });
      setTimeout(() => setToastState(null), 4000);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleDeleteAvatar = async () => {
    setIsUploadingAvatar(true);
    try {
      await api.delete('/profile/photo');
      onAvatarUpdated?.(undefined);
      setToastState({ message: 'Foto profil berhasil dihapus.', type: 'success' });
      setTimeout(() => setToastState(null), 3500);
    } catch (err: any) {
      setToastState({
        message: err?.response?.data?.message || 'Gagal menghapus foto profil.',
        type: 'error',
      });
      setTimeout(() => setToastState(null), 4000);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleStartEdit = () => {
    setProfileName(activeUser.name || '');
    setProfilePhone(activeUser.phone || '');
    setProfileCity(activeUser.city || '');
    setSelectedSkills(Array.isArray(activeUser.skills) ? activeUser.skills : []);
    setCustomSkillInput('');
    setProfileFeedback(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setProfileName(activeUser.name || '');
    setProfilePhone(activeUser.phone || '');
    setProfileCity(activeUser.city || '');
    setSelectedSkills(Array.isArray(activeUser.skills) ? activeUser.skills : []);
    setCustomSkillInput('');
    setProfileFeedback(null);
    setIsEditing(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditing) return;

    const trimmedName = profileName.trim();
    if (!trimmedName) {
      const msg = 'Nama lengkap tidak boleh kosong.';
      setProfileFeedback({ type: 'error', message: msg });
      showToast(msg, 'error');
      return;
    }

    setIsSavingProfile(true);
    setProfileFeedback(null);

    try {
      await updateProfile({
        name: trimmedName,
        phone_whatsapp: profilePhone.trim() || null,
        city_domicile: profileCity.trim() || null,
        skills: selectedSkills,
      });
      const successMsg = 'Data kesiapan operasional & keahlian berhasil disimpan.';
      setProfileFeedback({ type: 'success', message: successMsg });
      showToast(successMsg, 'success');
      setCustomSkillInput('');
      setIsEditing(false);
    } catch (err: any) {
      const validationErrors = err?.response?.data?.errors;
      const firstValidationMsg = validationErrors
        ? (Object.values(validationErrors).flat()[0] as string | undefined)
        : undefined;
      const errorMsg =
        firstValidationMsg ||
        err?.response?.data?.message ||
        err?.message ||
        'Gagal menyimpan perubahan profil. Silakan coba lagi.';
      setProfileFeedback({ type: 'error', message: errorMsg });
      showToast(errorMsg, 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const customSkills = selectedSkills.filter(
    (skill) => !STANDARD_VOLUNTEER_SKILLS.some((std) => std.toLowerCase() === skill.toLowerCase())
  );

  // Catat kehadiran per jadwal misi ke backend (POST /campaigns/{id}/attendance) agar tersimpan permanen
  const handleSimulateCheckIn = async (campId: string, scheduleId?: number | string) => {
    const alreadyCheckedIn =
      scheduleId != null
        ? attendances.some(
            (a) =>
              a.campaign_schedule_id != null &&
              String(a.campaign_schedule_id) === String(scheduleId)
          )
        : attendances.some(
            (a) =>
              (a.campaign_schedule_id == null || a.campaign_schedule_id === '') &&
              String(a.campaign_id) === String(campId)
          );
    if (alreadyCheckedIn) return;

    try {
      const payload = scheduleId != null ? { campaign_schedule_id: scheduleId } : {};
      const res = await api.post(`/campaigns/${campId}/attendance`, payload);
      const createdAttendance = res?.data?.data;
      if (createdAttendance) {
        setAttendances((prev) => [...prev, createdAttendance]);
      }
      showToast('Kehadiran Anda berhasil dicatat.');
      setShowQrModal(null);
      fetchVolunteerData();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal mencatat kehadiran. Silakan coba lagi.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Toast Notification */}
      {toastState && (
        <div
          className={`fixed top-20 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-2 ${
            toastState.type === 'error' ? 'border-rose-500' : 'border-blue-600'
          }`}
        >
          {toastState.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0" />
          )}
          <span className="text-xs font-semibold">{toastState.message}</span>
        </div>
      )}

      {/* Top Breadcrumb & Return to Public Portal */}
      <div className="bg-blue-950 text-blue-200 border-b border-blue-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping"></span>
            <span className="font-semibold text-white">Portal Khusus Relawan Terdaftar</span>
            <span className="text-blue-400">|</span>
            <span>Penugasan & Kehadiran Lapangan</span>
          </div>

          <button
            onClick={onExplorePublic}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-900/80 hover:bg-blue-800 text-white font-medium transition-colors border border-blue-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Lihat Beranda & Katalog Publik</span>
          </button>
        </div>
      </div>

      {/* Hero Profile Banner */}
      <div className="bg-gradient-to-b from-blue-900 via-blue-950 to-slate-900 text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative shrink-0 group">
              <UserAvatar
                user={activeUser}
                size="xl"
                className="rounded-2xl border-2 border-blue-400 shadow-lg"
              />
              {isUploadingAvatar && (
                <div className="absolute inset-0 rounded-2xl bg-slate-950/60 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
              )}
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                title="Ganti Foto Profil"
                aria-label="Ganti Foto Profil"
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white border-2 border-slate-900 flex items-center justify-center shadow-md transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl sm:text-2xl font-bold font-sans text-white">
                  {activeUser.name}
                </h1>
                <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Relawan Madya Terverifikasi
                </span>
              </div>
              <p className="text-blue-200 text-xs sm:text-sm mb-2">
                Domisili: <span className="text-white font-medium">{activeUser.city || 'Belum diisi'}</span> • Telp: <span className="text-white font-medium">{activeUser.phone || 'Belum diisi'}</span>
              </p>
              <div className="flex items-center gap-4 text-xs text-blue-300">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  Identitas KTP & Kontak Sah
                </span>
                <span className="flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  Status Kesiapan: <strong className="text-white">Siaga Lapangan</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 w-full xl:w-auto shrink-0">
            <div className="min-w-0 bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 px-5 py-4 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-white font-sans truncate">
                {stats.joinedActionsCount}
              </div>
              <div className="text-[11px] text-blue-200 mt-1 truncate">Aksi Diikuti</div>
            </div>

            <div className="min-w-0 bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 px-5 py-4 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-sky-400 font-sans truncate">
                {stats.contributionHours} Jam
              </div>
              <div className="text-[11px] text-blue-200 mt-1 truncate">Jam Kontribusi</div>
            </div>

            <div className="min-w-0 bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 px-5 py-4 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-300 font-sans truncate">
                {stats.certificatesCount}
              </div>
              <div className="text-[11px] text-blue-200 mt-1 truncate">E-Sertifikat</div>
            </div>

            <div className="min-w-0 bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 px-5 py-4 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-200 font-sans truncate">
                {stats.reputationPoints}
              </div>
              <div className="text-[11px] text-blue-200 mt-1 truncate">Poin Reputasi</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area with Tabs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        
        {/* Active Section Header Bar (Controlled via Sidebar) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              {activeTab === 'jadwal' && (
                <>
                  <Calendar className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Jadwal & Tugas Lapangan</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {volunteerSchedules.length > 0 ? `${stats.scheduledMissionsCount} Misi Terjadwal` : `${stats.scheduledMissionsCount} Program`}
                  </span>
                </>
              )}
              {activeTab === 'riwayat' && (
                <>
                  <Award className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Riwayat & E-Sertifikat Digital</span>
                </>
              )}
              {activeTab === 'cari' && (
                <>
                  <Compass className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Cari Misi Relawan Baru</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {availableVolunteerCampaigns.length} Terbuka
                  </span>
                </>
              )}
              {activeTab === 'profil' && (
                <>
                  <Users className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Keahlian & Kontak Darurat</span>
                </>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menu navigasi relawan kini dikelola langsung dan responsif melalui <strong>Sidebar Relawan</strong> di sebelah kiri.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-200 capitalize">
              Mode Relawan
            </span>
          </div>
        </div>

        {/* Banner Error Pendaftaran / Bentrok Jadwal (HTTP 422) */}
        {registerErrorBanner && (
          <div
            role="alert"
            className="mt-5 bg-rose-50 border border-rose-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-950 shadow-xs animate-in fade-in"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-rose-900 text-xs sm:text-sm">
                  Pendaftaran Misi Tidak Dapat Diproses
                </div>
                <p className="leading-relaxed text-rose-800">{registerErrorBanner}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRegisterErrorBanner(null)}
              aria-label="Tutup pemberitahuan error"
              className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-200/60 transition-colors cursor-pointer self-end sm:self-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Alert Banner Menonjol Setelah Berhasil Mendaftar Misi */}
        {registerSuccessBanner && (
          <div
            role="status"
            className="mt-5 bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in slide-in-from-top-2"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="text-xs text-amber-950 space-y-1">
                <p className="font-extrabold text-sm text-amber-950">
                  Misi: {registerSuccessBanner.campaignTitle}
                </p>
                <p className="leading-relaxed text-amber-900">
                  {registerSuccessBanner.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {activeTab !== 'jadwal' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('jadwal')}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Pantau Status Saya
                </button>
              )}
              <button
                type="button"
                onClick={() => setRegisterSuccessBanner(null)}
                aria-label="Tutup pemberitahuan"
                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-200/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: JADWAL & TUGAS LAPANGAN */}
        {activeTab === 'jadwal' && (
          <div className="mt-6 space-y-6">
            {/* Stepper Status 3 Tahap untuk Seluruh Pendaftaran Misi Relawan */}
            {allRegistrations.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      <span>Status Pendaftaran &amp; Progres Misi Saya ({allRegistrations.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pantau setiap tahap pendaftaran misi Anda mulai dari verifikasi inisiator hingga penerbitan E-Sertifikat.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {allRegistrations.map((reg) => {
                    const camp = reg.campaign;
                    const regStatus = reg.status;
                    const isPending = regStatus === 'pending';
                    const isRejected = regStatus === 'rejected';
                    const isApproved =
                      regStatus === 'accepted' ||
                      regStatus === 'approved' ||
                      regStatus === 'completed';

                    const hasCompletedMission =
                      regStatus === 'completed' ||
                      eligibleCertificateCampaigns.some((c) => c.id === camp.id);

                    return (
                      <div
                        key={reg.id}
                        className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4 sm:p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                                {camp.category}
                              </span>
                              <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-blue-600" />
                                {camp.locationCity}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 mt-1">
                              {camp.title}
                            </h4>
                          </div>

                          <div className="shrink-0 flex flex-wrap items-center gap-2">
                            {isPending && (
                              <>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>⏳ Menunggu Persetujuan</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setCancelTargetReg(reg)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold transition-colors cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Batalkan Pengajuan</span>
                                </button>
                              </>
                            )}
                            {isApproved && !hasCompletedMission && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>✓ Disetujui &amp; Siap Bertugas</span>
                              </span>
                            )}
                            {hasCompletedMission && (
                              <button
                                type="button"
                                onClick={() => setSelectedCertCamp(camp)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>Misi Selesai • Lihat E-Sertifikat</span>
                              </button>
                            )}
                            {isRejected && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                                <span>Pendaftaran Ditolak</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {isRejected ? (
                          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span>
                              Maaf, pendaftaran Anda pada misi ini belum disetujui inisiator. Anda dapat mencari dan mendaftar pada misi sosial lainnya.
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('cari')}
                              className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 font-bold text-xs shrink-0 cursor-pointer self-start sm:self-auto"
                            >
                              Cari Misi Lain
                            </button>
                          </div>
                        ) : (
                          /* Stepper 3 Tahap */
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {/* Tahap 1 */}
                            <div
                              className={`p-3.5 rounded-xl border text-xs transition-all ${
                                isPending
                                  ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-200/60'
                                  : isApproved
                                  ? 'bg-emerald-50/70 border-emerald-200'
                                  : 'bg-white border-slate-200 opacity-70'
                              }`}
                            >
                              <div className="flex items-center gap-2 font-bold mb-1">
                                <span
                                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                                    isApproved
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-amber-500 text-white'
                                  }`}
                                >
                                  {isApproved ? '✓' : '1'}
                                </span>
                                <span className={isPending ? 'text-amber-950' : 'text-emerald-950'}>
                                  Menunggu Persetujuan Inisiator
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                                Inisiator sedang meninjau profil &amp; keahlianmu. Pantau status secara berkala atau hubungi inisiator jika mendesak.
                              </p>
                            </div>

                            {/* Tahap 2 */}
                            <div
                              className={`p-3.5 rounded-xl border text-xs transition-all ${
                                isApproved && !hasCompletedMission
                                  ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-200/70'
                                  : hasCompletedMission
                                  ? 'bg-emerald-50/70 border-emerald-200'
                                  : 'bg-white border-slate-200 opacity-65'
                              }`}
                            >
                              <div className="flex items-center gap-2 font-bold mb-1">
                                <span
                                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                                    hasCompletedMission
                                      ? 'bg-emerald-600 text-white'
                                      : isApproved
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}
                                >
                                  {hasCompletedMission ? '✓' : '2'}
                                </span>
                                <span className={isApproved ? 'text-slate-900' : 'text-slate-500'}>
                                  Disetujui &amp; Siap Bertugas
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                                Kamu telah terdaftar! Hadir sesuai tanggal &amp; jam misi untuk melakukan presensi.
                              </p>
                            </div>

                            {/* Tahap 3 */}
                            <div
                              className={`p-3.5 rounded-xl border text-xs transition-all ${
                                hasCompletedMission
                                  ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-200/70'
                                  : 'bg-white border-slate-200 opacity-65'
                              }`}
                            >
                              <div className="flex items-center gap-2 font-bold mb-1">
                                <span
                                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                                    hasCompletedMission
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}
                                >
                                  {hasCompletedMission ? '✓' : '3'}
                                </span>
                                <span className={hasCompletedMission ? 'text-emerald-950' : 'text-slate-500'}>
                                  Misi Selesai &amp; E-Sertifikat
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                                Jam kontribusi dan E-Sertifikat resmi terbit otomatis setelah presensi hari-H selesai.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-blue-900">
              <AlertCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Panduan Operasional Kehadiran Lapangan</p>
                <p className="text-blue-700 mt-0.5 leading-relaxed">
                  Jadwal di bawah ini disinkronkan langsung dari kampanye yang pendaftaran Anda telah <strong>disetujui (accepted)</strong> oleh inisiator.
                  Pastikan hadir tepat waktu di lokasi kegiatan dan tunjukkan <strong>QR Code Check-in</strong> kepada koordinator lapangan.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchVolunteerData}
                disabled={isLoadingSchedules}
                className="px-2.5 py-1 bg-white border border-blue-300 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-50 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                title="Perbarui Jadwal"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingSchedules ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {isLoadingSchedules ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
                <h4 className="font-bold text-slate-800 text-sm">Memuat Jadwal Misi Lapangan...</h4>
                <p className="text-xs text-slate-500">Menghubungkan data jadwal harian dari sistem kampanye resmi.</p>
              </div>
            ) : volunteerSchedules.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {volunteerSchedules.map((sched, idx) => {
                  const camp: Campaign | null = sched.campaign
                    ? typeof sched.campaign.locationCity === 'string'
                      ? (sched.campaign as Campaign)
                      : mapBackendCampaignToFrontend(sched.campaign)
                    : null;
                  const campTitle = camp?.title || 'Kampanye Sosial';
                  const campCategory = camp?.category || 'Sosial & Kemanusiaan';
                  const campLocation = camp?.locationCity || sched.campaign?.location || 'Indonesia';
                  const campImage = resolveImageUrl(
                    camp?.imageUrl || sched.campaign?.image_url || sched.campaign?.imageUrl
                  );
                  const schedImgKey = `sched-${sched.id || idx}`;
                  const initiatorName = camp?.initiatorName || sched.campaign?.user?.name || 'Inisiator Kampanye';
                  const initiatorPhone =
                    camp?.initiatorPhone || sched.campaign?.user?.phone_whatsapp || '6281234567890';
                  const timeStatus = getScheduleTimeStatus(sched.event_date, sched.end_time);
                  const isAttended = isScheduleAttended(sched, attendances);
                  const showCertificateButton = timeStatus === 'expired' && isAttended;

                  return (
                    <div
                      key={sched.id || idx}
                      className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden hover:border-blue-300 transition-all flex flex-col"
                    >
                      <div className="relative h-44 w-full bg-slate-800">
                        {campImage && !failedCampImgMap[schedImgKey] && (
                          <img
                            src={campImage}
                            alt={campTitle}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCampImgMap((prev) => ({ ...prev, [schedImgKey]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-slate-950/20"></div>
                        
                        <div className="absolute top-3 left-3 flex items-center gap-2">
                          <span className="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-xs">
                            {campCategory}
                          </span>
                          <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-sky-400" />
                            {campLocation}
                          </span>
                        </div>

                        <div className="absolute top-3 right-3">
                          {timeStatus === 'expired' ? (
                            <span className="bg-slate-800/90 backdrop-blur-xs text-slate-200 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              Kegiatan Selesai
                            </span>
                          ) : timeStatus === 'today' ? (
                            <span className="bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                              Hari-H
                            </span>
                          ) : (
                            <span className="bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs">
                              <CheckCircle2 className="w-3 h-3" />
                              Disetujui
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-3 left-3 right-3">
                          <h3 className="text-base font-bold text-white line-clamp-1">
                            {campTitle}
                          </h3>
                          <p className="text-xs text-slate-300">
                            Inisiator: <span className="text-white font-medium">{initiatorName}</span>
                          </p>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          {/* Nama Misi Harian Spesifik */}
                          <div>
                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md inline-block mb-1">
                              Misi Harian Lapangan
                            </span>
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">
                              {sched.title}
                            </h4>
                          </div>

                          {/* Info Box: Tanggal & Waktu Riil */}
                          <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                              <div>
                                <span className="text-slate-500 text-[10px] block">Tanggal Kegiatan:</span>
                                <span className="font-bold text-slate-800">
                                  {formatIndoDate(sched.event_date)}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                              <div>
                                <span className="text-slate-500 text-[10px] block">Waktu Penugasan:</span>
                                <span className="font-bold text-slate-800">
                                  {sched.start_time ? sched.start_time.substring(0, 5) : '08:00'} - {sched.end_time ? sched.end_time.substring(0, 5) : 'Selesai'} WIB
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Rincian Tugas Riil dari Database */}
                          <div>
                            <span className="text-xs font-bold text-slate-700 block mb-1">
                              Rincian Tugas & SOP Relawan:
                            </span>
                            {sched.description_tasks ? (
                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                                {sched.description_tasks}
                              </div>
                            ) : (
                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-500 italic">
                                Tugas dan pembagian regu akan diarahkan langsung di lokasi oleh inisiator kegiatan.
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Presensi & Action Buttons */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            {timeStatus === 'upcoming' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <Clock className="w-3.5 h-3.5 text-slate-500" />
                                Menunggu Hari-H
                              </span>
                            ) : isAttended ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold border border-blue-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Presensi Terkonfirmasi
                              </span>
                            ) : timeStatus === 'expired' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Kegiatan Selesai
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                Sedang Berlangsung / Hari-H
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {showCertificateButton ? (
                              <button
                                onClick={() => {
                                  if (camp) {
                                    setSelectedCertCamp(camp);
                                  } else {
                                    setActiveTab('riwayat');
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                                title="Lihat Rekap & Unduh E-Sertifikat"
                              >
                                <Award className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Lihat Rekap / Unduh Sertifikat</span>
                              </button>
                            ) : timeStatus !== 'expired' && camp ? (
                              <button
                                onClick={() => setShowQrModal({ campaign: camp, schedule: sched })}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                  timeStatus === 'today'
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs hover:scale-[1.02]'
                                    : 'border border-slate-300 hover:bg-slate-50 text-slate-700'
                                }`}
                                title={timeStatus === 'today' ? 'Buka QR Presensi Hari-H' : 'Pratinjau Kode QR Presensi'}
                              >
                                <QrCode className={`w-3.5 h-3.5 ${timeStatus === 'today' ? 'text-white' : 'text-blue-600'}`} />
                                <span>QR Presensi</span>
                              </button>
                            ) : null}

                            <a
                              href={`https://wa.me/${String(initiatorPhone).replace(/[^0-9]/g, '') || '6281234567890'}?text=Halo%20Admin%20${encodeURIComponent(campTitle)},%20saya%20relawan%20${encodeURIComponent(currentUser.name)}%20siap%20hadir%20untuk%20misi%20${encodeURIComponent(sched.title)}.`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-xs"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Grup WA</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : acceptedCampaigns.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {acceptedCampaigns.map((camp) => {
                  const campTimeStatus = getScheduleTimeStatus(camp.rawActivityDate || camp.eventDate);
                  const isCheckedIn =
                    campTimeStatus !== 'upcoming' &&
                    attendances.some((a) => String(a.campaign_id) === camp.id);
                  const showCampCertificate =
                    campTimeStatus === 'expired' && isCheckedIn;
                  const campImg = resolveImageUrl(camp.imageUrl);
                  return (
                    <div
                      key={camp.id}
                      className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden hover:border-blue-300 transition-all flex flex-col"
                    >
                      <div className="relative h-44 w-full bg-slate-800">
                        {campImg && !failedCampImgMap[`acc-${camp.id}`] && (
                          <img
                            src={campImg}
                            alt={camp.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCampImgMap((prev) => ({ ...prev, [`acc-${camp.id}`]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-slate-950/20"></div>
                        
                        <div className="absolute top-3 left-3 flex items-center gap-2">
                          <span className="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-xs">
                            {camp.category}
                          </span>
                          <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-sky-400" />
                            {camp.locationCity}
                          </span>
                        </div>

                        <div className="absolute top-3 right-3">
                          {campTimeStatus === 'expired' ? (
                            <span className="bg-slate-800/90 backdrop-blur-xs text-slate-200 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              Kegiatan Selesai
                            </span>
                          ) : campTimeStatus === 'today' ? (
                            <span className="bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                              Hari-H
                            </span>
                          ) : (
                            <span className="bg-emerald-600/90 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs">
                              <CheckCircle2 className="w-3 h-3" />
                              Pendaftaran Disetujui
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-3 left-3 right-3">
                          <h3 className="text-base font-bold text-white line-clamp-1">
                            {camp.title}
                          </h3>
                          <p className="text-xs text-slate-300">
                            Inisiator: <span className="text-white font-medium">{camp.initiatorName}</span>
                          </p>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 flex items-start gap-2">
                            <Calendar className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-bold">Pendaftaran Telah Diterima</p>
                              <p className="text-amber-700 mt-0.5 leading-relaxed">
                                Inisiator sedang menyusun jadwal harian detail untuk kegiatan ini. Periksa kembali halaman ini secara berkala untuk pembaruan sesi misi lapangan.
                              </p>
                            </div>
                          </div>

                          <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-xs flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                            <div>
                              <span className="text-slate-500 text-[10px] block">Perkiraan Waktu Mulai:</span>
                              <span className="font-bold text-slate-800">{camp.eventDate || 'Akan diumumkan segera'}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            {isCheckedIn ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold border border-blue-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Presensi Terkonfirmasi
                              </span>
                            ) : campTimeStatus === 'expired' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Kegiatan Selesai
                              </span>
                            ) : campTimeStatus === 'today' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                Sedang Berlangsung / Hari-H
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <Clock className="w-3.5 h-3.5 text-slate-500" />
                                Menunggu Jadwal Spesifik
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {showCampCertificate ? (
                              <button
                                onClick={() => setSelectedCertCamp(camp)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                                title="Lihat Rekap & Unduh E-Sertifikat"
                              >
                                <Award className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Lihat Rekap / Unduh Sertifikat</span>
                              </button>
                            ) : campTimeStatus !== 'expired' ? (
                              <button
                                onClick={() => setShowQrModal({ campaign: camp })}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                  campTimeStatus === 'today'
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs hover:scale-[1.02]'
                                    : 'border border-slate-300 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <QrCode className={`w-3.5 h-3.5 ${campTimeStatus === 'today' ? 'text-white' : 'text-blue-600'}`} />
                                <span>QR Presensi</span>
                              </button>
                            ) : null}

                            <a
                              href={`https://wa.me/${String(camp.initiatorPhone || '6281234567890').replace(/[^0-9]/g, '') || '6281234567890'}?text=Halo%20Admin%20${encodeURIComponent(camp.title)},%20saya%20relawan%20${encodeURIComponent(activeUser.name)}%20ingin%20menanyakan%20jadwal%20kegiatan.`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-xs"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Grup WA</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : allRegistrations.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
                <Calendar className="w-10 h-10 text-blue-500 mx-auto mb-2 opacity-60" />
                <h4 className="font-bold text-slate-800 text-sm">Belum Ada Jadwal Aksi yang Diikuti</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Anda belum terdaftar dalam kegiatan relawan aktif atau pendaftaran Anda masih menunggu verifikasi inisiator. Buka menu &quot;Cari Misi Relawan Baru&quot; untuk bergabung dengan program kemanusiaan.
                </p>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 2: RIWAYAT & E-SERTIFIKAT */}
        {activeTab === 'riwayat' && (
          <div className="mt-6 space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                E-Sertifikat Penghargaan Relawan Digital
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                Diterbitkan secara resmi oleh ActGiving bersama Inisiator kegiatan setelah misi lapangan selesai diverifikasi.
              </p>

              {eligibleCertificateCampaigns.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {eligibleCertificateCampaigns.map((camp, idx) => {
                  const campHours = getCampaignContributionHours(camp.id);
                  return (
                  <div
                    key={camp.id}
                    className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Award className="w-5 h-5 text-blue-600 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 line-clamp-1">
                          {camp.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Nomor Registrasi: <strong className="font-mono text-slate-700">ACT-CERT-2025-{1000 + idx * 47}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Inisiator: {camp.initiatorName}{campHours > 0 ? ` • ${campHours} Jam Operasional` : ' • Terverifikasi'}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        onClick={() => setSelectedCertCamp(camp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Pratinjau
                      </button>

                      <button
                        onClick={() => showToast(`Mengunduh E-Sertifikat ${camp.title}...`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-medium transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        Unduh PDF
                      </button>
                    </div>
                  </div>
                );
                })}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <Award className="w-8 h-8 text-blue-500 mx-auto mb-2 opacity-60" />
                  <div className="font-bold text-slate-800 text-sm">Belum Ada E-Sertifikat Tersedia</div>
                  <div className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                    E-Sertifikat akan otomatis tersedia setelah pendaftaran Anda disetujui inisiator dan jadwal kegiatan selesai dilaksanakan.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CARI MISI RELAWAN BARU */}
        {activeTab === 'cari' && (
          <div className="mt-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Misi Lapangan yang Sedang Membutuhkan Personel
                </h2>
                <p className="text-xs text-slate-500">
                  Pilih kegiatan sosial dan klik gabung untuk otomatis terdaftar tanpa mengisi ulang data diri Anda.
                </p>
              </div>
            </div>

            {availableVolunteerCampaigns.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200">
                <Compass className="w-12 h-12 text-blue-500 mx-auto mb-3 opacity-80" />
                <h3 className="text-base font-bold text-slate-900">
                  Belum Ada Misi Relawan Terbuka Saat Ini
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  Misi baru akan segera diumumkan oleh para inisiator. Pantau terus katalog publik ActGiving.
                </p>
                <button
                  onClick={onExplorePublic}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Jelajahi Katalog Lengkap
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {availableVolunteerCampaigns.map((camp) => {
                  const remainingQuota = Math.max(0, (camp.targetVolunteers || 0) - (camp.filledVolunteers || 0));
                  const regStatus = registrationStatusMap[camp.id];
                  const isPending = regStatus === 'pending';
                  const isApproved =
                    regStatus === 'accepted' ||
                    regStatus === 'approved' ||
                    regStatus === 'completed';
                  const isRejected = regStatus === 'rejected';
                  const isQuotaFull = (camp.targetVolunteers || 0) > 0 && remainingQuota <= 0;
                  const isRegistering = registeringCampId === camp.id;
                  const scheduleConflict = evaluateCampaignScheduleConflict(camp, allRegistrations);
                  const firstSched = Array.isArray(camp.schedules) && camp.schedules.length > 0 ? camp.schedules[0] : null;

                  return (
                    <div
                      key={camp.id}
                      className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:border-blue-400 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative h-40 bg-slate-800 border-b border-slate-200/70">
                          {resolveImageUrl(camp.imageUrl) && !failedCampImgMap[`avail-${camp.id}`] && (
                            <img
                              src={resolveImageUrl(camp.imageUrl)}
                              alt={camp.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedCampImgMap((prev) => ({ ...prev, [`avail-${camp.id}`]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-transparent"></div>
                          <span className="absolute top-3 left-3 bg-blue-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                            {camp.category}
                          </span>
                          {isPending && (
                            <span className="absolute top-3 right-3 bg-amber-400 text-slate-950 text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                              ⏳ Menunggu Persetujuan
                            </span>
                          )}
                          {isApproved && (
                            <span className="absolute top-3 right-3 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                              ✓ Sudah Terdaftar
                            </span>
                          )}
                          {isRejected && (
                            <span className="absolute top-3 right-3 bg-rose-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                              Ditolak
                            </span>
                          )}
                        </div>
                        <div className="p-4">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                            <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
                            <span className="truncate">{camp.locationCity}</span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-1 mb-1">
                            {camp.title}
                          </h3>
                          <p className="text-xs text-slate-500 line-clamp-2 mb-3">
                            {camp.description}
                          </p>
                          <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                            <span>Sisa Kuota:</span>
                            <strong className="text-blue-600">{remainingQuota} Relawan Lagi</strong>
                          </div>
                          {firstSched && (
                            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-600 bg-blue-50/60 border border-blue-100 px-2.5 py-1.5 rounded-xl">
                              <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span className="truncate font-medium">
                                {formatIndoDate(firstSched.event_date)}
                                {firstSched.start_time && firstSched.end_time
                                  ? ` • ${String(firstSched.start_time).slice(0, 5)}–${String(firstSched.end_time).slice(0, 5)}`
                                  : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="p-4 pt-0 space-y-2">
                        {isPending ? (
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-3 bg-amber-50 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                          >
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>⏳ Menunggu Persetujuan</span>
                          </button>
                        ) : isApproved ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('jadwal')}
                            className="w-full py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>✓ Sudah Terdaftar (Siap Bertugas)</span>
                          </button>
                        ) : scheduleConflict.hasConflict ? (
                          <div className="space-y-1.5">
                            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 leading-relaxed">
                              <strong className="block text-rose-950">Bentrok Jadwal Misi:</strong>
                              <span>
                                {scheduleConflict.conflictingMissionTitle
                                  ? `Bertabrakan dengan '${scheduleConflict.conflictingMissionTitle}' (${scheduleConflict.conflictingTimeRange}).`
                                  : scheduleConflict.conflictReason}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled
                              title={scheduleConflict.conflictReason || 'Jadwal bentrok'}
                              className="w-full py-2.5 px-3 bg-rose-50 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                            >
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>⚠ Jadwal Bentrok</span>
                            </button>
                          </div>
                        ) : isQuotaFull ? (
                          <button
                            type="button"
                            disabled
                            className="w-full py-2.5 px-3 bg-slate-100 text-slate-500 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                          >
                            <span>Kuota Relawan Penuh</span>
                          </button>
                        ) : (
                          <>
                            {scheduleConflict.hasPartialConflict && (
                              <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                  Sebagian jadwal bentrok — buka detail kampanye untuk memilih jadwal lain yang tidak bentrok.
                                </span>
                              </div>
                            )}
                            {scheduleConflict.hasSameDayWarning && (
                              <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                  ℹ Anda memiliki misi lain di tanggal ini
                                  {scheduleConflict.sameDayMissions.length > 0
                                    ? ` (${scheduleConflict.sameDayMissions[0].startTime}–${scheduleConflict.sameDayMissions[0].endTime})`
                                    : ''}
                                </span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRegisterVolunteerMission(camp)}
                              disabled={isRegistering}
                              className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {isRegistering ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Mengirim Pendaftaran...</span>
                                </>
                              ) : (
                                <>
                                  <HeartHandshake className="w-4 h-4" />
                                  <span>Daftar Jadi Relawan</span>
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PROFIL & KESIAPAN */}
        {activeTab === 'profil' && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 max-w-3xl bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Data Kesiapan Operasional Relawan Lapangan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Data ini digunakan oleh inisiator kegiatan untuk memetakan penugasan dan keselamatan kerja Anda di lapangan.
                </p>
              </div>
              {!isEditing && (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer shrink-0 self-start"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Data</span>
                </button>
              )}
            </div>

            {profileFeedback && (
              <div
                className={`rounded-2xl px-4 py-3 border text-xs font-medium flex items-center gap-2.5 ${
                  profileFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {profileFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{profileFeedback.message}</span>
              </div>
            )}

            {/* Pengaturan Foto Profil */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  user={activeUser}
                  size="lg"
                  className="border-2 border-blue-500 shadow-xs"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">Foto Profil Akun</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Format JPG, PNG, atau WEBP (maksimal 2 MB).
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isUploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUploadingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>Ganti Foto</span>
                </button>
                {activeUser.avatarUrl && (
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={handleDeleteAvatar}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <label htmlFor="relawan-name" className="font-semibold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  id="relawan-name"
                  type="text"
                  required
                  readOnly={!isEditing}
                  disabled={!isEditing}
                  value={profileName}
                  onChange={(e) => {
                    setProfileName(e.target.value);
                    setProfileFeedback(null);
                  }}
                  placeholder={isEditing ? 'Masukkan nama lengkap Anda' : 'Belum diisi'}
                  className={`w-full px-3 py-2 rounded-xl font-medium transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none text-slate-900'
                      : 'bg-slate-50 border border-slate-200 text-slate-700 cursor-not-allowed'
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="relawan-email" className="font-semibold text-slate-700">
                  Email Akun
                </label>
                <input
                  id="relawan-email"
                  type="text"
                  readOnly
                  disabled
                  value={activeUser.email}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 font-medium cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="relawan-phone" className="font-semibold text-slate-700">
                  Nomor Kontak WhatsApp
                </label>
                <input
                  id="relawan-phone"
                  type="tel"
                  readOnly={!isEditing}
                  disabled={!isEditing}
                  value={profilePhone}
                  onChange={(e) => {
                    setProfilePhone(e.target.value);
                    setProfileFeedback(null);
                  }}
                  placeholder={isEditing ? 'Contoh: +62 812-3456-7890' : 'Belum diisi'}
                  className={`w-full px-3 py-2 rounded-xl font-medium transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none text-slate-900'
                      : 'bg-slate-50 border border-slate-200 text-slate-700 cursor-not-allowed'
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="relawan-city" className="font-semibold text-slate-700">
                  Domisili Kota
                </label>
                <input
                  id="relawan-city"
                  type="text"
                  readOnly={!isEditing}
                  disabled={!isEditing}
                  value={profileCity}
                  onChange={(e) => {
                    setProfileCity(e.target.value);
                    setProfileFeedback(null);
                  }}
                  placeholder={isEditing ? 'Contoh: Jakarta Selatan' : 'Belum diisi'}
                  className={`w-full px-3 py-2 rounded-xl font-medium transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none text-slate-900'
                      : 'bg-slate-50 border border-slate-200 text-slate-700 cursor-not-allowed'
                  }`}
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-800">
                  Keahlian Khusus & Sertifikasi yang Dimiliki:
                </h3>
                {isEditing && (
                  <span className="text-[11px] font-medium text-slate-500">
                    {selectedSkills.length} keahlian dipilih
                  </span>
                )}
              </div>

              {!isEditing ? (
                selectedSkills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selectedSkills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{skill}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                    Belum ada keahlian yang ditambahkan. Klik &ldquo;Edit Data&rdquo; untuk memilih atau menambahkan keahlian Anda.
                  </p>
                )
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {STANDARD_VOLUNTEER_SKILLS.map((skill) => {
                      const isSelected = selectedSkills.some(
                        (item) => item.toLowerCase() === skill.toLowerCase()
                      );
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => handleToggleSkill(skill)}
                          aria-pressed={isSelected}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50/40'
                          }`}
                        >
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5 text-white shrink-0" />
                          ) : (
                            <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span>{skill}</span>
                        </button>
                      );
                    })}
                  </div>

                  {customSkills.length > 0 && (
                    <div className="pt-1 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Keahlian Tambahan Anda:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {customSkills.map((skill) => (
                          <span
                            key={skill}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{skill}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSkill(skill)}
                              aria-label={`Hapus keahlian ${skill}`}
                              className="ml-0.5 p-0.5 rounded-full hover:bg-blue-200/70 text-blue-700 transition-colors cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customSkillInput}
                      onChange={(e) => setCustomSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomSkill();
                        }
                      }}
                      placeholder="+ Tambah Keahlian Lainnya (contoh: Evakuasi Air, Medis Lapangan)"
                      className="flex-1 px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none rounded-xl text-xs text-slate-900 font-medium transition-all"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSkill}
                      disabled={!customSkillInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Keahlian Lainnya</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {isEditing && (
              <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Pastikan nomor WhatsApp aktif agar inisiator dapat menghubungi Anda saat penugasan darurat.
                </p>
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={isSavingProfile}
                    className="inline-flex items-center justify-center px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isSavingProfile ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Simpan Perubahan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 bg-blue-50/50 rounded-2xl p-4 border border-blue-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 text-blue-600" />
                <div>
                  <h4 className="text-xs font-bold text-blue-950">Asuransi Kecelakaan Relawan Aktif</h4>
                  <p className="text-[11px] text-blue-700">Dilindungi program santunan penugasan sosial ActGiving</p>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-blue-600 text-white px-2.5 py-1 rounded-full uppercase">
                Aktif
              </span>
            </div>
          </form>
        )}

      </div>

      {/* MODAL: QR Code Presensi */}
      {showQrModal && (() => {
        const qrCamp = showQrModal.campaign;
        const qrSched = showQrModal.schedule;
        const qrTimeStatus = qrSched
          ? getScheduleTimeStatus(qrSched.event_date, qrSched.end_time)
          : getScheduleTimeStatus(qrCamp.rawActivityDate || qrCamp.eventDate);
        const isFutureSchedule = qrTimeStatus === 'upcoming';
        const isAlreadyCheckedIn = qrSched
          ? isScheduleAttended(qrSched, attendances)
          : qrTimeStatus !== 'upcoming' &&
            attendances.some((a) => String(a.campaign_id) === qrCamp.id);

        return (
          <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
            <div className="relative w-full max-w-[95vw] sm:max-w-sm bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden p-5 sm:p-6 text-center space-y-4 overflow-y-auto overscroll-contain animate-in fade-in zoom-in-95">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">QR Presensi Kehadiran</h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-1">{qrCamp.title}</p>
                {qrSched && (
                  <p className="text-[11px] font-semibold text-blue-700 mt-0.5 line-clamp-1">
                    {qrSched.title} ({formatIndoDate(qrSched.event_date)})
                  </p>
                )}
              </div>

              {/* Visual QR Code Placeholder */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl inline-block shadow-inner">
                <div className="w-44 h-44 bg-white border-2 border-slate-800 p-2 flex flex-col items-center justify-center rounded-xl relative">
                  <div className="grid grid-cols-6 gap-1 w-full h-full p-1 opacity-80">
                    {Array.from({ length: 36 }).map((_, i) => (
                      <div
                        key={i}
                        className={`rounded-xs ${
                          (i % 2 === 0 || i % 5 === 0) ? 'bg-slate-900' : 'bg-transparent'
                        }`}
                      ></div>
                    ))}
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="bg-blue-600 text-white p-2 rounded-lg shadow-md">
                      <HeartHandshake className="w-5 h-5" />
                    </div>
                  </div>
                </div>
                <p className="font-mono text-[10px] text-slate-500 mt-2 font-bold">
                  PRESENSI-{qrCamp.id}{qrSched ? `-${qrSched.id}` : ''}-{currentUser.id}
                </p>
              </div>

              <p className="text-[11px] text-slate-500">
                {isFutureSchedule
                  ? 'Presensi kehadiran baru dapat dikonfirmasi saat jadwal misi telah memasuki Hari-H.'
                  : 'Klik konfirmasi untuk mencatat kehadiran Anda pada jadwal misi ini. Catatan kehadiran dapat dilihat oleh inisiator kampanye.'}
              </p>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSimulateCheckIn(qrCamp.id, qrSched?.id)}
                  disabled={isFutureSchedule || isAlreadyCheckedIn}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-600 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {isAlreadyCheckedIn
                    ? 'Kehadiran Sudah Tercatat'
                    : isFutureSchedule
                    ? 'Presensi Dibuka Saat Hari-H'
                    : 'Konfirmasi Kehadiran Saya'}
                </button>
                <button
                  onClick={() => setShowQrModal(null)}
                  className="px-4 py-2.5 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-medium text-slate-700"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Preview E-Sertifikat */}
      {selectedCertCamp && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden p-4 sm:p-8 overflow-y-auto overscroll-contain space-y-6 animate-in fade-in zoom-in-95">
            
            <div className="border-4 border-double border-blue-400/60 p-6 sm:p-8 rounded-2xl bg-blue-50/20 text-center relative overflow-hidden">
              <div className="absolute top-2 right-2 text-[9px] font-mono text-slate-400">
                ACT-CERT-2025-0981
              </div>

              <div className="flex items-center justify-center gap-2 mb-2">
                <HeartHandshake className="w-6 h-6 text-blue-600" />
                <span className="font-bold text-slate-900 font-sans text-lg">
                  ActGiving Indonesia
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 tracking-wide uppercase mb-1">
                Sertifikat Penghargaan Relawan
              </h2>
              <p className="text-xs text-slate-500 italic mb-4">
                Diberikan dengan hormat dan apresiasi setinggi-tingginya kepada:
              </p>

              <div className="text-2xl sm:text-3xl font-bold font-sans text-blue-900 border-b-2 border-blue-200 pb-2 inline-block px-8 mb-4">
                {currentUser.name}
              </div>

              <p className="text-xs text-slate-700 max-w-lg mx-auto leading-relaxed">
                Atas dedikasi, integritas, dan pengabdian tenaga secara sukarela dalam menyukseskan kegiatan tanggap darurat dan aksi sosial kemanusiaan:
              </p>
              
              <div className="my-3 font-bold text-sm text-slate-900 bg-white/80 py-2 px-4 rounded-xl border border-blue-200 inline-block">
                {selectedCertCamp.title}
              </div>

              <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-blue-200/60 text-xs text-slate-600">
                <div>
                  <div className="font-serif font-bold text-slate-800 underline mb-1">
                    {selectedCertCamp.initiatorName}
                  </div>
                  <span className="text-[10px] text-slate-500">Inisiator & Koordinator Lapangan</span>
                </div>
                <div>
                  <div className="font-serif font-bold text-slate-800 underline mb-1">
                    Azzahra, S.Kom
                  </div>
                  <span className="text-[10px] text-slate-500">Auditor Platform ActGiving</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => {
                  showToast('E-Sertifikat berhasil diunduh dalam format PDF resmi.');
                  setSelectedCertCamp(null);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Unduh File PDF</span>
              </button>
              <button
                onClick={() => setSelectedCertCamp(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium"
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!cancelTargetReg}
        onClose={() => {
          if (!isCancellingReg) setCancelTargetReg(null);
        }}
        onConfirm={handleConfirmCancelRegistration}
        title="Batalkan Pengajuan Misi?"
        description={
          <span>
            Apakah Anda yakin ingin membatalkan pengajuan pendaftaran pada misi{' '}
            <strong>"{cancelTargetReg?.campaign?.title}"</strong>? Setelah dibatalkan, Anda dapat langsung memilih dan mendaftar pada misi lain.
          </span>
        }
        confirmText="Ya, Batalkan Pengajuan"
        variant="warning"
        isLoading={isCancellingReg}
      />

    </div>
  );
};

export { RelawanDashboardView as VolunteerDashboardView };
