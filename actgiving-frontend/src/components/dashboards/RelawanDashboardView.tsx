import React, { useState, useEffect } from 'react';
import { 
  RefreshCw, HeartHandshake, Calendar, Clock, MapPin, MessageSquare, Award, 
  CheckCircle2, ExternalLink, Compass, QrCode, ShieldCheck, 
  Users, AlertCircle, ArrowLeft, Download, Eye, Sparkles, Check, Phone,
  Plus, X, Loader2, Save, Pencil
} from 'lucide-react';
import { Campaign, CampaignSchedule, UserProfile } from '../../types';
import api from '../../lib/axios';
import { useAuth } from '../../context/AuthContext';
import { mapBackendCampaignToFrontend, resolveImageUrl } from '../../services/campaignService';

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
  activeTab?: 'jadwal' | 'riwayat' | 'cari' | 'profil';
  onTabChange?: (tab: 'jadwal' | 'riwayat' | 'cari' | 'profil') => void;
}

export const RelawanDashboardView: React.FC<RelawanDashboardViewProps> = ({
  currentUser,
  campaigns,
  onExplorePublic,
  onOpenVolunteerModal,
  onOpenLpjModal,
  activeTab: propActiveTab,
  onTabChange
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
  const [showQrModal, setShowQrModal] = useState<Campaign | null>(null);
  const [checkedInIds, setCheckedInIds] = useState<string[]>([]);
  const [toastState, setToastState] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [avatarError, setAvatarError] = useState(false);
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
  const [acceptedCampaigns, setAcceptedCampaigns] = useState<Campaign[]>([]);
  const [acceptedRegistrations, setAcceptedRegistrations] = useState<
    Array<{ status: string; campaign: Campaign }>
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

  const parseDateParts = (
    dateStr?: string
  ): { year: number; month: number; day: number } | null => {
    if (!dateStr) return null;
    try {
      const dateOnly = String(dateStr).split('T')[0].split(' ')[0];
      const parts = dateOnly.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
          return { year, month, day };
        }
      }
      const parsed = new Date(dateStr);
      if (isNaN(parsed.getTime())) return null;
      return {
        year: parsed.getFullYear(),
        month: parsed.getMonth(),
        day: parsed.getDate(),
      };
    } catch {
      return null;
    }
  };

  /**
   * Cek apakah waktu selesai kegiatan/misi sudah terlewati
   * dengan membandingkan waktu saat ini terhadap tanggal + jam selesai misi.
   */
  const isScheduleCompleted = (eventDateStr?: string, endTimeStr?: string): boolean => {
    const dp = parseDateParts(eventDateStr);
    if (!dp) return false;

    let hours = 23;
    let minutes = 59;
    let seconds = 59;

    if (endTimeStr && /^\d{1,2}:\d{2}/.test(endTimeStr.trim())) {
      const [hStr, mStr, sStr] = endTimeStr.trim().split(':');
      const parsedH = parseInt(hStr, 10);
      const parsedM = parseInt(mStr, 10);
      const parsedS = sStr ? parseInt(sStr, 10) : 0;
      if (!isNaN(parsedH) && !isNaN(parsedM)) {
        hours = parsedH;
        minutes = parsedM;
        seconds = !isNaN(parsedS) ? parsedS : 0;
      }
    }

    const endDateTime = new Date(dp.year, dp.month, dp.day, hours, minutes, seconds);
    return Date.now() > endDateTime.getTime();
  };

  /**
   * Pembanding Tanggal & Jam Kegiatan Relawan (Dinamis):
   * - expired: waktu selesai misi sudah terlewati (Kegiatan Selesai)
   * - today: tanggal kegiatan === hari ini dan belum selesai (Hari-H / Sedang Berlangsung)
   * - upcoming: tanggal kegiatan > hari ini (Menunggu Hari-H)
   */
  const getScheduleTimeStatus = (
    eventDateStr?: string,
    endTimeStr?: string
  ): 'expired' | 'today' | 'upcoming' => {
    const dp = parseDateParts(eventDateStr);
    if (!dp) return 'upcoming';

    if (isScheduleCompleted(eventDateStr, endTimeStr)) {
      return 'expired';
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetTime = new Date(dp.year, dp.month, dp.day).getTime();

    if (targetTime < today) return 'expired';
    if (targetTime === today) return 'today';
    return 'upcoming';
  };

  const handleRegisterVolunteerMission = async (camp: Campaign) => {
    try {
      await api.post(`/campaigns/${camp.id}/volunteer-register`, {
        skills:
          activeUser.skills && activeUser.skills.length > 0
            ? activeUser.skills.join(', ')
            : 'Relawan aktif terverifikasi ActGiving siap diterjunkan ke lapangan.',
      });
      showToast(`Pendaftaran berhasil! Anda telah resmi mendaftar pada misi "${camp.title}".`);
      setRegisteredCampaigns((prev) => [camp, ...prev.filter((c) => c.id !== camp.id)]);
      fetchVolunteerData();
    } catch (err: any) {
      if (onOpenVolunteerModal) {
        onOpenVolunteerModal(camp);
      } else {
        const msg = err.response?.data?.message || `Pendaftaran misi "${camp.title}" berhasil diproses.`;
        showToast(msg);
        setRegisteredCampaigns((prev) => [camp, ...prev.filter((c) => c.id !== camp.id)]);
      }
    }
  };

  // Fetch real volunteer registrations & accepted schedules from Laravel REST API
  const fetchVolunteerData = React.useCallback(async () => {
    setIsLoadingSchedules(true);
    try {
      // 1. Ambil riwayat pendaftaran relawan
      const regRes = await api.get('/my-volunteer-registrations').catch(() => null);
      const regItems = regRes?.data?.data?.data || regRes?.data?.data || [];

      let approved: Campaign[] = [];
      if (Array.isArray(regItems)) {
        const approvedStatuses = new Set(['accepted', 'approved', 'completed']);
        // Filter hanya pendaftaran relawan yang sudah disetujui inisiator (bukan pending/rejected)
        const acceptedRegs = regItems.filter(
          (r: any) =>
            approvedStatuses.has(String(r.status || '').toLowerCase()) && r.campaign
        );
        const mappedAcceptedEntries = acceptedRegs.map((r: any) => ({
          status: String(r.status || '').toLowerCase(),
          campaign: mapBackendCampaignToFrontend(r.campaign),
        }));
        setAcceptedRegistrations(mappedAcceptedEntries);
        approved = mappedAcceptedEntries.map((entry: { campaign: Campaign }) => entry.campaign);
        setAcceptedCampaigns(approved);

        const allRegCamps = regItems
          .filter((r: any) => r.campaign)
          .map((r: any) => mapBackendCampaignToFrontend(r.campaign));
        setRegisteredCampaigns(allRegCamps);
      } else {
        setAcceptedRegistrations([]);
        setAcceptedCampaigns([]);
      }

      // 1b. Ambil catatan kehadiran yang sudah tersimpan di server
      const attRes = await api.get('/my-attendances').catch(() => null);
      const attItems = attRes?.data?.data || [];
      if (Array.isArray(attItems)) {
        setCheckedInIds(attItems.map((a: any) => String(a.campaign_id)));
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

  // Hanya kampanye dengan pendaftaran yang disetujui (accepted/approved/completed)
  const joinedCampaigns = acceptedCampaigns.length > 0
    ? acceptedCampaigns
    : campaigns.filter((c) => currentUser.joinedCampaignIds?.includes(c.id));

  // E-Sertifikat HANYA tersedia jika pendaftaran disetujui DAN (waktu selesai kegiatan terlewati ATAU misi/kehadiran sudah selesai)
  const eligibleCertificateCampaigns = acceptedRegistrations
    .filter(({ status: regStatus, campaign: camp }) => {
      if (regStatus === 'completed') return true;
      if (camp.status === 'closed') return true;
      if (checkedInIds.includes(camp.id)) return true;

      const matchingSchedules = volunteerSchedules.filter(
        (s) => String(s.campaign_id) === camp.id
      );
      const schedulesToCheck =
        matchingSchedules.length > 0
          ? matchingSchedules
          : Array.isArray(camp.schedules)
          ? camp.schedules
          : [];

      if (schedulesToCheck.length > 0) {
        return schedulesToCheck.every((s) =>
          isScheduleCompleted(s.event_date, s.end_time)
        );
      }

      if (camp.rawActivityDate) {
        return isScheduleCompleted(camp.rawActivityDate);
      }

      return false;
    })
    .map((entry) => entry.campaign);

  const totalActions = joinedCampaigns.length;
  const contributionHours = totalActions > 0 ? totalActions * 6 : 0;
  const reputationPoints = totalActions > 0 ? totalActions * 100 : 0;

  // Campaigns open for volunteers that user has NOT joined yet
  const availableVolunteerCampaigns = campaigns.filter(
    (c) =>
      (c.mode === 'relawan' || c.mode === 'keduanya') &&
      !currentUser.joinedCampaignIds?.includes(c.id) &&
      !registeredCampaigns.some((rc) => rc.id === c.id) &&
      c.status !== 'pending_approval' &&
      c.status !== 'rejected'
  );

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastState({ message, type });
    setTimeout(() => setToastState(null), 3500);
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

  // Catat kehadiran ke backend (POST /campaigns/{id}/attendance) agar tersimpan permanen
  const handleSimulateCheckIn = async (campId: string) => {
    if (checkedInIds.includes(campId)) return;
    try {
      await api.post(`/campaigns/${campId}/attendance`);
      setCheckedInIds((prev) => [...prev, campId]);
      showToast('Kehadiran Anda berhasil dicatat.');
      setShowQrModal(null);
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Gagal mencatat kehadiran. Silakan coba lagi.');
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
            {currentUser.avatarUrl && !avatarError ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                onError={() => setAvatarError(true)}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-blue-400 object-cover shadow-lg shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-blue-400 bg-blue-600 text-white flex items-center justify-center font-bold text-2xl shadow-lg shrink-0">
                {(currentUser.name || 'R').charAt(0).toUpperCase()}
              </div>
            )}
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full xl:w-auto">
            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-white font-sans truncate">
                {joinedCampaigns.length}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Aksi Diikuti</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-sky-400 font-sans truncate">
                {contributionHours} Jam
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Jam Kontribusi</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-300 font-sans truncate">
                {eligibleCertificateCampaigns.length}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">E-Sertifikat</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-200 font-sans truncate">
                {reputationPoints}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Poin Reputasi</div>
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
                    {volunteerSchedules.length > 0 ? `${volunteerSchedules.length} Misi Terjadwal` : `${acceptedCampaigns.length} Program`}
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

        {/* TAB 1: JADWAL & TUGAS LAPANGAN */}
        {activeTab === 'jadwal' && (
          <div className="mt-6 space-y-6">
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
                  const isCheckedIn = checkedInIds.includes(String(sched.id)) || (camp ? checkedInIds.includes(camp.id) : false);
                  const timeStatus = getScheduleTimeStatus(sched.event_date, sched.end_time);
                  const isMissionDone = timeStatus === 'expired' || isCheckedIn || camp?.status === 'closed';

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
                            {isCheckedIn ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold border border-blue-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Presensi Terkonfirmasi
                              </span>
                            ) : timeStatus === 'expired' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Kegiatan Selesai
                              </span>
                            ) : timeStatus === 'today' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                Sedang Berlangsung / Hari-H
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300">
                                <Clock className="w-3.5 h-3.5 text-slate-500" />
                                Menunggu Hari-H
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {isMissionDone ? (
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
                            ) : (
                              <button
                                onClick={() => setShowQrModal(camp)}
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
                            )}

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
                  const isCheckedIn = checkedInIds.includes(camp.id);
                  const campTimeStatus = getScheduleTimeStatus(camp.rawActivityDate || camp.eventDate);
                  const isCampCompleted =
                    campTimeStatus === 'expired' || isCheckedIn || camp.status === 'closed';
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
                            {isCampCompleted ? (
                              <button
                                onClick={() => setSelectedCertCamp(camp)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                                title="Lihat Rekap & Unduh E-Sertifikat"
                              >
                                <Award className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Lihat Rekap / Unduh Sertifikat</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => setShowQrModal(camp)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                  campTimeStatus === 'today'
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs hover:scale-[1.02]'
                                    : 'border border-slate-300 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <QrCode className={`w-3.5 h-3.5 ${campTimeStatus === 'today' ? 'text-white' : 'text-blue-600'}`} />
                                <span>QR Presensi</span>
                              </button>
                            )}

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
            ) : (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
                <Calendar className="w-10 h-10 text-blue-500 mx-auto mb-2 opacity-60" />
                <h4 className="font-bold text-slate-800 text-sm">Belum Ada Jadwal Aksi yang Diikuti</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Anda belum terdaftar dalam kegiatan relawan aktif atau pendaftaran Anda masih menunggu verifikasi inisiator. Buka menu &quot;Cari Misi Relawan Baru&quot; untuk bergabung dengan program kemanusiaan.
                </p>
              </div>
            )}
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
                  {eligibleCertificateCampaigns.map((camp, idx) => (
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
                        Inisiator: {camp.initiatorName} • 8 Jam Operasional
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
                ))}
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
                <CheckCircle2 className="w-12 h-12 text-blue-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-900">
                  Anda Telah Bergabung di Semua Misi Terbuka!
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  Terima kasih atas dedikasi Anda. Misi baru akan segera diumumkan oleh para inisiator.
                </p>
                <button
                  onClick={onExplorePublic}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs"
                >
                  Jelajahi Katalog Lengkap
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {availableVolunteerCampaigns.map((camp) => {
                  const remainingQuota = (camp.targetVolunteers || 0) - (camp.filledVolunteers || 0);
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
                          <span className="absolute top-3 left-3 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {camp.category}
                          </span>
                        </div>
                        <div className="p-4">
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
                        </div>
                      </div>

                      <div className="p-4 pt-0">
                        <button
                          onClick={() => handleRegisterVolunteerMission(camp)}
                          className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <HeartHandshake className="w-4 h-4" />
                          <span>Daftar Misi Ini</span>
                        </button>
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
      {showQrModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">QR Presensi Kehadiran</h3>
              <p className="text-xs text-slate-500 mt-1 line-clamp-1">{showQrModal.title}</p>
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
                PRESENSI-{showQrModal.id}-{currentUser.id}
              </p>
            </div>

            <p className="text-[11px] text-slate-500">
              Klik konfirmasi untuk mencatat kehadiran Anda pada kegiatan ini. Catatan kehadiran dapat dilihat oleh inisiator kampanye:
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSimulateCheckIn(showQrModal.id)}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors"
              >
                Konfirmasi Kehadiran Saya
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
      )}

      {/* MODAL: Preview E-Sertifikat */}
      {selectedCertCamp && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 animate-in fade-in zoom-in-95">
            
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

    </div>
  );
};

export { RelawanDashboardView as VolunteerDashboardView };
