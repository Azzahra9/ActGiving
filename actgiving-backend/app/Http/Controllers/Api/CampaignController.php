<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignDeadlineExtension;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\Disbursement;
use App\Models\Donation;
use App\Models\LpjReport;
use App\Models\VolunteerRegistration;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * @group Kampanye Publik
 *
 * Endpoint untuk menelusuri dan mengelola kampanye donasi & kerelawanan.
 */
class CampaignController extends Controller
{
    /**
     * Daftar Kampanye Aktif
     *
     * Menampilkan daftar kampanye publik (Hanya status 'active').
     * Mendukung filter: category_id, campaign_mode, search query.
     *
     * @unauthenticated
     */
    public function index(Request $request): JsonResponse
    {
        $query = Campaign::with([
            'category:id,category_name',
            'user:id,name,email,role,avatar,is_verified,verified_at',
            'disbursements',
            'schedules',
            'lpjReports' => function ($q) {
                $q->whereIn('status', ['verified', 'sah'])->latest();
            },
        ]);

        // Filter status kampanye: HANYA status 'active', 'closed', dan 'completed' (disetujui) untuk endpoint publik.
        // Status 'draft', 'pending', 'rejected', dan 'suspended' dilarang keras tampil pada katalog publik.
        if ($request->filled('status')) {
            $requestedStatus = (string) $request->status;
            if (in_array($requestedStatus, ['active', 'closed', 'completed'], true)) {
                $query->where('status', $requestedStatus);
            } else {
                $query->whereRaw('1 = 0');
            }
        } else {
            $query->whereIn('status', ['active', 'closed', 'completed']);
        }

        // Filter berdasarkan kategori
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        // Filter berdasarkan mode kampanye (fund_only, volunteer_only, both)
        if ($request->filled('campaign_mode')) {
            $query->where('campaign_mode', $request->campaign_mode);
        }

        // Pencarian judul / lokasi
        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('title', 'ilike', "%{$search}%")
                  ->orWhere('location', 'ilike', "%{$search}%");
            });
        }

        $perPage = min(50, max(1, (int) $request->input('per_page', 10)));
        $campaigns = $query->latest()->paginate($perPage);

        $authUser = $request->user('sanctum');
        if ($authUser) {
            $userRegs = VolunteerRegistration::with(['campaign.schedules'])
                ->where('user_id', $authUser->id)
                ->whereIn('status', ['pending', 'accepted'])
                ->whereHas('campaign', function ($q) {
                    $q->whereNotIn('status', ['completed', 'stopped', 'rejected', 'suspended', 'closed', 'draft']);
                })
                ->get();

            $campaigns->getCollection()->transform(function (Campaign $camp) use ($authUser, $userRegs) {
                $eval = CampaignSchedule::evaluateUserCampaignSchedule(
                    (int) $authUser->id,
                    $camp,
                    ['pending', 'accepted'],
                    $userRegs,
                    'register'
                );
                $camp->setAttribute('has_schedule_conflict', $eval['has_schedule_conflict']);
                $camp->setAttribute('has_partial_schedule_conflict', $eval['has_partial_schedule_conflict'] ?? false);
                $camp->setAttribute('conflict_reason', $eval['conflict_reason']);
                $camp->setAttribute('same_day_warning', $eval['same_day_warning']);
                $camp->setAttribute('same_day_missions', $eval['same_day_missions']);

                if ($camp->relationLoaded('schedules')) {
                    $camp->schedules->each(function (CampaignSchedule $sched) use ($eval) {
                        $sc = $eval['schedule_conflicts'][$sched->id] ?? null;
                        $sched->setAttribute('has_schedule_conflict', (bool) ($sc['has_schedule_conflict'] ?? false));
                        $sched->setAttribute('conflict_reason', $sc['conflict_reason'] ?? null);
                    });
                }

                return $camp;
            });
        }

        return response()->json([
            'success' => true,
            'data' => $campaigns,
            'stats' => $this->buildPublicStats(),
        ]);
    }

    /**
     * Ringkasan Statistik Publik ActGiving (Data Asli Database)
     *
     * @unauthenticated
     */
    public function publicStats(): JsonResponse
    {
        $publicStatuses = ['active', 'closed', 'completed'];

        $recentDonations = Donation::with('campaign:id,title')
            ->where('status', 'paid')
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->latest()
            ->limit(10)
            ->get()
            ->map(function (Donation $d) {
                return [
                    'id' => $d->id,
                    'campaign_id' => $d->campaign_id,
                    'campaign_title' => $d->campaign?->title ?? 'Kampanye ActGiving',
                    'donor_name' => $d->is_anonymous ? 'Hamba Allah' : ($d->donor_name ?: 'Donatur'),
                    'amount' => (float) $d->amount,
                    'payment_channel' => $d->payment_channel,
                    'created_at' => $d->created_at?->toIso8601String(),
                ];
            });

        $recentVerifiedLpjs = LpjReport::with('campaign:id,title,location,campaign_mode')
            ->whereIn('status', ['verified', 'sah'])
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->latest('verified_at')
            ->latest('id')
            ->limit(10)
            ->get()
            ->map(function (LpjReport $lpj) {
                return [
                    'id' => $lpj->id,
                    'campaign_id' => $lpj->campaign_id,
                    'campaign_title' => $lpj->campaign?->title ?? 'Kampanye ActGiving',
                    'title' => $lpj->title ?: 'Penyaluran Bantuan Lapangan',
                    'amount_spent' => (float) ($lpj->amount_spent ?? 0),
                    'beneficiaries_count' => (int) ($lpj->beneficiaries_count ?? 0),
                    'volunteers_involved' => (int) ($lpj->volunteers_involved ?? 0),
                    'field_location' => $lpj->field_location ?: ($lpj->campaign?->location ?? 'Indonesia'),
                    'is_final' => (bool) ($lpj->is_final || $lpj->report_type === 'final'),
                    'verified_at' => $lpj->verified_at?->toIso8601String() ?? $lpj->created_at?->toIso8601String(),
                ];
            });

        $recentDisbursements = Disbursement::with('campaign:id,title')
            ->whereIn('status', ['approved', 'disbursed'])
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->latest()
            ->limit(10)
            ->get()
            ->map(function (Disbursement $disb) {
                return [
                    'id' => $disb->id,
                    'campaign_id' => $disb->campaign_id,
                    'campaign_title' => $disb->campaign?->title ?? 'Kampanye ActGiving',
                    'amount' => (float) $disb->amount,
                    'bank_name' => $disb->bank_name,
                    'status' => $disb->status,
                    'created_at' => $disb->created_at?->toIso8601String(),
                ];
            });

        return response()->json([
            'success' => true,
            'data' => array_merge($this->buildPublicStats(), [
                'recent_donations' => $recentDonations,
                'recent_verified_lpjs' => $recentVerifiedLpjs,
                'recent_disbursements' => $recentDisbursements,
            ]),
        ]);
    }

    /**
     * Hitung statistik publik langsung dari query database asli (tanpa angka dummy).
     */
    private function buildPublicStats(): array
    {
        $publicStatuses = ['active', 'closed', 'completed'];

        $campaignDonationSum = (float) Campaign::whereIn('status', $publicStatuses)->sum('current_amount');
        $paidDonationSum = (float) Donation::where('status', 'paid')
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->sum('amount');
        $totalDonationsRp = max($campaignDonationSum, $paidDonationSum);

        $totalBeneficiaries = (int) LpjReport::whereIn('status', ['verified', 'sah'])
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->sum('beneficiaries_count');

        $campaignVolunteerSum = (int) Campaign::whereIn('status', $publicStatuses)->sum('current_volunteers');
        $acceptedRegistrationsCount = (int) VolunteerRegistration::where('status', 'accepted')
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->count();
        $totalActiveVolunteers = max($campaignVolunteerSum, $acceptedRegistrationsCount);

        $totalLpjCount = (int) LpjReport::whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->count();
        $verifiedLpjCount = (int) LpjReport::whereIn('status', ['verified', 'sah'])
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->count();
        $verifiedLpjPercentage = $totalLpjCount > 0
            ? (int) round(($verifiedLpjCount / $totalLpjCount) * 100)
            : 0;

        $completedProgramsCount = (int) Campaign::whereIn('status', ['closed', 'completed'])->count();
        $activeCampaignsCount = (int) Campaign::where('status', 'active')->count();
        $totalPaidDonationsCount = (int) Donation::where('status', 'paid')
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', $publicStatuses))
            ->count();

        return [
            'total_donations_rp' => $totalDonationsRp,
            'total_beneficiaries' => $totalBeneficiaries,
            'total_active_volunteers' => $totalActiveVolunteers,
            'verified_lpj_count' => $verifiedLpjCount,
            'total_lpj_count' => $totalLpjCount,
            'verified_lpj_percentage' => $verifiedLpjPercentage,
            'completed_programs_count' => $completedProgramsCount,
            'active_campaigns_count' => $activeCampaignsCount,
            'total_paid_donations_count' => $totalPaidDonationsCount,
            'updated_at' => now('Asia/Jakarta')->toIso8601String(),
        ];
    }

    /**
     * Detail Kampanye
     *
     * Menampilkan detail kampanye publik beserta inisiator, kategori, & LPJ.
     *
     * @unauthenticated
     */
    public function show(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::with([
            'category:id,category_name',
            'user:id,name,email,role,city_domicile,avatar,is_verified,verified_at',
            'schedules',
            'disbursements',
            'lpjReports' => function ($q) {
                $q->whereIn('status', ['verified', 'sah'])->latest();
            },
        ])
        ->withCount([
            'donations as total_donors' => function ($q) {
                $q->where('status', 'paid');
            },
            'volunteerRegistrations as approved_volunteers_count' => function ($q) {
                $q->where('status', 'accepted');
            },
        ])
        ->findOrFail($id);

        $authUser = $request->user('sanctum');
        $isOwnerOrAdmin = $authUser && (
            (int) $authUser->id === (int) $campaign->user_id ||
            strtolower((string) ($authUser->role ?? '')) === 'admin'
        );

        if (! $isOwnerOrAdmin && ! in_array($campaign->status, ['active', 'closed', 'completed'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye belum disetujui untuk tayang ke publik.',
            ], 404);
        }

        if ($authUser) {
            $eval = CampaignSchedule::evaluateUserCampaignSchedule(
                (int) $authUser->id,
                $campaign,
                ['pending', 'accepted'],
                null,
                'register'
            );
            $campaign->setAttribute('has_schedule_conflict', $eval['has_schedule_conflict']);
            $campaign->setAttribute('conflict_reason', $eval['conflict_reason']);
            $campaign->setAttribute('same_day_warning', $eval['same_day_warning']);
            $campaign->setAttribute('same_day_missions', $eval['same_day_missions']);

            if ($campaign->relationLoaded('schedules')) {
                $campaign->schedules->each(function (CampaignSchedule $sched) use ($eval) {
                    $sc = $eval['schedule_conflicts'][$sched->id] ?? null;
                    $sched->setAttribute('has_schedule_conflict', (bool) ($sc['has_schedule_conflict'] ?? false));
                    $sched->setAttribute('conflict_reason', $sc['conflict_reason'] ?? null);
                });
            }
        }

        return response()->json([
            'success' => true,
            'data' => $campaign,
        ]);
    }

    /**
     * Buat Kampanye Baru (Inisiator)
     *
     * Inisiator: Membuat pengajuan kampanye baru (status awal: 'pending' atau 'draft').
     */
    public function store(Request $request): JsonResponse
    {
        $isAdmin = strtolower((string) ($request->user()?->role ?? 'user')) === 'admin';
        $requestedStatus = strtolower((string) $request->input('status', 'pending'));

        if ($requestedStatus === 'draft') {
            $targetStatus = 'draft';
        } elseif ($isAdmin && $requestedStatus === 'active') {
            $targetStatus = 'active';
        } else {
            // Non-admin (inisiator) tidak pernah diizinkan langsung membuat kampanye 'active'
            $targetStatus = 'pending';
        }
        $isDraft = $targetStatus === 'draft';

        // Resolusi Kategori Otomatis: jika user mengetik nama kategori baru atau mengirim category_name
        if ($request->filled('category_name') && ! $request->filled('category_id')) {
            $categoryName = trim($request->category_name);
            $cat = Category::whereRaw('LOWER(category_name) = ?', [strtolower($categoryName)])->first()
                ?? Category::create(['category_name' => $categoryName]);
            $request->merge(['category_id' => $cat->id]);
        } elseif ($request->filled('category_id') && ! is_numeric($request->category_id)) {
            $categoryName = trim($request->category_id);
            $cat = Category::whereRaw('LOWER(category_name) = ?', [strtolower($categoryName)])->first()
                ?? Category::create(['category_name' => $categoryName]);
            $request->merge(['category_id' => $cat->id]);
        } elseif ($request->filled('category_id') && $request->filled('category_name')) {
            if (! Category::where('id', $request->category_id)->exists()) {
                $categoryName = trim($request->category_name);
                $cat = Category::whereRaw('LOWER(category_name) = ?', [strtolower($categoryName)])->first()
                    ?? Category::create(['category_name' => $categoryName]);
                $request->merge(['category_id' => $cat->id]);
            }
        } elseif ($isDraft && ! $request->filled('category_id')) {
            $defaultCategory = Category::first() ?? Category::create(['category_name' => 'Umum']);
            $request->merge(['category_id' => $defaultCategory->id]);
        }

        $involvesVolunteers = in_array($request->input('campaign_mode'), ['volunteer_only', 'both'], true);
        $involvesFunds = in_array($request->input('campaign_mode'), ['fund_only', 'both'], true);

        if ($isDraft) {
            $rules = [
                'status' => 'nullable|in:draft,pending,active',
                'category_id' => 'nullable|exists:categories,id',
                'category_name' => 'nullable|string|max:100',
                'title' => 'required|string|max:255',
                'description' => 'nullable|string',
                'campaign_mode' => 'required|in:fund_only,volunteer_only,both',
                'target_amount' => 'nullable|numeric|min:0',
                'target_volunteers' => 'nullable|integer|min:0',
                'location' => 'nullable|string|max:255',
                'activity_date' => 'nullable|date',
                'donation_deadline' => 'nullable|date',
                'image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
                'image_url' => 'nullable|string|max:500',
                'first_mission_title' => 'nullable|string|max:255',
                'first_mission_date' => 'nullable|date',
                'first_mission_start_time' => 'nullable|date_format:H:i',
                'first_mission_end_time' => ($request->filled('first_mission_start_time') && $request->filled('first_mission_end_time'))
                    ? 'nullable|date_format:H:i|different:first_mission_start_time'
                    : 'nullable|date_format:H:i',
                'first_mission_description' => 'nullable|string|max:3000',
            ];
        } else {
            $rules = [
                'status' => 'nullable|in:draft,pending,active',
                'category_id' => 'required|exists:categories,id',
                'category_name' => 'nullable|string|max:100',
                'title' => 'required|string|max:255',
                'description' => 'required|string',
                'campaign_mode' => 'required|in:fund_only,volunteer_only,both',
                'target_amount' => 'required_if:campaign_mode,fund_only,both|numeric|min:0',
                'target_volunteers' => 'required_if:campaign_mode,volunteer_only,both|integer|min:0',
                'location' => 'required|string|max:255',
                'activity_date' => 'nullable|date',
                'donation_deadline' => $involvesFunds
                    ? 'required|date|after_or_equal:today'
                    : 'nullable|date',
                'image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
                'image_url' => 'nullable|string|max:500',
            ];

            if ($involvesVolunteers) {
                $rules['first_mission_title'] = 'required|string|max:255';
                $rules['first_mission_date'] = 'required|date';
                $rules['first_mission_start_time'] = 'required|date_format:H:i';
                $rules['first_mission_end_time'] = 'required|date_format:H:i|after:first_mission_start_time';
                $rules['first_mission_description'] = 'required|string|max:3000';
            }
        }

        $validated = $request->validate($rules, [
            'category_id.required' => 'Kategori kampanye wajib dipilih atau diisi.',
            'category_id.exists' => 'Kategori yang dipilih tidak valid atau belum terdaftar di database.',
            'title.required' => 'Judul kampanye aksi wajib diisi.',
            'description.required' => 'Deskripsi urgensi lapangan kampanye wajib diisi.',
            'campaign_mode.required' => 'Mode kampanye wajib dipilih.',
            'campaign_mode.in' => 'Mode kampanye harus salah satu dari: fund_only, volunteer_only, both.',
            'target_amount.required_if' => 'Target nominal donasi wajib diisi untuk mode donasi.',
            'target_volunteers.required_if' => 'Target kuota relawan wajib diisi untuk mode relawan.',
            'location.required' => 'Kota/lokasi kegiatan wajib diisi.',
            'activity_date.date' => 'Format tanggal kegiatan tidak valid.',
            'donation_deadline.required' => 'Batas akhir donasi wajib diisi untuk kampanye berbasis dana.',
            'donation_deadline.date' => 'Format batas akhir donasi tidak valid.',
            'donation_deadline.after_or_equal' => 'Batas akhir donasi tidak boleh di masa lalu.',
            'image.image' => 'Berkas banner harus berupa gambar.',
            'image.mimes' => 'Format gambar harus JPG, JPEG, PNG, atau WebP.',
            'image.max' => 'Ukuran gambar maksimal 5 MB.',
            'first_mission_title.required' => 'Judul misi pertama wajib diisi untuk kampanye relawan.',
            'first_mission_date.required' => 'Tanggal kegiatan misi pertama wajib diisi.',
            'first_mission_date.date' => 'Format tanggal kegiatan misi pertama tidak valid.',
            'first_mission_start_time.required' => 'Jam mulai misi pertama wajib diisi.',
            'first_mission_start_time.date_format' => 'Format jam mulai misi pertama harus HH:MM (contoh: 08:00).',
            'first_mission_end_time.required' => 'Jam selesai misi pertama wajib diisi.',
            'first_mission_end_time.date_format' => 'Format jam selesai misi pertama harus HH:MM (contoh: 16:00).',
            'first_mission_end_time.after' => 'Jam selesai misi pertama harus lebih besar dari jam mulai.',
            'first_mission_end_time.different' => 'Jam selesai misi pertama tidak boleh sama dengan jam mulai.',
            'first_mission_description.required' => 'Rincian tugas & SOP relawan misi pertama wajib diisi.',
        ]);

        $imageUrl = null;
        if ($request->hasFile('image')) {
            $uploader = app(\App\Services\FileUploadService::class);
            $uploadResult = $uploader->upload($request->file('image'), 'campaigns');
            $imageUrl = $uploadResult['url'];
        } elseif ($request->filled('image_url')) {
            $candidateUrl = trim((string) $request->image_url);
            $imageUrl = \App\Services\FileUploadService::isDummyImageUrl($candidateUrl) ? null : $candidateUrl;
        }

        $campaign = DB::transaction(function () use ($request, $validated, $imageUrl, $involvesVolunteers, $targetStatus, $isDraft) {
            $uploaderUser = $request->user();
            if ($uploaderUser && in_array(strtolower((string) ($uploaderUser->role ?? '')), ['relawan', 'user'], true)) {
                $uploaderUser->update(['role' => 'inisiator']);
            }

            $campaign = Campaign::create([
                'user_id' => $request->user()->id,
                'category_id' => $validated['category_id'],
                'title' => trim($validated['title']),
                'description' => isset($validated['description']) ? trim((string) $validated['description']) : null,
                'campaign_mode' => $validated['campaign_mode'],
                'target_amount' => $validated['target_amount'] ?? 0,
                'current_amount' => 0,
                'target_volunteers' => $validated['target_volunteers'] ?? 0,
                'current_volunteers' => 0,
                'location' => isset($validated['location']) ? trim((string) $validated['location']) : null,
                'activity_date' => $validated['activity_date'] ?? ($validated['first_mission_date'] ?? null),
                'donation_deadline' => $validated['donation_deadline'] ?? null,
                'image_url' => $imageUrl,
                'status' => $targetStatus,
            ]);

            $missionTitle = isset($validated['first_mission_title']) ? trim((string) $validated['first_mission_title']) : '';
            $missionDate = $validated['first_mission_date']
                ?? ($validated['activity_date'] ?? ($isDraft && ! empty($validated['first_mission_start_time']) ? now('Asia/Jakarta')->format('Y-m-d') : null));
            $hasFirstMissionData = $missionTitle !== '' && ! empty($missionDate);
            if ($involvesVolunteers && (! $isDraft || $hasFirstMissionData)) {
                CampaignSchedule::create([
                    'campaign_id' => $campaign->id,
                    'event_date' => $missionDate,
                    'start_time' => $validated['first_mission_start_time'] ?? null,
                    'end_time' => $validated['first_mission_end_time'] ?? null,
                    'title' => $missionTitle,
                    'description_tasks' => isset($validated['first_mission_description'])
                        ? trim((string) $validated['first_mission_description'])
                        : null,
                ]);
            }

            return $campaign;
        });

        $message = $isDraft
            ? 'Draft kampanye berhasil disimpan.'
            : ($targetStatus === 'active'
                ? 'Kampanye berhasil diterbitkan.'
                : 'Pengajuan kampanye berhasil dikirim! Status saat ini: Menunggu Persetujuan Admin sebelum tayang ke publik.');

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $campaign->load(['category', 'schedules' => fn ($q) => $q->orderBy('id', 'asc')]),
        ], 201);
    }

    /**
     * Kampanye Saya (Inisiator)
     *
     * Inisiator: Melihat daftar kampanye miliknya sendiri.
     */
    public function myCampaigns(Request $request): JsonResponse
    {
        $campaigns = Campaign::with([
            'category',
            'user:id,name,email,role,avatar,is_verified,verified_at',
            'lpjReports',
            'schedules' => fn ($q) => $q->orderBy('id', 'asc'),
            'disbursements',
            'deadlineExtensions',
        ])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(10);

        return response()->json([
            'success' => true,
            'data' => $campaigns,
        ]);
    }

    /**
     * Update Data Kampanye (Inisiator)
     *
     * Inisiator: Memperbarui data kampanye miliknya sendiri.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $isAdmin = strtolower((string) ($request->user()?->role ?? 'user')) === 'admin';
        $requestedStatus = $request->filled('status')
            ? strtolower((string) $request->input('status'))
            : null;
        if (in_array($campaign->status, ['suspended', 'stopped'], true) && in_array($requestedStatus, ['active', 'pending'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye yang dihentikan atau dibekukan Admin tidak dapat diaktifkan kembali oleh inisiator.',
            ], 422);
        }

        if ($isAdmin && in_array($requestedStatus, ['draft', 'pending', 'active'], true)) {
            $nextStatus = $requestedStatus;
        } elseif (in_array($campaign->status, ['draft', 'pending', 'rejected'], true)) {
            if ($requestedStatus === 'draft') {
                $nextStatus = 'draft';
            } elseif (in_array($requestedStatus, ['pending', 'active'], true)) {
                // Non-admin (inisiator) tidak bisa langsung menetapkan status 'active' — wajib 'pending'
                $nextStatus = 'pending';
            } else {
                $nextStatus = $campaign->status;
            }
        } else {
            $nextStatus = $campaign->status;
        }

        $isDraft = $nextStatus === 'draft';
        $isPublishing = in_array($nextStatus, ['active', 'pending'], true)
            && in_array($campaign->status, ['draft', 'rejected'], true);

        // Resolusi Kategori Otomatis jika memperbarui kategori
        if ($request->filled('category_name') && ! $request->filled('category_id')) {
            $categoryName = trim($request->category_name);
            $cat = Category::whereRaw('LOWER(category_name) = ?', [strtolower($categoryName)])->first()
                ?? Category::create(['category_name' => $categoryName]);
            $request->merge(['category_id' => $cat->id]);
        } elseif ($request->filled('category_id') && ! is_numeric($request->category_id)) {
            $categoryName = trim($request->category_id);
            $cat = Category::whereRaw('LOWER(category_name) = ?', [strtolower($categoryName)])->first()
                ?? Category::create(['category_name' => $categoryName]);
            $request->merge(['category_id' => $cat->id]);
        }

        $nextMode = (string) $request->input('campaign_mode', $campaign->campaign_mode);
        $involvesVolunteers = in_array($nextMode, ['volunteer_only', 'both'], true);
        $involvesFunds = in_array($nextMode, ['fund_only', 'both'], true);
        $firstSchedule = $campaign->schedules()->orderBy('id', 'asc')->first();
        $hasExistingCompleteSchedule = $firstSchedule
            && filled($firstSchedule->title)
            && filled($firstSchedule->event_date)
            && filled($firstSchedule->start_time)
            && filled($firstSchedule->end_time)
            && filled($firstSchedule->description_tasks);
        $hasAnyFirstMissionInput = $request->hasAny([
            'first_mission_title',
            'first_mission_date',
            'first_mission_start_time',
            'first_mission_end_time',
            'first_mission_description',
        ]);

        $rules = [
            'status' => 'nullable|in:draft,pending,active',
            'category_id' => 'sometimes|nullable|exists:categories,id',
            'category_name' => 'nullable|string|max:100',
            'title' => 'sometimes|required|string|max:255',
            'description' => $isDraft ? 'nullable|string' : 'sometimes|required|string',
            'campaign_mode' => 'sometimes|required|in:fund_only,volunteer_only,both',
            'location' => $isDraft ? 'nullable|string|max:255' : 'sometimes|required|string|max:255',
            'activity_date' => 'nullable|date',
            'donation_deadline' => 'nullable|date',
            'target_amount' => 'sometimes|nullable|numeric|min:0',
            'target_volunteers' => 'sometimes|nullable|integer|min:0',
            'image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
            'image_url' => 'nullable|string|max:500',
            'remove_image' => 'nullable|boolean',
            'first_mission_title' => 'nullable|string|max:255',
            'first_mission_date' => 'nullable|date',
            'first_mission_start_time' => 'nullable|date_format:H:i',
            'first_mission_end_time' => ($request->filled('first_mission_start_time') && $request->filled('first_mission_end_time'))
                ? 'nullable|date_format:H:i|different:first_mission_start_time'
                : 'nullable|date_format:H:i',
            'first_mission_description' => 'nullable|string|max:3000',
        ];

        $needsFirstMissionOnPublish = in_array($nextStatus, ['active', 'pending'], true)
            && $involvesVolunteers
            && (! $hasExistingCompleteSchedule || $hasAnyFirstMissionInput);

        if ($needsFirstMissionOnPublish) {
            $rules['first_mission_title'] = 'required|string|max:255';
            $rules['first_mission_date'] = 'required|date';
            $rules['first_mission_start_time'] = 'required|date_format:H:i';
            $rules['first_mission_end_time'] = 'required|date_format:H:i|different:first_mission_start_time';
            $rules['first_mission_description'] = 'required|string|max:3000';
        }

        $validated = $request->validate($rules, [
            'category_id.exists' => 'Kategori yang dipilih tidak valid atau belum terdaftar di database.',
            'title.required' => 'Judul kampanye aksi wajib diisi.',
            'description.required' => 'Deskripsi urgensi lapangan kampanye wajib diisi.',
            'location.required' => 'Kota/lokasi kegiatan wajib diisi.',
            'campaign_mode.in' => 'Mode kampanye harus salah satu dari: fund_only, volunteer_only, both.',
            'activity_date.date' => 'Format tanggal kegiatan tidak valid.',
            'image.image' => 'Berkas banner harus berupa gambar.',
            'image.mimes' => 'Format gambar harus JPG, JPEG, PNG, atau WebP.',
            'image.max' => 'Ukuran gambar maksimal 5 MB.',
            'first_mission_title.required' => 'Judul misi pertama wajib diisi untuk kampanye relawan.',
            'first_mission_date.required' => 'Tanggal kegiatan misi pertama wajib diisi.',
            'first_mission_date.date' => 'Format tanggal kegiatan misi pertama tidak valid.',
            'first_mission_start_time.required' => 'Jam mulai misi pertama wajib diisi.',
            'first_mission_start_time.date_format' => 'Format jam mulai misi pertama harus HH:MM (contoh: 08:00).',
            'first_mission_end_time.required' => 'Jam selesai misi pertama wajib diisi.',
            'first_mission_end_time.date_format' => 'Format jam selesai misi pertama harus HH:MM (contoh: 16:00).',
            'first_mission_end_time.after' => 'Jam selesai misi pertama harus lebih besar dari jam mulai.',
            'first_mission_end_time.different' => 'Jam selesai misi pertama tidak boleh sama dengan jam mulai.',
            'first_mission_description.required' => 'Rincian tugas & SOP relawan misi pertama wajib diisi.',
            'donation_deadline.date' => 'Format batas akhir donasi tidak valid.',
        ]);

        // Saat mengajukan/menerbitkan draft/rejected menjadi pending/active, pastikan field wajib kampanye sudah terisi
        if (in_array($nextStatus, ['active', 'pending'], true) || $isPublishing) {
            $mergedDescription = array_key_exists('description', $validated) ? $validated['description'] : $campaign->description;
            $mergedLocation = array_key_exists('location', $validated) ? $validated['location'] : $campaign->location;
            $mergedDeadline = array_key_exists('donation_deadline', $validated) ? $validated['donation_deadline'] : $campaign->donation_deadline;
            $publishErrors = [];

            if (blank($mergedDescription)) {
                $publishErrors['description'] = ['Deskripsi urgensi lapangan kampanye wajib diisi sebelum diajukan.'];
            }
            if (blank($mergedLocation)) {
                $publishErrors['location'] = ['Kota/lokasi kegiatan wajib diisi sebelum diajukan.'];
            }
            if ($involvesFunds && blank($mergedDeadline)) {
                $publishErrors['donation_deadline'] = ['Batas akhir donasi wajib diisi sebelum kampanye berbasis dana diajukan.'];
            }

            if (! empty($publishErrors)) {
                return response()->json([
                    'message' => reset($publishErrors)[0],
                    'errors' => $publishErrors,
                ], 422);
            }
        }

        if ($request->hasFile('image')) {
            $uploader = app(\App\Services\FileUploadService::class);
            if ($campaign->image_url) {
                $uploader->delete($campaign->image_url);
            }
            $uploadResult = $uploader->upload($request->file('image'), 'campaigns');
            $validated['image_url'] = $uploadResult['url'];
        } elseif ($request->boolean('remove_image')) {
            if ($campaign->image_url) {
                app(\App\Services\FileUploadService::class)->delete($campaign->image_url);
            }
            $validated['image_url'] = null;
        } elseif ($request->filled('image_url')) {
            $candidateUrl = trim((string) $request->image_url);
            $validated['image_url'] = \App\Services\FileUploadService::isDummyImageUrl($candidateUrl) ? null : $candidateUrl;
        } elseif ($request->has('image_url')) {
            $validated['image_url'] = null;
        }

        $campaign = DB::transaction(function () use ($campaign, $validated, $nextStatus, $involvesVolunteers, $hasAnyFirstMissionInput) {
            $updateData = collect($validated)->except([
                'category_name',
                'image',
                'remove_image',
                'first_mission_title',
                'first_mission_date',
                'first_mission_start_time',
                'first_mission_end_time',
                'first_mission_description',
            ])->all();

            if (array_key_exists('category_id', $updateData) && empty($updateData['category_id'])) {
                unset($updateData['category_id']);
            }
            if (array_key_exists('target_amount', $updateData) && $updateData['target_amount'] === null) {
                $updateData['target_amount'] = 0;
            }
            if (array_key_exists('target_volunteers', $updateData) && $updateData['target_volunteers'] === null) {
                $updateData['target_volunteers'] = 0;
            }
            $updateData['status'] = $nextStatus;
            if ($nextStatus === 'pending' && $campaign->status === 'rejected') {
                $updateData['rejection_reason'] = null;
            }

            $campaign->update($updateData);

            if ($involvesVolunteers) {
                $firstSchedule = $campaign->schedules()->orderBy('id', 'asc')->first();
                $missionTitle = array_key_exists('first_mission_title', $validated)
                    ? trim((string) ($validated['first_mission_title'] ?? ''))
                    : null;
                $missionDate = $validated['first_mission_date']
                    ?? ($validated['activity_date'] ?? null);
                $missionStart = $validated['first_mission_start_time'] ?? null;
                $missionEnd = $validated['first_mission_end_time'] ?? null;
                $missionDesc = array_key_exists('first_mission_description', $validated)
                    ? trim((string) ($validated['first_mission_description'] ?? ''))
                    : null;

                if ($firstSchedule && $hasAnyFirstMissionInput) {
                    $scheduleUpdates = [];
                    if (array_key_exists('first_mission_title', $validated) && $missionTitle !== '') {
                        $scheduleUpdates['title'] = $missionTitle;
                    }
                    if (! empty($missionDate)) {
                        $scheduleUpdates['event_date'] = $missionDate;
                    }
                    if (array_key_exists('first_mission_start_time', $validated)) {
                        $scheduleUpdates['start_time'] = $missionStart;
                    }
                    if (array_key_exists('first_mission_end_time', $validated)) {
                        $scheduleUpdates['end_time'] = $missionEnd;
                    }
                    if (array_key_exists('first_mission_description', $validated)) {
                        $scheduleUpdates['description_tasks'] = $missionDesc !== '' ? $missionDesc : null;
                    }
                    if (! empty($scheduleUpdates)) {
                        $firstSchedule->update($scheduleUpdates);
                    }
                } elseif (! $firstSchedule && ! empty($missionTitle)) {
                    $effectiveDate = $missionDate
                        ?: ($campaign->activity_date ? Carbon::parse($campaign->activity_date)->format('Y-m-d') : ($missionStart ? now('Asia/Jakarta')->format('Y-m-d') : null));
                    if ($effectiveDate) {
                        CampaignSchedule::create([
                            'campaign_id' => $campaign->id,
                            'event_date' => $effectiveDate,
                            'start_time' => $missionStart,
                            'end_time' => $missionEnd,
                            'title' => $missionTitle,
                            'description_tasks' => $missionDesc !== '' ? $missionDesc : null,
                        ]);
                    }
                }
            }

            return $campaign;
        });

        return response()->json([
            'success' => true,
            'message' => $nextStatus === 'draft'
                ? 'Draft kampanye berhasil diperbarui.'
                : ($isPublishing
                    ? ($nextStatus === 'active'
                        ? 'Kampanye berhasil diterbitkan.'
                        : 'Pengajuan kampanye berhasil dikirim! Status saat ini: Menunggu Persetujuan Admin sebelum tayang ke publik.')
                    : 'Data kampanye berhasil diperbarui'),
            'data' => $campaign->load(['category', 'schedules' => fn ($q) => $q->orderBy('id', 'asc')]),
        ]);
    }

    /**
     * Hapus Kampanye (Inisiator)
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if ($campaign->image_url) {
            app(\App\Services\FileUploadService::class)->delete($campaign->image_url);
        }

        $campaign->delete();

        return response()->json([
            'success' => true,
            'message' => 'Kampanye berhasil dihapus.',
        ]);
    }

    /**
     * Inisiator: Mengunggah Laporan Pertanggungjawaban (LPJ).
     */
    public function storeLpj(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $validated = $request->validate([
            'description' => 'required|string',
            'proof_image_url' => 'required|string|url',
        ]);

        $lpj = LpjReport::create([
            'campaign_id' => $campaign->id,
            'description' => $validated['description'],
            'proof_image_url' => $validated['proof_image_url'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil disimpan.',
            'data' => $lpj,
        ], 201);
    }

    /**
     * Tutup Penerimaan Donasi Lebih Awal (Inisiator)
     * Endpoint: POST /api/campaigns/{id}/close-donation
     */
    public function closeDonation(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if (! in_array($campaign->campaign_mode, ['fund_only', 'both'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye ini bukan kampanye penggalangan dana.',
            ], 422);
        }

        if ($campaign->status !== 'active') {
            return response()->json([
                'success' => false,
                'message' => 'Penerimaan donasi hanya dapat ditutup pada kampanye yang berstatus aktif.',
            ], 422);
        }

        if ($campaign->is_donation_closed) {
            return response()->json([
                'success' => true,
                'message' => 'Penerimaan donasi kampanye ini sudah ditutup sebelumnya.',
                'data' => $campaign->load(['category', 'schedules', 'disbursements', 'lpjReports', 'deadlineExtensions']),
            ]);
        }

        $campaign->is_donation_closed = true;
        $campaign->save();

        return response()->json([
            'success' => true,
            'message' => 'Penerimaan donasi berhasil ditutup lebih awal.',
            'data' => $campaign->load(['category', 'schedules', 'disbursements', 'lpjReports', 'deadlineExtensions']),
        ]);
    }

    /**
     * Perpanjang Tenggat Donasi Kampanye (Inisiator)
     * - Perpanjangan ke-1: otomatis disetujui & dicatat ke deadline_extension_logs
     * - Perpanjangan ke-2+: masuk antrean moderasi Admin (campaign_deadline_extensions status=pending)
     * Endpoint: POST /api/campaigns/{id}/extend-deadline
     */
    public function extendDeadline(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if (! in_array($campaign->campaign_mode, ['fund_only', 'both'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Perpanjangan batas akhir donasi hanya berlaku untuk kampanye berbasis dana.',
            ], 422);
        }

        if ($campaign->status !== 'active') {
            return response()->json([
                'success' => false,
                'message' => 'Tenggat donasi hanya dapat diperpanjang pada kampanye yang berstatus aktif.',
            ], 422);
        }

        if ($campaign->is_donation_closed) {
            return response()->json([
                'success' => false,
                'message' => 'Penerimaan donasi telah ditutup secara permanen oleh inisiator.',
            ], 422);
        }

        $validated = $request->validate([
            'new_deadline' => 'required|date|after:today',
            'reason' => 'required|string|min:5|max:1000',
        ], [
            'new_deadline.required' => 'Tanggal tenggat donasi baru wajib diisi.',
            'new_deadline.date' => 'Format tanggal tenggat donasi baru tidak valid.',
            'new_deadline.after' => 'Tanggal tenggat donasi baru harus lebih besar dari hari ini.',
            'reason.required' => 'Alasan perpanjangan tenggat wajib diisi.',
            'reason.min' => 'Alasan perpanjangan tenggat minimal 5 karakter.',
        ]);

        $newDeadlineStr = Carbon::parse($validated['new_deadline'])->format('Y-m-d');
        $oldDeadlineStr = $campaign->donation_deadline
            ? Carbon::parse($campaign->donation_deadline)->format('Y-m-d')
            : null;

        if ($oldDeadlineStr && Carbon::parse($newDeadlineStr)->lessThanOrEqualTo(Carbon::parse($oldDeadlineStr))) {
            return response()->json([
                'success' => false,
                'message' => 'Tanggal tenggat baru harus lebih besar dari tenggat donasi saat ini.',
                'errors' => [
                    'new_deadline' => ['Tanggal tenggat baru harus lebih besar dari tenggat donasi saat ini.'],
                ],
            ], 422);
        }

        $extensionCount = (int) ($campaign->deadline_extension_count ?? 0);

        if ($extensionCount === 0) {
            $updatedCampaign = DB::transaction(function () use ($campaign, $oldDeadlineStr, $newDeadlineStr, $validated) {
                $locked = Campaign::where('id', $campaign->id)->lockForUpdate()->firstOrFail();
                $logs = is_array($locked->deadline_extension_logs) ? $locked->deadline_extension_logs : [];
                $logs[] = [
                    'extension_number' => 1,
                    'old_deadline' => $oldDeadlineStr,
                    'new_deadline' => $newDeadlineStr,
                    'reason' => trim($validated['reason']),
                    'approved_by' => 'Sistem (Otomatis Perpanjangan Ke-1)',
                    'approved_at' => now('Asia/Jakarta')->toIso8601String(),
                    'type' => 'auto_first_extension',
                ];

                $locked->donation_deadline = $newDeadlineStr;
                $locked->deadline_extension_count = 1;
                $locked->deadline_extension_logs = $logs;
                $locked->save();

                return $locked;
            });

            return response()->json([
                'success' => true,
                'message' => 'Perpanjangan tenggat donasi pertama berhasil diterapkan secara otomatis.',
                'data' => [
                    'auto_approved' => true,
                    'campaign' => $updatedCampaign->load(['category', 'schedules', 'disbursements', 'lpjReports', 'deadlineExtensions']),
                ],
            ]);
        }

        $hasPendingRequest = CampaignDeadlineExtension::where('campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->exists();

        if ($hasPendingRequest) {
            return response()->json([
                'success' => false,
                'message' => 'Masih ada permohonan perpanjangan tenggat yang sedang menunggu persetujuan Admin.',
            ], 422);
        }

        $extension = CampaignDeadlineExtension::create([
            'campaign_id' => $campaign->id,
            'user_id' => $request->user()->id,
            'old_deadline' => $oldDeadlineStr,
            'new_deadline' => $newDeadlineStr,
            'reason' => trim($validated['reason']),
            'status' => 'pending',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Permohonan perpanjangan tenggat ke-' . ($extensionCount + 1) . ' telah dikirim dan menunggu persetujuan Admin.',
            'data' => [
                'auto_approved' => false,
                'extension_request' => $extension,
                'campaign' => $campaign->fresh(['category', 'schedules', 'disbursements', 'lpjReports', 'deadlineExtensions']),
            ],
        ], 201);
    }

    /**
     * Tandai Kampanye Selesai / Tuntas (completed) oleh Inisiator setelah seluruh syarat terpenuhi.
     * Endpoint: POST /api/campaigns/{id}/complete
     */
    public function complete(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::with(['schedules', 'disbursements', 'lpjReports'])
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $eligibility = $campaign->evaluateCompletionEligibility();
        if (! ($eligibility['can_mark_completed'] ?? false)) {
            return response()->json([
                'success' => false,
                'message' => $eligibility['completion_lock_reason'] ?? 'Kampanye belum memenuhi syarat untuk ditandai selesai.',
            ], 422);
        }

        $campaign->status = 'completed';
        $campaign->save();

        return response()->json([
            'success' => true,
            'message' => 'Kampanye berhasil ditandai selesai (completed).',
            'data' => $campaign->fresh(['category', 'schedules', 'disbursements', 'lpjReports', 'deadlineExtensions']),
        ]);
    }
}
