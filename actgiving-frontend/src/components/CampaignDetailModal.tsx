import React, { useState, useEffect } from 'react';
import {
  X,
  MapPin,
  Calendar,
  Clock,
  Users,
  Coins,
  Heart,
  ShieldCheck,
  BadgeCheck,
  CheckCircle2,
  Camera,
  Share2,
  Flag,
  Check,
  Lock,
  AlertTriangle,
  Info
} from 'lucide-react';
import { Campaign, VolunteerRegistrationEntry, VolunteerRegistrationStatus } from '../types';
import { formatRupiah } from '../utils/format';
import campaignService, { getDonationDeadlineSummary, resolveImageUrl } from '../services/campaignService';
import { evaluateCampaignScheduleConflict } from '../utils/volunteerScheduleConflict';

interface CampaignDetailModalProps {
  campaign: Campaign | null;
  isOpen: boolean;
  onClose: () => void;
  volunteerStatus?: VolunteerRegistrationStatus | null;
  volunteerRegistrations?: VolunteerRegistrationEntry[];
  onDonateClick: (campaign: Campaign) => void;
  onVolunteerClick: (campaign: Campaign) => void;
  onGoToVolunteerSchedule?: () => void;
  onViewLpjClick: (campaign: Campaign) => void;
  onReportClick: (campaign: Campaign) => void;
}

export const CampaignDetailModal: React.FC<CampaignDetailModalProps> = ({
  campaign,
  isOpen,
  onClose,
  volunteerStatus,
  volunteerRegistrations = [],
  onDonateClick,
  onVolunteerClick,
  onGoToVolunteerSchedule,
  onViewLpjClick,
  onReportClick,
}) => {
  const [detailedCampaign, setDetailedCampaign] = useState<Campaign | null>(null);
  const [isCopiedShare, setIsCopiedShare] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !campaign) {
      setDetailedCampaign(null);
      setImgError(false);
      return;
    }

    setDetailedCampaign(campaign);
    setIsCopiedShare(false);
    setImgError(false);

    // Muat detail lengkap (termasuk schedules/LPJ) dari backend secara non-blocking
    campaignService
      .getCampaignDetail(campaign.id)
      .then((fresh) => {
        if (fresh) setDetailedCampaign(fresh);
      })
      .catch(() => {
        // Tetap tampilkan data awal dari props jika offline/mock
      });
  }, [isOpen, campaign]);

  if (!isOpen || !campaign) return null;

  const active = detailedCampaign || campaign;
  const resolvedImageUrl = resolveImageUrl(active.imageUrl);
  const hasImage = Boolean(resolvedImageUrl && !imgError);
  const isDanaMode = active.mode === 'dana';
  const isRelawanMode = active.mode === 'relawan';
  const isKeduanyaMode = active.mode === 'keduanya';
  const isClosed = active.status === 'closed' || active.status === 'completed';
  const donationSummary = getDonationDeadlineSummary(active);
  const verifiedLpjCount = (active.lpjReports || []).filter(
    (r) => r && (r.status === 'verified' || r.status === 'sah')
  ).length;
  const totalLpjCount = (active.lpjReports || []).length;
  const extensionLogs = Array.isArray(active.deadlineExtensionLogs) ? active.deadlineExtensionLogs : [];
  const scheduleConflict = evaluateCampaignScheduleConflict(active, volunteerRegistrations);

  const fundPercent =
    active.targetFunds && active.collectedFunds
      ? Math.min(100, Math.round((active.collectedFunds / active.targetFunds) * 100))
      : 0;

  const volunteerPercent =
    active.targetVolunteers && active.filledVolunteers
      ? Math.min(100, Math.round((active.filledVolunteers / active.targetVolunteers) * 100))
      : 0;

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?campaign=${active.id}`;
    const shareText = `Dukung kampanye kebaikan "${active.title}" di ActGiving!`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: active.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Abaikan jika user cancel dialog share bawaan browser
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setIsCopiedShare(true);
      setTimeout(() => setIsCopiedShare(false), 2500);
    } catch {
      // Fallback jika clipboard tidak tersedia
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
      <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-3xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Image */}
        <div
          className={`relative w-full shrink-0 ${
            hasImage ? 'h-52 sm:h-64 bg-slate-100' : 'pt-14 pb-5 bg-slate-100 border-b border-slate-200'
          }`}
        >
          {hasImage && (
            <>
              <img
                src={resolvedImageUrl}
                alt={active.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-black/30 pointer-events-none" />
            </>
          )}

          {/* Top Badges */}
          <div className="absolute top-3.5 left-3.5 right-14 sm:top-4 sm:left-4 sm:right-16 flex flex-wrap items-center gap-1.5 sm:gap-2 z-20">
            <span className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold bg-slate-950/75 backdrop-blur-xs text-white border border-white/10">
              {active.category}
            </span>
            <span className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-brand-blue text-white shadow-sm">
              {isDanaMode
                ? 'Mode: Butuh Dana'
                : isRelawanMode
                ? 'Mode: Butuh Relawan'
                : 'Mode: Dana & Relawan'}
            </span>
            {isClosed ? (
              <span className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-emerald-600 text-white flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Selesai / Ditutup
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-blue-600/90 text-white flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Sedang Berjalan
              </span>
            )}
            {(isDanaMode || isKeduanyaMode) && donationSummary.isTargetExceeded && !isClosed && (
              <span className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-amber-500 text-slate-950 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-900" />
                Target Terlampaui
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Detail Kampanye"
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/70 hover:bg-slate-950 text-white backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Bottom Title on Hero Image */}
          <div
            className={`${
              hasImage ? 'absolute bottom-3.5 inset-x-4 sm:bottom-4 sm:inset-x-5 text-white' : 'px-4 sm:px-5 pt-2 text-slate-900'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 text-xs font-medium mb-1 ${
                hasImage ? 'text-sky-300' : 'text-brand-blue'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{active.locationCity}, Indonesia</span>
            </div>
            <h2 className="text-base sm:text-xl font-bold leading-snug line-clamp-2">
              {active.title}
            </h2>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-6">
          
          {/* Inisiator & Jadwal Singkat */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-brand-blue font-bold text-sm shrink-0">
                {active.initiatorName.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <span>{active.initiatorName}</span>
                  {(active.creator?.is_verified || active.isInitiatorVerified) && (
                    <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                </div>
                <div className={`text-[11px] ${active.creator?.is_verified || active.isInitiatorVerified ? 'text-blue-600 font-semibold' : 'text-slate-500'}`}>
                  {active.creator?.is_verified || active.isInitiatorVerified ? 'Inisiator Terverifikasi' : 'Inisiator'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {active.eventDate && (
                <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
                  <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                  <span>{active.eventDate}</span>
                </span>
              )}
              {active.eventTime && (
                <span className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
                  <Clock className="w-3.5 h-3.5 text-brand-blue" />
                  <span>{active.eventTime}</span>
                </span>
              )}
            </div>
          </div>

          {/* Progress Metrik */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(isDanaMode || isKeduanyaMode) && (
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/70 space-y-3">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-brand-blue" />
                    Total Dana Terkumpul
                  </span>
                  <div className="flex items-center gap-1.5">
                    {donationSummary.isTargetExceeded && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        Target Terlampaui ({Math.round(((active.collectedFunds || 0) / (active.targetFunds || 1)) * 100)}%)
                      </span>
                    )}
                    <span className="font-bold text-brand-blue">{fundPercent}%</span>
                  </div>
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {formatRupiah(active.collectedFunds || 0)}
                  <span className="text-xs font-normal text-slate-500 ml-1.5">
                    dari {formatRupiah(active.targetFunds || 0)}
                  </span>
                </div>
                <div className="w-full bg-white h-2 rounded-full overflow-hidden border border-blue-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      donationSummary.isTargetExceeded ? 'bg-amber-500' : 'bg-brand-blue'
                    }`}
                    style={{ width: `${fundPercent}%` }}
                  />
                </div>

                {/* Masa Donasi & Batas Akhir */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
                  <span className={`font-bold ${
                    donationSummary.isClosedManually
                      ? 'text-rose-700'
                      : donationSummary.isExpired
                      ? 'text-amber-700'
                      : 'text-blue-800'
                  }`}>
                    {donationSummary.statusLabel}
                  </span>
                  {donationSummary.formattedDate && (
                    <span className="text-slate-500">
                      Tenggat: <strong className="text-slate-700">{donationSummary.formattedDate}</strong>
                    </span>
                  )}
                </div>

                {/* Rincian Transparansi Saldo */}
                <div className="bg-white/90 rounded-xl p-3 border border-blue-100 space-y-2 text-[11px]">
                  <div className="font-bold text-slate-800 text-[10px] uppercase tracking-wider">
                    Rincian Transparansi Saldo
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Total Terkumpul</span>
                    <span className="font-bold text-slate-900">{formatRupiah(active.collectedFunds || 0)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>Sudah Dicairkan</span>
                      {donationSummary.approvedDisbursementsCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {donationSummary.approvedDisbursementsCount === 1
                            ? 'Dana Tahap 1 Dicairkan'
                            : `${donationSummary.approvedDisbursementsCount} Tahap Dicairkan`}
                        </span>
                      )}
                      {donationSummary.disbursedAmount > 0 && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                          verifiedLpjCount > 0
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : totalLpjCount > 0
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {verifiedLpjCount > 0
                            ? 'LPJ Terverifikasi'
                            : totalLpjCount > 0
                            ? 'LPJ Menunggu Audit'
                            : 'Belum Ada LPJ'}
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-emerald-700">{formatRupiah(donationSummary.disbursedAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <span className="text-slate-600 font-medium">Sisa Saldo Belum Dicairkan</span>
                    <span className="font-bold text-brand-blue">{formatRupiah(donationSummary.remainingDisbursableAmount)}</span>
                  </div>
                </div>
              </div>
            )}

            {(isRelawanMode || isKeduanyaMode) && (
              <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-600" />
                    Kuota Relawan
                  </span>
                  <span className="font-bold text-sky-700">{volunteerPercent}%</span>
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {active.filledVolunteers || 0} / {active.targetVolunteers || 0}
                  <span className="text-xs font-normal text-slate-500 ml-1.5">Relawan Bergabung</span>
                </div>
                <div className="w-full bg-white h-2 rounded-full overflow-hidden border border-sky-100">
                  <div
                    className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    style={{ width: `${volunteerPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Deskripsi Lengkap */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Detail & Latar Belakang Kampanye
            </h4>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
              {active.description || 'Tidak ada deskripsi tambahan.'}
            </p>
          </div>

          {/* Dokumen LPJ Publik Terverifikasi */}
          {(() => {
            const verifiedReports = (active.lpjReports || []).filter(
              (r) => r && (r.status === 'verified' || r.status === 'sah')
            );
            if (verifiedReports.length === 0) return null;
            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Laporan Pertanggungjawaban (LPJ) Terverifikasi ({verifiedReports.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewLpjClick(active);
                    }}
                    className="text-[11px] font-bold text-brand-blue hover:underline cursor-pointer"
                  >
                    Buka Semua Dokumen LPJ
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {verifiedReports.slice(0, 2).map((lpj) => {
                    const thumb = resolveImageUrl(
                      lpj.photoUrl || lpj.receiptUrl || (lpj.activityPhotos && lpj.activityPhotos[0])
                    );
                    return (
                      <div
                        key={lpj.id}
                        className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 flex items-start gap-3"
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={lpj.title}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-xl object-cover shrink-0 border border-emerald-200 bg-white"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-bold text-slate-900 line-clamp-1">{lpj.title}</div>
                          <div className="text-[11px] text-slate-600 line-clamp-2">{lpj.description}</div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-emerald-800">
                            <span>{lpj.date}</span>
                            {active.mode !== 'relawan' && lpj.realizedAmount > 0 && (
                              <span>• {formatRupiah(lpj.realizedAmount)}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Riwayat Perpanjangan Tenggat Donasi Publik */}
          {extensionLogs.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Riwayat Perpanjangan Tenggat Donasi ({extensionLogs.length}x)</span>
              </h4>
              <div className="space-y-2">
                {extensionLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-amber-50/60 border border-amber-200/80 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-amber-950">
                        Perpanjangan Ke-{log.extension_number || idx + 1}: {log.old_deadline || '-'} → {log.new_deadline}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800">
                        {log.approved_by || 'Disetujui'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      Alasan: {log.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status Pendaftaran Relawan (Jika Sudah Mendaftar) */}
          {(isRelawanMode || isKeduanyaMode) && volunteerStatus && (
            <div
              className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
                volunteerStatus === 'pending'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : volunteerStatus === 'rejected'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              {volunteerStatus === 'pending' ? (
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              ) : volunteerStatus === 'rejected' ? (
                <Lock className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 flex-1">
                <div className="font-bold text-xs sm:text-sm">
                  {volunteerStatus === 'pending'
                    ? '⏳ Status Pendaftaran: Menunggu Persetujuan Inisiator'
                    : volunteerStatus === 'rejected'
                    ? 'Pendaftaran Relawan Ditolak'
                    : '✓ Status Pendaftaran: Disetujui & Siap Bertugas'}
                </div>
                <p className="leading-relaxed opacity-90">
                  {volunteerStatus === 'pending'
                    ? 'Pendaftaran misi Anda telah diterima. Inisiator sedang meninjau profil & keahlian Anda. Anda akan mendapat akses jadwal & QR presensi setelah disetujui.'
                    : volunteerStatus === 'rejected'
                    ? 'Maaf, lamaran Anda pada misi ini belum disetujui inisiator. Anda tetap dapat mengikuti misi sosial lain yang tersedia.'
                    : 'Anda sudah terdaftar resmi pada misi ini. Hadir sesuai tanggal & jam kegiatan untuk melakukan presensi.'}
                </p>
              </div>
            </div>
          )}

          {/* Indikator Bentrok / Hari Sama (Sebelum Tombol Daftar Diklik) */}
          {!isClosed &&
            (isRelawanMode || isKeduanyaMode) &&
            (!volunteerStatus || volunteerStatus === 'rejected' || (volunteerStatus as string) === 'cancelled') &&
            scheduleConflict.hasConflict && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-rose-950">⚠ Jadwal Misi Bertabrakan</div>
                  <p className="leading-relaxed">
                    {scheduleConflict.conflictReason}
                  </p>
                </div>
              </div>
            )}

          {!isClosed &&
            (isRelawanMode || isKeduanyaMode) &&
            (!volunteerStatus || volunteerStatus === 'rejected' || (volunteerStatus as string) === 'cancelled') &&
            !scheduleConflict.hasConflict &&
            scheduleConflict.hasPartialConflict && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-amber-900">
                    ℹ Sebagian Jadwal Misi Bertabrakan
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Kampanye ini memiliki lebih dari satu jadwal misi. Anda masih dapat mendaftar dengan memilih jadwal lain yang tidak bentrok.
                  </p>
                </div>
              </div>
            )}

          {!isClosed &&
            (isRelawanMode || isKeduanyaMode) &&
            (!volunteerStatus || volunteerStatus === 'rejected' || (volunteerStatus as string) === 'cancelled') &&
            !scheduleConflict.hasConflict &&
            scheduleConflict.hasSameDayWarning && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-amber-900">
                    ℹ Anda memiliki misi lain di tanggal ini
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Jam kegiatan tidak bertabrakan, sehingga Anda masih dapat mendaftar pada misi ini:
                    {scheduleConflict.sameDayMissions.length > 0 &&
                      ` (${scheduleConflict.sameDayMissions
                        .map((m) => `${m.missionTitle} ${m.startTime}–${m.endTime}`)
                        .join(', ')})`}
                    .
                  </p>
                </div>
              </div>
            )}

          {/* Action CTA & Tombol Bagikan */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isClosed && (isDanaMode || isKeduanyaMode) && (
                donationSummary.isOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDonateClick(active);
                    }}
                    className="flex-1 min-w-[160px] py-2.5 px-4 bg-brand-blue hover:bg-brand-blue-hover text-white rounded-xl text-xs font-bold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Donasi Sekarang</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex-1 min-w-[160px] py-2.5 px-4 bg-slate-200 text-slate-500 border border-slate-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{donationSummary.isClosedManually ? 'Donasi Ditutup' : 'Masa Donasi Berakhir'}</span>
                  </button>
                )
              )}

              {!isClosed && (isRelawanMode || isKeduanyaMode) && (
                volunteerStatus === 'pending' ? (
                  <button
                    type="button"
                    disabled
                    className="flex-1 min-w-[180px] py-2.5 px-4 bg-amber-50 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>⏳ Menunggu Persetujuan</span>
                  </button>
                ) : volunteerStatus === 'accepted' || volunteerStatus === 'approved' || volunteerStatus === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToVolunteerSchedule?.();
                    }}
                    className="flex-1 min-w-[200px] py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>✓ Sudah Terdaftar (Siap Bertugas)</span>
                  </button>
                ) : scheduleConflict.hasConflict && (!volunteerStatus || volunteerStatus === 'rejected' || (volunteerStatus as string) === 'cancelled') ? (
                  <button
                    type="button"
                    disabled
                    title={scheduleConflict.conflictReason || 'Jadwal misi bertabrakan'}
                    className="flex-1 min-w-[160px] py-2.5 px-4 bg-rose-50 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>⚠ Jadwal Bentrok</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onVolunteerClick(active);
                    }}
                    className="flex-1 min-w-[160px] py-2.5 px-4 bg-white hover:bg-blue-50 text-brand-blue border border-brand-blue rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>Daftar Jadi Relawan</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewLpjClick(active);
                }}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-brand-blue" />
                <span>Lihat LPJ ({active.lpjReports?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isCopiedShare ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Tautan Disalin!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 text-slate-600" />
                    <span>Bagikan</span>
                  </>
                )}
              </button>
            </div>

            {/* Tombol Lapor Kampanye di bagian bawah di bawah tombol Bagikan */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                Menemukan indikasi penipuan atau kampanye fiktif?
              </span>
              <button
                type="button"
                onClick={() => onReportClick(active)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Laporkan Kampanye Ini</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
