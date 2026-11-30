import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Play,
  Wallet,
  Users,
  UsersRound,
  ShieldCheck,
  MapPin,
  HeartHandshake,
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

  // Ekstrak LPJ terverifikasi terbaru & kampanye dengan foto nyata dari database
  const heroMedia = useMemo(() => {
    const lpjList: { lpj: LpjItem; campaign: Campaign; timestamp: number; photo?: string }[] = [];

    (activeCampaigns || [])
      .filter((c) => c && (c.status === 'active' || c.status === 'closed' || c.status === 'completed' || !c.status))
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
              lpj.date;

            const parsed = rawDate ? new Date(rawDate).getTime() : 0;
            const timestamp = !Number.isNaN(parsed) && parsed > 0 ? parsed : Number(lpj.id) || 0;

            const photos = [
              ...(Array.isArray(lpj.activity_photos) ? lpj.activity_photos : []),
              ...(Array.isArray(lpj.activityPhotos) ? lpj.activityPhotos : []),
              ...(Array.isArray(lpj.photos) ? lpj.photos : []),
              lpj.photoUrl,
              lpj.photo_url,
              lpj.receiptUrl,
              lpj.proof_image_url,
            ]
              .map((u) => resolveImageUrl(u))
              .filter((u): u is string => Boolean(u));

            lpjList.push({
              lpj,
              campaign,
              timestamp,
              photo: photos[0] || resolveImageUrl(campaign.imageUrl),
            });
          }
        });
      });

    lpjList.sort((a, b) => b.timestamp - a.timestamp);
    const latestVerifiedWithPhoto = lpjList.find((x) => Boolean(x.photo)) || lpjList[0] || null;
    if (latestVerifiedWithPhoto?.photo) {
      return {
        photoUrl: latestVerifiedWithPhoto.photo,
        title:
          (latestVerifiedWithPhoto.lpj as any)?.judul_kegiatan ||
          latestVerifiedWithPhoto.lpj.title ||
          latestVerifiedWithPhoto.campaign.title,
        location:
          (latestVerifiedWithPhoto.lpj as any)?.lokasi_aksi ||
          latestVerifiedWithPhoto.lpj.fieldLocation ||
          latestVerifiedWithPhoto.campaign.locationCity,
        campaign: latestVerifiedWithPhoto.campaign,
        isLpj: true,
      };
    }

    const campaignWithPhoto = (activeCampaigns || []).find((c) => Boolean(resolveImageUrl(c?.imageUrl)));
    if (campaignWithPhoto) {
      return {
        photoUrl: resolveImageUrl(campaignWithPhoto.imageUrl),
        title: campaignWithPhoto.title,
        location: campaignWithPhoto.locationCity,
        campaign: campaignWithPhoto,
        isLpj: false,
      };
    }

    return null;
  }, [activeCampaigns]);

  useEffect(() => {
    setHeroImgError(false);
  }, [heroMedia?.photoUrl]);

  const hasHeroPhoto = Boolean(heroMedia?.photoUrl && !heroImgError);

  const handlePhotoClick = () => {
    if (!heroMedia?.campaign) return;
    if (heroMedia.isLpj) {
      if (onViewLpj) onViewLpj(heroMedia.campaign);
      else setLocalModalCampaign(heroMedia.campaign);
    } else if (onDetailClick) {
      onDetailClick(heroMedia.campaign);
    }
  };

  // Hitung fallback dinamis dari kampanye bila publicStats belum selesai dimuat (tetap 0 dummy hardcoded)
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
    <section className="relative overflow-hidden bg-gradient-to-b from-[#F4F8FF] via-white to-[#F8FAFC] pt-8 pb-12 lg:pt-12 lg:pb-16">
      {/* Soft organic blue wave accents on top-right background */}
      <div className="absolute -top-24 -right-24 w-[540px] h-[540px] rounded-full bg-[#DBEAFE]/55 blur-3xl pointer-events-none" />
      <div className="absolute top-28 right-1/4 w-72 h-72 rounded-full bg-[#EFF6FF] blur-2xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        {/* ASYMMETRIC TWO-COLUMN HERO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT COLUMN: BADGE, HEADLINE, SUBTITLE, DUAL CTA */}
          <div className="lg:col-span-6 text-left z-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D63ED] text-[11px] font-bold uppercase tracking-wider mb-5">
              <span>DONASI</span>
              <span className="text-blue-400">•</span>
              <span>RELAWAN</span>
              <span className="text-blue-400">•</span>
              <span>TRANSPARANSI</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight leading-[1.15] font-sans">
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

          {/* RIGHT COLUMN: ORGANIC WAVE-MASKED FIELD PHOTO */}
          <div className="lg:col-span-6 relative flex justify-center lg:justify-end">
            {/* Soft blue organic wave shape behind photo */}
            <svg
              viewBox="0 0 600 480"
              className="w-full max-w-[560px] h-auto select-none pointer-events-none absolute -top-6 -right-4 text-[#DBEAFE]/70"
              aria-hidden="true"
            >
              <path
                fill="currentColor"
                d="M110,45 C220,-15 410,5 510,85 C600,158 595,310 510,395 C425,480 235,465 130,415 C25,365 -20,210 30,115 C50,77 75,64 110,45 Z"
              />
            </svg>

            <div
              onClick={handlePhotoClick}
              className={`relative w-full max-w-[560px] aspect-[16/11] overflow-hidden shadow-2xl shadow-blue-950/15 border-4 border-white ${
                heroMedia?.campaign ? 'cursor-pointer group' : ''
              }`}
              style={{
                borderRadius: '38% 18% 28% 36% / 24% 28% 22% 34%',
              }}
              title={heroMedia?.campaign ? 'Klik untuk melihat detail & dokumentasi lapangan' : undefined}
            >
              {hasHeroPhoto ? (
                <>
                  <img
                    src={heroMedia!.photoUrl}
                    alt={heroMedia!.title}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E45]/70 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 pointer-events-none">
                    <div className="bg-[#0B1E45]/80 backdrop-blur-md text-white px-3.5 py-2 rounded-2xl border border-white/15 max-w-[85%]">
                      <div className="flex items-center gap-1.5 text-[11px] text-sky-300 font-semibold">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{heroMedia?.location || 'Indonesia'}</span>
                      </div>
                      <p className="text-xs font-bold line-clamp-1 mt-0.5">{heroMedia?.title}</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#1D63ED] via-[#2563EB] to-[#0B1E45] flex flex-col items-center justify-center p-8 text-center text-white relative">
                  <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]" />
                  <div className="relative z-10 flex flex-col items-center max-w-xs">
                    <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center mb-3 border border-white/20">
                      <HeartHandshake className="w-7 h-7 text-white" />
                    </div>
                    <p className="text-base font-extrabold tracking-tight">Aksi Nyata Terverifikasi</p>
                    <p className="text-xs text-blue-100 mt-1.5 leading-relaxed">
                      Dokumentasi foto kegiatan lapangan &amp; laporan LPJ digital akan tampil otomatis setelah kampanye diverifikasi.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FLOATING 4 METRIC CARDS BAR (100% REAL DATABASE DATA) */}
        <div className="mt-10 lg:mt-12 relative z-20 grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {/* Card 1: Donasi Terkumpul */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-[0_10px_30px_rgba(11,30,69,0.06)] flex items-center gap-3.5 hover:-translate-y-0.5 transition-transform">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div
                className="text-base sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate"
                title={formatRupiah(displayDonationsRp)}
              >
                {isLoadingStats ? '...' : formatRupiah(displayDonationsRp)}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                Donasi Terkumpul
              </p>
            </div>
          </div>

          {/* Card 2: Penerima Manfaat */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-[0_10px_30px_rgba(11,30,69,0.06)] flex items-center gap-3.5 hover:-translate-y-0.5 transition-transform">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <Users className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : formatNumber(displayBeneficiaries)}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                Penerima Manfaat
              </p>
            </div>
          </div>

          {/* Card 3: Relawan Aktif */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-[0_10px_30px_rgba(11,30,69,0.06)] flex items-center gap-3.5 hover:-translate-y-0.5 transition-transform">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <UsersRound className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : formatNumber(displayVolunteers)}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                Relawan Aktif
              </p>
            </div>
          </div>

          {/* Card 4: LPJ Terverifikasi */}
          <div
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-[0_10px_30px_rgba(11,30,69,0.06)] flex items-center gap-3.5 hover:-translate-y-0.5 transition-transform"
            title={`${displayLpjCount} dari ${displayTotalLpj} laporan LPJ terverifikasi`}
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-xl font-extrabold text-[#0B1E45] tracking-tight truncate">
                {isLoadingStats ? '...' : `${displayLpjPct}%`}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                LPJ Terverifikasi
              </p>
            </div>
          </div>
        </div>
      </div>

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
