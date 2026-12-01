import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Calendar,
  HeartHandshake,
  ShieldCheck,
  BadgeCheck,
  CheckCircle2,
  Lock,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { Campaign, VolunteerRegistrationEntry, VolunteerRegistrationStatus } from '../types';
import { formatRupiah } from '../utils/format';
import { getDonationDeadlineSummary, resolveImageUrl } from '../services/campaignService';
import { evaluateCampaignScheduleConflict } from '../utils/volunteerScheduleConflict';

interface CampaignCardProps {
  campaign: Campaign;
  volunteerStatus?: VolunteerRegistrationStatus | null;
  volunteerRegistrations?: VolunteerRegistrationEntry[];
  onDonateClick: (campaign: Campaign) => void;
  onVolunteerClick: (campaign: Campaign) => void;
  onGoToVolunteerSchedule?: () => void;
  onViewLpjClick: (campaign: Campaign) => void;
  onDetailClick?: (campaign: Campaign) => void;
  onReportClick?: (campaign: Campaign) => void;
}

export const CampaignCard: React.FC<CampaignCardProps> = ({
  campaign,
  volunteerStatus,
  volunteerRegistrations = [],
  onDonateClick,
  onVolunteerClick,
  onGoToVolunteerSchedule,
  onDetailClick,
}) => {
  const [imgError, setImgError] = useState(false);
  const resolvedImageUrl = resolveImageUrl(campaign?.imageUrl);

  useEffect(() => {
    setImgError(false);
  }, [resolvedImageUrl]);

  if (!campaign) return null;

  const hasImage = Boolean(resolvedImageUrl && !imgError);
  const isDanaMode = campaign.mode === 'dana';
  const isRelawanMode = campaign.mode === 'relawan';
  const isKeduanyaMode = campaign.mode === 'keduanya';
  const isClosed = campaign.status === 'closed' || campaign.status === 'completed';
  const donationSummary = getDonationDeadlineSummary(campaign);

  const fundPercent =
    campaign.targetFunds && campaign.collectedFunds
      ? Math.min(100, Math.round((campaign.collectedFunds / campaign.targetFunds) * 100))
      : 0;

  const volunteerPercent =
    campaign.targetVolunteers && campaign.filledVolunteers
      ? Math.min(100, Math.round((campaign.filledVolunteers / campaign.targetVolunteers) * 100))
      : 0;

  const isVolunteerQuotaFull =
    (campaign.targetVolunteers || 0) > 0 &&
    (campaign.filledVolunteers || 0) >= (campaign.targetVolunteers || 0);
  const scheduleConflict = evaluateCampaignScheduleConflict(campaign, volunteerRegistrations);

  const deadlineFooterLabel = (() => {
    if (isClosed) return 'Kampanye selesai';
    if (isRelawanMode) {
      if (donationSummary.daysLeft !== null && !donationSummary.isExpired) {
        return donationSummary.daysLeft === 0
          ? 'Berakhir hari ini'
          : `Berakhir dalam ${donationSummary.daysLeft} hari`;
      }
      return campaign.eventDate || 'Jadwal aksi terbuka';
    }
    if (donationSummary.isClosedManually) return 'Donasi ditutup';
    if (donationSummary.isExpired) return 'Masa donasi berakhir';
    if (donationSummary.daysLeft !== null) {
      return donationSummary.daysLeft === 0
        ? 'Berakhir hari ini'
        : `Berakhir dalam ${donationSummary.daysLeft} hari`;
    }
    return donationSummary.statusLabel;
  })();

  return (
    <article
      onClick={() => onDetailClick?.(campaign)}
      className={`bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-[0_4px_20px_rgba(11,30,69,0.04)] hover:shadow-[0_14px_34px_rgba(29,99,237,0.12)] hover:border-blue-200 transition-all duration-300 flex flex-col group ${
        onDetailClick ? 'cursor-pointer' : ''
      }`}
    >
      {/* 1. TOP PHOTO WITH CATEGORY & LOCATION BADGES */}
      <div className="relative h-48 sm:h-52 w-full overflow-hidden bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE]">
        {hasImage ? (
          <>
            <img
              src={resolvedImageUrl}
              alt={campaign.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E45]/45 via-transparent to-black/25 pointer-events-none" />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#1D63ED] to-[#0B1E45] text-white/90 p-4">
            <HeartHandshake className="w-10 h-10 mb-1.5 opacity-85" />
            <span className="text-[11px] font-semibold tracking-wide opacity-80">
              {campaign.category}
            </span>
          </div>
        )}

        {/* Top-Left: Dark Translucent Category Pill */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap max-w-[55%]">
          <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#0B1E45]/75 backdrop-blur-md text-white border border-white/15 shadow-xs truncate">
            {campaign.category}
          </span>
        </div>

        {/* Top-Right: Dark Translucent Location Pill */}
        <div className="absolute top-3 right-3 max-w-[42%]">
          <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-[#0B1E45]/75 backdrop-blur-md text-white border border-white/15 inline-flex items-center gap-1 shadow-xs max-w-full">
            <MapPin className="w-3 h-3 text-sky-300 shrink-0" />
            <span className="truncate">{campaign.locationCity}</span>
          </span>
        </div>

        {/* Optional Bottom Status Pill when Closed or Target Exceeded */}
        {(isClosed || ((isDanaMode || isKeduanyaMode) && donationSummary.isTargetExceeded)) && (
          <div className="absolute bottom-2.5 left-3">
            {isClosed ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-600/95 text-white shadow-sm">
                <CheckCircle2 className="w-3 h-3" />
                <span>Selesai / Ditutup</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-400 text-[#0B1E45] shadow-sm">
                <ShieldCheck className="w-3 h-3" />
                <span>Target Terlampaui</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* 2. BODY: TITLE & PROGRESS */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="text-[15px] sm:text-base font-bold text-[#0B1E45] line-clamp-2 leading-snug group-hover:text-[#1D63ED] transition-colors min-h-[2.6rem]">
            {campaign.title}
          </h3>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] min-w-0">
            <span className="font-semibold text-slate-700 truncate">
              {campaign.initiatorName}
            </span>
            {campaign.creator?.is_verified || campaign.isInitiatorVerified ? (
              <span className="inline-flex items-center gap-1 text-blue-600 font-semibold shrink-0">
                <BadgeCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Inisiator Terverifikasi</span>
              </span>
            ) : (
              <span className="text-slate-500 shrink-0">Inisiator</span>
            )}
          </div>
        </div>

        {/* Mode-Specific Progress Bar */}
        <div className="mt-4 space-y-2.5">
          {isRelawanMode ? (
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                <span className="text-slate-400 font-medium inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#1D63ED]" />
                  <span>Kuota Relawan</span>
                </span>
                <span className="font-bold text-[#0B1E45]">
                  {campaign.filledVolunteers || 0} / {campaign.targetVolunteers || 0} Kuota
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1D63ED] rounded-full transition-all duration-500"
                  style={{ width: `${volunteerPercent}%` }}
                />
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5 flex-wrap">
                {donationSummary.isTargetExceeded ? (
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    Target Terlampaui
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 font-medium">
                    {isKeduanyaMode ? 'Dana & Relawan' : 'Terkumpul'}
                  </span>
                )}
                <div className="text-right ml-auto">
                  <span className="font-extrabold text-[#0B1E45]">
                    {formatRupiah(campaign.collectedFunds || 0)}
                  </span>
                  <span className="text-slate-400 font-medium ml-1">
                    / {formatRupiah(campaign.targetFunds || 0)}
                  </span>
                </div>
              </div>

              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1D63ED] rounded-full transition-all duration-500"
                  style={{ width: `${fundPercent}%` }}
                />
              </div>

              {isKeduanyaMode && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-[#1D63ED]" />
                    <span>Relawan: <strong className="text-[#0B1E45]">{campaign.filledVolunteers || 0} / {campaign.targetVolunteers || 0}</strong></span>
                  </span>
                  {volunteerStatus === 'pending' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      ⏳ Menunggu Persetujuan
                    </span>
                  )}
                  {(volunteerStatus === 'accepted' || volunteerStatus === 'approved' || volunteerStatus === 'completed') && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onGoToVolunteerSchedule?.();
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                    >
                      ✓ Terdaftar Relawan
                    </button>
                  )}
                  {volunteerStatus === 'rejected' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                      Pendaftaran Ditolak
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. FOOTER: DEADLINE + OUTLINED PILL BUTTON */}
          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 min-w-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate font-medium">{deadlineFooterLabel}</span>
            </div>

            {isRelawanMode ? (
              volunteerStatus === 'pending' ? (
                <button
                  type="button"
                  disabled
                  onClick={(e) => e.stopPropagation()}
                  className="px-3.5 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-not-allowed shrink-0"
                  title="Pendaftaran Anda sedang ditinjau oleh Inisiator"
                >
                  <span>⏳ Menunggu Persetujuan</span>
                </button>
              ) : volunteerStatus === 'accepted' || volunteerStatus === 'approved' || volunteerStatus === 'completed' ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onGoToVolunteerSchedule?.();
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <span>✓ Sudah Terdaftar (Siap Bertugas)</span>
                </button>
              ) : isClosed || isVolunteerQuotaFull ? (
                <button
                  type="button"
                  disabled
                  onClick={(e) => e.stopPropagation()}
                  className="px-4 py-1.5 rounded-full bg-slate-100 text-slate-400 border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-not-allowed shrink-0"
                >
                  <Lock className="w-3 h-3" />
                  <span>{isClosed ? 'Selesai' : 'Kuota Penuh'}</span>
                </button>
              ) : scheduleConflict.hasConflict ? (
                <button
                  type="button"
                  disabled
                  onClick={(e) => e.stopPropagation()}
                  className="px-3.5 py-1.5 rounded-full bg-rose-50 text-rose-800 border border-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-not-allowed shrink-0"
                  title={scheduleConflict.conflictReason || 'Jadwal bentrok'}
                >
                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                  <span>⚠ Jadwal Bentrok</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onVolunteerClick(campaign);
                  }}
                  title={
                    scheduleConflict.hasSameDayWarning
                      ? 'ℹ Anda memiliki misi lain di tanggal ini (jam berbeda)'
                      : undefined
                  }
                  className="px-4 py-1.5 rounded-full border border-[#1D63ED] text-[#1D63ED] hover:bg-[#1D63ED] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  {scheduleConflict.hasSameDayWarning ? 'Daftar (Misi Lain Hari Sama)' : 'Daftar Jadi Relawan'}
                </button>
              )
            ) : isClosed || !donationSummary.isOpen ? (
              <button
                type="button"
                disabled
                onClick={(e) => e.stopPropagation()}
                className="px-4 py-1.5 rounded-full bg-slate-100 text-slate-400 border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-not-allowed shrink-0"
              >
                <Lock className="w-3 h-3" />
                <span>
                  {isClosed
                    ? 'Selesai'
                    : donationSummary.isClosedManually
                    ? 'Ditutup'
                    : 'Berakhir'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDonateClick(campaign);
                }}
                className="px-4 py-1.5 rounded-full border border-[#1D63ED] text-[#1D63ED] hover:bg-[#1D63ED] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                Donasi Sekarang
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
