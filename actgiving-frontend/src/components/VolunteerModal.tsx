import React, { useState, useEffect } from 'react';
import { 
  X, Users, Calendar, Clock, MapPin, CheckCircle2, ShieldCheck, 
  Send, AlertCircle, Lock, Eye, EyeOff, UserPlus, ArrowRight, Loader2 
} from 'lucide-react';
import { Campaign, UserProfile, VolunteerRegistrationEntry, VolunteerRegistrationStatus } from '../types';
import api, { setAuthToken } from '../lib/axios';
import { useAuth, mapBackendUserToProfile } from '../context/AuthContext';
import { evaluateCampaignScheduleConflict } from '../utils/volunteerScheduleConflict';

interface VolunteerModalProps {
  campaign: Campaign | null;
  isOpen: boolean;
  onClose: () => void;
  onVolunteerSuccess: (campaignId: string, status?: VolunteerRegistrationStatus) => void;
  currentUser?: UserProfile;
  volunteerRegistrations?: VolunteerRegistrationEntry[];
  onNavigateToDashboard?: () => void;
}

export const VolunteerModal: React.FC<VolunteerModalProps> = ({
  campaign,
  isOpen,
  onClose,
  onVolunteerSuccess,
  currentUser,
  volunteerRegistrations = [],
  onNavigateToDashboard
}) => {
  const { setUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [skills, setSkills] = useState('');
  const [hasAgreed, setHasAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const isGuest = !currentUser || currentUser.role === 'guest';

  useEffect(() => {
    if (isOpen && currentUser && currentUser.role !== 'guest') {
      setFullName(currentUser.name || '');
      setEmail(currentUser.email || '');
      setWhatsapp(currentUser.phone || '');
    }
  }, [isOpen, currentUser]);

  if (!isOpen || !campaign) return null;

  const remainingQuota = (campaign.targetVolunteers || 0) - (campaign.filledVolunteers || 0);
  const scheduleConflict = evaluateCampaignScheduleConflict(campaign, volunteerRegistrations);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAgreed) {
      setErrorMessage('Anda wajib mencentang persetujuan komitmen kehadiran di lokasi.');
      return;
    }
    if (!whatsapp.trim()) {
      setErrorMessage('Nomor WhatsApp aktif wajib diisi untuk koordinasi grup panitia.');
      return;
    }

    if (isGuest) {
      if (!password || password.length < 6) {
        setErrorMessage('Kata sandi minimal terdiri dari 6 karakter.');
        return;
      }
      if (password !== passwordConfirmation) {
        setErrorMessage('Konfirmasi kata sandi tidak cocok dengan kata sandi.');
        return;
      }
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const payload: any = {
        skills: skills.trim() || 'Komitmen hadir di lokasi kegiatan sesuai SOP panitia',
      };

      if (isGuest) {
        payload.name = fullName.trim();
        payload.email = email.trim().toLowerCase();
        payload.phone_whatsapp = whatsapp.trim();
        payload.whatsapp = whatsapp.trim();
        payload.password = password;
        payload.password_confirmation = passwordConfirmation;
      }

      const res = await api.post(`/campaigns/${campaign.id}/volunteer-register`, payload);
      const data = res.data?.data;

      // Simpan sesi relawan & sinkronkan nomor WhatsApp yang diinput
      if (data?.token && data?.user) {
        setAuthToken(data.token);
        localStorage.setItem('actgiving_preferred_role', 'relawan');
        const newProfile = mapBackendUserToProfile(data.user, 'relawan');
        if (!newProfile.phone && whatsapp.trim()) {
          newProfile.phone = whatsapp.trim();
        }
        setUser(newProfile);
      }

      const regStatus: VolunteerRegistrationStatus =
        data?.registration?.status || data?.status || 'pending';

      setIsSuccess(true);
      onVolunteerSuccess(campaign.id, regStatus);
    } catch (err: any) {
      console.error('Pendaftaran relawan gagal:', err);
      const msg = err.response?.data?.message || err.message || 'Gagal mendaftar relawan. Silakan periksa kembali input Anda.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setIsSuccess(false);
    setFullName('');
    setEmail('');
    setWhatsapp('');
    setPassword('');
    setPasswordConfirmation('');
    setShowPassword(false);
    setSkills('');
    setHasAgreed(false);
    setErrorMessage('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
      <div className="relative w-full max-w-[95vw] sm:max-w-xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-blue-50/70">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">
              <UserPlus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">Pendaftaran Akun Relawan &amp; Misi</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate mt-0.5">
              {campaign.title}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
              Pendaftaran resmi untuk bergabung dalam misi sekaligus membuat akun ActGiving Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Tutup modal pendaftaran relawan"
            className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center cursor-pointer touch-manipulation text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {!isSuccess ? (
            <form onSubmit={handleSubmit} className="px-4 py-4 sm:px-6 sm:py-5 space-y-4">
              
              {/* Field Task Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-2">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Sisa Kuota Tersedia:</span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {remainingQuota} Relawan Dibutuhkan
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="font-medium">Jadwal: {campaign.eventDate} ({campaign.eventTime})</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <MapPin className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="font-medium">Titik Lokasi: {campaign.locationCity}</span>
                </div>

                {campaign.taskCriteria && campaign.taskCriteria.length > 0 && (
                  <div className="pt-2 border-t border-slate-200">
                    <span className="font-semibold text-slate-800 block mb-1">Tugas & Kriteria Lapangan:</span>
                    <ul className="space-y-1 pl-4 list-disc text-slate-600">
                      {campaign.taskCriteria.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Informative Banner */}
              {isGuest ? (
                <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-blue-900 leading-relaxed">
                    <span className="font-semibold block text-blue-950">Pembuatan Akun Relawan Otomatis</span>
                    Formulir ini sekaligus mendaftarkan akun relawan resmi Anda di ActGiving. Anda akan langsung masuk ke Dashboard Relawan setelah formulir terkirim.
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs text-emerald-800">
                    Masuk sebagai <strong>{currentUser.name}</strong> ({currentUser.email}). Misi ini akan langsung ditautkan ke akun Anda.
                  </span>
                </div>
              )}

              {/* Input Form */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap Sesuai KTP
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masukkan nama lengkap Anda..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Aktif (Untuk Login & Sertifikat)
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp (Wajib Koordinasi)
                    </label>
                    <input
                      type="tel"
                      required
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="0812xxxxxxx"
                      className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all"
                    />
                  </div>
                </div>

                {/* Password Fields for New Volunteer Registration */}
                {isGuest && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kata Sandi Akun Baru
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter..."
                          className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Konfirmasi Kata Sandi
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={passwordConfirmation}
                          onChange={(e) => setPasswordConfirmation(e.target.value)}
                          placeholder="Ulangi kata sandi..."
                          className="w-full pl-3 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deskripsi Keahlian / Pengalaman Pendukung
                  </label>
                  <textarea
                    rows={2}
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="Misal: Mahasiswa kedokteran, relawan dapur umum, bisa mengemudi mobil..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:border-blue-500 outline-hidden transition-all resize-none"
                  />
                </div>

                {/* Checkbox Komitmen Kehadiran */}
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-50/50 border border-blue-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasAgreed}
                    onChange={(e) => setHasAgreed(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-blue-600 rounded-sm focus:ring-blue-500 border-slate-300"
                  />
                  <span className="text-xs text-slate-700">
                    Saya berkomitmen penuh untuk hadir tepat waktu sesuai jadwal dan mematuhi SOP keselamatan panitia pelaksana.
                  </span>
                </label>

                {errorMessage && (
                  <div className="flex items-center gap-1.5 text-xs text-rose-600 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}
              </div>

                {scheduleConflict.hasConflict ? (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-xs text-rose-900">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">⚠ Jadwal Bentrok</span>
                      <span>{scheduleConflict.conflictReason}</span>
                    </div>
                  </div>
                ) : scheduleConflict.hasSameDayWarning ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">ℹ Anda memiliki misi lain di tanggal ini</span>
                      <span>Jam pelaksanaan tidak bertabrakan sehingga Anda tetap dapat mendaftar.</span>
                    </div>
                  </div>
                ) : null}

              <button
                type="submit"
                disabled={isSubmitting || scheduleConflict.hasConflict}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {scheduleConflict.hasConflict ? (
                  <>
                    <AlertCircle className="w-4 h-4" />
                    <span>⚠ Jadwal Bentrok</span>
                  </>
                ) : isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses Akun & Lamaran...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>{isGuest ? 'Daftarkan Akun & Ajukan Relawan Misi' : 'Kirim Lamaran Relawan Lapangan'}</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Confirmation Success Screen */
            <div className="p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold mb-2">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>⏳ Status: Menunggu Persetujuan Inisiator</span>
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  Pendaftaran Misi Berhasil Dikirim!
                </h3>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                Pendaftaran misi <strong className="text-slate-800">{campaign.title}</strong> untuk akun{' '}
                <strong className="text-slate-800">{email || currentUser?.email}</strong> telah kami terima.
              </p>

              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 text-left space-y-2">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Informasi Status &amp; Langkah Berikutnya:</span>
                </div>
                <p className="text-amber-900 leading-relaxed">
                  Pendaftaran misi berhasil dikirim! Status kamu saat ini:{' '}
                  <strong>Menunggu Persetujuan Inisiator</strong>. Kamu akan mendapat akses jadwal &amp; QR presensi setelah disetujui.
                </p>
                <div className="pt-1 space-y-1 text-[11px] text-amber-800">
                  <div>• Inisiator sedang meninjau profil &amp; keahlianmu ({whatsapp.trim() || currentUser?.phone || 'kontak terdaftar'}).</div>
                  <div>• Pantau status pendaftaranmu di Dashboard Relawan secara berkala.</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToDashboard) {
                      onNavigateToDashboard();
                    } else {
                      handleResetAndClose();
                    }
                  }}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Buka Dashboard Relawan Saya</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Tutup & Kembali
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
