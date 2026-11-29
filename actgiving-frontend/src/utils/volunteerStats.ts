import {
  Campaign,
  CampaignSchedule,
  UserProfile,
  VolunteerAttendanceRecord,
  VolunteerStats,
} from '../types';

export interface AcceptedRegistrationEntry {
  status: string;
  campaign: Campaign;
}

export const DEFAULT_VOLUNTEER_STATS: VolunteerStats = {
  scheduledMissionsCount: 0,
  joinedActionsCount: 0,
  contributionHours: 0,
  certificatesCount: 0,
  reputationPoints: 0,
  availableMissionsCount: 0,
};

export const parseDateParts = (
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

export const isScheduleCompleted = (
  eventDateStr?: string,
  endTimeStr?: string
): boolean => {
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

export const getScheduleTimeStatus = (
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

/**
 * Hitung durasi jadwal misi (end_time - start_time) dalam satuan jam.
 */
export const computeScheduleDurationHours = (
  startTime?: string,
  endTime?: string
): number => {
  if (!startTime || !endTime) return 0;
  const startMatch = String(startTime).trim().match(/^(\d{1,2}):(\d{2})/);
  const endMatch = String(endTime).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!startMatch || !endMatch) return 0;

  const startMinutes = parseInt(startMatch[1], 10) * 60 + parseInt(startMatch[2], 10);
  const endMinutes = parseInt(endMatch[1], 10) * 60 + parseInt(endMatch[2], 10);
  if (endMinutes <= startMinutes) return 0;

  return Math.round(((endMinutes - startMinutes) / 60) * 10) / 10;
};

/**
 * Cek presensi spesifik per jadwal misi (campaign_schedule_id === sched.id).
 * Untuk data lama (campaign_schedule_id null), hanya berlaku bila jadwal bukan masa depan.
 */
export const isScheduleAttended = (
  sched: CampaignSchedule,
  attendances: VolunteerAttendanceRecord[]
): boolean => {
  const timeStatus = getScheduleTimeStatus(sched.event_date, sched.end_time);
  if (timeStatus === 'upcoming') {
    return false;
  }

  const schedIdStr = String(sched.id);
  const campIdStr = String(sched.campaign_id);

  const exactMatch = attendances.some(
    (a) =>
      a.campaign_schedule_id != null &&
      String(a.campaign_schedule_id) !== '' &&
      String(a.campaign_schedule_id) === schedIdStr
  );
  if (exactMatch) {
    return true;
  }

  return attendances.some(
    (a) =>
      (a.campaign_schedule_id == null || a.campaign_schedule_id === '') &&
      String(a.campaign_id) === campIdStr
  );
};

export interface ComputeVolunteerDashboardInput {
  campaigns: Campaign[];
  currentUser: UserProfile;
  acceptedRegistrations: AcceptedRegistrationEntry[];
  registeredCampaigns: Campaign[];
  volunteerSchedules: CampaignSchedule[];
  attendances: VolunteerAttendanceRecord[];
}

export interface ComputedVolunteerDashboardResult {
  joinedCampaigns: Campaign[];
  availableVolunteerCampaigns: Campaign[];
  eligibleCertificateCampaigns: Campaign[];
  stats: VolunteerStats;
  getCampaignContributionHours: (campaignId: string) => number;
}

export const computeVolunteerDashboardData = ({
  campaigns,
  currentUser,
  acceptedRegistrations,
  registeredCampaigns,
  volunteerSchedules,
  attendances,
}: ComputeVolunteerDashboardInput): ComputedVolunteerDashboardResult => {
  const acceptedCampaigns = acceptedRegistrations.map((r) => r.campaign);

  const joinedCampaigns =
    acceptedCampaigns.length > 0
      ? acceptedCampaigns
      : campaigns.filter((c) => currentUser.joinedCampaignIds?.includes(c.id));

  const availableVolunteerCampaigns = campaigns.filter(
    (c) =>
      (c.mode === 'relawan' || c.mode === 'keduanya') &&
      !currentUser.joinedCampaignIds?.includes(c.id) &&
      !registeredCampaigns.some((rc) => rc.id === c.id) &&
      c.status !== 'pending_approval' &&
      c.status !== 'rejected'
  );

  // Jadwal misi aktif yang sudah disetujui (sedang berlangsung / Hari-H maupun akan datang / menunggu Hari-H)
  const activeSchedules = volunteerSchedules.filter(
    (s) => getScheduleTimeStatus(s.event_date, s.end_time) !== 'expired'
  );
  const scheduledMissionsCount =
    volunteerSchedules.length > 0 ? activeSchedules.length : acceptedCampaigns.length;

  // Map status pendaftaran per campaign_id
  const regStatusByCampId = new Map<string, string>();
  acceptedRegistrations.forEach((entry) => {
    regStatusByCampId.set(entry.campaign.id, entry.status);
  });

  // Hitung jam kontribusi & misi yang benar-benar dihadiri / selesai
  let totalHours = 0;
  let attendedOrCompletedCount = 0;
  const countedScheduleIds = new Set<string>();
  const hoursByCampaignId = new Map<string, number>();

  volunteerSchedules.forEach((sched) => {
    const timeStatus = getScheduleTimeStatus(sched.event_date, sched.end_time);
    if (timeStatus === 'upcoming') {
      return;
    }

    const campIdStr = String(sched.campaign_id);
    const regStatus = regStatusByCampId.get(campIdStr);
    const attended = isScheduleAttended(sched, attendances);
    const isCompletedReg = regStatus === 'completed';

    if (attended || isCompletedReg) {
      countedScheduleIds.add(String(sched.id));
      attendedOrCompletedCount += 1;

      const durationHours = computeScheduleDurationHours(sched.start_time, sched.end_time);
      totalHours += durationHours;
      hoursByCampaignId.set(
        campIdStr,
        Math.round(((hoursByCampaignId.get(campIdStr) || 0) + durationHours) * 10) / 10
      );
    }
  });

  // Tangani presensi yang mungkin memiliki relasi schedule dari /my-attendances namun tidak ada di volunteerSchedules
  attendances.forEach((att) => {
    if (att.campaign_schedule_id != null && countedScheduleIds.has(String(att.campaign_schedule_id))) {
      return;
    }

    const campIdStr = String(att.campaign_id);
    if (att.schedule) {
      const attStatus = getScheduleTimeStatus(att.schedule.event_date, att.schedule.end_time);
      if (attStatus === 'upcoming') return;

      countedScheduleIds.add(String(att.schedule.id));
      attendedOrCompletedCount += 1;
      const durationHours = computeScheduleDurationHours(
        att.schedule.start_time,
        att.schedule.end_time
      );
      totalHours += durationHours;
      hoursByCampaignId.set(
        campIdStr,
        Math.round(((hoursByCampaignId.get(campIdStr) || 0) + durationHours) * 10) / 10
      );
    } else if (!volunteerSchedules.some((s) => String(s.campaign_id) === campIdStr)) {
      // Data presensi lama tanpa schedule_id pada kampanye tanpa jadwal spesifik
      const matchingReg = acceptedRegistrations.find((r) => r.campaign.id === campIdStr);
      const isFutureCamp =
        matchingReg?.campaign.rawActivityDate &&
        getScheduleTimeStatus(matchingReg.campaign.rawActivityDate) === 'upcoming';
      if (!isFutureCamp && matchingReg) {
        attendedOrCompletedCount += 1;
      }
    }
  });

  const contributionHours = Math.round(totalHours * 10) / 10;
  const reputationPoints = attendedOrCompletedCount * 100;

  // E-Sertifikat: hanya jika pendaftaran disetujui DAN kegiatan selesai + presensi tercatat (atau status completed)
  const eligibleCertificateCampaigns = acceptedRegistrations
    .filter(({ status: regStatus, campaign: camp }) => {
      if (regStatus === 'completed') return true;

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
        return schedulesToCheck.some(
          (s) =>
            isScheduleCompleted(s.event_date, s.end_time) &&
            isScheduleAttended(s, attendances)
        );
      }

      const isCampaignFinished =
        camp.status === 'closed' ||
        (camp.rawActivityDate ? isScheduleCompleted(camp.rawActivityDate) : false);
      const hasCampaignAttendance = attendances.some(
        (a) => String(a.campaign_id) === camp.id
      );

      return isCampaignFinished && hasCampaignAttendance;
    })
    .map((entry) => entry.campaign);

  return {
    joinedCampaigns,
    availableVolunteerCampaigns,
    eligibleCertificateCampaigns,
    stats: {
      scheduledMissionsCount,
      joinedActionsCount: joinedCampaigns.length,
      contributionHours,
      certificatesCount: eligibleCertificateCampaigns.length,
      reputationPoints,
      availableMissionsCount: availableVolunteerCampaigns.length,
    },
    getCampaignContributionHours: (campaignId: string) =>
      hoursByCampaignId.get(campaignId) || 0,
  };
};
