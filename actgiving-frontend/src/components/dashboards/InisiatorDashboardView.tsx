import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Building2, PlusCircle, Upload, CheckCircle2, DollarSign, Users, 
  FileText, AlertCircle, ArrowLeft, Eye, MessageSquare, ShieldCheck, 
  ExternalLink, TrendingUp, Calendar, MapPin, Search, Check, Sparkles,
  Camera, Trash2, Pencil, Plus, ReceiptText, Lock, Layers, FileCheck2, ZoomIn, ArrowRight, RefreshCw,
  X, XCircle, Clock, UserX, Phone, Mail, BookOpen, QrCode
} from 'lucide-react';
import { Campaign, UserProfile, LpjItem, LpjBudgetItem, DisbursementRecord } from '../../types';
import api, { getAuthToken } from '../../lib/axios';
import { evaluateCampaignLpjStatus, getDonationDeadlineSummary, mapBackendCampaignToFrontend, mapBackendLpjToFrontend, resolveImageUrl } from '../../services/campaignService';
import { formatRupiah } from '../../utils/format';
import { CampaignScheduleModal } from '../CampaignScheduleModal';
import { DisbursementModal } from '../DisbursementModal';
import { ConfirmModal, ConfirmModalVariant } from '../ConfirmModal';

interface InisiatorDashboardViewProps {
  currentUser: UserProfile;
  campaigns: Campaign[];
  onExplorePublic: () => void;
  onOpenCreateCampaign: () => void;
  onEditCampaign?: (campaign: Campaign) => void;
  onDeleteCampaign?: (campaignId: string) => void;
  onAddLpj: (campaignId: string, lpj: LpjItem) => void;
  onUpdateLpj?: (campaignId: string, lpj: LpjItem) => void;
  onDeleteLpj?: (campaignId: string, lpjId: string) => void;
  onOpenLpjModal: (campaign: Campaign) => void;
  activeTab?: 'kampanye' | 'lpj' | 'relawan' | 'panduan';
  onTabChange?: (tab: 'kampanye' | 'lpj' | 'relawan' | 'panduan') => void;
  onPendingVolunteersCountChange?: (count: number) => void;
  onPendingLpjCountChange?: (count: number) => void;
}

const GUIDE_BANNER_STORAGE_KEY = 'actgiving_initiator_guide_dismissed';

export const InisiatorDashboardView: React.FC<InisiatorDashboardViewProps> = ({
  currentUser,
  campaigns,
  onExplorePublic,
  onOpenCreateCampaign,
  onEditCampaign,
  onDeleteCampaign,
  onAddLpj,
  onUpdateLpj,
  onDeleteLpj,
  onOpenLpjModal,
  activeTab: propActiveTab,
  onTabChange,
  onPendingVolunteersCountChange,
  onPendingLpjCountChange
}) => {
  const [internalTab, setInternalTab] = useState<'kampanye' | 'lpj' | 'relawan' | 'panduan'>('kampanye');
  const activeTab = propActiveTab || internalTab;
  const setActiveTab = (tab: 'kampanye' | 'lpj' | 'relawan' | 'panduan') => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('');
  const [lpjTitle, setLpjTitle] = useState('');
  const [lpjAmount, setLpjAmount] = useState('');
  const [lpjDesc, setLpjDesc] = useState('');
  const [fieldLocation, setFieldLocation] = useState('');
  const [beneficiariesCount, setBeneficiariesCount] = useState('');
  const [volunteersInvolved, setVolunteersInvolved] = useState('');
  const [isFinalReport, setIsFinalReport] = useState<boolean>(false);
  const [budgetItems, setBudgetItems] = useState<LpjBudgetItem[]>([
    { name: 'Pengadaan Paket Sembako & Logistik', amount: 3500000 },
    { name: 'Sewa Armada & Distribusi Lapangan', amount: 1500000 }
  ]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemAmount, setNewItemAmount] = useState('');
  // Foto dokumentasi: URL preview dan File asli dari galeri/perangkat pengguna
  const [activityPhotos, setActivityPhotos] = useState<string[]>([]);
  const [activityPhotoFiles, setActivityPhotoFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSubmittingLpj, setIsSubmittingLpj] = useState(false);
  const [editingLpjId, setEditingLpjId] = useState<string | null>(null);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [lpjSubTab, setLpjSubTab] = useState<'upload' | 'history'>('upload');
  const [isLpjFormOpen, setIsLpjFormOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: React.ReactNode;
    confirmText: string;
    variant: ConfirmModalVariant;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState<boolean>(false);
  const [failedImgMap, setFailedImgMap] = useState<Record<string, boolean>>({});
  const [isGuideBannerDismissed, setIsGuideBannerDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUIDE_BANNER_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleDismissGuideBanner = () => {
    setIsGuideBannerDismissed(true);
    try {
      window.localStorage.setItem(GUIDE_BANNER_STORAGE_KEY, '1');
    } catch {
      // Abaikan jika storage diblokir browser
    }
  };

  const handleShowGuideBanner = () => {
    setIsGuideBannerDismissed(false);
    try {
      window.localStorage.removeItem(GUIDE_BANNER_STORAGE_KEY);
    } catch {
      // Abaikan jika storage diblokir browser
    }
  };

  // Calculate total from budget items if amount not manually specified
  const calculatedBudgetTotal = budgetItems.reduce((sum, item) => sum + item.amount, 0);

  const [initiatorCampaigns, setInitiatorCampaigns] = useState<Campaign[]>([]);
  const initiatorCampaignsRef = useRef<Campaign[]>([]);
  initiatorCampaignsRef.current = initiatorCampaigns;
  const [volunteersList, setVolunteersList] = useState<any[]>([]);
  const [isLoadingVolunteers, setIsLoadingVolunteers] = useState<boolean>(false);
  const [selectedVolunteerModal, setSelectedVolunteerModal] = useState<any | null>(null);
  const [updatingVolId, setUpdatingVolId] = useState<number | null>(null);
  const [scheduleModalCampaign, setScheduleModalCampaign] = useState<Campaign | null>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);

  const [disbursementModalCampaign, setDisbursementModalCampaign] = useState<Campaign | null>(null);
  const [isDisbursementModalOpen, setIsDisbursementModalOpen] = useState(false);

  // Kontrol Penutupan & Perpanjangan Tenggat Donasi
  const [closingDonationCampId, setClosingDonationCampId] = useState<string | null>(null);
  const [completingCampId, setCompletingCampId] = useState<string | null>(null);
  const [extendModalCampaign, setExtendModalCampaign] = useState<Campaign | null>(null);
  const [extendNewDeadline, setExtendNewDeadline] = useState<string>('');
  const [extendReason, setExtendReason] = useState<string>('');
  const [extendError, setExtendError] = useState<string | null>(null);
  const [isSubmittingExtend, setIsSubmittingExtend] = useState<boolean>(false);

  const handleCloseDonationEarly = (camp: Campaign) => {
    setConfirmDialog({
      title: 'Tutup Penerimaan Donasi Lebih Awal?',
      description: (
        <span>
          Tutup penerimaan donasi lebih awal untuk kampanye <strong>"{camp.title}"</strong>? Status kampanye tetap berjalan sampai jadwal misi &amp; LPJ selesai, namun tidak ada donasi baru yang dapat masuk.
        </span>
      ),
      confirmText: 'Ya, Tutup Donasi',
      variant: 'warning',
      onConfirm: async () => {
        setClosingDonationCampId(camp.id);
        try {
          const res = await api.post(`/campaigns/${camp.id}/close-donation`);
          showToast(res.data?.message || 'Penerimaan donasi berhasil ditutup lebih awal.');
          setInitiatorCampaigns((prev) =>
            prev.map((c) =>
              c.id === camp.id ? { ...c, isDonationClosed: true, isDonationOpen: false } : c
            )
          );
          fetchInitiatorData();
        } catch (err: any) {
          showToast(err?.response?.data?.message || 'Gagal menutup penerimaan donasi.');
        } finally {
          setClosingDonationCampId(null);
        }
      },
    });
  };

  const handleOpenExtendModal = (camp: Campaign) => {
    const baseDate = camp.donationDeadline
      ? new Date(`${String(camp.donationDeadline).slice(0, 10)}T00:00:00`)
      : new Date();
    const minBase = baseDate.getTime() > Date.now() ? baseDate : new Date();
    minBase.setDate(minBase.getDate() + 7);
    setExtendModalCampaign(camp);
    setExtendNewDeadline(minBase.toISOString().split('T')[0]);
    setExtendReason('');
    setExtendError(null);
  };

  const handleCloseExtendModal = () => {
    setExtendModalCampaign(null);
    setExtendNewDeadline('');
    setExtendReason('');
    setExtendError(null);
  };

  const handleSubmitExtendDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendModalCampaign || isSubmittingExtend) return;
    if (!extendNewDeadline) {
      setExtendError('Pilih tanggal batas akhir donasi baru.');
      return;
    }
    if (extendReason.trim().length < 5) {
      setExtendError('Alasan perpanjangan tenggat minimal 5 karakter.');
      return;
    }

    setExtendError(null);
    setIsSubmittingExtend(true);
    try {
      const res = await api.post(`/campaigns/${extendModalCampaign.id}/extend-deadline`, {
        new_deadline: extendNewDeadline,
        reason: extendReason.trim(),
      });
      showToast(res.data?.message || 'Permintaan perpanjangan tenggat berhasil diproses.');
      handleCloseExtendModal();
      fetchInitiatorData();
    } catch (err: any) {
      const msg =
        err?.response?.data?.errors?.new_deadline?.[0] ||
        err?.response?.data?.errors?.reason?.[0] ||
        err?.response?.data?.message ||
        'Gagal memperpanjang tenggat donasi.';
      setExtendError(msg);
    } finally {
      setIsSubmittingExtend(false);
    }
  };

  const handleMarkCampaignCompleted = (camp: Campaign) => {
    setConfirmDialog({
      title: 'Tandai Kampanye Selesai?',
      description: (
        <span>
          Tandai kampanye <strong>"{camp.title}"</strong> sebagai <strong>Selesai (Completed)</strong>? Pastikan seluruh penyaluran dana, jadwal misi, dan dokumentasi LPJ telah tuntas.
        </span>
      ),
      confirmText: 'Ya, Tandai Selesai',
      variant: 'warning',
      onConfirm: async () => {
        setCompletingCampId(camp.id);
        try {
          const res = await api.post(`/campaigns/${camp.id}/complete`);
          showToast(res.data?.message || 'Kampanye berhasil ditandai selesai.');
          fetchInitiatorData();
        } catch (err: any) {
          showToast(err?.response?.data?.message || 'Kampanye belum memenuhi syarat untuk ditandai selesai.');
        } finally {
          setCompletingCampId(null);
        }
      },
    });
  };

  const handleOpenScheduleModal = (camp: Campaign) => {
    setScheduleModalCampaign(camp);
    setIsScheduleModalOpen(true);
  };

  const handleCloseScheduleModal = () => {
    setIsScheduleModalOpen(false);
    setScheduleModalCampaign(null);
  };

  const handleOpenDisbursementModal = (camp: Campaign) => {
    setDisbursementModalCampaign(camp);
    setIsDisbursementModalOpen(true);
  };

  const handleCloseDisbursementModal = () => {
    setIsDisbursementModalOpen(false);
    setDisbursementModalCampaign(null);
  };

  const handleDisbursementSuccess = (newDisbursement: DisbursementRecord, successMsg: string) => {
    showToast(successMsg || 'Pengajuan pencairan berhasil dicatat dan menunggu persetujuan admin');
    setInitiatorCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === String(newDisbursement.campaign_id)) {
          const existing = c.disbursements || [];
          return {
            ...c,
            disbursements: [newDisbursement, ...existing],
          };
        }
        return c;
      })
    );
    fetchInitiatorData();
  };

  // Fetch volunteer applicants directly from initiator endpoint or per-campaign
  const fetchVolunteersList = useCallback(async () => {
    setIsLoadingVolunteers(true);
    try {
      // 1. Coba ambil langsung dari endpoint dedicated inisiator
      const res = await api.get('/initiator/volunteers').catch(() => null);
      if (res && res.data && Array.isArray(res.data.data)) {
        setVolunteersList(res.data.data);
        return;
      }

      // 2. Fallback: hanya jika request /initiator/volunteers gagal (res === null)
      // Gunakan HANYA kampanye milik inisiator sendiri (initiatorCampaigns), jangan ambil seluruh kampanye publik
      const sourceCampaigns = initiatorCampaignsRef.current.length > 0 ? initiatorCampaignsRef.current : [];
      if (sourceCampaigns.length > 0) {
        const regPromises = sourceCampaigns.map((c: Campaign) =>
          api.get(`/campaigns/${c.id}/registrations`).catch(() => null)
        );
        const regResults = await Promise.all(regPromises);
        const allRegs: any[] = [];
        regResults.forEach((rRes, idx) => {
          if (rRes?.data?.data) {
            const regs = rRes.data.data.registrations || (Array.isArray(rRes.data.data) ? rRes.data.data : []);
            if (Array.isArray(regs)) {
              regs.forEach((r: any) => {
                allRegs.push({
                  ...r,
                  campaignTitle: r.campaignTitle || sourceCampaigns[idx]?.title || 'Kampanye Sosial'
                });
              });
            }
          }
        });
        setVolunteersList(allRegs);
      } else {
        setVolunteersList([]);
      }
    } catch (err) {
      console.warn('Gagal memuat daftar pendaftar relawan:', err);
      setVolunteersList([]);
    } finally {
      setIsLoadingVolunteers(false);
    }
  }, []);

  // Fetch real initiator campaigns from Laravel REST API
  // Fetch real initiator campaigns from Laravel REST API
  const fetchInitiatorData = useCallback(async () => {
    try {
      const response = await api.get('/my-campaigns').catch(() => null);
      const items = response?.data?.data?.data || response?.data?.data || [];
      if (Array.isArray(items)) {
        const mapped = items.map(mapBackendCampaignToFrontend);
        setInitiatorCampaigns(mapped);
      }
    } catch (err) {
      console.warn('Gagal memuat kampanye inisiator dari API:', err);
    }
  }, []);

  useEffect(() => {
    fetchInitiatorData();
    fetchVolunteersList();
  }, [fetchInitiatorData, fetchVolunteersList, campaigns]);

  // Hitung jumlah pendaftar relawan baru berstatus pending secara reaktif & sinkronkan ke parent/Sidebar
  const pendingVolunteersCount = React.useMemo(
    () =>
      volunteersList.filter(
        (v) => !v.status || String(v.status).toLowerCase() === 'pending'
      ).length,
    [volunteersList]
  );

  useEffect(() => {
    onPendingVolunteersCountChange?.(pendingVolunteersCount);
  }, [pendingVolunteersCount, onPendingVolunteersCountChange]);

  // Refetch saat tab relawan dibuka
  useEffect(() => {
    if (activeTab === 'relawan') {
      fetchVolunteersList();
    }
  }, [activeTab, fetchVolunteersList]);

  // Update status seleksi relawan (Accept / Reject / Pending)
  const handleUpdateVolunteerStatus = async (regId: number, newStatus: 'accepted' | 'rejected' | 'pending') => {
    setUpdatingVolId(regId);
    try {
      // Sesi login wajib ada; tidak ada lagi login otomatis dengan password bawaan
      if (!getAuthToken()) {
        showToast('Sesi login berakhir. Silakan masuk kembali dengan akun inisiator Anda.');
        return;
      }

      await api.patch(`/volunteer-registrations/${regId}/status`, { status: newStatus });
      const statusLabel = newStatus === 'accepted' ? 'Diterima (Siap Bertugas)' : newStatus === 'rejected' ? 'Ditolak' : 'Menunggu Seleksi';
      showToast(`Status relawan berhasil diubah menjadi: ${statusLabel}.`);
      setVolunteersList((prev) =>
        prev.map((v) => (v.id === regId ? { ...v, status: newStatus } : v))
      );
      if (selectedVolunteerModal && selectedVolunteerModal.id === regId) {
        setSelectedVolunteerModal((prev: any) => prev ? { ...prev, status: newStatus } : null);
      }
      fetchVolunteersList();
    } catch (err: any) {
      console.error('Gagal memperbarui status relawan:', err);
      showToast(err.response?.data?.message || 'Gagal memperbarui status relawan.');
    } finally {
      setUpdatingVolId(null);
    }
  };

  const currentUserName = currentUser?.name?.toLowerCase() || '';

  // Filter campaigns belonging to this initiator
  // Filter campaigns belonging to this initiator (termasuk yang baru dibuat dari modal)
  const myCampaigns = React.useMemo(() => {
    const managedIds = new Set(currentUser?.managedCampaignIds || []);

    // Hanya kampanye milik pengguna ini (dicocokkan lewat ID pemilik, bukan nama atau status)
    const fromProps = (campaigns || []).filter(
      (c) =>
        Boolean(c) &&
        (managedIds.has(c.id) ||
          (c.user_id != null && String(c.user_id) === String(currentUser?.id)))
    );

    const freshDraftsFromProps = fromProps.filter((c) => c.status === 'draft');
    const combined = [...freshDraftsFromProps, ...initiatorCampaigns, ...fromProps];
    const seen = new Set<string | number>();
    return combined.filter((c) => {
      if (!c || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [initiatorCampaigns, campaigns, currentUser]);

  const totalDanaTerkumpul = myCampaigns.reduce((acc, c) => acc + (c?.collectedFunds || 0), 0);
  const totalTargetDana = myCampaigns.reduce((acc, c) => acc + (c?.targetFunds || 0), 0);
  const totalRelawanTerdaftar = myCampaigns.reduce((acc, c) => acc + (c?.filledVolunteers || 0), 0);
  const totalTargetRelawan = myCampaigns.reduce((acc, c) => acc + (c?.targetVolunteers || 0), 0);
  const totalLpjCount = myCampaigns.reduce((acc, c) => acc + (Array.isArray(c?.lpjReports) ? c.lpjReports.length : 0), 0);

  // Ambil daftar kampanye yang telah disetujui/tayang, plus kampanye dihentikan yang terlanjur memiliki pencairan atau LPJ
  const publishableCampaigns = React.useMemo(
    () =>
      myCampaigns.filter(
        (c) =>
          c.status === 'active' ||
          c.status === 'closed' ||
          c.status === 'completed' ||
          ((c.status === 'suspended' || c.status === 'stopped') &&
            (evaluateCampaignLpjStatus(c).canUpload ||
              (Array.isArray(c.lpjReports) && c.lpjReports.length > 0)))
      ),
    [myCampaigns]
  );

  // Hitung jumlah kampanye yang wajib segera mengunggah LPJ (State 2: Wajib LPJ) & sinkronkan ke Sidebar
  const pendingLpjCount = React.useMemo(
    () => publishableCampaigns.filter((c) => evaluateCampaignLpjStatus(c).state === 'required').length,
    [publishableCampaigns]
  );

  useEffect(() => {
    onPendingLpjCountChange?.(pendingLpjCount);
  }, [pendingLpjCount, onPendingLpjCountChange]);

  // Sinkronkan pilihan kampanye default pada form LPJ agar tidak menunjuk ke kampanye draft
  useEffect(() => {
    if (publishableCampaigns.length === 0) {
      if (selectedCampaignId) setSelectedCampaignId('');
      return;
    }
    const currentValid = publishableCampaigns.find((c) => c.id === selectedCampaignId);
    if (!currentValid) {
      const firstRequired = publishableCampaigns.find(
        (c) => evaluateCampaignLpjStatus(c).state === 'required'
      );
      setSelectedCampaignId((firstRequired || publishableCampaigns[0]).id);
    }
  }, [publishableCampaigns, selectedCampaignId]);

  // Ambil data kampanye yang sedang dipilih pada formulir LPJ
  const targetCampaignForLpj = React.useMemo(() => {
    return (
      publishableCampaigns.find((c) => c.id === selectedCampaignId) ||
      publishableCampaigns[0] ||
      null
    );
  }, [publishableCampaigns, selectedCampaignId]);

  const targetCampaignLpjEval = React.useMemo(
    () => (targetCampaignForLpj ? evaluateCampaignLpjStatus(targetCampaignForLpj) : null),
    [targetCampaignForLpj]
  );

  const isSelectedVolunteerOnly = targetCampaignForLpj?.mode === 'relawan';
  const isSelectedFundOnly = targetCampaignForLpj?.mode === 'dana';
  const isSelectedBoth = !targetCampaignForLpj?.mode || targetCampaignForLpj?.mode === 'keduanya';

  const handleDeleteCampaign = (camp: Campaign) => {
    setConfirmDialog({
      title: 'Hapus Kampanye?',
      description: (
        <span>
          Apakah Anda yakin ingin menghapus kampanye <strong>"{camp.title}"</strong>? Seluruh data yang terkait akan dihapus secara permanen dan tidak dapat dipulihkan.
        </span>
      ),
      confirmText: 'Ya, Hapus Kampanye',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/campaigns/${camp.id}`);
          showToast(`Kampanye "${camp.title}" berhasil dihapus.`);
          setInitiatorCampaigns((prev) => prev.filter((c) => c.id !== camp.id));
          onDeleteCampaign?.(camp.id);
        } catch (err: any) {
          console.error('Delete campaign error:', err);
          showToast(err.response?.data?.message || 'Gagal menghapus kampanye dari backend.');
        }
      },
    });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleAddBudgetItem = () => {
    if (!newItemName.trim() || !newItemAmount || parseInt(newItemAmount) <= 0) {
      showToast('Masukkan nama pos belanja dan nominal yang valid.');
      return;
    }
    setBudgetItems(prev => [...prev, { name: newItemName.trim(), amount: parseInt(newItemAmount) }]);
    setNewItemName('');
    setNewItemAmount('');
  };

  const handleRemoveBudgetItem = (indexToRemove: number) => {
    setBudgetItems(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) {
      if (e.target) e.target.value = '';
      return;
    }

    const incomingFiles = Array.from(selectedFiles);

    // 1. Filter internal di dalam incomingFiles agar tidak ada file ganda dalam 1 seleksi
    const uniqueIncomingMap = new Map<string, File>();
    incomingFiles.forEach((file) => {
      const key = `${file.name}_${file.size}_${file.lastModified}`;
      if (!uniqueIncomingMap.has(key)) {
        uniqueIncomingMap.set(key, file);
      }
    });
    const uniqueIncoming = Array.from(uniqueIncomingMap.values());

    // 2. Filter terhadap file yang sudah ada di activityPhotoFiles
    const existingKeys = new Set(activityPhotoFiles.map((f) => `${f.name}_${f.size}_${f.lastModified}`));
    const nonDuplicateFiles = uniqueIncoming.filter((f) => !existingKeys.has(`${f.name}_${f.size}_${f.lastModified}`));

    if (nonDuplicateFiles.length === 0) {
      showToast('Foto ini sudah ada dalam daftar pratinjau.');
      if (e.target) e.target.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // 3. Buat Object URL preview hanya untuk file baru
    const newPreviews = nonDuplicateFiles.map((file) => URL.createObjectURL(file));

    // 4. Update kedua state secara terpisah dan murni (pure) tanpa memanggil setState di dalam updater lain
    setActivityPhotoFiles((prevFiles) => {
      const prevKeys = new Set(prevFiles.map((f) => `${f.name}_${f.size}_${f.lastModified}`));
      const trulyNew = nonDuplicateFiles.filter((f) => !prevKeys.has(`${f.name}_${f.size}_${f.lastModified}`));
      return [...prevFiles, ...trulyNew];
    });

    setActivityPhotos((prevPhotos) => {
      const existingUrls = new Set(prevPhotos);
      const trulyNewUrls = newPreviews.filter((url) => !existingUrls.has(url));
      return [...prevPhotos, ...trulyNewUrls];
    });

    showToast(`${nonDuplicateFiles.length} foto kegiatan berhasil ditambahkan.`);

    // 5. Reset input file
    e.target.value = '';
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };
  const handleRemoveActivityPhoto = (indexToRemove: number) => {
    const previewUrl = activityPhotos[indexToRemove];
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setActivityPhotos(prev => prev.filter((_, idx) => idx !== indexToRemove));
    setActivityPhotoFiles(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Bersihkan Object URLs saat unmount
  useEffect(() => {
    return () => {
      activityPhotos.forEach((url) => {
        if (url && url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
    };
  }, []);

  const handleStartEditLpj = (campaignId: string, lpj: LpjItem) => {
    if (lpj.status === 'verified' || lpj.status === 'sah') {
      showToast('LPJ sudah berstatus Sah oleh Admin dan terkunci dari perubahan.');
      return;
    }
    const existingPhotoUrls = Array.from(
      new Set(
        [lpj.photoUrl, ...(Array.isArray(lpj.activityPhotos) ? lpj.activityPhotos : [])]
          .map((p) => resolveImageUrl(p) || (typeof p === 'string' ? p.trim() : ''))
          .filter((p): p is string => Boolean(p))
      )
    );
    setEditingLpjId(String(lpj.id));
    setEditingCampaignId(String(campaignId));
    setSelectedCampaignId(String(campaignId));
    setLpjTitle(lpj.title || '');
    setLpjAmount(String(lpj.realizedAmount ?? 0));
    setLpjDesc(lpj.description || '');
    setFieldLocation(lpj.fieldLocation || '');
    setBeneficiariesCount(lpj.beneficiariesCount != null ? String(lpj.beneficiariesCount) : '');
    setVolunteersInvolved(lpj.volunteersInvolved != null ? String(lpj.volunteersInvolved) : '');
    setIsFinalReport(Boolean(lpj.isFinal || lpj.reportType === 'final'));
    setBudgetItems(Array.isArray(lpj.budgetItems) ? lpj.budgetItems : []);
    setActivityPhotos(existingPhotoUrls);
    setActivityPhotoFiles([]);
    setLpjSubTab('upload');
    setIsLpjFormOpen(true);
    setActiveTab('lpj');
    showToast(`Mode edit aktif: "${lpj.title}". Silakan sesuaikan data lalu klik Simpan Perubahan LPJ.`);

    setTimeout(() => {
      const formEl = document.getElementById('lpj-form-container');
      if (formEl) {
        formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);
  };

  const handleStartNewLpjForCampaign = (campId: string) => {
    setEditingLpjId(null);
    setEditingCampaignId(null);
    setSelectedCampaignId(campId);
    setLpjTitle('');
    setLpjAmount('');
    setLpjDesc('');
    setFieldLocation('');
    setBeneficiariesCount('');
    setVolunteersInvolved('');
    setIsFinalReport(false);
    setActivityPhotos([]);
    setActivityPhotoFiles([]);
    setLpjSubTab('upload');
    setIsLpjFormOpen(true);
    setActiveTab('lpj');
  };

  const handleCancelEditLpj = () => {
    setEditingLpjId(null);
    setEditingCampaignId(null);
    setIsLpjFormOpen(false);
    setLpjTitle('');
    setLpjAmount('');
    setLpjDesc('');
    setFieldLocation('');
    setBeneficiariesCount('');
    setVolunteersInvolved('');
    setIsFinalReport(false);
    setActivityPhotos([]);
    setActivityPhotoFiles([]);
  };

  const handleDeleteLpjReport = (campaignId: string, lpjId: string, status?: string) => {
    if (status === 'verified' || status === 'sah') {
      showToast('LPJ sudah diverifikasi Sah oleh Admin dan terkunci dari penghapusan.');
      return;
    }

    setConfirmDialog({
      title: 'Hapus Laporan LPJ?',
      description: 'Apakah Anda yakin ingin menghapus Laporan Pertanggungjawaban (LPJ) ini? Data yang dihapus tidak dapat dipulihkan.',
      confirmText: 'Ya, Hapus LPJ',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.delete(`/campaigns/${campaignId}/lpj/${lpjId}`);
          showToast('Laporan Pertanggungjawaban (LPJ) berhasil dihapus.');
        } catch (err: any) {
          console.warn('Delete LPJ error:', err);
          showToast(err.response?.data?.message || 'Gagal menghapus LPJ dari backend.');
          if (err.response?.status === 403) return;
        }

        setInitiatorCampaigns((prev) =>
          prev.map((c) => {
            if (c.id === campaignId) {
              return {
                ...c,
                lpjReports: (c.lpjReports || []).filter((r) => r.id !== lpjId),
              };
            }
            return c;
          })
        );

        onDeleteLpj?.(campaignId, lpjId);
      },
    });
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCampId = selectedCampaignId || (publishableCampaigns.length > 0 ? publishableCampaigns[0].id : '');
    if (!targetCampId) {
      showToast('Pilih kampanye aktif terlebih dahulu sebelum mengunggah LPJ.');
      return;
    }

    const currentCampaign = publishableCampaigns.find((c) => c.id === targetCampId);
    if (!currentCampaign) {
      showToast('Kampanye draft tidak dapat mengunggah LPJ. Terbitkan kampanye terlebih dahulu.');
      return;
    }

    const lpjEval = evaluateCampaignLpjStatus(currentCampaign);
    if (!lpjEval.canUpload) {
      showToast(lpjEval.lockReason || 'Kampanye belum memenuhi syarat untuk mengunggah LPJ.');
      return;
    }

    const isVolOnly = currentCampaign?.mode === 'relawan';

    // Prioritaskan total kalkulasi dari Rincian Pos Belanja, fallback ke manual lpjAmount jika ada (hanya jika butuh dana)
    let finalAmount = 0;
    let finalBudgetItems: LpjBudgetItem[] = [];

    if (!isVolOnly) {
      const totalRealisasi = calculatedBudgetTotal > 0 
        ? calculatedBudgetTotal 
        : (lpjAmount ? parseInt(lpjAmount, 10) : 0);
      finalAmount = totalRealisasi > 0 ? totalRealisasi : (lpjAmount ? parseInt(lpjAmount, 10) : 5000000);
      finalBudgetItems = budgetItems.length > 0 ? budgetItems : [{ name: 'Distribusi Logistik Lapangan', amount: finalAmount }];
    }

    const defaultTitle = isVolOnly ? 'Laporan Kegiatan Relawan Lapangan' : 'Penyaluran Bantuan Lapangan';
    const descriptionText = lpjDesc.trim() || (isVolOnly ? 'Laporan dokumentasi dan aksi kegiatan relawan di lapangan.' : 'Laporan pertanggungjawaban kegiatan penyaluran dan aksi lapangan.');

    setIsSubmittingLpj(true);

    // Siapkan FormData untuk mengirim file asli ke backend Laravel
    const formData = new FormData();
    formData.append('description', descriptionText);
    formData.append('title', lpjTitle || defaultTitle);
    formData.append('total_realisasi', finalAmount.toString());
    formData.append('amount_spent', finalAmount.toString());
    formData.append('realized_amount', finalAmount.toString());
    formData.append('field_location', fieldLocation.trim() || currentCampaign?.locationCity || 'Posko Aksi Lapangan');
    formData.append('beneficiaries_count', (parseInt(beneficiariesCount) || 0).toString());
    formData.append('volunteers_involved', (parseInt(volunteersInvolved) || 0).toString());
    if (!isVolOnly) {
      formData.append('budget_items', JSON.stringify(finalBudgetItems));
    }
    formData.append('is_final', isFinalReport ? '1' : '0');
    formData.append('report_type', isFinalReport ? 'final' : 'progress');

    // Masukkan berkas gambar asli ke dalam FormData
    if (activityPhotoFiles.length > 0) {
      // Masukkan seluruh file ke activity_photos[]
      activityPhotoFiles.forEach((file) => {
        formData.append('activity_photos[]', file);
      });
      // proof_image untuk endpoint standar Laravel (file utama)
      formData.append('proof_image', activityPhotoFiles[0]);
    }

    let serverProofUrl = '';
    let serverActivityUrls: string[] = [];
    let backendUpdatedLpjRaw: any = null;
    const isEditingMode = Boolean(editingLpjId && editingCampaignId);

    if (isEditingMode) {
      const retainedOldUrls = activityPhotos.filter((u) => u && !u.startsWith('blob:'));
      formData.append('retained_photos', JSON.stringify(retainedOldUrls));
      formData.append('_method', 'PUT');
    }

    try {
      const res = isEditingMode
        ? await api.post(`/lpjs/${editingLpjId}`, formData, {
            headers: {
              'Content-Type': undefined as any,
            },
          })
        : await api.post(`/campaigns/${targetCampId}/lpj`, formData, {
            headers: {
              'Content-Type': undefined as any,
            },
          });

      if (res.data?.data) {
        backendUpdatedLpjRaw = res.data.data.lpj_report || res.data.data;
        serverProofUrl =
          res.data.data.public_url ||
          backendUpdatedLpjRaw?.proof_image_url ||
          '';
        if (Array.isArray(res.data.data.activity_photo_urls)) {
          serverActivityUrls = res.data.data.activity_photo_urls;
        } else if (Array.isArray(backendUpdatedLpjRaw?.activity_photos)) {
          serverActivityUrls = backendUpdatedLpjRaw.activity_photos;
        }
      }
      fetchInitiatorData();
    } catch (err: any) {
      console.warn('Backend API LPJ upload notice:', err);
      const errMsg = err?.response?.data?.message;
      if (err?.response?.status === 422 || err?.response?.status === 403 || errMsg) {
        showToast(errMsg || (isEditingMode ? 'Gagal memperbarui LPJ di server.' : 'Gagal mengunggah LPJ ke server.'));
        return;
      }
    } finally {
      setIsSubmittingLpj(false);
    }

    const primaryPhoto = serverProofUrl || activityPhotos[0] || '';
    const finalPhotos = serverActivityUrls.length > 0 ? serverActivityUrls : activityPhotos;

    if (isEditingMode && editingLpjId) {
      const mappedBackend = backendUpdatedLpjRaw?.id
        ? mapBackendLpjToFrontend(backendUpdatedLpjRaw)
        : null;
      const updatedLpj: LpjItem = mappedBackend
        ? mappedBackend
        : {
            id: editingLpjId,
            digitalRegNumber: `LPJ-${new Date().getFullYear()}-${String(editingLpjId).slice(-3)}`,
            title: lpjTitle || defaultTitle,
            date: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
            realizedAmount: finalAmount,
            description: descriptionText,
            budgetItems: isVolOnly ? [] : finalBudgetItems,
            activityPhotos: finalPhotos.length > 0 ? finalPhotos : (primaryPhoto ? [primaryPhoto] : []),
            photoUrl: primaryPhoto,
            beneficiariesCount: parseInt(beneficiariesCount) || 0,
            volunteersInvolved: parseInt(volunteersInvolved) || 0,
            fieldLocation: fieldLocation.trim() || currentCampaign?.locationCity || 'Posko Aksi Lapangan',
            status: 'pending',
            isFinal: isFinalReport,
            reportType: isFinalReport ? 'final' : 'progress',
          };

      setInitiatorCampaigns((prev) =>
        prev.map((c) => {
          if (String(c.id) === String(targetCampId)) {
            return {
              ...c,
              lpjReports: (c.lpjReports || []).map((r) =>
                String(r.id) === String(editingLpjId) ? updatedLpj : r
              ),
            };
          }
          return c;
        })
      );

      onUpdateLpj?.(targetCampId, updatedLpj);
      showToast(`Laporan LPJ "${updatedLpj.title}" berhasil diperbarui!`);
      handleCancelEditLpj();
      setLpjSubTab('history');
      return;
    }

    const newLpj: LpjItem = backendUpdatedLpjRaw?.id
      ? mapBackendLpjToFrontend(backendUpdatedLpjRaw)
      : {
          id: `lpj-custom-${Date.now()}`,
          digitalRegNumber: `LPJ-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
          title: lpjTitle || defaultTitle,
          date: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
          realizedAmount: finalAmount,
          description: descriptionText,
          budgetItems: isVolOnly ? [] : finalBudgetItems,
          activityPhotos: finalPhotos.length > 0 ? finalPhotos : (primaryPhoto ? [primaryPhoto] : []),
          photoUrl: primaryPhoto,
          beneficiariesCount: parseInt(beneficiariesCount) || 0,
          volunteersInvolved: parseInt(volunteersInvolved) || 0,
          fieldLocation: fieldLocation.trim() || currentCampaign?.locationCity || 'Posko Aksi Lapangan',
          status: 'pending',
          isFinal: isFinalReport,
          reportType: isFinalReport ? 'final' : 'progress',
        };

    setInitiatorCampaigns((prev) =>
      prev.map((c) => {
        if (c.id === targetCampId) {
          return {
            ...c,
            lpjReports: [newLpj, ...(c.lpjReports || [])],
          };
        }
        return c;
      })
    );

    onAddLpj(targetCampId, newLpj);
    showToast(`Formulir LPJ "${newLpj.title}" berhasil diunggah dan masuk antrean audit Admin!`);
    setLpjTitle('');
    setLpjAmount('');
    setLpjDesc('');
    setFieldLocation('');
    setBeneficiariesCount('');
    setVolunteersInvolved('');
    setIsFinalReport(false);
    setActivityPhotos([]);
    setActivityPhotoFiles([]);
    setIsLpjFormOpen(false);
    setLpjSubTab('history');
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-blue-600 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Breadcrumb & Return to Public Portal */}
      <div className="bg-blue-950 text-blue-200 border-b border-blue-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping"></span>
            <span className="font-semibold text-white">Portal Khusus Inisiator Kampanye</span>
            <span className="text-blue-400">|</span>
            <span>Manajemen Galang Aksi & Akuntabilitas LPJ</span>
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

      {/* Hero Inisiator Profile Banner */}
      <div className="bg-gradient-to-b from-blue-900 via-blue-950 to-slate-900 text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-600 border-2 border-blue-400 flex items-center justify-center text-white shadow-lg shrink-0">
              <Building2 className="w-9 h-9" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl sm:text-2xl font-bold font-sans text-white">
                  {currentUser.name}
                </h1>
                <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Inisiator Kampanye
                </span>
              </div>
              <p className="text-blue-200 text-xs sm:text-sm mb-2">
                Domisili: <span className="text-white font-medium">{currentUser.city || 'Bandung'}</span> • Kontak Email: <span className="text-white font-medium">{currentUser.email}</span>
              </p>
              <div className="flex items-center gap-4 text-xs text-blue-300">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  Akun inisiator aktif
                </span>
                <span className="flex items-center gap-1">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  Kampanye dikelola: <strong className="text-white">{myCampaigns.length} program</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics (Format Persis dengan Halaman Relawan) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full xl:w-auto">
            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-white font-sans truncate" title={formatRupiah(totalDanaTerkumpul)}>
                {formatRupiah(totalDanaTerkumpul)}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Total Donasi</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-sky-400 font-sans truncate">
                {totalRelawanTerdaftar} Orang
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Relawan Terhimpun</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-300 font-sans truncate">
                {myCampaigns.length}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Kampanye Dikelola</div>
            </div>

            <div className="flex-1 min-w-[160px] w-auto bg-blue-900/60 backdrop-blur-xs border border-blue-700/50 p-3.5 rounded-2xl text-center shadow-xs">
              <div className="text-xl lg:text-2xl font-bold text-blue-200 font-sans truncate">
                {totalLpjCount}
              </div>
              <div className="text-[11px] text-blue-200 mt-0.5 truncate">Akuntabilitas LPJ</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        
        {/* Active Section Header Bar (Controlled via Sidebar) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              {activeTab === 'kampanye' && (
                <>
                  <Building2 className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Kampanye Kelolaan Saya</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {myCampaigns.length} Program
                  </span>
                </>
              )}
              {activeTab === 'lpj' && (
                <>
                  <Upload className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Unggah & Kelola LPJ Transparansi</span>
                </>
              )}
              {activeTab === 'relawan' && (
                <>
                  <Users className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Pendaftar Relawan Lapangan</span>
                  {pendingVolunteersCount > 0 && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-bold">
                      {pendingVolunteersCount} Menunggu Persetujuan
                    </span>
                  )}
                </>
              )}
              {activeTab === 'panduan' && (
                <>
                  <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Standar Akuntabilitas & Verifikasi LPJ</span>
                </>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menu navigasi inisiator kini dikelola langsung dan responsif melalui <strong>Sidebar Inisiator</strong> di sebelah kiri.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 bg-blue-50 text-blue-800 rounded-lg border border-blue-200 capitalize">
              Mode Inisiator
            </span>
          </div>
        </div>

        {/* TAB 1: KAMPANYE KELOLAAN SAYA */}
        {activeTab === 'kampanye' && (
          <div className="mt-6 space-y-6">
            {/* Banner Ringkas Alur Kerja Inisiator (4 Langkah) */}
            {!isGuideBannerDismissed ? (
              <div className="bg-gradient-to-br from-blue-50 via-white to-sky-50 border border-blue-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                        Alur Kerja Inisiator (4 Langkah)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Ikuti urutan pengelolaan kampanye, relawan, pencairan dana, hingga publikasi LPJ.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('panduan')}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span>Lihat Panduan Lengkap</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDismissGuideBanner}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                      title="Sembunyikan ringkasan panduan"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tutup</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-3 space-y-1">
                    <div className="font-bold text-blue-700 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 inline-flex items-center justify-center text-[10px] font-extrabold">1</span>
                      <span>Buat Kampanye & Misi</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Pilih 3 mode, simpan sebagai Draft jika perlu, dan isi Misi Pertama untuk mode relawan.
                    </p>
                  </div>
                  <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-3 space-y-1">
                    <div className="font-bold text-sky-700 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-sky-100 text-sky-700 inline-flex items-center justify-center text-[10px] font-extrabold">2</span>
                      <span>Seleksi & Presensi QR</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Setujui pendaftar relawan; presensi QR Hari-H mencatat jam kontribusi & syarat E-Sertifikat.
                    </p>
                  </div>
                  <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-3 space-y-1">
                    <div className="font-bold text-emerald-700 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 inline-flex items-center justify-center text-[10px] font-extrabold">3</span>
                      <span>Ajukan Pencairan Dana</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Isi rekening & tujuan pencairan. Pencairan lanjutan wajib disertai LPJ pencairan sebelumnya.
                    </p>
                  </div>
                  <div className="bg-white/90 border border-slate-200/80 rounded-2xl p-3 space-y-1">
                    <div className="font-bold text-amber-700 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 inline-flex items-center justify-center text-[10px] font-extrabold">4</span>
                      <span>Wajib Unggah LPJ</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Terbuka otomatis setelah pencairan dana disetujui atau jadwal misi selesai dilaksanakan.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 text-xs">
                <span className="text-slate-600 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Butuh penyegaran alur kerja penggalangan hingga LPJ?</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleShowGuideBanner}
                    className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl border border-blue-200 transition-colors cursor-pointer"
                  >
                    Tampilkan Panduan
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('panduan')}
                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Standar Akuntabilitas
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Daftar Inisiatif Sosial Aktif</h2>
                <p className="text-xs text-slate-500">
                  Pantau perolehan donasi publik, kuota relawan lapangan, dan publikasi LPJ secara berkala.
                </p>
              </div>
              <button
                onClick={onOpenCreateCampaign}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Buat Kampanye</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {myCampaigns.map((camp) => {
                const isDraft = camp.status === 'draft';
                const isPendingApproval = camp.status === 'pending' || camp.status === 'pending_approval';
                const isRejected = camp.status === 'rejected';
                const isStopped = camp.status === 'suspended' || camp.status === 'stopped';
                const isActive = camp.status === 'active';
                const canRequestDisbursement =
                  camp.user_id != null &&
                  String(camp.user_id) === String(currentUser.id) &&
                  isActive;
                const lpjEval = evaluateCampaignLpjStatus(camp);
                const donationSummary = getDonationDeadlineSummary(camp);
                const hasApprovedDisbursement =
                  Array.isArray(camp.disbursements) &&
                  camp.disbursements.some((d) =>
                    ['approved', 'disbursed'].includes(String(d?.status || '').toLowerCase())
                  );
                const canShowStoppedLpj =
                  isStopped &&
                  (hasApprovedDisbursement ||
                    (donationSummary.disbursedAmount || 0) > 0 ||
                    lpjEval.canUpload ||
                    (Array.isArray(camp.lpjReports) && camp.lpjReports.length > 0));
                const percentDana = camp.targetFunds
                  ? Math.min(100, Math.round(((camp.collectedFunds || 0) / camp.targetFunds) * 100))
                  : 0;
                const percentRelawan = camp.targetVolunteers
                  ? Math.min(100, Math.round(((camp.filledVolunteers || 0) / camp.targetVolunteers) * 100))
                  : 0;

                return (
                  <div
                    key={camp.id}
                    className={`rounded-3xl border shadow-xs overflow-hidden transition-all flex flex-col ${
                      isStopped
                        ? 'bg-red-50/40 border-red-300 border-t-4 border-t-red-600 hover:border-red-400'
                        : isPendingApproval
                        ? 'bg-white border-amber-300/90 hover:border-amber-400'
                        : isRejected
                        ? 'bg-white border-rose-300 hover:border-rose-400'
                        : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    {/* Banner Status Verifikasi / Penghentian di Bagian Atas Kartu */}
                    {isStopped && (
                      <div className="bg-red-100/90 border-b border-red-200 px-4 py-3 text-xs text-red-950 space-y-1">
                        <div className="font-bold flex items-start gap-2 text-red-900">
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <span>
                            Kampanye Dihentikan oleh Admin — Alasan:{' '}
                            <span className="underline decoration-red-400/70">
                              {camp.stopReason || camp.adminNote || 'Pelanggaran ketentuan & kebijakan platform.'}
                            </span>
                          </span>
                        </div>
                        <p className="text-[11px] text-red-800 pl-6">
                          Galang dana dan rekrutmen relawan publik telah dihentikan.
                          {canShowStoppedLpj
                            ? ' Dana yang terlanjur dicairkan tetap wajib dilaporkan melalui LPJ.'
                            : ''}
                        </p>
                      </div>
                    )}

                    {isPendingApproval && (
                      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="leading-relaxed">
                          <span className="font-bold">Menunggu Persetujuan Admin:</span>{' '}
                          Kampanye ini sedang ditinjau oleh Admin dan <strong>belum tayang di halaman publik</strong>. Kontrol donasi &amp; pencairan dana aktif setelah disetujui.
                        </div>
                      </div>
                    )}

                    {isRejected && (
                      <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
                        <div className="flex items-start gap-2 flex-1 min-w-[200px]">
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div className="leading-relaxed">
                            <span className="font-bold">Pengajuan Ditolak Admin:</span>{' '}
                            {camp.rejectionReason
                              ? camp.rejectionReason
                              : 'Silakan perbaiki detail kampanye Anda lalu ajukan ulang verifikasi Admin.'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditCampaign?.(camp)}
                          className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-[11px] transition-colors cursor-pointer shrink-0"
                        >
                          Edit &amp; Ajukan Ulang
                        </button>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row">
                      <div className="sm:w-48 h-40 sm:h-auto relative shrink-0 bg-slate-100 border-b sm:border-b-0 sm:border-r border-slate-200/70">
                        {resolveImageUrl(camp.imageUrl) && !failedImgMap[`camp-${camp.id}`] && (
                          <img
                            src={resolveImageUrl(camp.imageUrl)}
                            alt={camp.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImgMap((prev) => ({ ...prev, [`camp-${camp.id}`]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute top-2 left-2 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {camp.category}
                        </span>
                      </div>

                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              Mode: {camp.mode.toUpperCase()}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              {isActive && lpjEval.state === 'required' && (
                                <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300 flex items-center gap-1 shadow-2xs">
                                  <AlertCircle className="w-3 h-3 text-amber-600" />
                                  <span>Wajib LPJ</span>
                                </span>
                              )}
                              {isDraft ? (
                                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-300 flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-slate-500" />
                                  Draft
                                </span>
                              ) : camp.status === 'closed' || camp.status === 'completed' ? (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  Selesai (Ditutup)
                                </span>
                              ) : isStopped ? (
                                <span className="text-[10px] font-bold text-white bg-red-600 px-2.5 py-0.5 rounded-full border border-red-700 flex items-center gap-1 shadow-2xs">
                                  <span>⛔ Dihentikan oleh Admin</span>
                                </span>
                              ) : isRejected ? (
                                <span className="text-[10px] font-bold text-rose-800 bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-300">
                                  ✕ Ditolak Admin
                                </span>
                              ) : isPendingApproval ? (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">
                                  ⏳ Menunggu Persetujuan Admin
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                                  ✓ Aktif • Disetujui Admin
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 line-clamp-1 mb-1">
                            {camp.title}
                          </h3>
                          <p className="text-xs text-slate-500 line-clamp-2 mb-3">
                            {camp.description}
                          </p>
                        </div>

                        {/* Progress bars */}
                        <div className="space-y-2 pt-2 border-t border-slate-100">
                          {(camp.mode === 'dana' || camp.mode === 'keduanya') && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <span>Donasi:</span>
                                  {donationSummary.isTargetExceeded && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                      Target Terlampaui
                                    </span>
                                  )}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {formatRupiah(camp.collectedFunds || 0)} ({percentDana}%)
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    donationSummary.isTargetExceeded ? 'bg-amber-500' : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${percentDana}%` }}
                                ></div>
                              </div>
                              {!isDraft && !isPendingApproval && !isRejected && (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-0.5">
                                  <span className={`font-bold px-2 py-0.5 rounded border ${
                                    donationSummary.isClosedManually
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : donationSummary.isExpired
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}>
                                    {donationSummary.statusLabel}
                                    {donationSummary.formattedDate && donationSummary.isOpen
                                      ? ` (${donationSummary.formattedDate})`
                                      : ''}
                                  </span>
                                  {(donationSummary.disbursedAmount > 0 || (camp.collectedFunds || 0) > 0) && (
                                    <span className="text-slate-600">
                                      Dicairkan: <strong className="text-emerald-700">{formatRupiah(donationSummary.disbursedAmount)}</strong>
                                      {' • '}
                                      Sisa: <strong className="text-blue-700">{formatRupiah(donationSummary.remainingDisbursableAmount)}</strong>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {(camp.mode === 'relawan' || camp.mode === 'keduanya') && (
                            <div>
                              <div className="flex items-center justify-between text-[11px] mb-1">
                                <span className="text-slate-500">Relawan:</span>
                                <span className="font-bold text-slate-900">
                                  {camp.filledVolunteers || 0} / {camp.targetVolunteers || 0} ({percentRelawan}%)
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className="bg-sky-600 h-full rounded-full transition-all"
                                  style={{ width: `${percentRelawan}%` }}
                                ></div>
                              </div>
                            </div>
                          )}

                          {/* Status Pengajuan Pencairan Dana (DIS-01) */}
                          {camp.disbursements?.some(d => d.status === 'pending') && (
                            <div className="mt-2 text-[10px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200 flex items-center justify-between">
                              <span className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Pencairan Dana Sedang Diproses Admin</span>
                              </span>
                              <span className="font-mono text-amber-900 font-bold">
                                {formatRupiah(camp.disbursements.find(d => d.status === 'pending')?.amount || 0)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bottom action buttons */}
                    <div className={`p-3 border-t flex flex-col gap-2 text-xs ${isStopped ? 'bg-red-50/70 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`text-[11px] font-medium ${isStopped ? 'text-red-800' : 'text-slate-500'}`}>
                          {isDraft
                            ? 'Draft (Belum Diajukan)'
                            : isPendingApproval
                            ? 'Menunggu Persetujuan Admin (Belum Tayang)'
                            : isRejected
                            ? 'Ditolak Admin — Perlu Revisi & Pengajuan Ulang'
                            : isStopped
                            ? 'Dihentikan Admin — Kontrol Operasional Dikunci'
                            : `${camp.lpjReports?.length || 0} Bukti LPJ Terbit`}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Tombol Ajukan Pencairan Dana (DIS-01) — hanya aktif jika kampanye sudah disetujui Admin */}
                          {(camp.mode === 'dana' || camp.mode === 'keduanya') && canRequestDisbursement && (
                            <button
                              type="button"
                              disabled={lpjEval.disbursementLockedByLpj}
                              onClick={() => handleOpenDisbursementModal(camp)}
                              className={`px-2.5 py-1.5 border font-bold rounded-xl transition-colors flex items-center gap-1 shadow-2xs ${
                                lpjEval.disbursementLockedByLpj
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 cursor-pointer'
                              }`}
                              title={
                                lpjEval.disbursementLockedByLpj
                                  ? 'Unggah LPJ pencairan sebelumnya terlebih dahulu'
                                  : 'Ajukan Pencairan Dana (DIS-01)'
                              }
                            >
                              {lpjEval.disbursementLockedByLpj ? (
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>Ajukan Pencairan</span>
                            </button>
                          )}

                          {/* Tombol Kelola Jadwal/Misi (dinonaktifkan jika dihentikan Admin) */}
                          {!isStopped && (
                            <button
                              type="button"
                              onClick={() => handleOpenScheduleModal(camp)}
                              className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                              title="Kelola Jadwal & Misi Harian Relawan"
                            >
                              <Calendar className="w-3.5 h-3.5 text-blue-600" />
                              <span>Kelola Jadwal/Misi</span>
                            </button>
                          )}

                          {/* Tombol Edit / Ajukan Verifikasi Kampanye (disembunyikan saat dihentikan Admin) */}
                          {!isStopped && (
                            <button
                              type="button"
                              onClick={() => onEditCampaign?.(camp)}
                              className={`px-2.5 py-1.5 border font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs ${
                                isDraft || isRejected
                                  ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                              title={
                                isDraft
                                  ? 'Edit atau Ajukan Verifikasi Draft Kampanye'
                                  : isRejected
                                  ? 'Edit dan Ajukan Ulang Verifikasi Admin'
                                  : 'Edit Data Kampanye'
                              }
                            >
                              <Pencil className={`w-3.5 h-3.5 ${isDraft || isRejected ? 'text-white' : 'text-amber-600'}`} />
                              <span>
                                {isDraft
                                  ? 'Edit / Ajukan'
                                  : isRejected
                                  ? 'Edit & Ajukan Ulang'
                                  : 'Edit'}
                              </span>
                            </button>
                          )}

                          {/* Tombol Hapus Kampanye */}
                          {!isStopped && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCampaign(camp)}
                              className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                              title="Hapus Kampanye"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              <span>Hapus</span>
                            </button>
                          )}

                          {/* Tombol Tutup Donasi Lebih Awal & Perpanjang Tenggat (hanya saat status === 'active') */}
                          {isActive && (camp.mode === 'dana' || camp.mode === 'keduanya') && (
                            <>
                              {donationSummary.isOpen && (
                                <button
                                  type="button"
                                  disabled={closingDonationCampId === camp.id}
                                  onClick={() => handleCloseDonationEarly(camp)}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs disabled:opacity-50"
                                  title="Tutup penerimaan donasi lebih awal tanpa mengubah kampanye menjadi selesai"
                                >
                                  <Lock className="w-3.5 h-3.5 text-rose-600" />
                                  <span>{closingDonationCampId === camp.id ? 'Menutup...' : 'Tutup Donasi Lebih Awal'}</span>
                                </button>
                              )}
                              {!camp.isDonationClosed && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenExtendModal(camp)}
                                  className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                                  title="Perpanjang batas akhir donasi"
                                >
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Perpanjang Tenggat</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* Tombol Tandai Kampanye Selesai (Completed) — hanya saat status === 'active' */}
                          {isActive && camp.canMarkCompleted && (
                            <button
                              type="button"
                              disabled={completingCampId === camp.id}
                              onClick={() => handleMarkCampaignCompleted(camp)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer shadow-2xs disabled:opacity-50"
                              title="Tandai kampanye selesai karena seluruh syarat telah terpenuhi"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{completingCampId === camp.id ? 'Menyimpan...' : 'Tandai Selesai'}</span>
                            </button>
                          )}

                          {/* Kontrol LPJ (tampil setelah kampanye disetujui Admin, ATAU jika dihentikan namun sudah ada dana yang terlanjur dicairkan) */}
                          {((!isDraft && !isPendingApproval && !isRejected && !isStopped) || canShowStoppedLpj) && (
                            <>
                              {lpjEval.state === 'done' && (
                                <button
                                  type="button"
                                  onClick={() => onOpenLpjModal(camp)}
                                  className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Pratinjau Publik</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={!lpjEval.canUpload && lpjEval.state !== 'done'}
                                onClick={() => {
                                  if (!lpjEval.canUpload && lpjEval.state !== 'done') return;
                                  if (lpjEval.state === 'done') {
                                    setSelectedCampaignId(camp.id);
                                    setIsLpjFormOpen(false);
                                    setLpjSubTab('history');
                                    setActiveTab('lpj');
                                  } else {
                                    handleStartNewLpjForCampaign(camp.id);
                                  }
                                }}
                                title={
                                  lpjEval.state === 'locked'
                                    ? lpjEval.lockReason
                                    : lpjEval.state === 'done'
                                    ? 'Lihat atau perbarui dokumen LPJ'
                                    : 'Unggah LPJ untuk kampanye ini'
                                }
                                className={`px-3 py-1.5 font-bold rounded-xl transition-colors flex items-center gap-1 shadow-xs ${
                                  lpjEval.state === 'locked'
                                    ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                                    : lpjEval.state === 'done'
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                    : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                                }`}
                              >
                                {lpjEval.state === 'locked' ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : lpjEval.state === 'done' ? (
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {lpjEval.state === 'done' ? 'Lihat / Perbarui LPJ' : 'Unggah LPJ'}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Micro-copy alasan kunci LPJ atau Pencairan Dana */}
                      {!isDraft && !isPendingApproval && !isRejected && (lpjEval.state === 'locked' || lpjEval.disbursementLockedByLpj) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-[11px]">
                          {lpjEval.state === 'locked' && (
                            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>LPJ Terkunci: {lpjEval.lockReason}</span>
                            </span>
                          )}
                          {lpjEval.disbursementLockedByLpj && (
                            <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Pencairan tahap berikutnya terkunci: Unggah LPJ pencairan sebelumnya terlebih dahulu.</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: UNGGAH & KELOLA LPJ DIGITAL (2 Sub-Tab Segmented Control Bersih) */}
        {activeTab === 'lpj' && (() => {
          const needUploadCampaigns = publishableCampaigns.filter((c) => {
            const ev = evaluateCampaignLpjStatus(c);
            return ev.canUpload && (!Array.isArray(c.lpjReports) || c.lpjReports.length === 0);
          });
          const activeAdditionalUploadCampaigns = publishableCampaigns.filter((c) => {
            const ev = evaluateCampaignLpjStatus(c);
            return ev.canUpload && Array.isArray(c.lpjReports) && c.lpjReports.length > 0 && c.status !== 'closed' && c.status !== 'completed';
          });
          const submittedLpjEntries = myCampaigns.flatMap((c) =>
            (Array.isArray(c?.lpjReports) ? c.lpjReports : [])
              .filter(Boolean)
              .map((lpj) => ({ campaign: c, lpj }))
          );

          return (
            <div className="mt-6 space-y-5">
              {/* Sub-Tab Segmented Control */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs">
                <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 self-start">
                  <button
                    type="button"
                    onClick={() => {
                      setLpjSubTab('upload');
                      setIsLpjFormOpen(false);
                      setEditingLpjId(null);
                      setEditingCampaignId(null);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      lpjSubTab === 'upload'
                        ? 'bg-[#1D63ED] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Perlu Unggah LPJ</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        lpjSubTab === 'upload'
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {needUploadCampaigns.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLpjSubTab('history');
                      setIsLpjFormOpen(false);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      lpjSubTab === 'history'
                        ? 'bg-[#0B1E45] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>Riwayat LPJ Terkirim</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        lpjSubTab === 'history'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {submittedLpjEntries.length}
                    </span>
                  </button>
                </div>

                {lpjSubTab === 'upload' && isLpjFormOpen && (
                  <button
                    type="button"
                    onClick={handleCancelEditLpj}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Daftar Perlu Unggah LPJ</span>
                  </button>
                )}
              </div>

              {/* SUB-TAB 1: PERLU UNGGAH LPJ (ATAU FORM UNGGAH / EDIT LPJ) */}
              {lpjSubTab === 'upload' && !isLpjFormOpen && (
                <div className="space-y-5">
                  {needUploadCampaigns.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 sm:p-10 text-center border border-slate-200 shadow-xs space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        Belum Ada Kampanye Baru yang Wajib Mengunggah LPJ
                      </h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                        Kampanye akan otomatis muncul di sini setelah pencairan dana disetujui Admin atau jadwal misi relawan selesai dilaksanakan.
                      </p>
                      {submittedLpjEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setLpjSubTab('history')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1E45] hover:bg-[#132C5C] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Lihat Riwayat LPJ Terkirim ({submittedLpjEntries.length})</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {needUploadCampaigns.map((camp) => {
                        const summary = getDonationDeadlineSummary(camp);
                        return (
                          <div
                            key={camp.id}
                            className="bg-white rounded-3xl border border-amber-200 shadow-xs p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-all"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                  {camp.category}
                                </span>
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3 text-amber-600" />
                                  <span>Wajib Unggah LPJ</span>
                                </span>
                              </div>

                              <h4 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2">
                                {camp.title}
                              </h4>

                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                <span>{camp.locationCity}</span>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 text-xs">
                                {camp.mode !== 'relawan' ? (
                                  <>
                                    <div>
                                      <span className="text-[10px] text-slate-500 block">Dana Dicairkan</span>
                                      <strong className="text-emerald-700 font-bold">
                                        {formatRupiah(summary.disbursedAmount || 0)}
                                      </strong>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-slate-500 block">Dana Terkumpul</span>
                                      <strong className="text-slate-900 font-bold">
                                        {formatRupiah(camp.collectedFunds || 0)}
                                      </strong>
                                    </div>
                                  </>
                                ) : (
                                  <div className="col-span-2">
                                    <span className="text-[10px] text-slate-500 block">Status Kegiatan Relawan</span>
                                    <strong className="text-slate-900 font-bold">
                                      Jadwal Misi Selesai • {camp.filledVolunteers || 0} Relawan
                                    </strong>
                                  </div>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleStartNewLpjForCampaign(camp.id)}
                              className="w-full py-2.5 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#1752C9] text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Upload className="w-4 h-4" />
                              <span>Unggah LPJ Sekarang</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Opsi tambah LPJ lanjutan / Final untuk kampanye yang sudah punya LPJ tahapan */}
                  {activeAdditionalUploadCampaigns.length > 0 && (
                    <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Unggah LPJ Lanjutan / Laporan Akhir ({activeAdditionalUploadCampaigns.length})
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Kampanye di bawah telah memiliki LPJ tahapan dan masih aktif untuk pelaporan penyaluran berikutnya atau Laporan Akhir.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeAdditionalUploadCampaigns.map((camp) => {
                          const summary = getDonationDeadlineSummary(camp);
                          return (
                            <div
                              key={camp.id}
                              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">{camp.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {camp.lpjReports?.length || 0} LPJ terkirim
                                  {camp.mode !== 'relawan' ? ` • Dicairkan ${formatRupiah(summary.disbursedAmount || 0)}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleStartNewLpjForCampaign(camp.id)}
                                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                              >
                                Unggah LPJ
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {lpjSubTab === 'upload' && isLpjFormOpen && (
                <div id="lpj-form-container" className="max-w-3xl bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold ${editingLpjId ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                    <FileCheck2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingLpjId ? 'Edit Laporan Pertanggungjawaban (LPJ)' : 'Formulir LPJ Digital Langsung di Web'}
                    </h3>
                    <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider">
                      {editingLpjId ? 'Pembaruan Data LPJ Tersimpan • Foto Lama Dipertahankan' : 'Tanpa Upload Dokumen • Terhubung ke Landing Page'}
                    </span>
                  </div>
                </div>
                {editingLpjId && (
                  <button
                    type="button"
                    onClick={handleCancelEditLpj}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              {editingLpjId && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-950 flex items-start gap-2">
                  <Pencil className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong>Mode Edit LPJ Aktif:</strong> Foto dokumentasi dan kuitansi lama yang tersimpan tetap dipertahankan otomatis apabila Anda tidak menghapus atau mengunggah foto pengganti.
                  </div>
                </div>
              )}

              <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-3.5 text-xs text-blue-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-blue-900">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>Koneksi Otomatis ke Galeri Landing Page:</span>
                </div>
                <p className="text-blue-800 text-[11px] leading-relaxed">
                  {isSelectedVolunteerOnly
                    ? 'Laporan kegiatan relawan diisi langsung di form web ini. Dokumentasi foto aksi lapangan yang Anda sertakan akan langsung dipublikasikan ke linimasa dan landing page platform.'
                    : 'Laporan pertanggungjawaban diisi langsung di form web ini tanpa memerlukan berkas kertas. Foto-foto kegiatan yang Anda masukkan di bawah akan langsung muncul di halaman depan (landing page) agar publik dan donatur melihat realisasi aksi nyata.'}
                </p>
              </div>

              <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700 block">Pilih Target Kampanye</label>
                    {targetCampaignForLpj && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        isSelectedVolunteerOnly 
                          ? 'bg-purple-100 text-purple-800 border border-purple-200' 
                          : isSelectedFundOnly 
                          ? 'bg-blue-100 text-blue-800 border border-blue-200' 
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}>
                        {isSelectedVolunteerOnly 
                          ? '🤝 Mode Relawan' 
                          : isSelectedFundOnly 
                          ? '💰 Mode Dana' 
                          : '🌟 Mode Dana & Relawan'}
                      </span>
                    )}
                  </div>

                  {pendingLpjCount > 0 && (
                    <div className="mb-2.5 p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Kampanye Wajib Unggah LPJ ({pendingLpjCount}):</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {publishableCampaigns
                          .filter((c) => evaluateCampaignLpjStatus(c).state === 'required')
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCampaignId(c.id)}
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 ${
                                selectedCampaignId === c.id
                                  ? 'bg-amber-600 text-white border-amber-700'
                                  : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              <span>Wajib LPJ:</span>
                              <span className="truncate max-w-[180px]">{c.title}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {publishableCampaigns.length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
                      Belum ada kampanye yang disetujui Admin untuk dilaporkan LPJ-nya. Kampanye berstatus draft atau menunggu persetujuan Admin harus disetujui terlebih dahulu.
                    </div>
                  ) : (
                    <select
                      value={selectedCampaignId}
                      onChange={(e) => setSelectedCampaignId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
                    >
                      {publishableCampaigns.map((c) => {
                        const evalItem = evaluateCampaignLpjStatus(c);
                        const statusTag =
                          evalItem.state === 'required'
                            ? 'Wajib LPJ'
                            : evalItem.state === 'locked'
                            ? 'Terkunci'
                            : 'LPJ Terbit';
                        return (
                          <option key={c.id} value={c.id}>
                            [{statusTag}] {c.title} ({c.mode === 'relawan' ? 'Relawan' : c.mode === 'dana' ? 'Dana' : 'Dana & Relawan'})
                          </option>
                        );
                      })}
                    </select>
                  )}

                  {targetCampaignLpjEval?.state === 'locked' && (
                    <div className="mt-2 p-3 rounded-xl bg-slate-100 border border-slate-300 text-xs text-slate-700 flex items-start gap-2">
                      <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-800">Unggah LPJ Belum Dibuka untuk Kampanye Ini</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{targetCampaignLpjEval.lockReason}</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Opsi Jenis Laporan Pertanggungjawaban (LPJ) */}
                <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 block text-xs">
                      Pilih Jenis Laporan Pertanggungjawaban:
                    </label>
                    <span className="text-[10px] font-semibold text-slate-500">
                      Status Capaian Kampanye
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Option 1: Laporan Berkala / Tahapan */}
                    <label
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        !isFinalReport
                          ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20 text-slate-900 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="initiator_report_type"
                        checked={!isFinalReport}
                        onChange={() => setIsFinalReport(false)}
                        className="mt-0.5 h-4 w-4 text-blue-600 border-slate-300 focus:ring-blue-500"
                      />
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="font-bold text-xs text-slate-900">
                            Laporan Berkala / Tahapan
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 leading-relaxed block">
                          Kampanye masih berjalan dan masih dapat menerima donasi atau pendaftaran relawan lanjutan.
                        </span>
                      </div>
                    </label>

                    {/* Option 2: Laporan Akhir (Final) */}
                    <label
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        isFinalReport
                          ? 'bg-purple-50/90 border-purple-500 ring-2 ring-purple-500/20 text-slate-900 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="initiator_report_type"
                        checked={isFinalReport}
                        onChange={() => setIsFinalReport(true)}
                        className="mt-0.5 h-4 w-4 text-purple-600 border-slate-300 focus:ring-purple-500"
                      />
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span className="font-bold text-xs text-purple-950">
                            Laporan Akhir
                          </span>
                          <span className="text-[9px] bg-purple-200 text-purple-900 px-1.5 py-0.2 rounded font-bold">
                            100% Selesai
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 leading-relaxed block">
                          Menyatakan seluruh dana/kegiatan telah selesai 100% dan kampanye ditutup.
                        </span>
                      </div>
                    </label>
                  </div>

                  {isFinalReport && (
                    <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-2.5 text-[11px] text-amber-900 flex items-center gap-2 mt-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>Otomatisasi Penutupan Kampanye:</strong> Jika Admin memverifikasi Sah LPJ Akhir ini, status kampanye yang berelasi akan otomatis berubah menjadi <strong>Selesai / Ditutup</strong>.
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    {isSelectedVolunteerOnly ? 'Judul Kegiatan Relawan' : 'Judul Kegiatan / Realisasi Lapangan'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      isSelectedVolunteerOnly
                        ? 'Contoh: Aksi Bersih Lingkungan & Edukasi Warga Bersama Relawan'
                        : 'Contoh: Distribusi Paket Logistik & Obat Tahap 1'
                    }
                    value={lpjTitle}
                    onChange={(e) => setLpjTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className={`grid grid-cols-1 ${isSelectedFundOnly ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Lokasi Titik Aksi</label>
                    <input
                      type="text"
                      placeholder="Contoh: Posko Balai Desa RT 03"
                      value={fieldLocation}
                      onChange={(e) => setFieldLocation(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Penerima Manfaat</label>
                    <input
                      type="number"
                      placeholder="Contoh: 150"
                      value={beneficiariesCount}
                      onChange={(e) => setBeneficiariesCount(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  {!isSelectedFundOnly && (
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Relawan Terlibat</label>
                      <input
                        type="number"
                        placeholder="Contoh: 12"
                        value={volunteersInvolved}
                        onChange={(e) => setVolunteersInvolved(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}
                </div>

                {/* Pos Belanja Anggaran Terstruktur - Khusus Kampanye yang Membutuhkan Dana (Dana & Keduanya) */}
                {!isSelectedVolunteerOnly && (
                  <div className="space-y-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <ReceiptText className="w-4 h-4 text-blue-600" />
                        Rincian Pos Belanja (Form Web)
                      </span>
                      <span className="text-[11px] font-bold text-blue-700">
                        Total: {formatRupiah(calculatedBudgetTotal)}
                      </span>
                    </div>

                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {budgetItems.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
                          <span className="text-slate-800 font-medium truncate max-w-[65%]">{item.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{formatRupiah(item.amount)}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBudgetItem(idx)}
                              className="p-1 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Nama pos barang/jasa"
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        className="sm:col-span-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          placeholder="Nominal (Rp)"
                          value={newItemAmount}
                          onChange={(e) => setNewItemAmount(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddBudgetItem}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shrink-0 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Foto-Foto Kegiatan Lapangan yang Berlangsung */}
                <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-sky-600" />
                      Foto Kegiatan yang Berlangsung ({activityPhotos.length})
                    </span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md font-semibold">
                      Tampil di Landing Page
                    </span>
                  </div>

                  {/* Input File Standar (Tersembunyi, dipicu tombol / dropzone) */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {/* Area Upload File dari Galeri / Device */}
                  {activityPhotos.length === 0 ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 rounded-2xl p-6 text-center cursor-pointer transition-all group"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform shadow-xs">
                        <Upload className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                        Pilih Foto Dokumentasi dari Perangkat / Galeri
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Format JPG, PNG, atau WEBP. Bisa pilih beberapa foto sekaligus.
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                        className="mt-3 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Foto</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Photos Preview Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                        {activityPhotos.map((photo, pIdx) => (
                          <div
                            key={pIdx}
                            className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 group bg-slate-100 shadow-2xs"
                          >
                            <img
                              src={photo}
                              alt={`Dokumentasi Aksi ${pIdx + 1}`}
                              className="w-full h-full object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveActivityPhoto(pIdx)}
                                className="p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-md transition-colors"
                                title="Hapus foto ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 bg-black/70 text-white text-[9px] rounded font-medium">
                              {photo.startsWith('blob:') ? `Baru #${pIdx + 1}` : `Tersimpan #${pIdx + 1}`}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Baris Tambah Foto Tambahan */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/80">
                        <span className="text-[11px] text-slate-500 font-medium">
                          {activityPhotos.length} foto kegiatan dipilih dari galeri
                        </span>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Foto</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Catatan & Narasi Pelaksanaan Kegiatan</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Uraikan jalannya aksi di lapangan, respon warga penerima manfaat, dan ringkasan pelaksanaan..."
                    value={lpjDesc}
                    onChange={(e) => setLpjDesc(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  disabled={!targetCampaignLpjEval?.canUpload || isSubmittingLpj}
                  className={`w-full py-3 font-bold rounded-xl transition-colors shadow-xs flex items-center justify-center gap-2 ${
                    !targetCampaignLpjEval?.canUpload || isSubmittingLpj
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
                      : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                  }`}
                >
                  {!targetCampaignLpjEval?.canUpload ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Unggah LPJ Terkunci ({targetCampaignLpjEval?.lockReason || 'Belum Memenuhi Syarat'})</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isSubmittingLpj
                          ? (editingLpjId ? 'Menyimpan Perubahan...' : 'Mengunggah LPJ...')
                          : editingLpjId
                          ? 'Simpan Perubahan LPJ'
                          : 'Terbitkan LPJ & Ajukan ke Audit Admin'}
                      </span>
                    </>
                  )}
                </button>
              </form>
            </div>
              )}

              {/* SUB-TAB 2: RIWAYAT LPJ TERKIRIM */}
              {lpjSubTab === 'history' && (
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Riwayat LPJ Terkirim ({submittedLpjEntries.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Pantau status verifikasi Admin, perbarui dokumen LPJ yang belum disahkan, atau pratinjau tampilan publik.
                      </p>
                    </div>
                  </div>

                  {submittedLpjEntries.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                      <FileText className="w-8 h-8 mx-auto text-slate-300" />
                      <p className="font-semibold text-slate-600">Belum ada riwayat LPJ yang dikirim</p>
                      <p className="text-[11px] text-slate-400">
                        Buka sub-tab <strong>Perlu Unggah LPJ</strong> untuk membuat laporan pertanggungjawaban pertama Anda.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {submittedLpjEntries.map(({ campaign: c, lpj }) => {
                        const isVerified = lpj.status === 'verified' || lpj.status === 'sah';
                        const isRejectedLpj = lpj.status === 'rejected';
                        const rawPhotos = [
                          lpj.photoUrl,
                          ...(Array.isArray(lpj.activityPhotos) ? lpj.activityPhotos : []),
                        ];
                        const photos = Array.from(
                          new Set(rawPhotos.map((p) => resolveImageUrl(p)).filter((p): p is string => Boolean(p)))
                        ).filter((p) => !failedImgMap[`lpj-${lpj.id}-${p}`]);

                        return (
                          <div
                            key={`${c.id}-${lpj.id}`}
                            className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 hover:bg-white transition-all shadow-2xs space-y-3 flex flex-col justify-between"
                          >
                            <div className="space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full border border-blue-200">
                                      {lpj.digitalRegNumber || 'LPJ-DIGITAL'}
                                    </span>
                                    {lpj.isFinal || lpj.reportType === 'final' ? (
                                      <span className="text-[10px] font-bold text-purple-800 bg-purple-100 px-2.5 py-0.5 rounded-full border border-purple-200 flex items-center gap-1 shadow-2xs">
                                        <CheckCircle2 className="w-3 h-3 text-purple-600" />
                                        LPJ Akhir (Final)
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-sky-800 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200 flex items-center gap-1">
                                        <Layers className="w-3 h-3 text-sky-600" />
                                        LPJ Progress
                                      </span>
                                    )}
                                    {isVerified ? (
                                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                        <Lock className="w-3 h-3 text-emerald-600" />
                                        Terverifikasi
                                      </span>
                                    ) : isRejectedLpj ? (
                                      <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-300 flex items-center gap-1">
                                        <XCircle className="w-3 h-3 text-rose-600" />
                                        Ditolak
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-300 flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3 text-amber-600" />
                                        Menunggu Verifikasi
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">{lpj.title}</h4>
                                </div>

                                <span className="text-[11px] text-slate-500 shrink-0">{lpj.date}</span>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white p-2.5 rounded-xl border border-slate-100 text-[11px]">
                                {c.mode !== 'relawan' && (
                                  <div>
                                    <span className="text-slate-400 block text-[10px]">Realisasi Dana:</span>
                                    <strong className="text-blue-700 font-bold">{formatRupiah(lpj.realizedAmount)}</strong>
                                  </div>
                                )}
                                <div>
                                  <span className="text-slate-400 block text-[10px]">Penerima:</span>
                                  <strong className="text-slate-800">{lpj.beneficiariesCount || 0} Jiwa</strong>
                                </div>
                                {c.mode !== 'dana' && (
                                  <div>
                                    <span className="text-slate-400 block text-[10px]">Relawan:</span>
                                    <strong className="text-slate-800">{lpj.volunteersInvolved || c.filledVolunteers || 0} Orang</strong>
                                  </div>
                                )}
                                <div className={c.mode === 'relawan' ? 'col-span-2' : c.mode === 'dana' ? 'col-span-2 sm:col-span-1' : 'col-span-2 sm:col-span-1'}>
                                  <span className="text-slate-400 block text-[10px]">Lokasi Aksi:</span>
                                  <strong className="text-slate-800 truncate block">{lpj.fieldLocation || c.locationCity}</strong>
                                </div>
                              </div>

                              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                {lpj.description}
                              </p>

                              {lpj.budgetItems && lpj.budgetItems.length > 0 && (
                                <div className="bg-white p-2 rounded-xl border border-slate-100 text-[11px] space-y-1">
                                  <span className="font-semibold text-slate-700 block text-[10px]">Rincian Pos Belanja:</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {lpj.budgetItems.map((b, bIdx) => (
                                      <span key={bIdx} className="bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 text-slate-700">
                                        {b.name} ({formatRupiah(b.amount)})
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="space-y-1.5">
                                <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                                  <Camera className="w-3 h-3 text-sky-500" />
                                  Foto Dokumentasi &amp; Kuitansi ({photos.length}):
                                </span>
                                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                  {photos.map((ph, idx) => (
                                    <img
                                      key={idx}
                                      src={ph}
                                      alt="Dokumentasi LPJ"
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setFailedImgMap((prev) => ({ ...prev, [`lpj-${lpj.id}-${ph}`]: true }))
                                      }
                                      className="w-16 h-12 object-cover rounded-lg border border-slate-200 shrink-0"
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 truncate max-w-[200px]" title={c.title}>
                                Kampanye: <strong className="text-slate-700">{c.title}</strong>
                              </span>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isVerified ? (
                                  <span className="px-2.5 py-1 bg-slate-100 text-slate-500 rounded-xl text-[11px] font-semibold flex items-center gap-1 border border-slate-200">
                                    <Lock className="w-3 h-3" />
                                    <span>Terkunci Sah</span>
                                  </span>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditLpj(c.id, lpj)}
                                      className="px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors shadow-2xs cursor-pointer"
                                      title="Edit data LPJ"
                                    >
                                      <Pencil className="w-3 h-3 text-blue-600" />
                                      <span>Edit LPJ</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLpjReport(c.id, lpj.id, lpj.status)}
                                      className="px-2.5 py-1.5 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 text-red-600 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors shadow-2xs cursor-pointer"
                                      title="Hapus LPJ ini"
                                    >
                                      <Trash2 className="w-3 h-3 text-red-600" />
                                      <span>Hapus</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onOpenLpjModal(c)}
                                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{isVerified ? 'Tampilan Publik' : 'Pratinjau'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 3: PENDAFTAR RELAWAN */}
        {activeTab === 'relawan' && (
          <div className="mt-6 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Data Personel Relawan yang Siap Bertugas
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daftar relawan yang mendaftar ke aksi sosial Anda. Anda dapat menghubungi mereka langsung via WhatsApp untuk koordinasi briefing teknis.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchVolunteersList}
                disabled={isLoadingVolunteers}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingVolunteers ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                    <th className="p-3 rounded-l-xl">Nama & Keahlian Relawan</th>
                    <th className="p-3">Kampanye Tujuan</th>
                    <th className="p-3">Domisili & Kontak</th>
                    <th className="p-3">Status Seleksi</th>
                    <th className="p-3 rounded-r-xl text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {volunteersList.length > 0 ? (
                    volunteersList.map((vol: any, idx: number) => {
                      const rawPhone = (vol.user?.phone_whatsapp || vol.phone || '').replace(/\D/g, '');
                      const waPhone = rawPhone.startsWith('0') ? '62' + rawPhone.slice(1) : rawPhone;
                      const volName = vol.user?.name || vol.name || 'Relawan Terdaftar';
                      const volCity = vol.user?.city_domicile || vol.city || 'Indonesia';
                      const volPhoneDisplay = vol.user?.phone_whatsapp || vol.phone || vol.user?.email || '-';
                      const volCampaign = vol.campaignTitle || vol.campaign?.title || 'Kampanye Sosial';
                      const volSkills = vol.skills_description || vol.skills || 'Relawan Umum';

                      return (
                        <tr key={vol.id || idx} className="hover:bg-slate-50 transition-colors">
                          {/* Nama & Keahlian Relawan (Klik untuk lihat profil lengkap) */}
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => setSelectedVolunteerModal(vol)}
                              className="font-bold text-slate-900 hover:text-blue-600 transition-colors text-left flex items-center gap-1.5 cursor-pointer group"
                              title="Klik untuk melihat profil lengkap dan keahlian relawan"
                            >
                              <span className="group-hover:underline">{volName}</span>
                              <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                            </button>
                            <div className="text-[11px] text-slate-500 font-normal truncate max-w-xs mt-0.5" title={volSkills}>
                              {volSkills}
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedVolunteerModal(vol)}
                              className="text-[10px] font-semibold text-blue-600 hover:text-blue-800 hover:underline mt-0.5 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Lihat Detail Profil</span>
                              <ArrowRight className="w-2.5 h-2.5" />
                            </button>
                          </td>

                          {/* Kampanye Tujuan */}
                          <td className="p-3 text-slate-600 font-medium">
                            <span className="truncate block max-w-[200px]" title={volCampaign}>
                              {volCampaign}
                            </span>
                          </td>

                          {/* Domisili & Kontak */}
                          <td className="p-3 text-slate-600">
                            <div className="font-medium text-slate-800">{volCity}</div>
                            <div className="text-[11px] text-slate-400">{volPhoneDisplay}</div>
                          </td>

                          {/* Status Seleksi */}
                          <td className="p-3">
                            {vol.status === 'accepted' ? (
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Siap Bertugas</span>
                              </span>
                            ) : vol.status === 'rejected' ? (
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-rose-100 text-rose-800 border border-rose-200">
                                <XCircle className="w-3 h-3 text-rose-600" />
                                <span>Ditolak</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>Menunggu Seleksi</span>
                              </span>
                            )}
                            {vol.status === 'accepted' && (
                              <div className="mt-1">
                                {vol.attended ? (
                                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 bg-sky-100 text-sky-800 border border-sky-200">
                                    <CheckCircle2 className="w-3 h-3 text-sky-600" />
                                    <span>Hadir{vol.checked_in_at ? ` · ${new Date(vol.checked_in_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium text-slate-400">Belum hadir</span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Tindakan Dinamis Berdasarkan Status */}
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {/* Chat WA (Selalu tampil jika nomor WA tersedia) */}
                              {waPhone ? (
                                <a
                                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                    `Halo ${volName}, terima kasih telah mendaftar sebagai relawan pada kampanye "${volCampaign}". Kami panitia pelaksana ingin melakukan koordinasi jadwal dan briefing teknis lapangan.`
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[11px] transition-colors shadow-2xs"
                                  title="Hubungi Relawan via WhatsApp"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>Chat WA</span>
                                </a>
                              ) : null}

                              {/* Kondisi 1: Status PENDING (Tampilkan Setujui Hijau & Tolak Merah) */}
                              {(!vol.status || vol.status === 'pending') && (
                                <>
                                  <button
                                    type="button"
                                    disabled={updatingVolId === vol.id}
                                    onClick={() => handleUpdateVolunteerStatus(vol.id, 'accepted')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[11px] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                                    title="Setujui Relawan untuk Bertugas"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Setujui</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingVolId === vol.id}
                                    onClick={() => handleUpdateVolunteerStatus(vol.id, 'rejected')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-600 hover:text-rose-700 rounded-xl font-bold text-[11px] border border-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                                    title="Tolak Lamaran Relawan"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    <span>Tolak</span>
                                  </button>
                                </>
                              )}

                              {/* Kondisi 2: Status ACCEPTED (Tampilkan Keluarkan / Tolak) */}
                              {vol.status === 'accepted' && (
                                <button
                                  type="button"
                                  disabled={updatingVolId === vol.id}
                                  onClick={() => handleUpdateVolunteerStatus(vol.id, 'rejected')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 rounded-xl font-semibold text-[11px] border border-slate-200 hover:border-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                                  title="Batalkan penerimaan relawan dan pulihkan kuota"
                                >
                                  <UserX className="w-3 h-3 text-rose-500" />
                                  <span>Keluarkan / Tolak</span>
                                </button>
                              )}

                              {/* Kondisi 3: Status REJECTED (Tampilkan Pulihkan / Setujui) */}
                              {vol.status === 'rejected' && (
                                <button
                                  type="button"
                                  disabled={updatingVolId === vol.id}
                                  onClick={() => handleUpdateVolunteerStatus(vol.id, 'accepted')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[11px] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                                  title="Pulihkan lamaran dan setujui relawan"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Pulihkan / Setujui</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500 font-sans">
                        <Users className="w-8 h-8 text-blue-500 mx-auto mb-2 opacity-60" />
                        <div className="font-bold text-slate-800 text-sm">Belum Ada Pendaftar Relawan</div>
                        <div className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                          Data relawan yang mendaftar ke kampanye aksi sosial Anda akan tercatat di tabel ini beserta kontak dan verifikasi keahliannya.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PANDUAN TATA CARA INISIATOR 4 TAHAP & STANDAR AKUNTABILITAS */}
        {activeTab === 'panduan' && (
          <div className="mt-6 space-y-6">
            {/* Panduan Tata Cara Inisiator 4 Tahap */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Panduan Operasional Inisiator</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Tata Cara Pengelolaan Kampanye ActGiving (4 Tahap)
                  </h2>
                  <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                    Ikuti urutan alur kerja berikut mulai dari pembuatan kampanye, manajemen relawan, pencairan dana bertahap, hingga pelaporan LPJ transparan ke publik.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kampanye')}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Kembali ke Kampanye Saya</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Tahap 1 */}
                <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center shadow-xs">
                        1
                      </span>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">Tahap 1</span>
                        <h3 className="text-sm font-bold text-slate-900">Buat Kampanye & Jadwal Misi Awal</h3>
                      </div>
                    </div>
                    <PlusCircle className="w-5 h-5 text-blue-600 shrink-0" />
                  </div>
                  <ul className="space-y-1.5 text-slate-700 leading-relaxed list-disc pl-4">
                    <li>
                      Pilih 1 dari 3 mode kampanye: <strong>Hanya Butuh Dana</strong>, <strong>Hanya Butuh Relawan</strong>, atau <strong>Dana & Relawan</strong>.
                    </li>
                    <li>
                      Gunakan <strong>Simpan sebagai Draft</strong> jika informasi belum lengkap, atau pilih <strong>Simpan & Terbitkan</strong> untuk ditinjau Admin.
                    </li>
                    <li>
                      Khusus mode <strong>Butuh Relawan</strong> dan <strong>Dana & Relawan</strong>, Anda wajib mengisi <strong>Jadwal & Misi Pertama</strong> (judul, tanggal, jam mulai-selesai, dan rincian SOP relawan).
                    </li>
                  </ul>
                </div>

                {/* Tahap 2 */}
                <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-sky-600 text-white font-extrabold flex items-center justify-center shadow-xs">
                        2
                      </span>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block">Tahap 2</span>
                        <h3 className="text-sm font-bold text-slate-900">Seleksi & Presensi Relawan</h3>
                      </div>
                    </div>
                    <QrCode className="w-5 h-5 text-sky-600 shrink-0" />
                  </div>
                  <ul className="space-y-1.5 text-slate-700 leading-relaxed list-disc pl-4">
                    <li>
                      Pantau lencana notifikasi pada menu <strong>Pendaftar Relawan</strong> di sidebar kiri saat relawan baru mendaftar.
                    </li>
                    <li>
                      Tinjau profil & keahlian, lalu klik <strong>Setujui</strong> agar relawan terdaftar sebagai personel resmi kegiatan.
                    </li>
                    <li>
                      Pada <strong>Hari-H misi</strong>, relawan melakukan <strong>Presensi QR / Check-in</strong> per jadwal misi untuk mencatat jam kontribusi dan membuka penerbitan <strong>E-Sertifikat Digital</strong> setelah misi selesai.
                    </li>
                  </ul>
                </div>

                {/* Tahap 3 */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center shadow-xs">
                        3
                      </span>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">Tahap 3</span>
                        <h3 className="text-sm font-bold text-slate-900">Pengajuan Pencairan Dana</h3>
                      </div>
                    </div>
                    <DollarSign className="w-5 h-5 text-emerald-600 shrink-0" />
                  </div>
                  <ul className="space-y-1.5 text-slate-700 leading-relaxed list-disc pl-4">
                    <li>
                      Tersedia untuk kampanye aktif mode <strong>Dana</strong> atau <strong>Dana & Relawan</strong> melalui tombol <strong>Ajukan Pencairan</strong>.
                    </li>
                    <li>
                      Lengkapi nominal pencairan sesuai saldo tersedia, nama bank, nomor rekening tujuan, pemilik rekening, dan alasan penggunaan dana.
                    </li>
                    <li>
                      <strong>Kunci Pencairan Bertahap:</strong> Jika pencairan sebelumnya sudah disetujui/dicairkan Admin, Anda wajib mengunggah <strong>LPJ</strong> terlebih dahulu sebelum dapat mengajukan pencairan tahap berikutnya.
                    </li>
                  </ul>
                </div>

                {/* Tahap 4 */}
                <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 font-extrabold flex items-center justify-center shadow-xs">
                        4
                      </span>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">Tahap 4</span>
                        <h3 className="text-sm font-bold text-slate-900">Wajib Unggah LPJ & Transparansi Publik</h3>
                      </div>
                    </div>
                    <FileCheck2 className="w-5 h-5 text-amber-600 shrink-0" />
                  </div>
                  <ul className="space-y-1.5 text-slate-700 leading-relaxed list-disc pl-4">
                    <li>
                      Tombol <strong>Unggah LPJ</strong> terbuka otomatis & ditandai <strong>Wajib LPJ</strong> setelah pencairan dana disetujui (mode Dana) atau jadwal misi selesai (mode Relawan).
                    </li>
                    <li>
                      Sertakan foto dokumentasi lapangan, narasi kegiatan, penerima manfaat, serta rincian pos belanja (jika ada dana).
                    </li>
                    <li>
                      LPJ yang lolos verifikasi Admin tampil otomatis pada halaman detail kampanye publik sebagai jaminan akuntabilitas kepada donatur dan relawan.
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Standar Transparansi Inisiator */}
            <div className="max-w-4xl bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4 text-xs text-slate-700 leading-relaxed">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
                <h2 className="text-base font-bold text-slate-900">
                  Standar Transparansi & Audit Inisiator ActGiving
                </h2>
              </div>
              <p>
                Sebagai inisiator yang disahkan oleh platform ActGiving, setiap penarikan dana, pengelolaan relawan, dan publikasi LPJ wajib tunduk pada standar akuntabilitas publik berikut:
              </p>
              <ul className="list-disc pl-5 space-y-2 text-slate-600">
                <li>
                  <strong>Faktur & Kuitansi Asli:</strong> Setiap pengeluaran di atas Rp 100.000 wajib menyertakan bukti struk / nota belanja resmi toko bersangkutan.
                </li>
                <li>
                  <strong>Dokumentasi Lapangan:</strong> Foto serah terima dan dokumentasi aksi relawan wajib menampilkan bukti nyata di lapangan dengan menjaga martabat kemanusiaan.
                </li>
                <li>
                  <strong>Pemberitahuan Otomatis ke Donatur:</strong> Begitu Anda menerbitkan LPJ terverifikasi, informasi realisasi dapat dipantau langsung oleh seluruh donatur dan publik.
                </li>
                <li>
                  <strong>Audit Berkala Admin:</strong> Tim auditor platform berhak meminta klarifikasi mutasi rekening atau bukti lapangan jika ditemukan anomali pembelanjaan.
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL POP-UP DETAIL PROFIL RELAWAN LENGKAP                              */}
        {/* ========================================================================= */}
        {selectedVolunteerModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden relative animate-in fade-in zoom-in-95 duration-200 flex flex-col">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-blue-50/50">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                      Profil Lengkap Personel Relawan
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Calon relawan untuk: <strong className="text-blue-700">{selectedVolunteerModal.campaignTitle || selectedVolunteerModal.campaign?.title || 'Aksi Sosial'}</strong>
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedVolunteerModal(null)}
                  aria-label="Tutup Detail Relawan"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
                {/* Identitas Card */}
                <div className="flex items-start justify-between gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div>
                    <h4 className="text-base font-bold text-slate-900">
                      {selectedVolunteerModal.user?.name || selectedVolunteerModal.name || 'Relawan Terdaftar'}
                    </h4>
                    <div className="space-y-1 mt-2 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Domisili: <strong className="text-slate-800">{selectedVolunteerModal.user?.city_domicile || selectedVolunteerModal.city || 'Indonesia'}</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>No. WhatsApp: <strong className="text-slate-800">{selectedVolunteerModal.user?.phone_whatsapp || selectedVolunteerModal.phone || '-'}</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>Email: <strong className="text-slate-800">{selectedVolunteerModal.user?.email || selectedVolunteerModal.email || '-'}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <div className="shrink-0 text-right">
                    <span
                      className={`text-[11px] font-bold px-3 py-1 rounded-full inline-flex items-center gap-1.5 shadow-2xs ${
                        selectedVolunteerModal.status === 'accepted'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : selectedVolunteerModal.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {selectedVolunteerModal.status === 'accepted' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Siap Bertugas</span>
                        </>
                      ) : selectedVolunteerModal.status === 'rejected' ? (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Ditolak</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Menunggu Seleksi</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Keahlian & Kualifikasi Utuh (skills_description) */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>Keahlian & Pengalaman Lapangan (skills_description):</span>
                  </label>
                  <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 text-xs sm:text-sm text-slate-800 leading-relaxed sm:leading-loose whitespace-pre-line shadow-2xs">
                    {selectedVolunteerModal.skills_description || selectedVolunteerModal.skills || selectedVolunteerModal.description || 'Tidak ada uraian keahlian khusus yang dicantumkan relawan saat mendaftar.'}
                  </div>
                </div>

                {/* Informasi Pendaftaran */}
                <div className="text-[11px] text-slate-500 bg-white p-3 rounded-xl border border-slate-100 flex items-center justify-between">
                  <span>Terdaftar pada: <strong>{selectedVolunteerModal.created_at ? new Date(selectedVolunteerModal.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</strong></span>
                  <span className="text-blue-600 font-medium">Verifikasi Relawan Lapangan</span>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex flex-col sm:flex-row items-center justify-between gap-3">
                {/* Chat WA shortcut */}
                {(() => {
                  const rawPhone = (selectedVolunteerModal.user?.phone_whatsapp || selectedVolunteerModal.phone || '').replace(/\D/g, '');
                  const waPhone = rawPhone.startsWith('0') ? '62' + rawPhone.slice(1) : rawPhone;
                  if (!waPhone) return <div />;
                  return (
                    <a
                      href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                        `Halo ${selectedVolunteerModal.user?.name || selectedVolunteerModal.name}, terima kasih telah mendaftar sebagai relawan pada kampanye "${selectedVolunteerModal.campaignTitle || 'ActGiving'}". Kami panitia pelaksana ingin melakukan koordinasi briefing teknis lapangan.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition-colors shadow-2xs"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Chat via WhatsApp</span>
                    </a>
                  );
                })()}

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {(!selectedVolunteerModal.status || selectedVolunteerModal.status === 'pending') && (
                    <>
                      <button
                        type="button"
                        disabled={updatingVolId === selectedVolunteerModal.id}
                        onClick={() => handleUpdateVolunteerStatus(selectedVolunteerModal.id, 'accepted')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingVolId === selectedVolunteerModal.id}
                        onClick={() => handleUpdateVolunteerStatus(selectedVolunteerModal.id, 'rejected')}
                        className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </>
                  )}

                  {selectedVolunteerModal.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={updatingVolId === selectedVolunteerModal.id}
                      onClick={() => handleUpdateVolunteerStatus(selectedVolunteerModal.id, 'rejected')}
                      className="px-4 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5 text-rose-500" />
                      <span>Keluarkan / Tolak</span>
                    </button>
                  )}

                  {selectedVolunteerModal.status === 'rejected' && (
                    <button
                      type="button"
                      disabled={updatingVolId === selectedVolunteerModal.id}
                      onClick={() => handleUpdateVolunteerStatus(selectedVolunteerModal.id, 'accepted')}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Pulihkan / Setujui</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedVolunteerModal(null)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}


        {/* Modal Kelola Jadwal & Misi Lapangan */}
        <CampaignScheduleModal
          isOpen={isScheduleModalOpen}
          campaign={scheduleModalCampaign}
          onClose={handleCloseScheduleModal}
          onSchedulesUpdated={fetchInitiatorData}
        />

        {/* Modal Ajukan Pencairan Dana (DIS-01) */}
        <DisbursementModal
          isOpen={isDisbursementModalOpen}
          campaign={disbursementModalCampaign}
          onClose={handleCloseDisbursementModal}
          onSuccess={handleDisbursementSuccess}
        />

        {/* Modal Perpanjang Tenggat Donasi */}
        {extendModalCampaign && (
          <div
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) handleCloseExtendModal();
            }}
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-amber-50 to-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-xs">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Perpanjang Tenggat Donasi</h3>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{extendModalCampaign.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseExtendModal}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitExtendDeadline} className="p-6 space-y-4 text-xs">
                {(extendModalCampaign.deadlineExtensionCount || 0) === 0 ? (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Perpanjangan Ke-1: Otomatis Disetujui</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      Perpanjangan pertama langsung aktif secara otomatis dan tercatat pada log transparansi publik serta audit Admin.
                    </p>
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Perpanjangan Ke-{(extendModalCampaign.deadlineExtensionCount || 0) + 1}: Butuh Persetujuan Admin</span>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Karena tenggat sudah pernah diperpanjang sebelumnya, permohonan ini akan masuk antrean moderasi Admin sebelum tanggal tenggat diperbarui.
                    </p>
                  </div>
                )}

                {extendModalCampaign.donationDeadline && (
                  <div className="text-[11px] text-slate-600">
                    Batas akhir saat ini: <strong className="text-slate-900">{extendModalCampaign.donationDeadline}</strong>
                  </div>
                )}

                {extendError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                    {extendError}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Tenggat Donasi Baru <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                    value={extendNewDeadline}
                    onChange={(e) => setExtendNewDeadline(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:border-amber-500 outline-hidden font-medium text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Alasan Perpanjangan Tenggat <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={extendReason}
                    onChange={(e) => setExtendReason(e.target.value)}
                    placeholder="Jelaskan alasan perpanjangan (tampil di transparansi publik & audit Admin)..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:border-amber-500 outline-hidden"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCloseExtendModal}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingExtend}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingExtend
                      ? 'Mengirim...'
                      : (extendModalCampaign.deadlineExtensionCount || 0) === 0
                      ? 'Terapkan Perpanjangan Ke-1'
                      : 'Kirim Pengajuan ke Admin'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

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
    </div>
  );
};
