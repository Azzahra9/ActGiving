<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\LpjReport;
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
            'user:id,name,is_verified',
            'lpjReports' => function ($q) {
                $q->whereIn('status', ['verified', 'sah'])->latest();
            },
        ]);

        // Filter status kampanye: HANYA status 'active' dan 'closed' (disetujui) untuk endpoint publik.
        // Status 'draft', 'pending', 'rejected', dan 'suspended' dilarang keras tampil pada katalog publik.
        if ($request->filled('status')) {
            $requestedStatus = (string) $request->status;
            if (in_array($requestedStatus, ['active', 'closed'], true)) {
                $query->where('status', $requestedStatus);
            } else {
                $query->whereRaw('1 = 0');
            }
        } else {
            $query->whereIn('status', ['active', 'closed']);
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

        $campaigns = $query->latest()->paginate(10);

        return response()->json([
            'success' => true,
            'data' => $campaigns,
        ]);
    }

    /**
     * Detail Kampanye
     *
     * Menampilkan detail kampanye publik beserta inisiator, kategori, & LPJ.
     *
     * @unauthenticated
     */
    public function show($id): JsonResponse
    {
        $campaign = Campaign::with([
            'category:id,category_name',
            'user:id,name,city_domicile,is_verified',
            'schedules',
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

        return response()->json([
            'success' => true,
            'data' => $campaign,
        ]);
    }

    /**
     * Buat Kampanye Baru (Inisiator)
     *
     * Inisiator: Membuat pengajuan kampanye baru (status awal: 'pending').
     */
    public function store(Request $request): JsonResponse
    {
        $requestedStatus = $request->input('status');
        $targetStatus = in_array($requestedStatus, ['draft', 'pending', 'active'], true)
            ? $requestedStatus
            : 'pending';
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
                'image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
                'image_url' => 'nullable|string|max:500',
                'first_mission_title' => 'nullable|string|max:255',
                'first_mission_date' => 'nullable|date',
                'first_mission_start_time' => 'nullable|date_format:H:i',
                'first_mission_end_time' => $request->filled('first_mission_start_time')
                    ? 'nullable|date_format:H:i|after:first_mission_start_time'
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
                'image_url' => $imageUrl,
                'status' => $targetStatus,
            ]);

            $hasFirstMissionData = ! empty($validated['first_mission_title']) && ! empty($validated['first_mission_date']);
            if ($involvesVolunteers && (! $isDraft || $hasFirstMissionData)) {
                CampaignSchedule::create([
                    'campaign_id' => $campaign->id,
                    'event_date' => $validated['first_mission_date'],
                    'start_time' => $validated['first_mission_start_time'] ?? null,
                    'end_time' => $validated['first_mission_end_time'] ?? null,
                    'title' => trim((string) $validated['first_mission_title']),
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
                : 'Pengajuan kampanye berhasil disimpan dan menunggu moderasi Admin.');

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $campaign->load(['category', 'schedules']),
        ], 201);
    }

    /**
     * Kampanye Saya (Inisiator)
     *
     * Inisiator: Melihat daftar kampanye miliknya sendiri.
     */
    public function myCampaigns(Request $request): JsonResponse
    {
        $campaigns = Campaign::with(['category', 'lpjReports', 'schedules', 'disbursements'])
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

        $requestedStatus = $request->input('status');
        if ($campaign->status === 'suspended' && in_array($requestedStatus, ['active', 'pending'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye yang dibekukan tidak dapat diaktifkan kembali oleh inisiator.',
            ], 422);
        }

        $nextStatus = in_array($requestedStatus, ['draft', 'pending', 'active'], true)
            ? $requestedStatus
            : $campaign->status;
        $isDraft = $nextStatus === 'draft';
        $isPublishing = in_array($nextStatus, ['active', 'pending'], true) && $campaign->status === 'draft';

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
        $hasExistingSchedule = $campaign->schedules()->exists();

        $rules = [
            'status' => 'nullable|in:draft,pending,active',
            'category_id' => 'sometimes|nullable|exists:categories,id',
            'category_name' => 'nullable|string|max:100',
            'title' => $isDraft ? 'sometimes|required|string|max:255' : 'sometimes|required|string|max:255',
            'description' => $isDraft ? 'nullable|string' : 'sometimes|required|string',
            'campaign_mode' => 'sometimes|required|in:fund_only,volunteer_only,both',
            'location' => $isDraft ? 'nullable|string|max:255' : 'sometimes|required|string|max:255',
            'activity_date' => 'nullable|date',
            'target_amount' => 'sometimes|nullable|numeric|min:0',
            'target_volunteers' => 'sometimes|nullable|integer|min:0',
            'image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
            'image_url' => 'nullable|string|max:500',
            'remove_image' => 'nullable|boolean',
            'first_mission_title' => 'nullable|string|max:255',
            'first_mission_date' => 'nullable|date',
            'first_mission_start_time' => 'nullable|date_format:H:i',
            'first_mission_end_time' => $request->filled('first_mission_start_time')
                ? 'nullable|date_format:H:i|after:first_mission_start_time'
                : 'nullable|date_format:H:i',
            'first_mission_description' => 'nullable|string|max:3000',
        ];

        $needsFirstMissionOnPublish = ($nextStatus === 'active' || $isPublishing)
            && $involvesVolunteers
            && ! $hasExistingSchedule;

        if ($needsFirstMissionOnPublish) {
            $rules['first_mission_title'] = 'required|string|max:255';
            $rules['first_mission_date'] = 'required|date';
            $rules['first_mission_start_time'] = 'required|date_format:H:i';
            $rules['first_mission_end_time'] = 'required|date_format:H:i|after:first_mission_start_time';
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
            'first_mission_description.required' => 'Rincian tugas & SOP relawan misi pertama wajib diisi.',
        ]);

        // Saat menerbitkan draft menjadi active/pending, pastikan field wajib kampanye sudah terisi (baik dari request atau data tersimpan)
        if ($nextStatus === 'active' || $isPublishing) {
            $mergedDescription = array_key_exists('description', $validated) ? $validated['description'] : $campaign->description;
            $mergedLocation = array_key_exists('location', $validated) ? $validated['location'] : $campaign->location;
            $publishErrors = [];

            if (blank($mergedDescription)) {
                $publishErrors['description'] = ['Deskripsi urgensi lapangan kampanye wajib diisi sebelum diterbitkan.'];
            }
            if (blank($mergedLocation)) {
                $publishErrors['location'] = ['Kota/lokasi kegiatan wajib diisi sebelum diterbitkan.'];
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

        $campaign = DB::transaction(function () use ($campaign, $validated, $nextStatus, $involvesVolunteers, $hasExistingSchedule) {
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

            $campaign->update($updateData);

            $hasFirstMissionData = ! empty($validated['first_mission_title']) && ! empty($validated['first_mission_date']);
            if ($involvesVolunteers && $hasFirstMissionData && ! $hasExistingSchedule) {
                CampaignSchedule::create([
                    'campaign_id' => $campaign->id,
                    'event_date' => $validated['first_mission_date'],
                    'start_time' => $validated['first_mission_start_time'] ?? null,
                    'end_time' => $validated['first_mission_end_time'] ?? null,
                    'title' => trim((string) $validated['first_mission_title']),
                    'description_tasks' => isset($validated['first_mission_description'])
                        ? trim((string) $validated['first_mission_description'])
                        : null,
                ]);
            }

            return $campaign;
        });

        return response()->json([
            'success' => true,
            'message' => $nextStatus === 'draft'
                ? 'Draft kampanye berhasil diperbarui.'
                : ($isPublishing ? 'Kampanye berhasil diterbitkan.' : 'Data kampanye berhasil diperbarui'),
            'data' => $campaign->load(['category', 'schedules']),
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
}
