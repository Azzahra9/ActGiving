<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\VolunteerStatusMail;
use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\User;
use App\Models\VolunteerRegistration;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * @group Pendaftaran Relawan
 *
 * Pendaftaran dan seleksi relawan kegiatan kampanye.
 */
class VolunteerRegistrationController extends Controller
{
    /**
     * Daftar sebagai Relawan & Pembuatan Akun Relawan Otomatis
     *
     * Jika user belum login, endpoint ini sekaligus membuat record User baru
     * dengan password yang di-hash, mencatat pendaftaran relawan ke kampanye,
     * dan mengembalikan Sanctum token untuk auto-login ke Dashboard Relawan.
     */
    public function register(Request $request, $campaign_id): JsonResponse
    {
        $campaign = Campaign::findOrFail($campaign_id);

        if ($campaign->status !== 'active') {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye belum aktif atau telah ditutup.',
            ], 422);
        }

        if ($campaign->campaign_mode === 'fund_only') {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye ini hanya penggalangan dana, tidak membuka relawan.',
            ], 422);
        }

        // Resolusi user: dari session Sanctum jika ada token
        $user = $request->user('sanctum') ?? auth('sanctum')->user();
        if (!$user && ($bearerToken = $request->bearerToken())) {
            $pat = PersonalAccessToken::findToken($bearerToken);
            if ($pat && (!$pat->expires_at || $pat->expires_at->isFuture())) {
                $user = $pat->tokenable;
            }
        }

        if (!$user) {
            $validated = $request->validate([
                'name' => 'required|string|max:255',
                'email' => 'required|string|email|max:255',
                'password' => 'required|string|min:6|confirmed',
                'phone_whatsapp' => 'nullable|string|max:20',
                'whatsapp' => 'nullable|string|max:20',
                'skills' => 'nullable|string|max:1000',
                'schedule_id' => 'nullable|integer',
                'campaign_schedule_id' => 'nullable|integer',
            ]);
        } else {
            $validated = $request->validate([
                'skills' => 'nullable|string|max:1000',
                'schedule_id' => 'nullable|integer',
                'campaign_schedule_id' => 'nullable|integer',
            ]);
        }

        $targetScheduleId = isset($validated['schedule_id'])
            ? (int) $validated['schedule_id']
            : (isset($validated['campaign_schedule_id']) ? (int) $validated['campaign_schedule_id'] : null);

        return DB::transaction(function () use ($campaign, $user, $validated, $targetScheduleId) {
            $currentUser = $user;
            $phone = $validated['phone_whatsapp'] ?? $validated['whatsapp'] ?? null;

            if (!$currentUser) {
                // Periksa apakah email sudah ada sebelumnya
                $existingUser = User::where('email', $validated['email'])->first();

                if ($existingUser) {
                    // Validasi kecocokan password jika akun lama
                    if (!Hash::check($validated['password'], $existingUser->password)) {
                        return response()->json([
                            'success' => false,
                            'message' => 'Email ini sudah terdaftar. Silakan masukkan kata sandi yang sesuai atau login terlebih dahulu.',
                        ], 422);
                    }
                    $currentUser = $existingUser;
                    if ($phone && !$currentUser->phone_whatsapp) {
                        $currentUser->phone_whatsapp = $phone;
                        $currentUser->save();
                    }
                } else {
                    // Buat akun User baru secara transaksional
                    $currentUser = User::create([
                        'name' => $validated['name'],
                        'email' => $validated['email'],
                        'password' => Hash::make($validated['password']),
                        'phone_whatsapp' => $phone,
                        'role' => 'user',
                        'is_verified' => false,
                    ]);
                }
            }

            if ($campaign->user_id === $currentUser->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Inisiator tidak dapat mendaftar sebagai relawan pada kampanye sendiri.',
                ], 422);
            }

            // Cek apakah sudah pernah mendaftar aktif (pending / accepted) pada kampanye ini
            $existingReg = VolunteerRegistration::where('campaign_id', $campaign->id)
                ->where('user_id', $currentUser->id)
                ->first();

            if ($existingReg && in_array(strtolower((string) $existingReg->status), ['pending', 'accepted'], true)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Anda sudah terdaftar pada kegiatan kerelawanan ini.',
                ], 409);
            }

            // Validasi Deteksi Bentrok Jadwal Relawan terhadap pendaftaran aktif (pending / accepted)
            $scheduleCheck = CampaignSchedule::evaluateUserCampaignSchedule(
                (int) $currentUser->id,
                $campaign,
                ['pending', 'accepted'],
                null,
                'register',
                $targetScheduleId
            );

            if ($scheduleCheck['has_schedule_conflict']) {
                return response()->json([
                    'success' => false,
                    'message' => $scheduleCheck['conflict_reason'],
                    'conflict' => $scheduleCheck['conflict'],
                ], 422);
            }

            // Catat atau aktifkan ulang pendaftaran misi relawan
            $skillsText = !empty($validated['skills']) ? $validated['skills'] : 'Komitmen hadir di lokasi sesuai SOP panitia';
            if ($existingReg) {
                $existingReg->skills = $skillsText;
                $existingReg->status = 'pending';
                $existingReg->save();
                $registration = $existingReg;
            } else {
                $registration = VolunteerRegistration::create([
                    'campaign_id' => $campaign->id,
                    'user_id' => $currentUser->id,
                    'skills' => $skillsText,
                    'status' => 'pending',
                ]);
            }

            // Terbitkan Sanctum Token untuk auto-login ke Dashboard Relawan
            $token = $currentUser->createToken('auth_token')->plainTextToken;

            return response()->json([
                'success' => true,
                'message' => 'Akun relawan resmi berhasil dibuat dan lamaran misi telah dikirim!',
                'same_day_warning' => $scheduleCheck['same_day_warning'],
                'same_day_missions' => $scheduleCheck['same_day_missions'],
                'data' => [
                    'id' => $registration->id,
                    'status' => $registration->status,
                    'registration' => $registration,
                    'same_day_warning' => $scheduleCheck['same_day_warning'],
                    'same_day_missions' => $scheduleCheck['same_day_missions'],
                    'user' => [
                        'id' => $currentUser->id,
                        'name' => $currentUser->name,
                        'email' => $currentUser->email,
                        'phone_whatsapp' => $currentUser->phone_whatsapp,
                        'city_domicile' => $currentUser->city_domicile,
                        'skills' => $currentUser->skills ?? [],
                        'role' => 'relawan',
                        'is_verified' => $currentUser->is_verified,
                    ],
                    'token' => $token,
                    'token_type' => 'Bearer',
                ],
            ], 201);
        });
    }

    /**
     * Riwayat Pendaftaran Relawan Saya
     *
     * Relawan: Melihat daftar kegiatan kerelawanan yang pernah didaftar.
     */
    public function myRegistrations(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, (int) $request->input('per_page', 10)));
        $registrations = VolunteerRegistration::with([
            'campaign:id,title,description,location,activity_date,status,campaign_mode,target_volunteers,current_volunteers,image_url,user_id,category_id',
            'campaign.category:id,category_name',
            'campaign.user:id,name,phone_whatsapp,email',
            'campaign.schedules'
        ])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $registrations,
        ]);
    }

    /**
     * Resolusi user terautentikasi (Sanctum / Bearer)
     */
    protected function resolveAuthUser(Request $request): ?User
    {
        // Utamakan resolusi dari Bearer Token spesifik pada request saat ini
        if ($bearerToken = $request->bearerToken()) {
            $pat = PersonalAccessToken::findToken($bearerToken);
            if ($pat && (!$pat->expires_at || $pat->expires_at->isFuture())) {
                return $pat->tokenable;
            }
        }

        return $request->user('sanctum') ?? auth('sanctum')->user() ?? $request->user();
    }

    /**
     * Daftar Semua Pendaftar Relawan untuk Inisiator (FR Inisiator)
     *
     * Inisiator: Mendapatkan daftar seluruh relawan yang mendaftar ke kampanye miliknya.
     */
    public function initiatorVolunteers(Request $request): JsonResponse
    {
        $user = $this->resolveAuthUser($request);

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated. Silakan masuk terlebih dahulu.',
            ], 401);
        }

        // Resolusi ID kampanye milik inisiator yang sedang login
        if ($user->role === 'admin') {
            $campaignIds = Campaign::pluck('id');
        } else {
            $campaignIds = Campaign::where('user_id', $user->id)->pluck('id');
        }

        if ($campaignIds->isEmpty()) {
            return response()->json([
                'success' => true,
                'data' => [],
            ]);
        }

        $registrations = VolunteerRegistration::with([
            'campaign:id,title,location,activity_date,status,user_id',
            'user:id,name,email,phone_whatsapp,city_domicile'
        ])
            ->whereIn('campaign_id', $campaignIds)
            ->latest()
            ->get();

        // Kehadiran relawan (kunci: "campaign_id-user_id") untuk ditampilkan ke inisiator
        $attendanceMap = \App\Models\VolunteerAttendance::whereIn('campaign_id', $campaignIds)
            ->get()
            ->keyBy(fn ($a) => $a->campaign_id.'-'.$a->user_id);

        $formatted = $registrations->map(function ($r) use ($attendanceMap) {
            $attendance = $attendanceMap->get($r->campaign_id.'-'.$r->user_id);

            return [
                'id' => $r->id,
                'campaign_id' => $r->campaign_id,
                'attended' => (bool) $attendance,
                'checked_in_at' => $attendance?->checked_in_at?->toISOString(),
                'campaignTitle' => $r->campaign?->title ?? 'Kampanye Sosial',
                'user_id' => $r->user_id,
                'name' => $r->user?->name ?? 'Relawan Terdaftar',
                'email' => $r->user?->email ?? '-',
                'phone' => $r->user?->phone_whatsapp ?? '-',
                'city' => $r->user?->city_domicile ?? 'Indonesia',
                'skills' => $r->skills,
                'status' => $r->status,
                'created_at' => $r->created_at?->toISOString() ?? now()->toISOString(),
                'user' => $r->user,
                'campaign' => $r->campaign,
            ];
        });

        return response()->json([
            'success' => true,
            'data' => $formatted,
        ]);
    }

    /**
     * Daftar Pelamar Relawan per Kampanye (Inisiator)
     *
     * Inisiator: Melihat daftar pelamar relawan pada kampanyenya.
     */
    public function getCampaignRegistrations(Request $request, $campaign_id): JsonResponse
    {
        $user = $this->resolveAuthUser($request);

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated. Silakan masuk terlebih dahulu.',
            ], 401);
        }

        $campaign = Campaign::findOrFail($campaign_id);

        // Hanya pemilik kampanye atau admin yang berhak melihat daftar relawan kampanye ini
        if ((int) $campaign->user_id !== (int) $user->id && $user->role !== 'admin') {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda bukan inisiator kampanye ini.',
            ], 403);
        }

        $registrations = VolunteerRegistration::with('user:id,name,email,phone_whatsapp,city_domicile')
            ->where('campaign_id', $campaign->id)
            ->latest()
            ->get();

        $formatted = $registrations->map(function ($r) use ($campaign) {
            return [
                'id' => $r->id,
                'campaign_id' => $r->campaign_id,
                'campaignTitle' => $campaign->title,
                'user_id' => $r->user_id,
                'name' => $r->user?->name ?? 'Relawan Terdaftar',
                'email' => $r->user?->email ?? '-',
                'phone' => $r->user?->phone_whatsapp ?? '-',
                'city' => $r->user?->city_domicile ?? '-',
                'skills' => $r->skills,
                'status' => $r->status,
                'created_at' => $r->created_at?->toISOString() ?? now()->toISOString(),
                'user' => $r->user,
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'campaign' => [
                    'id' => $campaign->id,
                    'title' => $campaign->title,
                    'current_volunteers' => $campaign->current_volunteers,
                    'target_volunteers' => $campaign->target_volunteers,
                ],
                'registrations' => $formatted,
            ],
        ]);
    }

    /**
     * Seleksi Relawan - Accept/Reject (Inisiator, ACID)
     *
     * Inisiator: Seleksi Status Relawan (accepted / rejected).
     * WAJIB ACID Transaction & lockForUpdate() untuk mencegah over-capacity.
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:accepted,rejected,pending',
        ]);

        $user = $this->resolveAuthUser($request);

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated. Silakan masuk terlebih dahulu.',
            ], 401);
        }

        return DB::transaction(function () use ($validated, $id, $user) {
            // Lock baris pendaftaran relawan
            $registration = VolunteerRegistration::with('user')->where('id', $id)
                ->lockForUpdate()
                ->first();

            if (! $registration) {
                return response()->json([
                    'success' => false,
                    'message' => 'Data pendaftaran relawan tidak ditemukan.',
                ], 404);
            }

            // Lock baris kampanye agar perhitungan current_volunteers terisolasi (ACID)
            $campaign = Campaign::where('id', $registration->campaign_id)
                ->lockForUpdate()
                ->first();

            if (! $campaign) {
                return response()->json([
                    'success' => false,
                    'message' => 'Data kampanye terkait pendaftaran relawan ini tidak ditemukan.',
                ], 404);
            }

            // Verifikasi otorisasi inisiator: hanya pemilik kampanye atau admin yang berhak
            if ((int) $campaign->user_id !== (int) $user->id && $user->role !== 'admin') {
                return response()->json([
                    'success' => false,
                    'message' => 'Akses ditolak. Anda bukan inisiator kampanye ini.',
                ], 403);
            }

            $newStatus = $validated['status'];

            if ($newStatus === 'accepted') {
                // Jika status sebelumnya bukan accepted, periksa bentrok jadwal terhadap misi yang sudah accepted & ketersediaan kuota
                if ($registration->status !== 'accepted') {
                    $approveConflict = CampaignSchedule::evaluateUserCampaignSchedule(
                        (int) $registration->user_id,
                        $campaign,
                        ['accepted'],
                        null,
                        'approve'
                    );

                    if ($approveConflict['has_schedule_conflict']) {
                        return response()->json([
                            'success' => false,
                            'message' => $approveConflict['conflict_reason'],
                            'conflict' => $approveConflict['conflict'],
                        ], 422);
                    }

                    if ($campaign->target_volunteers > 0 && $campaign->current_volunteers >= $campaign->target_volunteers) {
                        return response()->json([
                            'success' => false,
                            'message' => 'Kuota relawan untuk kampanye ini sudah penuh.',
                        ], 400);
                    }

                    $campaign->current_volunteers += 1;
                    $campaign->save();
                }
            } elseif ($newStatus === 'rejected' || $newStatus === 'pending') {
                // Jika sebelumnya pernah di-approve lalu diganti ke reject atau dibatalkan ke pending, pulihkan kuota
                if ($registration->status === 'accepted') {
                    $campaign->current_volunteers = max(0, $campaign->current_volunteers - 1);
                    $campaign->save();
                }
            }

            $registration->status = $newStatus;
            $registration->save();

            // FR-14: Kirim email notifikasi status relawan (Non-blocking / Safe async)
            try {
                if ($registration->user && $registration->user->email) {
                    Mail::to($registration->user->email)->queue(
                        (new VolunteerStatusMail($registration))->afterCommit()
                    );
                }
            } catch (\Throwable $mailErr) {
                Log::warning("Gagal mengirim email notifikasi status relawan {$registration->id}: " . $mailErr->getMessage());
            }

            return response()->json([
                'success' => true,
                'message' => "Pendaftaran relawan berhasil diubah menjadi {$newStatus}.",
                'data' => [
                    'id' => $registration->id,
                    'status' => $registration->status,
                    'registration' => $registration,
                    'current_volunteers' => $campaign->current_volunteers,
                    'target_volunteers' => $campaign->target_volunteers,
                ],
            ]);
        });
    }

    /**
     * Pembatalan Pengajuan Relawan (Relawan)
     *
     * Relawan dapat membatalkan pendaftarannya sendiri selama status masih 'pending'
     * sehingga dapat memilih misi lain tanpa terblokir bentrok jadwal.
     */
    public function cancel(Request $request, $id): JsonResponse
    {
        $user = $this->resolveAuthUser($request);
        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated. Silakan masuk terlebih dahulu.',
            ], 401);
        }

        return DB::transaction(function () use ($id, $user) {
            $registration = VolunteerRegistration::where('id', $id)
                ->lockForUpdate()
                ->first();

            if (! $registration) {
                return response()->json([
                    'success' => false,
                    'message' => 'Data pendaftaran relawan tidak ditemukan.',
                ], 404);
            }

            if ((int) $registration->user_id !== (int) $user->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Anda tidak memiliki otorisasi untuk membatalkan pendaftaran ini.',
                ], 403);
            }

            if (strtolower((string) $registration->status) !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => 'Hanya pengajuan berstatus Menunggu Persetujuan (pending) yang dapat dibatalkan.',
                ], 422);
            }

            $regId = $registration->id;
            $registration->delete();

            return response()->json([
                'success' => true,
                'message' => 'Pengajuan pendaftaran relawan berhasil dibatalkan.',
                'data' => [
                    'id' => $regId,
                    'status' => 'cancelled',
                ],
            ]);
        });
    }
}
