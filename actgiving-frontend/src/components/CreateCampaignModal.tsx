import React, { useState, useEffect, useRef } from 'react';
import { 
  X,
  Upload,
  Pencil, 
  PlusCircle, 
  Coins, 
  Users, 
  Heart, 
  CheckCircle2, 
  ShieldCheck, 
  MapPin, 
  ShieldAlert, 
  Lock, 
  UserCheck,
  Loader2,
  AlertCircle,
  Calendar,
  Clock,
  FileText
} from 'lucide-react';
import { Campaign, CampaignMode, Category, UserProfile } from '../types';
import api, { getAuthToken, setAuthToken } from '../lib/axios';
import campaignService, { isDummyImageUrl, mapBackendCampaignToFrontend } from '../services/campaignService';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCampaign: (newCampaign: Campaign) => void;
  onUpdateCampaign?: (updatedCampaign: Campaign) => void;
  onCampaignSuccess?: (message: string) => void;
  campaignToEdit?: Campaign | null;
  currentUser?: UserProfile;
  onSwitchToInisiator?: () => void;
}



export const INDONESIAN_CITIES = [
  // Sumatera
  'Banda Aceh, Aceh', 'Medan, Sumatera Utara', 'Pematangsiantar, Sumatera Utara',
  'Padang, Sumatera Barat', 'Bukittinggi, Sumatera Barat', 'Pekanbaru, Riau', 'Dumai, Riau',
  'Batam, Kepulauan Riau', 'Tanjungpinang, Kepulauan Riau', 'Jambi, Jambi',
  'Palembang, Sumatera Selatan', 'Prabumulih, Sumatera Selatan', 'Bengkulu, Bengkulu',
  'Bandar Lampung, Lampung', 'Metro, Lampung', 'Pangkal Pinang, Kep. Bangka Belitung',
  // Jawa & Banten
  'Jakarta Pusat, DKI Jakarta', 'Jakarta Selatan, DKI Jakarta', 'Jakarta Barat, DKI Jakarta',
  'Jakarta Timur, DKI Jakarta', 'Jakarta Utara, DKI Jakarta', 'Bandung, Jawa Barat',
  'Bekasi, Jawa Barat', 'Bogor, Jawa Barat', 'Depok, Jawa Barat', 'Cimahi, Jawa Barat',
  'Cirebon, Jawa Barat', 'Sukabumi, Jawa Barat', 'Tasikmalaya, Jawa Barat',
  'Tangerang, Banten', 'Tangerang Selatan, Banten', 'Serang, Banten', 'Cilegon, Banten',
  'Semarang, Jawa Tengah', 'Surakarta (Solo), Jawa Tengah', 'Magelang, Jawa Tengah',
  'Pekalongan, Jawa Tengah', 'Tegal, Jawa Tengah', 'Salatiga, Jawa Tengah',
  'Yogyakarta, D.I. Yogyakarta', 'Sleman, D.I. Yogyakarta', 'Bantul, D.I. Yogyakarta',
  'Surabaya, Jawa Timur', 'Malang, Jawa Timur', 'Kediri, Jawa Timur', 'Blitar, Jawa Timur',
  'Madiun, Jawa Timur', 'Probolinggo, Jawa Timur', 'Pasuruan, Jawa Timur',
  'Batu, Jawa Timur', 'Lumajang, Jawa Timur', 'Jember, Jawa Timur', 'Banyuwangi, Jawa Timur',
  // Bali & Nusa Tenggara
  'Denpasar, Bali', 'Singaraja, Bali', 'Mataram, NTB', 'Bima, NTB',
  'Kupang, NTT', 'Labuan Bajo, NTT',
  // Kalimantan
  'Pontianak, Kalimantan Barat', 'Singkawang, Kalimantan Barat',
  'Palangka Raya, Kalimantan Tengah', 'Sampit, Kalimantan Tengah',
  'Banjarmasin, Kalimantan Selatan', 'Banjarbaru, Kalimantan Selatan',
  'Samarinda, Kalimantan Timur', 'Balikpapan, Kalimantan Timur', 'Bontang, Kalimantan Timur',
  'Tarakan, Kalimantan Utara',
  // Sulawesi
  'Makassar, Sulawesi Selatan', 'Palopo, Sulawesi Selatan', 'Parepare, Sulawesi Selatan',
  'Manado, Sulawesi Utara', 'Bitung, Sulawesi Utara', 'Tomohon, Sulawesi Utara',
  'Palu, Sulawesi Tengah', 'Kendari, Sulawesi Tenggara', 'Baubau, Sulawesi Tenggara',
  'Gorontalo, Gorontalo', 'Mamuju, Sulawesi Barat',
  // Maluku & Papua
  'Ambon, Maluku', 'Tual, Maluku', 'Ternate, Maluku Utara', 'Tidore, Maluku Utara',
  'Jayapura, Papua', 'Sorong, Papua Barat Daya', 'Manokwari, Papua Barat',
  'Merauke, Papua Selatan', 'Timika (Mimika), Papua Tengah', 'Nabire, Papua Tengah'
];

export const CreateCampaignModal: React.FC<CreateCampaignModalProps> = ({
  isOpen,
  onClose,
  onAddCampaign,
  onUpdateCampaign,
  onCampaignSuccess,
  campaignToEdit,
  currentUser,
  onSwitchToInisiator
}) => {
  const isAuthorized = currentUser?.role === 'inisiator' || currentUser?.role === 'admin';
  const [mode, setMode] = useState<CampaignMode>('keduanya');
  const [title, setTitle] = useState('');
  const [initiatorName, setInitiatorName] = useState(currentUser?.name || '');
  const [categoriesList, setCategoriesList] = useState<{ id: number; category_name: string }[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'new' | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [isNewCategoryMode, setIsNewCategoryMode] = useState(false);
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);

  // Fetch real categories from Laravel API on modal mount
  useEffect(() => {
    if (isOpen) {
      setIsLoadingCategories(true);
      campaignService.getCategories()
        .then((cats) => {
          if (Array.isArray(cats) && cats.length > 0) {
            setCategoriesList(cats);
            if (campaignToEdit) {
              const matched = cats.find(
                (c) => c.category_name.toLowerCase() === (campaignToEdit.category || '').toLowerCase()
              );
              if (matched) {
                setSelectedCategoryId(matched.id);
                setCategoryName(matched.category_name);
                setIsNewCategoryMode(false);
              } else {
                setSelectedCategoryId('new');
                setCategoryName(campaignToEdit.category || '');
                setIsNewCategoryMode(true);
              }
            } else {
              setSelectedCategoryId(cats[0].id);
              setCategoryName(cats[0].category_name);
              setIsNewCategoryMode(false);
            }
          } else {
            // Database categories kosong di database produksi (tanpa seeder)
            setCategoriesList([]);
            setSelectedCategoryId('new');
            setIsNewCategoryMode(true);
            if (campaignToEdit?.category) {
              setCategoryName(campaignToEdit.category);
            } else {
              setCategoryName('');
            }
          }
        })
        .catch((err) => {
          console.warn('Gagal mengambil kategori dari backend Laravel:', err);
          setCategoriesList([]);
          setSelectedCategoryId('new');
          setIsNewCategoryMode(true);
        })
        .finally(() => {
          setIsLoadingCategories(false);
        });
    }
  }, [isOpen, campaignToEdit]);

  // Support pressing Escape to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleResetAndClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const [locationCity, setLocationCity] = useState(currentUser?.city || 'Bandung');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage('Ukuran file foto maksimal 5 MB.');
        return;
      }
      setImageFile(file);
      setRemoveExistingImage(false);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      setErrorMessage(null);
    }
  };

  // Mode Dana fields
  const [targetFundsStr, setTargetFundsStr] = useState('25000000');
  const [deadlineDays, setDeadlineDays] = useState(30);
  const [donationDeadline, setDonationDeadline] = useState(() => {
    const future = new Date();
    future.setDate(future.getDate() + 30);
    return future.toISOString().split('T')[0];
  });

  // Mode Relawan fields
  const [targetVolunteersStr, setTargetVolunteersStr] = useState('20');
  const [activityDate, setActivityDate] = useState(() => {
    // Default: 1 minggu ke depan (YYYY-MM-DD)
    const future = new Date();
    future.setDate(future.getDate() + 7);
    return future.toISOString().split('T')[0];
  });
  const [eventTime, setEventTime] = useState('08:00 - 16:00 WIB');
  const [tasksStr, setTasksStr] = useState('Distribusi bantuan, Membantu di posko evakuasi');

  // Jadwal & Misi Pertama (Wajib saat membuat kampanye baru mode relawan / keduanya)
  const [firstMissionTitle, setFirstMissionTitle] = useState('');
  const [firstMissionDate, setFirstMissionDate] = useState(() => {
    const future = new Date();
    future.setDate(future.getDate() + 7);
    return future.toISOString().split('T')[0];
  });
  const [firstMissionStartTime, setFirstMissionStartTime] = useState('08:00');
  const [firstMissionEndTime, setFirstMissionEndTime] = useState('16:00');
  const [firstMissionDescription, setFirstMissionDescription] = useState('');

  // API Interaction States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savingAction, setSavingAction] = useState<'draft' | 'publish' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const formBodyRef = useRef<HTMLDivElement>(null);

  const isVolunteerMode = mode === 'relawan' || mode === 'keduanya';
  const hasExistingSchedules = Boolean(
    campaignToEdit?.schedules && campaignToEdit.schedules.length > 0
  );
  const showFirstMissionBlock =
    isVolunteerMode &&
    (!campaignToEdit ||
      campaignToEdit.status === 'draft' ||
      (campaignToEdit.status === 'rejected' && !hasExistingSchedules));

  const showValidationError = (msg: string) => {
    setErrorMessage(msg);
    formBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      if (campaignToEdit) {
        setTitle(campaignToEdit.title || '');
        setCategoryName(campaignToEdit.category || '');
        setMode(campaignToEdit.mode || 'keduanya');
        setLocationCity(campaignToEdit.locationCity || (currentUser?.city || 'Bandung'));
        setDescription(campaignToEdit.description || '');
        setTargetFundsStr(String(campaignToEdit.targetFunds || 25000000));
        setDonationDeadline(
          campaignToEdit.donationDeadline
            ? String(campaignToEdit.donationDeadline).slice(0, 10)
            : (() => {
                const future = new Date();
                future.setDate(future.getDate() + 30);
                return future.toISOString().split('T')[0];
              })()
        );
        setTargetVolunteersStr(String(campaignToEdit.targetVolunteers || 20));
        setEventTime(campaignToEdit.eventTime || '08:00 - 16:00 WIB');
        if (campaignToEdit.rawActivityDate) {
          setActivityDate(String(campaignToEdit.rawActivityDate).split('T')[0]);
        }
        setTasksStr(
          Array.isArray(campaignToEdit.taskCriteria)
            ? campaignToEdit.taskCriteria.join(', ')
            : 'Distribusi bantuan, Membantu di posko evakuasi'
        );
        setImagePreview(campaignToEdit.imageUrl || null);
        setImageFile(null);
        setRemoveExistingImage(false);

        const defaultDate = campaignToEdit.rawActivityDate
          ? String(campaignToEdit.rawActivityDate).split('T')[0]
          : activityDate;
        const firstSchedule = Array.isArray(campaignToEdit.schedules)
          ? campaignToEdit.schedules[0]
          : undefined;

        if (firstSchedule) {
          setFirstMissionTitle(firstSchedule.title || '');
          setFirstMissionDate(
            firstSchedule.event_date
              ? String(firstSchedule.event_date).slice(0, 10)
              : defaultDate
          );
          setFirstMissionStartTime(
            firstSchedule.start_time ? String(firstSchedule.start_time).slice(0, 5) : '08:00'
          );
          setFirstMissionEndTime(
            firstSchedule.end_time ? String(firstSchedule.end_time).slice(0, 5) : '16:00'
          );
          setFirstMissionDescription(firstSchedule.description_tasks || '');
        } else {
          setFirstMissionTitle('');
          setFirstMissionDate(defaultDate);
          setFirstMissionStartTime('08:00');
          setFirstMissionEndTime('16:00');
          setFirstMissionDescription('');

          if (campaignToEdit.status === 'draft') {
            campaignService
              .getCampaignSchedules(campaignToEdit.id)
              .then((schedules) => {
                if (Array.isArray(schedules) && schedules.length > 0) {
                  const s = schedules[0];
                  setFirstMissionTitle(s.title || '');
                  if (s.event_date) setFirstMissionDate(String(s.event_date).slice(0, 10));
                  if (s.start_time) setFirstMissionStartTime(String(s.start_time).slice(0, 5));
                  if (s.end_time) setFirstMissionEndTime(String(s.end_time).slice(0, 5));
                  setFirstMissionDescription(s.description_tasks || '');
                }
              })
              .catch(() => {});
          }
        }
      } else {
        if (currentUser && currentUser.role !== 'guest') {
          setInitiatorName(currentUser.name);
          if (currentUser.city) setLocationCity(currentUser.city);
        }
        setMode('keduanya');
        setTitle('');
        setDescription('');
        setImageFile(null);
        setImagePreview(null);
        setRemoveExistingImage(false);
        setDonationDeadline(() => {
          const future = new Date();
          future.setDate(future.getDate() + 30);
          return future.toISOString().split('T')[0];
        });
        setFirstMissionTitle('');
        setFirstMissionDate(activityDate);
        setFirstMissionStartTime('08:00');
        setFirstMissionEndTime('16:00');
        setFirstMissionDescription('');
      }
      setErrorMessage(null);
      setIsSubmitting(false);
      setSavingAction(null);
    }
  }, [isOpen, campaignToEdit, currentUser]);

  const handleResetAndClose = () => {
    setErrorMessage(null);
    setTitle('');
    setDescription('');
    setImageFile(null);
    setImagePreview(null);
    setRemoveExistingImage(false);
    setFirstMissionTitle('');
    setFirstMissionStartTime('08:00');
    setFirstMissionEndTime('16:00');
    setFirstMissionDescription('');
    setIsSubmitting(false);
    setSavingAction(null);
    onClose();
  };

  if (!isOpen) return null;

  const handleSave = async (targetStatus: 'draft' | 'pending' | 'active') => {
    if (isSubmitting) return; // Strict Anti Double-Submit
    const isDraftSave = targetStatus === 'draft';

    if (!title.trim()) {
      showValidationError('Silakan isi judul kampanye aksi terlebih dahulu.');
      return;
    }

    const trimmedCatName = categoryName.trim();
    const backendMode = mode === 'dana' ? 'fund_only' : mode === 'relawan' ? 'volunteer_only' : 'both';
    const targetAmount = mode === 'relawan' ? 0 : parseInt(targetFundsStr.replace(/\D/g, '') || '0', 10);
    const targetVolunteers = mode === 'dana' ? 0 : parseInt(targetVolunteersStr.replace(/\D/g, '') || '0', 10);

    if (!isDraftSave) {
      if (!description.trim()) {
        showValidationError('Silakan isi deskripsi & urgensi lapangan kampanye.');
        return;
      }

      if (isNewCategoryMode || selectedCategoryId === 'new' || !selectedCategoryId) {
        if (!trimmedCatName) {
          showValidationError('Silakan isi nama kategori isu kampanye terlebih dahulu.');
          return;
        }
      }

      if ((mode === 'dana' || mode === 'keduanya') && targetAmount <= 0) {
        showValidationError('Target nominal dana harus lebih besar dari Rp 0.');
        return;
      }

      if ((mode === 'dana' || mode === 'keduanya') && !donationDeadline) {
        showValidationError('Batas akhir donasi wajib diisi untuk kampanye berbasis dana.');
        return;
      }

      if (isVolunteerMode && targetVolunteers <= 0) {
        showValidationError('Target kuota relawan minimal 1 orang.');
        return;
      }

      if (showFirstMissionBlock) {
        if (!firstMissionTitle.trim()) {
          showValidationError('Judul misi pertama wajib diisi untuk kampanye relawan.');
          return;
        }
        if (!firstMissionDate) {
          showValidationError('Tanggal kegiatan misi pertama wajib diisi.');
          return;
        }
        if (!firstMissionStartTime || !firstMissionEndTime) {
          showValidationError('Jam mulai dan jam selesai misi pertama wajib diisi.');
          return;
        }
        if (campaignToEdit?.status === 'draft') {
          if (firstMissionEndTime === firstMissionStartTime) {
            showValidationError('Jam selesai misi pertama tidak boleh sama dengan jam mulai.');
            return;
          }
        } else if (firstMissionEndTime <= firstMissionStartTime) {
          showValidationError('Jam selesai misi pertama harus lebih besar dari jam mulai.');
          return;
        }
        if (!firstMissionDescription.trim()) {
          showValidationError('Rincian tugas & SOP relawan untuk misi pertama wajib diisi.');
          return;
        }
      }
    } else if (
      showFirstMissionBlock &&
      firstMissionStartTime &&
      firstMissionEndTime &&
      firstMissionEndTime === firstMissionStartTime &&
      (firstMissionTitle.trim() || firstMissionDescription.trim() || hasExistingSchedules)
    ) {
      showValidationError('Jam selesai misi pertama tidak boleh sama dengan jam mulai.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    setSavingAction(isDraftSave ? 'draft' : 'publish');

    try {
      // 1. Resolusi Kategori: Buat kategori di database jika mengetik baru atau jika daftar kosong
      let finalCategoryId: number | null = typeof selectedCategoryId === 'number' ? selectedCategoryId : null;
      let finalCategoryName = trimmedCatName;

      if ((!finalCategoryId || isNewCategoryMode || selectedCategoryId === 'new') && trimmedCatName) {
        try {
          const createdCat = await campaignService.createCategory(trimmedCatName);
          if (createdCat?.id) {
            finalCategoryId = createdCat.id;
            finalCategoryName = createdCat.category_name;
            setCategoriesList((prev) => {
              if (prev.some((c) => c.id === createdCat.id)) return prev;
              return [...prev, createdCat];
            });
            setSelectedCategoryId(createdCat.id);
          }
        } catch (catErr) {
          console.warn('Gagal membuat kategori via POST /api/categories mandiri:', catErr);
        }
      } else if (finalCategoryId) {
        const found = categoriesList.find((c) => c.id === finalCategoryId);
        if (found) {
          finalCategoryName = found.category_name;
        }
      }

      // 2. Siapkan FormData multipart untuk teks dan file gambar
      const formData = new FormData();
      formData.append('status', targetStatus);
      if (finalCategoryId) {
        formData.append('category_id', String(finalCategoryId));
      }
      if (finalCategoryName) {
        formData.append('category_name', finalCategoryName);
      }
      formData.append('title', title.trim());
      if (description.trim() || !isDraftSave) {
        formData.append('description', description.trim());
      }
      formData.append('campaign_mode', backendMode);
      formData.append('target_amount', String(targetAmount));
      formData.append('target_volunteers', String(targetVolunteers));
      if (locationCity || !isDraftSave) {
        formData.append('location', locationCity);
      }
      if (activityDate) {
        formData.append('activity_date', activityDate);
      } else if (showFirstMissionBlock && firstMissionDate) {
        formData.append('activity_date', firstMissionDate);
      }
      if ((mode === 'dana' || mode === 'keduanya') && donationDeadline) {
        formData.append('donation_deadline', donationDeadline);
      }

      const shouldIncludeFirstMission =
        showFirstMissionBlock &&
        (!isDraftSave ||
          Boolean(
            firstMissionTitle.trim() ||
              firstMissionDescription.trim() ||
              hasExistingSchedules
          ));

      if (shouldIncludeFirstMission) {
        formData.append('first_mission_title', firstMissionTitle.trim());
        formData.append('first_mission_date', firstMissionDate);
        formData.append('first_mission_start_time', firstMissionStartTime);
        formData.append('first_mission_end_time', firstMissionEndTime);
        formData.append('first_mission_description', firstMissionDescription.trim());
      }
      if (imageFile) {
        formData.append('image', imageFile);
      } else if (campaignToEdit && removeExistingImage) {
        formData.append('remove_image', '1');
      }

      // Helper untuk memastikan token otentikasi Sanctum inisiator tersedia
      const ensureAuth = async () => {
        if (getAuthToken()) return true;
        try {
          const loginRes = await api.post('/auth/login', {
            email: 'inisiator@actgiving.com',
            password: 'password123',
          });
          if (loginRes.data?.data?.token) {
            setAuthToken(loginRes.data.data.token);
            return true;
          }
        } catch (loginErr) {
          try {
            const regRes = await api.post('/auth/register', {
              name: initiatorName.trim() || currentUser?.name || 'Inisiator Kemanusiaan',
              email: 'inisiator@actgiving.com',
              password: 'password123',
              password_confirmation: 'password123',
              city_domicile: locationCity || 'Bandung',
            });
            if (regRes.data?.data?.token) {
              setAuthToken(regRes.data.data.token);
              return true;
            }
          } catch (regErr) {
            console.warn('Auto auth inisiator fallback gagal:', regErr);
          }
        }
        return false;
      };

      if (campaignToEdit) {
        formData.append('_method', 'PUT');
        const response = await api.post(`/campaigns/${campaignToEdit.id}`, formData, {
          headers: {
            'Content-Type': undefined as any,
          },
        });

        if (response.data?.data) {
          const updatedCampaign = mapBackendCampaignToFrontend(response.data.data);
          onUpdateCampaign?.(updatedCampaign);
          const successMsg = isDraftSave
            ? 'Draft kampanye berhasil diperbarui.'
            : targetStatus === 'pending'
            ? 'Pengajuan kampanye berhasil dikirim! Status saat ini: Menunggu Persetujuan Admin sebelum tayang ke publik.'
            : 'Perubahan data kampanye berhasil disimpan.';
          onCampaignSuccess?.(successMsg);
          handleResetAndClose();
        } else {
          throw new Error('Gagal memperbarui kampanye pada server.');
        }
      } else {
        await ensureAuth();

        let responseData;
        try {
          responseData = await campaignService.createCampaign(formData);
        } catch (postErr: any) {
          if (postErr.response?.status === 401) {
            const reauthed = await ensureAuth();
            if (reauthed) {
              responseData = await campaignService.createCampaign(formData);
            } else {
              throw postErr;
            }
          } else {
            throw postErr;
          }
        }

        if (responseData?.data) {
          const createdCampaign = mapBackendCampaignToFrontend(responseData.data);
          if ((!createdCampaign.imageUrl || isDummyImageUrl(createdCampaign.imageUrl)) && imageFile && imagePreview) {
            createdCampaign.imageUrl = imagePreview;
          }
          onAddCampaign(createdCampaign);
          const successMsg = isDraftSave
            ? 'Draft kampanye berhasil disimpan.'
            : 'Pengajuan kampanye berhasil dikirim! Status saat ini: Menunggu Persetujuan Admin sebelum tayang ke publik.';
          onCampaignSuccess?.(successMsg);
          handleResetAndClose();
        } else {
          throw new Error('Gagal menyimpan kampanye baru pada server backend.');
        }
      }
    } catch (err: any) {
      console.error('Save campaign error:', err);
      if (err.response?.data?.errors) {
        const errors = err.response.data.errors;
        const firstKey = Object.keys(errors)[0];
        const msg = Array.isArray(errors[firstKey]) ? errors[firstKey][0] : errors[firstKey];
        showValidationError(msg);
      } else if (err.response?.data?.message) {
        showValidationError(err.response.data.message);
      } else if (err instanceof Error) {
        showValidationError(err.message);
      } else if (err.message) {
        showValidationError(err.message);
      } else {
        showValidationError('Gagal menyimpan kampanye. Silakan periksa kembali isian formulir Anda.');
      }
    } finally {
      setIsSubmitting(false);
      setSavingAction(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isEditingActiveCampaign = Boolean(campaignToEdit && campaignToEdit.status === 'active');
    handleSave(isEditingActiveCampaign ? 'active' : 'pending');
  };

  return (
    <div 
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6 animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleResetAndClose();
      }}
    >
      <div 
        className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onMouseDown={(e) => e.stopPropagation()}
      >
        
        {/* Header - Selalu Tampil (Sticky) & Tombol Keluar (X) */}
        <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-slate-50/90 backdrop-blur-xs">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">
              <PlusCircle className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">{campaignToEdit ? 'Perbarui Data Kampanye' : 'Inisiasi Kampanye Aksi'}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate">
              {campaignToEdit ? 'Edit Inisiasi Kampanye Aksi' : 'Buka Galang Aksi Sosial Baru'}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center cursor-pointer touch-manipulation text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            title="Keluar / Tutup Formulir"
            aria-label="Tutup modal buat kampanye"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Authorization Guard: Only Inisiator can open campaigns */}
        {!isAuthorized ? (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-8 space-y-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto shadow-xs">
              <ShieldAlert className="w-8 h-8 text-blue-600" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100/70 border border-blue-200 text-[11px] font-bold text-blue-900 uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5 text-blue-600" />
                Otorisasi Khusus Peran Inisiator
              </div>
              <h3 className="text-lg font-bold text-slate-900 font-sans">
                Hanya Inisiator Terverifikasi yang Berwenang Membuka Aksi
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                Sesuai dengan spesifikasi sistem ActGiving, hak inisiasi dan penggalangan aksi sosial memerlukan autentikasi dengan peran <strong className="text-blue-900">Inisiator</strong> untuk menjamin akuntabilitas penyaluran dan mencegah penipuan.
              </p>
            </div>

            {/* Current Active Role Info */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2.5">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Status Pengguna Anda Saat Ini
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
                    {currentUser?.name ? currentUser.name.charAt(0) : 'G'}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{currentUser?.name || 'Tamu / Belum Login'}</div>
                    <div className="text-[11px] text-slate-500 capitalize">Peran aktif: {currentUser?.role || 'Guest'}</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  Akses Terkunci
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="flex-1 py-3 px-4 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Tutup / Keluar
              </button>
              {onSwitchToInisiator && (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToInisiator();
                    onClose();
                  }}
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Masuk Akun Inisiator</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName === 'INPUT') {
                e.preventDefault();
              }
            }}
            className="flex flex-col flex-1 overflow-hidden min-h-0"
          >
            {/* Scrollable Form Fields */}
            <div ref={formBodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4 text-xs">
              
              {/* Error Notification Banner */}
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
              )}

              {/* Mode Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-2">Pilih Mode Kampanye</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('dana')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                      mode === 'dana'
                        ? 'border-amber-500 bg-amber-50 text-amber-900 font-bold ring-2 ring-amber-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Coins className="w-5 h-5 mx-auto mb-1 text-amber-600" />
                    <div>Hanya Butuh Dana</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('relawan')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                      mode === 'relawan'
                        ? 'border-sky-500 bg-sky-50 text-sky-900 font-bold ring-2 ring-sky-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Users className="w-5 h-5 mx-auto mb-1 text-sky-600" />
                    <div>Hanya Butuh Relawan</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('keduanya')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                      mode === 'keduanya'
                        ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold ring-2 ring-blue-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Heart className="w-5 h-5 mx-auto mb-1 text-blue-600" />
                    <div>Dana & Relawan</div>
                  </button>
                </div>
              </div>

              {/* Upload Foto Banner Kampanye */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <label className="block font-semibold text-slate-700 text-xs">
                  Foto Banner Kampanye <span className="text-slate-400 font-normal">(Maks. 5MB, format JPG/PNG/WebP)</span>
                </label>
                <div className="flex items-center gap-3">
                  {imagePreview ? (
                    <div className="relative w-28 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0 group shadow-xs">
                      <img
                        src={imagePreview}
                        alt="Preview Banner"
                        onError={() => setImagePreview(null)}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          setImagePreview(null);
                          if (campaignToEdit?.imageUrl) {
                            setRemoveExistingImage(true);
                          }
                        }}
                        className="absolute top-1 right-1 p-1 bg-black/70 hover:bg-rose-600 text-white rounded-md transition-colors cursor-pointer"
                        title="Hapus / Ganti Foto"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="w-28 h-20 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shrink-0">
                      <Upload className="w-5 h-5 mb-0.5 text-blue-500" />
                      <span className="text-[10px] font-medium text-slate-500">Pilih Foto</span>
                    </div>
                  )}

                  <div className="flex-1">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs cursor-pointer shadow-xs transition-colors">
                      <Upload className="w-4 h-4 text-blue-600" />
                      <span>{imageFile ? 'Ganti File Foto' : 'Pilih Berkas Foto'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/jpg,image/webp"
                        onChange={handleImageChange}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {imageFile
                        ? `File: ${imageFile.name} (${(imageFile.size / 1024).toFixed(0)} KB)`
                        : 'Unggah foto nyata kegiatan agar kampanye lebih kredibel bagi donatur & relawan.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Judul Kampanye */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Kampanye Aksi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Bantuan Sembako Warga Terdampak Banjir"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors font-medium"
                />
              </div>

              {/* Inisiator & Kategori */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Inisiator / Komunitas</label>
                  <input
                    type="text"
                    value={initiatorName}
                    onChange={(e) => setInitiatorName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-700">
                      Kategori Isu <span className="text-rose-500">*</span>
                    </label>
                    {categoriesList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextMode = !isNewCategoryMode;
                          setIsNewCategoryMode(nextMode);
                          if (!nextMode && categoriesList.length > 0) {
                            setSelectedCategoryId(categoriesList[0].id);
                            setCategoryName(categoriesList[0].category_name);
                          } else {
                            setSelectedCategoryId('new');
                            setCategoryName('');
                          }
                        }}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer underline"
                      >
                        {isNewCategoryMode ? 'Pilih dari daftar' : '+ Kategori Baru'}
                      </button>
                    )}
                  </div>
                  {isNewCategoryMode || categoriesList.length === 0 ? (
                    <div>
                      <input
                        type="text"
                        required
                        value={categoryName}
                        onChange={(e) => {
                          setCategoryName(e.target.value);
                          setSelectedCategoryId('new');
                        }}
                        placeholder="Ketik kategori (misal: Bencana Alam)"
                        className="w-full px-3 py-2 bg-white border border-blue-300 ring-2 ring-blue-500/10 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                      />
                      {categoriesList.length === 0 && (
                        <p className="text-[10px] text-slate-500 mt-1">
                          Belum ada kategori tersedia. Kategori baru akan otomatis dibuat.
                        </p>
                      )}
                    </div>
                  ) : (
                    <select
                      value={selectedCategoryId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'new') {
                          setIsNewCategoryMode(true);
                          setSelectedCategoryId('new');
                          setCategoryName('');
                        } else {
                          const id = Number(val);
                          setSelectedCategoryId(id);
                          const found = categoriesList.find((c) => c.id === id);
                          if (found) setCategoryName(found.category_name);
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                    >
                      {categoriesList.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.category_name}
                        </option>
                      ))}
                      <option value="new">+ Tambah Kategori Baru...</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Kota Kegiatan & Tanggal Pelaksanaan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kota Kegiatan</label>
                  <select
                    value={locationCity}
                    onChange={(e) => setLocationCity(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors text-base sm:text-xs"
                  >
                    {INDONESIAN_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Tanggal Kegiatan</label>
                  <input
                    type="date"
                    value={activityDate}
                    onChange={(e) => setActivityDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors text-base sm:text-xs"
                  />
                </div>
              </div>

              {/* Deskripsi */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Deskripsi & Urgensi Lapangan <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ceritakan kondisi dan kebutuhan nyata di lapangan..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                />
              </div>

              {/* Mode Conditional Inputs: Dana */}
              {(mode === 'dana' || mode === 'keduanya') && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2.5">
                  <span className="font-bold text-amber-900 block">Atribut Penggalangan Dana:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="campaign-target-funds" className="block font-semibold text-slate-700 mb-1">
                        Target Nominal Dana (Rp)
                      </label>
                      <input
                        id="campaign-target-funds"
                        type="number"
                        min={0}
                        step={1000000}
                        inputMode="numeric"
                        value={targetFundsStr}
                        onChange={(e) => setTargetFundsStr(e.target.value)}
                        onWheel={(e) => e.currentTarget.blur()}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 outline-hidden font-bold text-slate-900 transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="campaign-donation-deadline" className="block font-semibold text-slate-700 mb-1">
                        Batas Akhir Donasi <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="campaign-donation-deadline"
                        type="date"
                        min={new Date().toISOString().split('T')[0]}
                        value={donationDeadline}
                        onChange={(e) => setDonationDeadline(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-amber-500 outline-hidden font-medium text-slate-900 transition-colors text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-900/80 leading-relaxed">
                    Terpisah dari jadwal kegiatan relawan. Donasi tetap dapat masuk meskipun melampaui 100% target hingga batas akhir ini berakhir atau ditutup lebih awal oleh inisiator.
                  </p>
                </div>
              )}

              {/* Mode Conditional Inputs: Relawan */}
              {(mode === 'relawan' || mode === 'keduanya') && (
                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2">
                  <span className="font-bold text-sky-900 block">Atribut Kebutuhan Relawan Lapangan:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Target Kuota Relawan (Orang)</label>
                      <input
                        type="number"
                        min={1}
                        value={targetVolunteersStr}
                        onChange={(e) => setTargetVolunteersStr(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-sky-500 outline-hidden font-bold transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Jam Pelaksanaan</label>
                      <input
                        type="text"
                        value={eventTime}
                        onChange={(e) => setEventTime(e.target.value)}
                        placeholder="08:00 - 16:00 WIB"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-sky-500 outline-hidden transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kriteria Keahlian & Tugas Kerja</label>
                    <input
                      type="text"
                      value={tasksStr}
                      onChange={(e) => setTasksStr(e.target.value)}
                      placeholder="Membantu posko, memilah obat, dsb."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-sky-500 outline-hidden transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Jadwal & Misi Pertama (Wajib untuk mode relawan/keduanya saat buat baru atau edit draft tanpa jadwal) */}
              {showFirstMissionBlock && (
                <div className="p-4 bg-blue-50/80 border border-blue-300 rounded-2xl space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-blue-950 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>Jadwal &amp; Misi Pertama (Wajib)</span>
                      </span>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        Misi awal akan otomatis menjadi jadwal lapangan pertama bagi relawan yang mendaftar.
                      </p>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-600 text-white shrink-0">
                      Wajib
                    </span>
                  </div>

                  <div>
                    <label htmlFor="first-mission-title" className="block font-semibold text-slate-700 mb-1">
                      Judul Misi Pertama <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="first-mission-title"
                      type="text"
                      value={firstMissionTitle}
                      onChange={(e) => setFirstMissionTitle(e.target.value)}
                      placeholder="Misal: Briefing & Distribusi Logistik Hari Pertama"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="first-mission-date" className="block font-semibold text-slate-700 mb-1">
                        Tanggal Kegiatan <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="first-mission-date"
                        type="date"
                        value={firstMissionDate}
                        onChange={(e) => setFirstMissionDate(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors text-xs"
                      />
                    </div>

                    <div>
                      <label htmlFor="first-mission-start" className="block font-semibold text-slate-700 mb-1">
                        Jam Mulai <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                        <input
                          id="first-mission-start"
                          type="time"
                          value={firstMissionStartTime}
                          onChange={(e) => setFirstMissionStartTime(e.target.value)}
                          className="w-full pl-8 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="first-mission-end" className="block font-semibold text-slate-700 mb-1">
                        Jam Selesai <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                        <input
                          id="first-mission-end"
                          type="time"
                          value={firstMissionEndTime}
                          onChange={(e) => setFirstMissionEndTime(e.target.value)}
                          className="w-full pl-8 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="first-mission-desc" className="block font-semibold text-slate-700 mb-1">
                      Rincian Tugas &amp; SOP Relawan <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="first-mission-desc"
                      rows={3}
                      value={firstMissionDescription}
                      onChange={(e) => setFirstMissionDescription(e.target.value)}
                      placeholder="Tuliskan rincian tugas lapangan, perlengkapan yang perlu dibawa, dan SOP keselamatan relawan..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-colors"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Footer: Tombol Batal/Keluar, Simpan Draft & Simpan Terbitkan */}
            <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 z-10">
              <button
                type="button"
                onClick={handleResetAndClose}
                disabled={isSubmitting}
                className="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs border border-slate-300 transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <X className="w-4 h-4 text-slate-500" />
                <span>Batal / Keluar</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {(!campaignToEdit || campaignToEdit.status === 'draft') && (
                  <button
                    type="button"
                    onClick={() => handleSave('draft')}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 bg-white hover:bg-slate-100 disabled:bg-slate-100 text-slate-800 font-bold rounded-xl border border-slate-300 shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5 text-xs"
                  >
                    {savingAction === 'draft' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                        <span>Menyimpan Draft...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="w-4 h-4 text-slate-600" />
                        <span>Simpan Draft</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-2 text-xs"
                >
                  {savingAction === 'publish' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {campaignToEdit && campaignToEdit.status === 'active'
                          ? 'Menyimpan...'
                          : 'Mengirim Pengajuan...'}
                      </span>
                    </>
                  ) : (
                    <span>
                      {campaignToEdit && campaignToEdit.status === 'active'
                        ? 'Simpan Perubahan'
                        : 'Ajukan Verifikasi Admin'}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
