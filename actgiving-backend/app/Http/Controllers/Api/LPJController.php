<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\LpjReport;
use App\Services\FileUploadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * @group Laporan Pertanggungjawaban (LPJ)
 *
 * Endpoint pengelolaan LPJ digital, verifikasi audit admin, dan kontrol status.
 */
class LPJController extends Controller
{
    protected FileUploadService $fileUploadService;

    /**
     * Dependency Injection untuk FileUploadService terpusat.
     */
    public function __construct(FileUploadService $fileUploadService)
    {
        $this->fileUploadService = $fileUploadService;
    }

    /**
     * Daftar LPJ Publik Suatu Kampanye
     *
     * HANYA menampilkan LPJ yang berstatus 'verified' atau 'sah' untuk konsumsi publik.
     * Inisiator pemilik kampanye atau Admin dapat melihat seluruh status bila diminta.
     *
     * @unauthenticated
     */
    public function index(Request $request, $campaign_id): JsonResponse
    {
        $campaign = Campaign::findOrFail($campaign_id);

        $query = $campaign->lpjReports();

        // Cek apakah requester adalah pemilik atau admin yang meminta semua LPJ
        $user = $request->user('sanctum');
        $canSeeAll = $user && ($user->id === $campaign->user_id || $user->role === 'admin');

        if (!$canSeeAll || !$request->boolean('all')) {
            $query->whereIn('status', ['verified', 'sah']);
        }

        $lpjReports = $query->latest()->get();

        return response()->json([
            'success' => true,
            'data' => [
                'campaign_id' => $campaign->id,
                'campaign_title' => $campaign->title,
                'lpj_reports' => $lpjReports,
            ],
        ]);
    }

    /**
     * Upload LPJ Baru (Inisiator, FR-12)
     *
     * Status awal: 'pending' (Menunggu Review & Verifikasi Sah oleh Admin).
     */
    public function store(Request $request, $campaign_id): JsonResponse
    {
        // 1. Verifikasi kepemilikan kampanye
        $campaign = Campaign::where('id', $campaign_id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $eligibility = $campaign->evaluateLpjEligibility();
        if (! ($eligibility['can_upload_lpj'] ?? false)) {
            return response()->json([
                'success' => false,
                'message' => $eligibility['lpj_lock_reason'] ?? 'Kampanye belum memenuhi syarat untuk mengunggah LPJ.',
            ], 422);
        }

        // 2. Validasi input & berkas gambar
        $request->validate([
            'description' => 'required|string|min:10',
            'title' => 'nullable|string|max:255',
            'amount_spent' => 'nullable|numeric|min:0',
            'total_realisasi' => 'nullable|numeric|min:0',
            'realized_amount' => 'nullable|numeric|min:0',
            'field_location' => 'nullable|string|max:255',
            'beneficiaries_count' => 'nullable|integer|min:0',
            'volunteers_involved' => 'nullable|integer|min:0',
            'budget_items' => 'nullable',
            'is_final' => 'nullable',
            'report_type' => 'nullable|in:progress,final',
            'proof_image' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'activity_photos' => 'nullable|array',
            'activity_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
        ]);

        if (!$request->hasFile('proof_image') && !$request->hasFile('activity_photos')) {
            return response()->json([
                'success' => false,
                'message' => 'Harap unggah minimal satu bukti berkas gambar (proof_image atau activity_photos).',
            ], 422);
        }

        $proofUrl = null;
        $fileStoredPath = null;
        $activityPhotoUrls = [];

        // 3. Upload berkas activity_photos jika ada (cegah duplikasi berkas)
        if ($request->hasFile('activity_photos')) {
            foreach ($request->file('activity_photos') as $photoFile) {
                if ($photoFile) {
                    $uploaded = $this->fileUploadService->upload($photoFile, 'lpj_proofs');
                    $activityPhotoUrls[] = $uploaded['url'];
                    if (!$proofUrl) {
                        $proofUrl = $uploaded['url'];
                        $fileStoredPath = $uploaded['path'];
                    }
                }
            }
        }

        // 4. Jika proof_image diunggah dan activity_photos belum ada, upload proof_image
        if (!$proofUrl && $request->hasFile('proof_image')) {
            $uploadResult = $this->fileUploadService->upload(
                $request->file('proof_image'),
                'lpj_proofs'
            );
            $proofUrl = $uploadResult['url'];
            $fileStoredPath = $uploadResult['path'];
            $activityPhotoUrls[] = $proofUrl;
        }

        $activityPhotoUrls = array_values(array_unique($activityPhotoUrls));

        $isVolunteerOnly = ($campaign->campaign_mode === 'volunteer_only');

        // Parse budget_items jika berbentuk JSON string
        $budgetItems = $request->input('budget_items');
        if (is_string($budgetItems)) {
            $budgetItems = json_decode($budgetItems, true);
        }

        if ($isVolunteerOnly) {
            // Kampanye relawan murni tidak memiliki pos belanja & nominal pengeluaran
            $budgetItems = null;
            $amountSpent = 0;
        } else {
            // Ambil nominal realisasi secara presisi: total_realisasi / amount_spent / realized_amount / kalkulasi budget_items
            $amountSpent = $request->input('total_realisasi')
                ?? $request->input('amount_spent')
                ?? $request->input('realized_amount');

            if ((is_null($amountSpent) || floatval($amountSpent) <= 0) && is_array($budgetItems) && count($budgetItems) > 0) {
                $amountSpent = array_reduce($budgetItems, function ($carry, $item) {
                    return $carry + floatval($item['amount'] ?? 0);
                }, 0);
            }

            $amountSpent = floatval($amountSpent ?? 0);
        }

        $isFinal = false;
        if ($request->has('is_final')) {
            $isFinal = filter_var($request->input('is_final'), FILTER_VALIDATE_BOOLEAN);
        } elseif ($request->input('report_type') === 'final') {
            $isFinal = true;
        }

        $reportType = $isFinal ? 'final' : ($request->input('report_type') === 'final' ? 'final' : 'progress');

        // 5. Simpan record LPJ ke database dengan status 'pending'
        $lpjReport = LpjReport::create([
            'campaign_id' => $campaign->id,
            'status' => 'pending',
            'is_final' => $isFinal,
            'report_type' => $reportType,
            'title' => $request->input('title', 'Penyaluran Bantuan Lapangan'),
            'description' => $request->description,
            'amount_spent' => $amountSpent,
            'budget_items' => $budgetItems,
            'beneficiaries_count' => $request->input('beneficiaries_count', 0),
            'volunteers_involved' => $request->input('volunteers_involved', 0),
            'field_location' => $request->input('field_location', $campaign->location),
            'proof_image_url' => $proofUrl ?? '',
            'activity_photos' => $activityPhotoUrls,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil diunggah. Menunggu verifikasi sah oleh Admin platform.',
            'data' => [
                'lpj_report' => $lpjReport,
                'file_stored_path' => $fileStoredPath,
                'public_url' => $proofUrl,
                'activity_photo_urls' => $activityPhotoUrls,
            ],
        ], 201);
    }

    /**
     * Update LPJ (Inisiator) melalui route nested /campaigns/{campaign_id}/lpj/{id}
     *
     * ATURAN PENGUNCIAN: Jika LPJ sudah berstatus 'verified' atau 'sah',
     * Inisiator DILARANG mengubah data (Read-Only / 403 Forbidden).
     */
    public function update(Request $request, $campaign_id, $id): JsonResponse
    {
        $campaign = Campaign::findOrFail($campaign_id);
        $user = $request->user();
        $isOwnerOrAdmin = $user && (
            (int) $campaign->user_id === (int) $user->id ||
            strtolower((string) ($user->role ?? '')) === 'admin'
        );
        if (! $isOwnerOrAdmin) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki otorisasi untuk mengubah LPJ kampanye ini.',
            ], 403);
        }

        $lpj = LpjReport::where('campaign_id', $campaign->id)->findOrFail($id);

        return $this->performUpdate($request, $campaign, $lpj);
    }

    /**
     * Update LPJ (Inisiator) melalui route langsung PUT/PATCH/POST /api/lpjs/{id}
     */
    public function updateStandalone(Request $request, $id): JsonResponse
    {
        $lpj = LpjReport::with('campaign')->findOrFail($id);
        $campaign = $lpj->campaign;
        if (! $campaign) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye terkait LPJ tidak ditemukan.',
            ], 404);
        }

        $user = $request->user();
        $isOwnerOrAdmin = $user && (
            (int) $campaign->user_id === (int) $user->id ||
            strtolower((string) ($user->role ?? '')) === 'admin'
        );
        if (! $isOwnerOrAdmin) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki otorisasi untuk mengubah LPJ ini.',
            ], 403);
        }

        return $this->performUpdate($request, $campaign, $lpj);
    }

    /**
     * Eksekusi pembaruan record LPJ yang sudah ada (tanpa membuat record baru)
     * serta mempertahankan foto lama jika tidak diganti.
     */
    private function performUpdate(Request $request, Campaign $campaign, LpjReport $lpj): JsonResponse
    {
        // ATURAN PENGUNCIAN: Status verified / sah terkunci secara permanen bagi Inisiator
        if (in_array(strtolower((string) $lpj->status), ['verified', 'sah'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Laporan Pertanggungjawaban (LPJ) ini telah diverifikasi Sah oleh Admin dan berstatus Terkunci (Read-Only). Perubahan tidak diizinkan demi integritas audit.',
            ], 403);
        }

        $validated = $request->validate([
            'title' => 'sometimes|string|max:255',
            'description' => 'sometimes|string|min:10',
            'amount_spent' => 'sometimes|numeric|min:0',
            'actual_expense' => 'sometimes|numeric|min:0',
            'total_realisasi' => 'sometimes|numeric|min:0',
            'realized_amount' => 'sometimes|numeric|min:0',
            'field_location' => 'nullable|string|max:255',
            'beneficiaries_count' => 'nullable|integer|min:0',
            'volunteers_involved' => 'nullable|integer|min:0',
            'budget_items' => 'nullable',
            'is_final' => 'nullable',
            'report_type' => 'nullable|in:progress,final',
            'proof_image' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'activity_photos' => 'nullable|array',
            'activity_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'retained_photos' => 'nullable',
            'existing_activity_photos' => 'nullable',
        ]);

        $isVolunteerOnly = ($campaign->campaign_mode === 'volunteer_only');

        if ($isVolunteerOnly) {
            $validated['amount_spent'] = 0;
            $validated['budget_items'] = null;
        } else {
            if (
                $request->has('total_realisasi') ||
                $request->has('amount_spent') ||
                $request->has('realized_amount') ||
                $request->has('actual_expense')
            ) {
                $val = $request->input('total_realisasi')
                    ?? $request->input('amount_spent')
                    ?? $request->input('realized_amount')
                    ?? $request->input('actual_expense');
                $validated['amount_spent'] = floatval($val ?? 0);
            } elseif ($request->has('budget_items')) {
                $bItems = is_string($request->input('budget_items'))
                    ? json_decode($request->input('budget_items'), true)
                    : $request->input('budget_items');
                if (is_array($bItems) && count($bItems) > 0) {
                    $validated['amount_spent'] = array_reduce($bItems, function ($carry, $item) {
                        return $carry + floatval($item['amount'] ?? 0);
                    }, 0);
                }
            }

            if ($request->has('budget_items')) {
                $decoded = is_string($request->input('budget_items'))
                    ? json_decode($request->input('budget_items'), true)
                    : $request->input('budget_items');
                if (is_array($decoded)) {
                    $validated['budget_items'] = $decoded;
                }
            }
        }

        unset($validated['actual_expense'], $validated['total_realisasi'], $validated['realized_amount'], $validated['retained_photos'], $validated['existing_activity_photos']);

        if ($request->has('is_final') || $request->has('report_type')) {
            $isFinal = false;
            if ($request->has('is_final')) {
                $isFinal = filter_var($request->input('is_final'), FILTER_VALIDATE_BOOLEAN);
            } elseif ($request->input('report_type') === 'final') {
                $isFinal = true;
            }
            $validated['is_final'] = $isFinal;
            $validated['report_type'] = $isFinal ? 'final' : 'progress';
        }

        // Tangani foto lama yang dipertahankan vs unggahan foto baru
        $existingPhotos = is_array($lpj->activity_photos) ? $lpj->activity_photos : [];
        $hasRetainedSpec = $request->has('retained_photos') || $request->has('existing_activity_photos');
        if ($hasRetainedSpec) {
            $rawRetained = $request->input('retained_photos') ?? $request->input('existing_activity_photos');
            if (is_string($rawRetained)) {
                $decodedRetained = json_decode($rawRetained, true);
                $rawRetained = is_array($decodedRetained) ? $decodedRetained : [];
            }
            $basePhotos = is_array($rawRetained)
                ? array_values(array_filter($rawRetained, fn ($u) => is_string($u) && trim($u) !== ''))
                : [];
        } else {
            $basePhotos = $existingPhotos;
        }

        if ($request->hasFile('proof_image')) {
            $uploadResult = $this->fileUploadService->upload(
                $request->file('proof_image'),
                'lpj_proofs'
            );
            $validated['proof_image_url'] = $uploadResult['url'];
        }

        if ($request->hasFile('activity_photos')) {
            foreach ($request->file('activity_photos') as $photoFile) {
                if ($photoFile) {
                    $uploaded = $this->fileUploadService->upload($photoFile, 'lpj_proofs');
                    $basePhotos[] = $uploaded['url'];
                    if (empty($validated['proof_image_url']) && empty($lpj->proof_image_url)) {
                        $validated['proof_image_url'] = $uploaded['url'];
                    }
                }
            }
            $validated['activity_photos'] = array_values(array_unique($basePhotos));
        } elseif ($hasRetainedSpec) {
            $validated['activity_photos'] = array_values(array_unique($basePhotos));
            if (empty($validated['proof_image_url'])) {
                $validated['proof_image_url'] = $validated['activity_photos'][0] ?? ($lpj->proof_image_url ?? '');
            }
        }

        // Jika sebelumnya ditolak, ubah kembali menjadi pending agar diverifikasi ulang Admin
        if (strtolower((string) $lpj->status) === 'rejected') {
            $validated['status'] = 'pending';
            $validated['verified_at'] = null;
        }

        $lpj->update($validated);
        $freshLpj = $lpj->fresh();

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil diperbarui.',
            'data' => $freshLpj,
        ]);
    }

    /**
     * Hapus LPJ (Inisiator)
     *
     * ATURAN PENGUNCIAN: Jika LPJ sudah berstatus 'verified' atau 'sah',
     * Inisiator DILARANG menghapus data (403 Forbidden).
     */
    public function destroy(Request $request, $campaign_id, $id): JsonResponse
    {
        $campaign = Campaign::where('id', $campaign_id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $lpj = LpjReport::where('campaign_id', $campaign->id)->findOrFail($id);

        // ATURAN PENGUNCIAN
        if (in_array(strtolower($lpj->status), ['verified', 'sah'])) {
            return response()->json([
                'success' => false,
                'message' => 'Laporan Pertanggungjawaban (LPJ) ini telah diverifikasi Sah oleh Admin dan berstatus Terkunci. Penghapusan tidak diizinkan demi transparansi publik.',
            ], 403);
        }

        // Hapus file gambar jika ada
        if ($lpj->proof_image_url) {
            $this->fileUploadService->delete($lpj->proof_image_url);
        }

        $lpj->delete();

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil dihapus.',
        ]);
    }

    /**
     * Daftar Seluruh LPJ untuk Audit Admin
     *
     * Admin: Melihat seluruh antrean LPJ beserta statusnya.
     */
    public function adminIndex(Request $request): JsonResponse
    {
        $query = LpjReport::with([
            'campaign:id,title,user_id,status,location',
            'campaign.user:id,name,email',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $reports = $query->latest()->get();

        return response()->json([
            'success' => true,
            'data' => $reports,
        ]);
    }

    /**
     * Ubah Status LPJ oleh Admin (Verifikasi Sah / Batal)
     *
     * Endpoint: PATCH/PUT /api/admin/lpj/{id}/status atau /api/admin/lpj/{id}
     */
    public function adminUpdateStatus(Request $request, $id): JsonResponse
    {
        $lpj = LpjReport::with('campaign')->findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|in:verified,sah,pending,pending_audit,needs_review,rejected',
        ]);

        $status = strtolower($validated['status']);
        if ($status === 'sah') {
            $status = 'verified';
        } elseif (in_array($status, ['pending', 'needs_review'])) {
            $status = 'pending_audit';
        }

        $lpj->status = $status;
        $lpj->verified_at = ($status === 'verified') ? now() : null;
        $lpj->save();

        // Otomatisasi Penutupan Kampanye: JIKA admin menyetujui (mengesahkan) sebuah LPJ
        // DAN LPJ tersebut berstatus is_final = true (LPJ Akhir),
        // MAKA update status campaign yang berelasi menjadi 'closed'.
        if ($status === 'verified' && ($lpj->is_final || $lpj->report_type === 'final')) {
            if ($lpj->campaign) {
                $lpj->campaign->update(['status' => 'closed']);
            }
        } elseif ($status !== 'verified' && ($lpj->is_final || $lpj->report_type === 'final')) {
            if ($lpj->campaign && $lpj->campaign->status === 'closed') {
                $lpj->campaign->update(['status' => 'active']);
            }
        }

        $message = $status === 'verified'
            ? 'Laporan Pertanggungjawaban (LPJ) berhasil diverifikasi SAH dan kini tampil di linimasa publik.' . (($lpj->is_final || $lpj->report_type === 'final') ? ' Kampanye terkait otomatis disahkan selesai (ditutup).' : '')
            : 'Status LPJ berhasil diubah menjadi: ' . $status;

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $lpj->load('campaign'),
        ]);
    }

    /**
     * Verifikasi Sah LPJ (Admin Shortcut)
     *
     * Endpoint: PATCH /api/admin/lpj/{id}/verify
     */
    public function adminVerify($id): JsonResponse
    {
        $lpj = LpjReport::with('campaign')->findOrFail($id);
        $lpj->status = 'verified';
        $lpj->verified_at = now();
        $lpj->save();

        // Otomatisasi Penutupan Kampanye jika LPJ Akhir disahkan
        if (($lpj->is_final || $lpj->report_type === 'final') && $lpj->campaign) {
            $lpj->campaign->update(['status' => 'closed']);
        }

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil dinyatakan SAH dan Terverifikasi.' . (($lpj->is_final || $lpj->report_type === 'final') ? ' Kampanye terkait otomatis disahkan selesai (ditutup).' : ''),
            'data' => $lpj->load('campaign'),
        ]);
    }

    /**
     * Batalkan Verifikasi LPJ (Admin Shortcut)
     *
     * Endpoint: PATCH /api/admin/lpj/{id}/unverify
     */
    public function adminUnverify($id): JsonResponse
    {
        $lpj = LpjReport::with('campaign')->findOrFail($id);
        $lpj->status = 'pending_audit';
        $lpj->verified_at = null;
        $lpj->save();

        // Revert status kampanye jika sebelumnya ditutup oleh LPJ ini
        if (($lpj->is_final || $lpj->report_type === 'final') && $lpj->campaign && $lpj->campaign->status === 'closed') {
            $lpj->campaign->update(['status' => 'active']);
        }

        return response()->json([
            'success' => true,
            'message' => 'Status verifikasi LPJ dibatalkan untuk peninjauan ulang.',
            'data' => $lpj->load('campaign'),
        ]);
    }
}
