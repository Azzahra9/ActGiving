<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\VolunteerAttendance;
use App\Models\VolunteerRegistration;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VolunteerAttendanceController extends Controller
{
    /**
     * Relawan mencatat kehadirannya pada jadwal misi / kegiatan kampanye.
     * Syarat: pendaftarannya sudah DITERIMA inisiator, kampanye masih aktif,
     * dan jadwal misi sudah memasuki Hari-H (tidak boleh di masa depan).
     * Idempoten: mengirim ulang untuk jadwal yang sama tidak membuat catatan ganda.
     */
    public function store(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'campaign_schedule_id' => 'nullable|integer',
            'schedule_id' => 'nullable|integer',
        ]);

        $scheduleId = $validated['campaign_schedule_id'] ?? $validated['schedule_id'] ?? null;

        $user = $request->user();
        $campaign = Campaign::findOrFail($id);

        if ($campaign->status !== 'active') {
            return response()->json([
                'success' => false,
                'message' => 'Kehadiran hanya dapat dicatat pada kampanye yang sedang aktif.',
            ], 422);
        }

        $accepted = VolunteerRegistration::where('campaign_id', $campaign->id)
            ->where('user_id', $user->id)
            ->whereIn('status', ['accepted', 'approved', 'completed'])
            ->exists();

        if (! $accepted) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum diterima sebagai relawan pada kegiatan ini.',
            ], 403);
        }

        $todayJakarta = Carbon::now('Asia/Jakarta')->format('Y-m-d');

        if ($scheduleId !== null) {
            $schedule = CampaignSchedule::where('id', $scheduleId)
                ->where('campaign_id', $campaign->id)
                ->first();

            if (! $schedule) {
                return response()->json([
                    'success' => false,
                    'message' => 'Jadwal misi tidak ditemukan pada kampanye ini.',
                ], 404);
            }

            $scheduleDate = Carbon::parse($schedule->event_date)->format('Y-m-d');
            if ($scheduleDate > $todayJakarta) {
                return response()->json([
                    'success' => false,
                    'message' => 'Presensi belum dibuka karena jadwal misi ini masih di masa depan (belum memasuki Hari-H).',
                ], 422);
            }

            $attendance = VolunteerAttendance::firstOrCreate(
                [
                    'campaign_id' => $campaign->id,
                    'campaign_schedule_id' => $schedule->id,
                    'user_id' => $user->id,
                ],
                ['checked_in_at' => now()]
            );
        } else {
            if ($campaign->activity_date) {
                $activityDate = Carbon::parse($campaign->activity_date)->format('Y-m-d');
                if ($activityDate > $todayJakarta) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Presensi belum dibuka karena kegiatan masih di masa depan (belum memasuki Hari-H).',
                    ], 422);
                }
            }

            $attendance = VolunteerAttendance::firstOrCreate(
                [
                    'campaign_id' => $campaign->id,
                    'campaign_schedule_id' => null,
                    'user_id' => $user->id,
                ],
                ['checked_in_at' => now()]
            );
        }

        $attendance->load('schedule:id,campaign_id,event_date,start_time,end_time,title');

        return response()->json([
            'success' => true,
            'message' => $attendance->wasRecentlyCreated
                ? 'Kehadiran Anda berhasil dicatat.'
                : 'Kehadiran Anda sudah tercatat sebelumnya.',
            'data' => $attendance,
        ], $attendance->wasRecentlyCreated ? 201 : 200);
    }

    /**
     * Daftar riwayat presensi relawan yang login (termasuk campaign_schedule_id & info jadwal).
     */
    public function mine(Request $request): JsonResponse
    {
        $items = VolunteerAttendance::with('schedule:id,campaign_id,event_date,start_time,end_time,title')
            ->where('user_id', $request->user()->id)
            ->orderByDesc('checked_in_at')
            ->get(['id', 'campaign_id', 'campaign_schedule_id', 'checked_in_at']);

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }
}
