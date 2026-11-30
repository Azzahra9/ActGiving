import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Play,
  Wallet,
  Users,
  UsersRound,
  ShieldCheck,
  MapPin,
  FileText,
  Sparkles,
  Heart,
  Eye,
} from 'lucide-react';
import { Campaign, LpjItem, PublicStats } from '../types';
import { formatRupiah, formatNumber } from '../utils/format';
import { campaignService, resolveImageUrl } from '../services/campaignService';
import { LpjModal } from './LpjModal';

export interface HeroSectionProps {
  campaigns?: Campaign[];
  publicStats?: PublicStats | null;
  totalDonationRp?: number;
  totalVolunteers?: number;
  isLoadingStats?: boolean;
  onViewLpj?: (campaign: Campaign) => void;
  onDetailClick?: (campaign: Campaign) => void;
  onOpenLiveTransparency?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  campaigns: propCampaigns,
  publicStats,
  totalDonationRp = 0,
  totalVolunteers = 0,
  isLoadingStats = false,
  onViewLpj,
  onDetailClick,
  onOpenLiveTransparency,
}) => {
  const [internalCampaigns, setInternalCampaigns] = useState<Campaign[]>([]);
  const [localModalCampaign, setLocalModalCampaign] = useState<Campaign | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    if (propCampaigns === undefined) {
      campaignService
        .getCampaigns()
        .then((data) => {
          if (Array.isArray(data)) {
            setInternalCampaigns(data);
          }
        })
        .catch((err) => {
          console.warn('Gagal memuat kampanye di HeroSection:', err);
        });
    }
  }, [propCampaigns]);

  const activeCampaigns = propCampaigns ?? internalCampaigns;

  // 1. Ekstrak seluruh LPJ berstatus 'verified' atau 'sah', urutkan dari terbaru
  const verifiedLpjs = useMemo(() => {
    const list: {
      lpj: LpjItem;
      campaign: Campaign;
      timestamp: number;
    }[] = [];

    (activeCampaigns || [])
      .filter(
        (camp) =>
          camp &&
          (camp.status === 'active' ||
            camp.status === 'closed' ||
            camp.status === 'completed' ||
            !camp.status)
      )
      .forEach((campaign) => {
        const rawReports = Array.isArray(campaign.lpjReports)
          ? campaign.lpjReports
          : Array.isArray((campaign as any).lpj_reports)
          ? (campaign as any).lpj_reports
          : [];

        rawReports.forEach((lpj: any) => {
          if (!lpj) return;
          if (lpj.status === 'verified' || lpj.status === 'sah') {
            const rawDate =
              lpj.verified_at ||
              lpj.verifiedAt ||
              lpj.report_date ||
              lpj.reportDate ||
              lpj.createdAt ||
              lpj.created_at ||
              lpj.date ||
              lpj.tanggal_kegiatan;

            let timestamp = 0;
            if (rawDate) {
              const parsed = new Date(rawDate).getTime();
              if (!Number.isNaN(parsed)) {
                timestamp = parsed;
              }
            }
            if (!timestamp) {
              const numId = Number(lpj.id);
              if (!Number.isNaN(numId)) timestamp = numId;
            }

            list.push({ lpj, campaign, timestamp });
          }
        });
      });

    list.sort((a, b) => b.timestamp - a.timestamp);
    return list;
  }, [activeCampaigns]);

  const latestEntry = verifiedLpjs[0] || null;
  const latestLpj = latestEntry?.lpj;
  const latestCampaign = latestEntry?.campaign;

  // Fallback jika belum ada LPJ terverifikasi: kampanye aktif terbaru
  const fallbackCampaign = useMemo(() => {
    const actives = (activeCampaigns || []).filter((c) => c && c.status === 'active');
    return actives[0] || (activeCampaigns || [])[0] || null;
  }, [activeCampaigns]);

  // Ekstrak foto kegiatan LPJ terverifikasi atau fallback kampanye
  const rawPhotos = latestLpj
    ? [
        ...(Array.isArray((latestLpj as any).activity_photos) ? (latestLpj as any).activity_photos : []),
        ...(Array.isArray(latestLpj.activityPhotos) ? latestLpj.activityPhotos : []),
        ...(Array.isArray((latestLpj as any).photos) ? (latestLpj as any).photos : []),
        latestLpj.photoUrl,
        (latestLpj as any).photo_url,
        latestLpj.receiptUrl,
        (latestLpj as any).proof_image_url,
      ]
        .map((u) => resolveImageUrl(u))
        .filter((u): u is string => Boolean(u))
    : [];

  const displayPhoto = latestEntry
    ? rawPhotos[0] || resolveImageUrl(latestCampaign?.imageUrl) || undefined
    : resolveImageUrl(fallbackCampaign?.imageUrl) || undefined;

  useEffect(() => {
    setHeroImgError(false);
  }, [displayPhoto]);

  const hasHeroPhoto = Boolean(displayPhoto && !heroImgError);

  const displayTitle =
    (latestLpj as any)?.judul_kegiatan ||
    latestLpj?.title ||
    latestCampaign?.title ||
    'Penyaluran Bantuan Lapangan';

  const displayLocation =
    (latestLpj as any)?.lokasi_aksi ||
    latestLpj?.fieldLocation ||
    (latestLpj as any)?.field_location ||
    (latestLpj as any)?.location ||
    latestCampaign?.locationCity ||
    'Posko Aksi Lapangan';

  const rawDate =
    (latestLpj as any)?.verified_at ||
    latestLpj?.date ||
    latestLpj?.createdAt ||
    (latestLpj as any)?.created_at ||
    (latestLpj as any)?.report_date ||
    (latestLpj as any)?.tanggal_kegiatan;

  let displayDate = 'Terbaru';
  if (rawDate) {
    try {
      const d = new Date(rawDate);
      if (!Number.isNaN(d.getTime())) {
        displayDate = d.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      } else {
        displayDate = String(rawDate);
      }
    } catch {
      displayDate = String(rawDate);
    }
  }

  const totalRealisasi = Number(
    (latestLpj as any)?.total_realisasi ??
      latestLpj?.realizedAmount ??
      (latestLpj as any)?.amount_spent ??
      (latestLpj as any)?.realized_amount ??
      0
  );

  const relawanTerlibat = Number(
    (latestLpj as any)?.relawan_terlibat ??
      latestLpj?.volunteersInvolved ??
      (latestLpj as any)?.volunteers_involved ??
      latestCampaign?.filledVolunteers ??
      0
  );

  const penerimaManfaat = Number(
    (latestLpj as any)?.penerima_manfaat ??
      latestLpj?.beneficiariesCount ??
      (latestLpj as any)?.beneficiaries_count ??
      0
  );

  const handleOpenLpjModal = () => {
    if (!latestCampaign) return;
    if (onViewLpj) {
      onViewLpj(latestCampaign);
    } else {
      setLocalModalCampaign(latestCampaign);
    }
  };

  // Hitung fallback dinamis dari kampanye bila publicStats belum selesai dimuat (tanpa angka dummy)
  const fallbackMetrics = useMemo(() => {
    let totalBeneficiaries = 0;
    let totalLpj = 0;
    let verifiedLpj = 0;

    (activeCampaigns || []).forEach((camp) => {
      const reports = Array.isArray(camp?.lpjReports) ? camp.lpjReports : [];
      totalLpj += reports.length;
      reports.forEach((r) => {
        if (r && (r.status === 'verified' || r.status === 'sah')) {
          verifiedLpj += 1;
          totalBeneficiaries += Number(r.beneficiariesCount || (r as any).beneficiaries_count || 0);
        }
      });
    });

    const pct = totalLpj > 0 ? Math.round((verifiedLpj / totalLpj) * 100) : 0;
    return { totalBeneficiaries, verifiedLpj, totalLpj, pct };
  }, [activeCampaigns]);

  const displayDonationsRp = Math.max(publicStats?.total_donations_rp ?? 0, totalDonationRp);
  const displayBeneficiaries = publicStats?.total_beneficiaries ?? fallbackMetrics.totalBeneficiaries;
  const displayVolunteers = Math.max(publicStats?.total_active_volunteers ?? 0, totalVolunteers);
  const displayLpjPct = publicStats?.verified_lpj_percentage ?? fallbackMetrics.pct;
  const displayLpjCount = publicStats?.verified_lpj_count ?? fallbackMetrics.verifiedLpj;
  const displayTotalLpj = publicStats?.total_lpj_count ?? fallbackMetrics.totalLpj;

  const handleLearnTransparency = () => {
    const el = document.getElementById('transparansi-terpadu');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else if (onOpenLiveTransparency) {
      onOpenLiveTransparency();
    }
  };

  return (
    <section className="relative overflow-hidden bg-[#F8FAFC] pt-8 pb-12 lg:pt-12 lg:pb-16">
      {/* Pola dot-grid abu-abu kebiruan yang sangat halus di atas latar terang bersih */}
      <div
        className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-45 pointer-events-none"
        aria-hidden="true"
      />

      {/* Panel Aksen Biru Tua Gelap (#071530 - #112B63) di Sisi Kanan Hero */}
      <div
        className="hidden lg:block absolute top-0 right-0 w-[44%] xl:w-[43%] h-[84%] bg-gradient-to-br from-[#071530] via-[#0B1E45] to-[#112B63] rounded-bl-[4rem] shadow-2xl shadow-slate-950/20 pointer-events-none overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#1D63ED]/30 blur-3xl" />
        <div className="absolute bottom-8 -left-16 w-64 h-64 rounded-full bg-sky-400/10 blur-2xl" />
        <div className="absolute inset-0 opacity-[0.07] bg-[radial-gradient(#60a5fa_1px,transparent_1px)] [background-size:20px_20px]" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* ========================================================= */}
        {/* HERO TWO-COLUMN: LEFT HEADLINE & RIGHT VERIFIED LPJ CARD  */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* SISI KIRI HERO */}
          <div className="lg:col-span-6 text-left max-w-xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D63ED] text-[11px] font-bold uppercase tracking-wider mb-5 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#1D63ED]" />
              <span>DONASI • RELAWAN • TRANSPARANSI</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[44px] xl:text-[46px] font-extrabold tracking-tight leading-[1.15] font-sans">
              <span className="block text-[#0B1E45]">Setiap Kebaikan Punya Cerita.</span>
              <span className="block text-[#1D63ED] mt-1">Setiap Donasi Punya Bukti.</span>
            </h1>

            <p className="mt-5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
              Salurkan bantuan, bergabung dalam aksi sosial, dan pantau realisasi donasi secara transparan.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <a
                href="#katalog-aksi"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#1D63ED] hover:bg-[#1752C9] text-white text-xs sm:text-sm font-bold shadow-lg shadow-[#1D63ED]/25 transition-all hover:scale-[1.02]"
              >
                <span>Jelajahi Kampanye</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <button
                type="button"
                onClick={handleLearnTransparency}
                className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-white hover:bg-blue-50/70 text-[#0B1E45] text-xs sm:text-sm font-bold border border-slate-200 hover:border-blue-200 shadow-xs transition-all cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center">
                  <Play className="w-3 h-3 fill-[#1D63ED] ml-0.5" />
                </span>
                <span>Pelajari Transparansi</span>
              </button>
            </div>
          </div>

          {/* SISI KANAN HERO: KARTU BERTUMPUK "PENYALURAN TERVERIFIKASI TERKINI" */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end relative">
            <div className="relative w-full max-w-[490px] p-4 sm:p-5 lg:p-0 rounded-3xl bg-gradient-to-br from-[#071530] via-[#0B1E45] to-[#112B63] lg:bg-none">
              {/* Aksen kartu latar miring biru royal di belakang */}
              <div
                className="absolute -top-3 -right-3 sm:-top-4 sm:-right-4 w-full h-full rounded-3xl bg-gradient-to-br from-[#1D63ED]/40 via-[#1D63ED]/20 to-white/5 border border-blue-400/30 transform rotate-2 pointer-events-none hidden lg:block"
                aria-hidden="true"
              />

              {latestEntry && latestCampaign ? (
                /* KARTU UTAMA: PENYALURAN TERVERIFIKASI TERKINI (DATA ASLI LPJ DB) */
                <div className="relative w-full bg-white rounded-3xl border border-slate-100 shadow-2xl shadow-slate-950/25 p-5 sm:p-6 transition-transform duration-300 hover:-translate-y-1">
                  {/* Header Kartu */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#EFF6FF] text-[#1D63ED] border border-[#BFDBFE] uppercase tracking-wider inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1D63ED] shrink-0" />
                      <span>PENYALURAN TERVERIFIKASI TERKINI</span>
                    </span>
                    <span
                      className="text-[11px] sm:text-xs text-slate-400 font-medium truncate max-w-[38%] text-right"
                      title={displayDate}
                    >
                      {displayDate}
                    </span>
                  </div>

                  {/* Foto Kegiatan dengan Badge Lokasi di Pojok Kiri Bawah */}
                  <div
                    onClick={handleOpenLpjModal}
                    className="relative h-48 sm:h-52 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1D63ED] to-[#0B1E45] border border-slate-100 group cursor-pointer"
                    title="Klik untuk melihat bukti foto & kuitansi LPJ digital"
                  >
                    {hasHeroPhoto ? (
                      <>
                        <img
                          src={displayPhoto}
                          alt={displayTitle}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgError(true)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E45]/65 via-transparent to-transparent pointer-events-none" />
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-white text-center">
                        <FileText className="w-9 h-9 mb-2 opacity-85" />
                        <span className="text-xs font-bold">Dokumentasi LPJ Digital Terverifikasi</span>
                      </div>
                    )}

                    {/* Badge Lokasi Gelap Translusen di Pojok Kiri Bawah */}
                    <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0B1E45]/80 backdrop-blur-md text-white text-[11px] font-medium border border-white/15 shadow-xs max-w-[88%]">
                      <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{displayLocation}</span>
                    </div>
                  </div>

                  {/* Judul & Ringkasan Realisasi Dinamis */}
                  <div className="mt-4">
                    <h3
                      onClick={handleOpenLpjModal}
                      className="text-base sm:text-lg font-extrabold text-[#0B1E45] leading-snug line-clamp-2 hover:text-[#1D63ED] cursor-pointer transition-colors"
                      title={displayTitle}
                    >
                      {displayTitle}
                    </h3>

                    <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                      Realisasi LPJ senilai{' '}
                      <strong className="text-[#0B1E45]">{formatRupiah(totalRealisasi)}</strong>
                      {relawanTerlibat > 0 && penerimaManfaat > 0 ? (
                        <>
                          {' '}
                          didistribusikan langsung oleh{' '}
                          <strong className="text-[#0B1E45]">{relawanTerlibat} relawan</strong> untuk{' '}
                          <strong className="text-[#0B1E45]">{penerimaManfaat} warga</strong> terdampak.
                        </>
                      ) : relawanTerlibat > 0 ? (
                        <>
                          {' '}
                          didistribusikan langsung oleh{' '}
                          <strong className="text-[#0B1E45]">{relawanTerlibat} relawan</strong> di lapangan.
                        </>
                      ) : penerimaManfaat > 0 ? (
                        <>
                          {' '}
                          disalurkan untuk{' '}
                          <strong className="text-[#0B1E45]">{penerimaManfaat} warga</strong> terdampak.
                        </>
                      ) : (
                        <> disalurkan secara transparan dan akuntabel di lokasi posko.</>
                      )}
                    </p>

                    {/* Tombol Aksi Kartu */}
                    <button
                      type="button"
                      onClick={handleOpenLpjModal}
                      className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#1D63ED] text-xs font-bold border border-slate-200 hover:border-blue-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#1D63ED]" />
                      <span>Lihat Bukti Foto &amp; Kuitansi LPJ Digital</span>
                    </button>
                  </div>
                </div>
              ) : fallbackCampaign ? (
                /* FALLBACK RAPI KE KAMPANYE AKTIF TERBARU BILA BELUM ADA LPJ TERVERIFIKASI */
                <div className="relative w-full bg-white rounded-3xl border border-slate-100 shadow-2xl shadow-slate-950/25 p-5 sm:p-6 transition-transform duration-300 hover:-translate-y-1">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#EFF6FF] text-[#1D63ED] border border-[#BFDBFE] uppercase tracking-wider inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#1D63ED] shrink-0" />
                      <span>KAMPANYE AKTIF TERBARU</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium truncate max-w-[38%] text-right">
                      {fallbackCampaign.category}
                    </span>
                  </div>

                  <div
                    onClick={() => onDetailClick?.(fallbackCampaign)}
                    className={`relative h-48 sm:h-52 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1D63ED] to-[#0B1E45] border border-slate-100 group ${
                      onDetailClick ? 'cursor-pointer' : ''
                    }`}
                  >
                    {hasHeroPhoto ? (
                      <>
                        <img
                          src={displayPhoto}
                          alt={fallbackCampaign.title}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgError(true)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E45]/65 via-transparent to-transparent pointer-events-none" />
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-white text-center">
                        <Heart className="w-9 h-9 mb-2 opacity-85" />
                        <span className="text-xs font-bold">{fallbackCampaign.category}</span>
                      </div>
                    )}

                    <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0B1E45]/80 backdrop-blur-md text-white text-[11px] font-medium border border-white/15 shadow-xs max-w-[88%]">
                      <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{fallbackCampaign.locationCity}</span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3
                      onClick={() => onDetailClick?.(fallbackCampaign)}
                      className={`text-base sm:text-lg font-extrabold text-[#0B1E45] leading-snug line-clamp-2 hover:text-[#1D63ED] transition-colors ${
                        onDetailClick ? 'cursor-pointer' : ''
                      }`}
                    >
                      {fallbackCampaign.title}
                    </h3>

                    <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                      {fallbackCampaign.mode === 'relawan' ? (
                        <>
                          Saat ini{' '}
                          <strong className="text-[#0B1E45]">
                            {fallbackCampaign.filledVolunteers || 0} / {fallbackCampaign.targetVolunteers || 0} relawan
                          </strong>{' '}
                          telah bergabung dalam aksi lapangan ini.
                        </>
                      ) : (
                        <>
                          Dana terkumpul{' '}
                          <strong className="text-[#0B1E45]">
                            {formatRupiah(fallbackCampaign.collectedFunds || 0)}
                          </strong>{' '}
                          dari target{' '}
                          <strong className="text-[#0B1E45]">
                            {formatRupiah(fallbackCampaign.targetFunds || 0)}
                          </strong>
                          .
                        </>
                      )}
                    </p>

                    <button
                      type="button"
                      onClick={() => onDetailClick?.(fallbackCampaign)}
                      className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#1D63ED] text-xs font-bold border border-slate-200 hover:border-blue-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#1D63ED]" />
                      <span>Lihat Detail Kampanye &amp; Transparansi</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* EMPTY STATE BILA DATABASE BELUM MEMILIKI KAMPANYE */
                <div className="relative w-full bg-white rounded-3xl border border-slate-100 shadow-2xl shadow-slate-950/25 p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#EFF6FF] text-[#1D63ED] border border-[#BFDBFE] uppercase tracking-wider inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1D63ED]" />
                      <span>TRANSPARANSI LPJ DIGITAL</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">100% Terbuka</span>
                  </div>

                  <div className="relative h-48 sm:h-52 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1D63ED] via-[#2563EB] to-[#0B1E45] p-6 flex flex-col items-center justify-center text-center text-white">
                    <Heart className="w-9 h-9 mb-2.5 opacity-90" />
                    <h4 className="text-base font-extrabold">Kawal Penyaluran Kebaikan</h4>
                    <p className="text-xs text-blue-100 mt-1 max-w-xs leading-relaxed">
                      Setiap bantuan dan dokumentasi LPJ lapangan akan tercatat dan tampil transparan di sini.
                    </p>
                  </div>

                  <a
                    href="#katalog-aksi"
                    className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#1D63ED] text-xs font-bold border border-slate-200 hover:border-blue-300 flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>Jelajahi Katalog Kampanye</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* BAR 4 KARTU STATISTIK UTAMA DI BAGIAN BAWAH HERO          */}
        {/* ========================================================= */}
        <div className="mt-10 lg:mt-12 relative z-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Donasi Terkumpul */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-md flex items-center gap-4 hover:-translate-y-0.5 transition-transform">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div
                className="text-lg sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate"
                title={formatRupiah(displayDonationsRp)}
              >
                {isLoadingStats ? '...' : formatRupiah(displayDonationsRp)}
              </div>
              <p className="text-xs text-slate-500 font-medium truncate">Donasi Terkumpul</p>
            </div>
          </div>

          {/* Card 2: Penerima Manfaat */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-md flex items-center gap-4 hover:-translate-y-0.5 transition-transform">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : formatNumber(displayBeneficiaries)}
              </div>
              <p className="text-xs text-slate-500 font-medium truncate">Penerima Manfaat</p>
            </div>
          </div>

          {/* Card 3: Relawan Aktif */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-md flex items-center gap-4 hover:-translate-y-0.5 transition-transform">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <UsersRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : formatNumber(displayVolunteers)}
              </div>
              <p className="text-xs text-slate-500 font-medium truncate">Relawan Aktif</p>
            </div>
          </div>

          {/* Card 4: LPJ Terverifikasi */}
          <div
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-md flex items-center gap-4 hover:-translate-y-0.5 transition-transform"
            title={`${displayLpjCount} dari ${displayTotalLpj} laporan LPJ terverifikasi`}
          >
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : `${displayLpjPct}%`}
              </div>
              <p className="text-xs text-slate-500 font-medium truncate">LPJ Terverifikasi</p>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Fallback jika HeroSection digunakan secara independen tanpa onViewLpj prop */}
      {localModalCampaign && (
        <LpjModal
          campaign={localModalCampaign}
          isOpen={!!localModalCampaign}
          onClose={() => setLocalModalCampaign(null)}
        />
      )}
    </section>
  );
};
