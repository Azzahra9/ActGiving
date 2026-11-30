import { Campaign, VolunteerRegistrationEntry } from '../types';

export interface SameDayMissionInfo {
  campaignId: string;
  campaignTitle: string;
  missionTitle: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  registrationStatus?: string;
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  hasPartialConflict: boolean;
  conflictReason: string | null;
  conflictingMissionTitle: string | null;
  conflictingTimeRange: string | null;
  conflictingDate: string | null;
  hasSameDayWarning: boolean;
  sameDayMissions: SameDayMissionInfo[];
}

export const parseTimeToMinutes = (time?: string | null): number | null => {
  const trimmed = String(time || '').trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
};

interface TimeWindow {
  date: string;
  startEpochMin: number;
  endEpochMin: number;
  startStr: string;
  endStr: string;
}

const dateToDayNumber = (ymd: string): number | null => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!parts) return null;
  const utcMs = Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  return Math.floor(utcMs / 86400000);
};

export const buildScheduleTimeWindow = (
  eventDate?: string | null,
  startTime?: string | null,
  endTime?: string | null
): TimeWindow | null => {
  const rawDate = String(eventDate || '').trim().slice(0, 10);
  const dayNum = dateToDayNumber(rawDate);
  if (dayNum === null) return null;

  let startMin = parseTimeToMinutes(startTime);
  let endMin = parseTimeToMinutes(endTime);

  if (startMin === null && endMin === null) {
    startMin = 0;
    endMin = 1440;
  } else if (startMin === null) {
    startMin = 0;
    endMin = Math.max(60, endMin ?? 60);
  } else if (endMin === null) {
    endMin = Math.min(1440, startMin + 60);
  } else if (endMin <= startMin) {
    // Dukungan jadwal lintas tengah malam (mis. 22:00 - 02:00)
    endMin += 1440;
  }

  return {
    date: rawDate,
    startEpochMin: dayNum * 1440 + startMin,
    endEpochMin: dayNum * 1440 + endMin,
    startStr: startTime ? String(startTime).trim().slice(0, 5) : '00:00',
    endStr: endTime ? String(endTime).trim().slice(0, 5) : '23:59',
  };
};

const formatDateShort = (ymd: string): string => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!parts) return ymd;
  return `${parts[3]}/${parts[2]}/${parts[1]}`;
};

const INACTIVE_CAMPAIGN_STATUSES = new Set([
  'completed',
  'stopped',
  'rejected',
  'suspended',
  'closed',
  'draft',
]);

export const evaluateCampaignScheduleConflict = (
  targetCampaign: Campaign | null | undefined,
  registrations: VolunteerRegistrationEntry[] = []
): ScheduleConflictResult => {
  if (!targetCampaign) {
    return {
      hasConflict: false,
      hasPartialConflict: false,
      conflictReason: null,
      conflictingMissionTitle: null,
      conflictingTimeRange: null,
      conflictingDate: null,
      hasSameDayWarning: false,
      sameDayMissions: [],
    };
  }

  const targetSchedules = Array.isArray(targetCampaign.schedules)
    ? targetCampaign.schedules
    : [];

  const activeRegs = (registrations || []).filter((reg) => {
    if (!reg || !reg.campaign) return false;
    if (String(reg.campaign_id) === String(targetCampaign.id)) return false;
    const regStatus = String(reg.status || '').toLowerCase();
    if (!['pending', 'accepted', 'approved'].includes(regStatus)) return false;
    const campStatus = String(reg.campaign.status || 'active').toLowerCase();
    return !INACTIVE_CAMPAIGN_STATUSES.has(campStatus);
  });

  let conflictReason: string | null = null;
  let conflictingMissionTitle: string | null = null;
  let conflictingTimeRange: string | null = null;
  let conflictingDate: string | null = null;
  let conflictingScheduleCount = 0;
  const sameDayMap = new Map<string, SameDayMissionInfo>();

  for (const targetSched of targetSchedules) {
    const newWin = buildScheduleTimeWindow(
      targetSched.event_date,
      targetSched.start_time,
      targetSched.end_time
    );
    if (!newWin) continue;

    let thisSchedConflicts = false;

    for (const reg of activeRegs) {
      const existingCamp = reg.campaign;
      const existingSchedules = Array.isArray(existingCamp.schedules)
        ? existingCamp.schedules
        : [];

      for (const existingSched of existingSchedules) {
        const extWin = buildScheduleTimeWindow(
          existingSched.event_date,
          existingSched.start_time,
          existingSched.end_time
        );
        if (!extWin) continue;

        const isOverlapping =
          newWin.startEpochMin < extWin.endEpochMin &&
          newWin.endEpochMin > extWin.startEpochMin;

        const missionTitle = String(
          existingSched.title || existingCamp.title || 'Misi Relawan'
        ).trim();

        if (isOverlapping) {
          thisSchedConflicts = true;
          if (!conflictReason) {
            conflictingMissionTitle = missionTitle;
            conflictingTimeRange = `${extWin.startStr}–${extWin.endStr}`;
            conflictingDate = extWin.date;
            conflictReason = `Jadwal bentrok dengan misi '${missionTitle}' pada ${formatDateShort(
              extWin.date
            )} pukul ${extWin.startStr}–${extWin.endStr} yang sudah Anda ikuti.`;
          }
        } else if (newWin.date === extWin.date) {
          const key = `${existingCamp.id}-${existingSched.id}`;
          sameDayMap.set(key, {
            campaignId: String(existingCamp.id),
            campaignTitle: existingCamp.title,
            missionTitle,
            eventDate: extWin.date,
            startTime: extWin.startStr,
            endTime: extWin.endStr,
            registrationStatus: reg.status,
          });
        }
      }
    }

    if (thisSchedConflicts) {
      conflictingScheduleCount += 1;
    }
  }

  const allTargetSchedulesConflict =
    targetSchedules.length > 0 && conflictingScheduleCount >= targetSchedules.length;
  const hasPartialConflict =
    conflictingScheduleCount > 0 && conflictingScheduleCount < targetSchedules.length;

  // Fallback ke flag dari backend bila daftar pendaftaran lokal belum termuat
  const hasBackendFullConflict =
    activeRegs.length === 0 && Boolean(targetCampaign.has_schedule_conflict);
  if (!conflictReason && hasBackendFullConflict) {
    conflictReason =
      targetCampaign.conflict_reason ||
      'Jadwal misi ini bertabrakan dengan misi lain yang sudah Anda daftari.';
  }

  const finalHasConflict =
    targetSchedules.length > 0 ? allTargetSchedulesConflict : hasBackendFullConflict;

  const sameDayMissions = Array.from(sameDayMap.values());
  const backendSameDayMissions: SameDayMissionInfo[] = Array.isArray(
    targetCampaign.same_day_missions
  )
    ? targetCampaign.same_day_missions.map((m: any) => ({
        campaignId: String(m.campaign_id ?? m.campaignId ?? ''),
        campaignTitle: String(m.campaign_title ?? m.campaignTitle ?? ''),
        missionTitle: String(m.mission_title ?? m.missionTitle ?? 'Misi Relawan'),
        eventDate: String(m.event_date ?? m.eventDate ?? ''),
        startTime: String(m.start_time ?? m.startTime ?? ''),
        endTime: String(m.end_time ?? m.endTime ?? ''),
        registrationStatus: m.registration_status ?? m.registrationStatus,
      }))
    : [];

  const finalSameDayMissions =
    sameDayMissions.length > 0 ? sameDayMissions : backendSameDayMissions;

  return {
    hasConflict: finalHasConflict,
    hasPartialConflict,
    conflictReason: finalHasConflict || hasPartialConflict ? conflictReason : null,
    conflictingMissionTitle,
    conflictingTimeRange,
    conflictingDate,
    hasSameDayWarning:
      !finalHasConflict &&
      (finalSameDayMissions.length > 0 || Boolean(targetCampaign.same_day_warning)),
    sameDayMissions: finalSameDayMissions,
  };
};
