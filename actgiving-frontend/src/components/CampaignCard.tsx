import React, { useState, useEffect } from 'react';
import { 
  Heart, 
  MapPin, 
  Calendar, 
  Clock, 
  Users, 
  Coins, 
  FileText, 
  CheckCircle2, 
  ArrowUpRight,
  ShieldCheck,

  Camera,
  Flag,
  Eye,
  Lock
} from 'lucide-react';
import { Campaign } from '../types';
import { formatRupiah } from '../utils/format';
import { getDonationDeadlineSummary, resolveImageUrl } from '../services/campaignService';

interface CampaignCardProps {
  campaign: Campaign;
  onDonateClick: (campaign: Campaign) => void;
  onVolunteerClick: (campaign: Campaign) => void;
  onViewLpjClick: (campaign: Campaign) => void;
  onDetailClick?: (campaign: Campaign) => void;
  onReportClick?: (campaign: Campaign) => void;
}

export const CampaignCard: React.FC<CampaignCardProps> = ({
  campaign,
  onDonateClick,
  onVolunteerClick,
  onViewLpjClick,
  onDetailClick,
  onReportClick
}) => {
  const [imgError, setImgError] = useState(false);
  const resolvedImageUrl = resolveImageUrl(campaign?.imageUrl);

  useEffect(() => {
    setImgError(false);
  }, [resolvedImageUrl]);

  if (!campaign) return null;

  const hasImage = Boolean(resolvedImageUrl && !imgError);

  // Mode-specific calculations
  const isDanaMode = campaign.mode === 'dana';
  const isRelawanMode = campaign.mode === 'relawan';
  const isKeduanyaMode = campaign.mode === 'keduanya';
  const isClosed = campaign.status === 'closed' || campaign.status === 'completed';
  const donationSummary = getDonationDeadlineSummary(campaign);

  const fundPercent = campaign.targetFunds && campaign.collectedFunds 
    ? Math.min(100, Math.round((campaign.collectedFunds / campaign.targetFunds) * 100))
    : 0;

  const volunteerPercent = campaign.targetVolunteers && campaign.filledVolunteers
    ? Math.min(100, Math.round((campaign.filledVolunteers / campaign.targetVolunteers) * 100))
    : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-lg hover:border-slate-300 transition-all duration-300 flex flex-col group">
      
      {/* 1. Thumbnail Image & Floating Badges */}
      <div className="relative h-48 sm:h-52 w-full overflow-hidden bg-slate-100 border-b border-slate-200/70">
        {hasImage && (
          <>
            <img
              src={resolvedImageUrl}
              alt={campaign.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-darkest/60 via-transparent to-black/20 pointer-events-none" />
          </>
        )}

        {/* Top-Left Category Badge (Dark Translucent Pill per Figma) */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-950/70 backdrop-blur-xs text-white border border-white/10 shadow-xs">
            {campaign.category}
          </span>
          {isClosed ? (
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-emerald-600/90 text-white backdrop-blur-xs flex items-center gap-1 shadow-md border border-emerald-400/30">
              <CheckCircle2 className="w-3 h-3 text-emerald-200" />
              Selesai / Ditutup
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-blue-600/85 text-white backdrop-blur-xs flex items-center gap-1 shadow-md border border-blue-400/30">
              <Clock className="w-3 h-3 text-sky-200" />
              Sedang Berjalan
            </span>
          )}
          {(isDanaMode || isKeduanyaMode) && donationSummary.isTargetExceeded && !isClosed && (
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-amber-500/95 text-slate-950 backdrop-blur-xs flex items-center gap-1 shadow-md border border-amber-300/60">
              <ShieldCheck className="w-3 h-3 text-slate-900" />
              Target Terlampaui
            </span>
          )}
        </div>

        {/* Top-Right Location Pin */}
        <div className="absolute top-3 right-3">
          <span className="px-2.5 py-1 rounded-md text-[10px] font-medium bg-slate-950/70 backdrop-blur-xs text-white border border-white/10 flex items-center gap-1 shadow-xs">
            <MapPin className="w-3 h-3 text-sky-400" />
            <span>{campaign.locationCity}</span>
          </span>
        </div>

        {/* Bottom Badges on Photo */}
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
          {/* Bottom-Left Mode Badge (Solid Brand Blue) */}
          <div>
            {isDanaMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold bg-brand-blue text-white shadow-md">
                <Coins className="w-3 h-3" />
                Mode: Butuh Dana
              </span>
            )}
            {isRelawanMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold bg-brand-blue text-white shadow-md">
                <Users className="w-3 h-3" />
                Mode: Butuh Relawan
              </span>
            )}
            {isKeduanyaMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold bg-brand-blue text-white shadow-md">
                <Heart className="w-3 h-3" />
                Mode: Dana & Relawan
              </span>
            )}
          </div>

          {/* Bottom-Right Foto LPJ Pill */}
          <button
            onClick={() => onViewLpjClick(campaign)}
            title="Lihat Foto Dokumentasi Kegiatan & Form LPJ"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-medium bg-slate-950/75 hover:bg-brand-blue text-white backdrop-blur-xs border border-white/15 transition-colors shadow-md cursor-pointer"
          >
            <Camera className="w-3 h-3 text-sky-400" />
            <span>Foto LPJ</span>
          </button>
        </div>
      </div>

      {/* 2. Card Content Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Location Pin Line */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-medium text-slate-500">{campaign.locationCity}, Indonesia</span>
            <span>•</span>
            <span className="text-[11px] text-slate-400">{campaign.distanceKm || 3} km</span>
          </div>

          {/* Campaign Title */}
          <h3
            onClick={() => onDetailClick?.(campaign)}
            className={`text-sm sm:text-base font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-brand-blue transition-colors mb-2 ${
              onDetailClick ? 'cursor-pointer' : ''
            }`}
          >
            {campaign.title}
          </h3>

          {/* Description */}
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
            {campaign.description}
          </p>
        </div>

        {/* 3. Progress Metric Indicator */}
        <div className="space-y-3 pt-3 border-t border-slate-100">
          
          {/* Progress Dana */}
          {(isDanaMode || isKeduanyaMode) && (
            <div>
              <div className="flex justify-between items-baseline text-xs mb-1.5">
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {formatRupiah(campaign.collectedFunds || 0)}
                </span>
                <span className="text-slate-400 text-xs">
                  Target {formatRupiah(campaign.targetFunds || 0)}
                </span>
              </div>
              {/* Slim Progress Bar */}
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden flex">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    donationSummary.isTargetExceeded ? 'bg-amber-500' : 'bg-brand-blue'
                  }`}
                  style={{ width: `${fundPercent}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <span className={`font-semibold ${
                  donationSummary.isClosedManually
                    ? 'text-rose-600'
                    : donationSummary.isExpired
                    ? 'text-amber-700'
                    : 'text-slate-600'
                }`}>
                  {donationSummary.statusLabel}
                </span>
                {donationSummary.disbursedAmount > 0 && (
                  <span className="font-medium text-emerald-700">
                    Dicairkan: {formatRupiah(donationSummary.disbursedAmount)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Progress Relawan (if relawan-only mode) */}
          {isRelawanMode && (
            <div>
              <div className="flex justify-between items-baseline text-xs mb-1.5">
                <span className="text-slate-500 text-xs font-medium">Relawan Bergabung</span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {campaign.filledVolunteers || 0} / {campaign.targetVolunteers || 0} Kuota
                </span>
              </div>
              {/* Slim Progress Bar */}
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden flex">
                <div 
                  className="h-full bg-sky-500 rounded-full transition-all duration-500"
                  style={{ width: `${volunteerPercent}%` }}
                />
              </div>
            </div>
          )}

        </div>

        {/* 4. Action Buttons (Clean Figma Styling) */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col gap-2">
          
          {isClosed ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 py-2 px-3 bg-slate-100 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-default">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Kampanye Telah Selesai</span>
              </div>
              <button
                onClick={() => onViewLpjClick(campaign)}
                title="Lihat LPJ Akhir & Dokumentasi Penyaluran"
                className="py-2 px-3 bg-brand-blue hover:bg-brand-blue-hover text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Lihat LPJ</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mode 1: Hanya Butuh Dana */}
              {isDanaMode && (
                <div className="flex items-center gap-2">
                  {donationSummary.isOpen ? (
                    <button
                      onClick={() => onDonateClick(campaign)}
                      className="flex-1 py-2 px-4 bg-brand-blue hover:bg-brand-blue-hover text-white rounded-lg text-xs font-semibold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      Donasi Sekarang
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="flex-1 py-2 px-4 bg-slate-200 text-slate-500 border border-slate-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{donationSummary.isClosedManually ? 'Donasi Ditutup' : 'Masa Donasi Berakhir'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => onViewLpjClick(campaign)}
                    title="Lihat Formulir LPJ Digital & Foto Dokumentasi"
                    className="py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-brand-blue" />
                    <span>Foto LPJ</span>
                  </button>
                </div>
              )}

              {/* Mode 2: Hanya Butuh Relawan */}
              {isRelawanMode && (
                <button
                  onClick={() => onVolunteerClick(campaign)}
                  title="Daftar Akun Baru (Dual-Role) - Relawan"
                  className="w-full py-2.5 px-4 bg-brand-blue hover:bg-brand-blue-hover text-white rounded-lg text-xs font-semibold transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Daftar Jadi Relawan</span>
                </button>
              )}

              {/* Mode 3: Dana & Relawan */}
              {isKeduanyaMode && (
                <div className="grid grid-cols-2 gap-2">
                  {donationSummary.isOpen ? (
                    <button
                      onClick={() => onDonateClick(campaign)}
                      className="py-2 px-3 bg-brand-blue hover:bg-brand-blue-hover text-white rounded-lg text-xs font-semibold transition-colors shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Donasi Sekarang</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="py-2 px-3 bg-slate-200 text-slate-500 border border-slate-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {donationSummary.isClosedManually ? 'Donasi Ditutup' : 'Masa Donasi Berakhir'}
                      </span>
                    </button>
                  )}
                  <button
                    onClick={() => onVolunteerClick(campaign)}
                    title="Daftar Akun Baru (Dual-Role) - Relawan"
                    className="py-2 px-3 bg-white hover:bg-blue-50/60 text-brand-blue border border-brand-blue rounded-lg text-xs font-semibold transition-colors shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Daftar Relawan</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* 5. Bottom Link for LPJ / Dokumentasi Lapangan */}
          <button
            onClick={() => onViewLpjClick(campaign)}
            className="w-full pt-1.5 text-[11px] text-slate-400 hover:text-brand-blue flex items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>
              {isRelawanMode 
                ? 'Lihat Rekapitulasi Rencana Kegiatan & Lokasi' 
                : `Lihat Foto & ${campaign.lpjReports?.length || 1} File Dokumentasi Laporan (LPJ)`}
            </span>
          </button>

          {/* 6. Detail Kampanye & Tombol Laporkan Kampanye Ini (REP-01) */}
          {(onDetailClick || onReportClick) && (
            <div className="pt-2 mt-1 border-t border-slate-100 flex items-center justify-between gap-2">
              {onDetailClick ? (
                <button
                  type="button"
                  onClick={() => onDetailClick(campaign)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-brand-blue flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Detail Kampanye</span>
                </button>
              ) : (
                <span />
              )}

              {onReportClick && (
                <button
                  type="button"
                  onClick={() => onReportClick(campaign)}
                  className="text-[11px] font-medium text-slate-400 hover:text-rose-600 flex items-center gap-1 transition-colors cursor-pointer"
                  title="Laporkan kampanye jika terdapat kejanggalan atau indikasi penipuan"
                >
                  <Flag className="w-3 h-3" />
                  <span>Laporkan Kampanye Ini</span>
                </button>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
