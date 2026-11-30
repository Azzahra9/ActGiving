<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CampaignSchedule extends Model
{
    use HasFactory;

    protected $fillable = [
        'campaign_id',
        'event_date',
        'start_time',
        'end_time',
        'title',
        'description_tasks',
    ];

    protected function casts(): array
    {
        return [
            'event_date' => 'date:Y-m-d',
        ];
    }

    /**
     * Kampanye pemilik jadwal ini.
     */
    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class, 'campaign_id');
    }

    /**
     * Konversi string waktu (HH:MM atau HH:MM:SS) menjadi menit sejak 00:00.
     */
    public static function timeToMinutes(?string $time): ?int
    {
        $trimmed = trim((string) $time);
        if ($trimmed === '' || ! preg_match('/^(\d{1,2}):(\d{2})/', $trimmed, $m)) {
            return null;
        }

        $hours = (int) $m[1];
        $minutes = (int) $m[2];
        if ($hours < 0 || $hours > 23 || $minutes < 0 || $minutes > 59) {
            return null;
        }

        return ($hours * 60) + $minutes;
    }

    /**
     * Bangun jendela waktu absolut & menit harian untuk suatu jadwal misi (mendukung lintas tengah malam).
     */
    public static function buildTimeWindow($eventDate, ?string $startTime, ?string $endTime): ?array
    {
        if (empty($eventDate)) {
            return null;
        }

        try {
            $dateStr = Carbon::parse($eventDate)->format('Y-m-d');
            $dayStart = Carbon::parse($dateStr, 'Asia/Jakarta')->startOfDay();
        } catch (\Throwable $e) {
            return null;
        }

        $startMinutes = self::timeToMinutes($startTime);
        $endMinutes = self::timeToMinutes($endTime);

        if ($startMinutes === null && $endMinutes === null) {
            $startMinutes = 0;
            $endMinutes = 1440;
        } elseif ($startMinutes === null) {
            $startMinutes = 0;
            $endMinutes = max(60, (int) $endMinutes);
        } elseif ($endMinutes === null) {
            $endMinutes = min(1440, $startMinutes + 60);
        } elseif ($endMinutes <= $startMinutes) {
            // Dukungan jadwal lintas tengah malam (contoh 22:00 - 02:00)
            $endMinutes += 1440;
        }

        $startStr = $startTime ? substr(trim((string) $startTime), 0, 5) : '00:00';
        $endStr = $endTime ? substr(trim((string) $endTime), 0, 5) : '23:59';

        return [
            'date' => $dateStr,
            'start_minutes' => $startMinutes,
            'end_minutes' => $endMinutes,
            'start_ts' => $dayStart->copy()->addMinutes($startMinutes)->timestamp,
            'end_ts' => $dayStart->copy()->addMinutes($endMinutes)->timestamp,
            'start_str' => $startStr,
            'end_str' => $endStr,
        ];
    }

    /**
     * Evaluasi apakah jadwal misi pada kampanye target bertabrakan (overlap) atau berada pada tanggal sama
     * dengan pendaftaran relawan aktif (pending/accepted) milik user.
     */
    public static function evaluateUserCampaignSchedule(
        int $userId,
        Campaign $targetCampaign,
        array $statuses = ['pending', 'accepted'],
        ?EloquentCollection $preloadedRegistrations = null,
        string $conflictContext = 'register',
        ?int $targetScheduleId = null
    ): array {
        $registrations = $preloadedRegistrations ?? VolunteerRegistration::with(['campaign.schedules'])
            ->where('user_id', $userId)
            ->whereIn('status', $statuses)
            ->where('campaign_id', '!=', $targetCampaign->id)
            ->whereHas('campaign', function ($q) {
                $q->whereNotIn('status', ['completed', 'stopped', 'rejected', 'suspended', 'closed', 'draft']);
            })
            ->get();

        $targetSchedules = $targetCampaign->relationLoaded('schedules')
            ? $targetCampaign->schedules
            : $targetCampaign->schedules()->get();

        if ($targetScheduleId !== null) {
            $filtered = $targetSchedules->where('id', $targetScheduleId);
            if ($filtered->isNotEmpty()) {
                $targetSchedules = $filtered;
            }
        }

        // Filter out same campaign & inactive campaigns if preloadedRegistrations was passed
        $activeRegs = $registrations->filter(function ($reg) use ($targetCampaign, $statuses) {
            if ((int) $reg->campaign_id === (int) $targetCampaign->id) {
                return false;
            }
            if (! in_array(strtolower((string) $reg->status), $statuses, true)) {
                return false;
            }
            $camp = $reg->campaign;
            if (! $camp) {
                return false;
            }

            return ! in_array(strtolower((string) $camp->status), ['completed', 'stopped', 'rejected', 'suspended', 'closed', 'draft'], true);
        });

        $firstConflict = null;
        $scheduleConflicts = [];
        $sameDayMissions = [];

        foreach ($targetSchedules as $targetSched) {
            $newWin = self::buildTimeWindow($targetSched->event_date, $targetSched->start_time, $targetSched->end_time);
            if (! $newWin) {
                continue;
            }

            foreach ($activeRegs as $reg) {
                $existingCamp = $reg->campaign;
                $existingSchedules = $existingCamp->relationLoaded('schedules')
                    ? $existingCamp->schedules
                    : $existingCamp->schedules()->get();

                foreach ($existingSchedules as $existingSched) {
                    $extWin = self::buildTimeWindow($existingSched->event_date, $existingSched->start_time, $existingSched->end_time);
                    if (! $extWin) {
                        continue;
                    }

                    $isOverlapping = $newWin['start_ts'] < $extWin['end_ts'] && $newWin['end_ts'] > $extWin['start_ts'];

                    if ($isOverlapping) {
                        $missionTitle = trim((string) ($existingSched->title ?: $existingCamp->title ?: 'Misi Relawan'));
                        $dateFormatted = Carbon::parse($extWin['date'])->format('d/m/Y');
                        $reasonMsg = $conflictContext === 'approve'
                            ? "Tidak dapat menyetujui relawan: jadwal bentrok dengan misi '{$missionTitle}' pada {$dateFormatted} pukul {$extWin['start_str']}–{$extWin['end_str']} yang sudah disetujui untuk relawan ini."
                            : "Jadwal bentrok dengan misi '{$missionTitle}' pada {$dateFormatted} pukul {$extWin['start_str']}–{$extWin['end_str']} yang sudah Anda ikuti.";

                        $conflictEntry = [
                            'target_schedule_id' => $targetSched->id,
                            'existing_schedule_id' => $existingSched->id,
                            'existing_campaign_id' => $existingCamp->id,
                            'existing_campaign_title' => $existingCamp->title,
                            'existing_mission_title' => $missionTitle,
                            'registration_status' => $reg->status,
                            'event_date' => $extWin['date'],
                            'start_time' => $extWin['start_str'],
                            'end_time' => $extWin['end_str'],
                            'reason' => $reasonMsg,
                        ];

                        if ($firstConflict === null) {
                            $firstConflict = $conflictEntry;
                        }
                        if (! isset($scheduleConflicts[$targetSched->id])) {
                            $scheduleConflicts[$targetSched->id] = [
                                'has_schedule_conflict' => true,
                                'conflict_reason' => $reasonMsg,
                                'conflict_mission_title' => $missionTitle,
                                'conflict_time' => "{$extWin['start_str']}–{$extWin['end_str']}",
                            ];
                        }
                    } elseif ($newWin['date'] === $extWin['date']) {
                        $missionTitle = trim((string) ($existingSched->title ?: $existingCamp->title ?: 'Misi Relawan'));
                        $key = $existingCamp->id.'-'.$existingSched->id;
                        $sameDayMissions[$key] = [
                            'campaign_id' => $existingCamp->id,
                            'campaign_title' => $existingCamp->title,
                            'schedule_id' => $existingSched->id,
                            'mission_title' => $missionTitle,
                            'event_date' => $extWin['date'],
                            'start_time' => $extWin['start_str'],
                            'end_time' => $extWin['end_str'],
                            'registration_status' => $reg->status,
                        ];
                    }
                }
            }
        }

        $targetCount = $targetSchedules->count();
        $conflictCount = count($scheduleConflicts);
        $allSchedulesConflict = $targetCount > 0 && $conflictCount >= $targetCount;
        $hasPartialConflict = $conflictCount > 0 && $conflictCount < $targetCount;

        return [
            'has_schedule_conflict' => $allSchedulesConflict,
            'has_partial_schedule_conflict' => $hasPartialConflict,
            'conflict_reason' => $firstConflict['reason'] ?? null,
            'conflict' => $firstConflict,
            'same_day_warning' => count($sameDayMissions) > 0,
            'same_day_missions' => array_values($sameDayMissions),
            'schedule_conflicts' => $scheduleConflicts,
        ];
    }
}
