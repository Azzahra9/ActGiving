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

        $isVolunteerOnly = ($campaign->campaign_mode === 'volunteer_only');

        // 2. Validasi input & berkas gambar (pisahkan Foto Kegiatan & Bukti Kuitansi)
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
            'documentation_photos' => 'nullable|array',
            'documentation_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'receipt_photos' => 'nullable|array',
            'receipt_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
        ]);

        $hasAnyDocUpload = $request->hasFile('documentation_photos') || $request->hasFile('activity_photos');
        $hasAnyReceiptUpload = ! $isVolunteerOnly && $request->hasFile('receipt_photos');
        $hasLegacyProof = $request->hasFile('proof_image');

        if ($isVolunteerOnly && ! $hasAnyDocUpload && ! $hasLegacyProof) {
            return response()->json([
                'success' => false,
                'message' => 'Kampanye relawan wajib mengunggah minimal satu Foto Dokumentasi Kegiatan.',
                'errors' => [
                    'documentation_photos' => ['Minimal satu Foto Kegiatan wajib diunggah.'],
                ],
            ], 422);
        }

        if (! $isVolunteerOnly && ! $hasAnyDocUpload && ! $hasAnyReceiptUpload && ! $hasLegacyProof) {
            return response()->json([
                'success' => false,
                'message' => 'Harap unggah minimal satu bukti berkas gambar (Foto Kegiatan atau Bukti Kuitansi).',
            ], 422);
        }

        $proofUrl = null;
        $fileStoredPath = null;
        $documentationPhotoUrls = [];
        $receiptPhotoUrls = [];
        $seenDocHashes = [];
        $seenReceiptHashes = [];

        // 3a. Upload Foto Kegiatan dari documentation_photos[] (atau fallback alias legacy activity_photos[])
        $primaryDocField = $request->hasFile('documentation_photos')
            ? 'documentation_photos'
            : ($request->hasFile('activity_photos') ? 'activity_photos' : null);

        if ($primaryDocField) {
            foreach ($request->file($primaryDocField) as $photoFile) {
                if ($photoFile) {
                    $fileKey = $photoFile->getClientOriginalName() . '_' . $photoFile->getSize() . '_' . ($photoFile->getRealPath() ? @md5_file($photoFile->getRealPath()) : '');
                    if (isset($seenDocHashes[$fileKey])) {
                        continue;
                    }
                    $seenDocHashes[$fileKey] = true;
                    $uploaded = $this->fileUploadService->upload($photoFile, 'lpj_proofs');
                    $documentationPhotoUrls[] = $uploaded['url'];
                    if (! $proofUrl) {
                        $proofUrl = $uploaded['url'];
                        $fileStoredPath = $uploaded['path'];
                    }
                }
            }
        }

        // 3b. Upload Bukti Kuitansi terpisah (hanya untuk kampanye yang melibatkan dana)
        if (! $isVolunteerOnly && $request->hasFile('receipt_photos')) {
            foreach ($request->file('receipt_photos') as $receiptFile) {
                if ($receiptFile) {
                    $fileKey = $receiptFile->getClientOriginalName() . '_' . $receiptFile->getSize() . '_' . ($receiptFile->getRealPath() ? @md5_file($receiptFile->getRealPath()) : '');
                    if (isset($seenReceiptHashes[$fileKey])) {
                        continue;
                    }
                    $seenReceiptHashes[$fileKey] = true;
                    $uploaded = $this->fileUploadService->upload($receiptFile, 'lpj_proofs');
                    $receiptPhotoUrls[] = $uploaded['url'];
                    if (! $proofUrl) {
                        $proofUrl = $uploaded['url'];
                        $fileStoredPath = $uploaded['path'];
                    }
                }
            }
        }

        // 4. Fallback / kompatibilitas field legacy single proof_image
        if ($hasLegacyProof) {
            $uploadResult = $this->fileUploadService->upload(
                $request->file('proof_image'),
                'lpj_proofs'
            );
            $legacyUrl = $uploadResult['url'];
            if (! $proofUrl) {
                $proofUrl = $legacyUrl;
                $fileStoredPath = $uploadResult['path'];
            }
            if (empty($documentationPhotoUrls)) {
                $documentationPhotoUrls[] = $legacyUrl;
            }
        }

        $receiptPhotoUrls = $isVolunteerOnly ? [] : array_values(array_unique($receiptPhotoUrls));
        $documentationPhotoUrls = array_values(array_diff(array_unique($documentationPhotoUrls), $receiptPhotoUrls));
        $primaryProofUrl = $documentationPhotoUrls[0] ?? $proofUrl ?? ($receiptPhotoUrls[0] ?? '');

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
            'rejection_reason' => null,
            'is_final' => $isFinal,
            'report_type' => $reportType,
            'title' => $request->input('title', 'Penyaluran Bantuan Lapangan'),
            'description' => $request->description,
            'amount_spent' => $amountSpent,
            'budget_items' => $budgetItems,
            'beneficiaries_count' => $request->input('beneficiaries_count', 0),
            'volunteers_involved' => $request->input('volunteers_involved', 0),
            'field_location' => $request->input('field_location', $campaign->location),
            'proof_image_url' => $primaryProofUrl,
            'activity_photos' => $documentationPhotoUrls,
            'documentation_photos' => $documentationPhotoUrls,
            'receipt_photos' => $receiptPhotoUrls,
        ]);

        $freshLpj = $lpjReport->fresh(['campaign.category', 'campaign.user']);

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil diunggah. Menunggu verifikasi sah oleh Admin platform.',
            'data' => [
                'lpj_report' => $freshLpj,
                'file_stored_path' => $fileStoredPath,
                'public_url' => $primaryProofUrl,
                'activity_photo_urls' => $documentationPhotoUrls,
                'documentation_photos' => $documentationPhotoUrls,
                'receipt_photos' => $receiptPhotoUrls,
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
            'documentation_photos' => 'nullable|array',
            'documentation_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'receipt_photos' => 'nullable|array',
            'receipt_photos.*' => 'nullable|file|image|mimes:jpeg,png,jpg,webp|max:5120',
            'retained_photos' => 'nullable',
            'existing_activity_photos' => 'nullable',
            'retained_documentation_photos' => 'nullable',
            'existing_documentation_photos' => 'nullable',
            'retained_receipt_photos' => 'nullable',
            'existing_receipt_photos' => 'nullable',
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

        unset(
            $validated['actual_expense'],
            $validated['total_realisasi'],
            $validated['realized_amount'],
            $validated['retained_photos'],
            $validated['existing_activity_photos'],
            $validated['retained_documentation_photos'],
            $validated['existing_documentation_photos'],
            $validated['retained_receipt_photos'],
            $validated['existing_receipt_photos'],
            $validated['documentation_photos'],
            $validated['activity_photos'],
            $validated['receipt_photos']
        );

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

        $parseUrlList = function ($raw): array {
            if (is_string($raw)) {
                $decoded = json_decode($raw, true);
                $raw = is_array($decoded) ? $decoded : [];
            }

            return is_array($raw)
                ? array_values(array_filter($raw, fn ($u) => is_string($u) && trim($u) !== ''))
                : [];
        };

        // Tangani Foto Kegiatan lama yang dipertahankan vs unggahan baru
        $existingDocPhotos = ! is_null($lpj->documentation_photos)
            ? (is_array($lpj->documentation_photos) ? $lpj->documentation_photos : [])
            : (is_array($lpj->activity_photos) ? $lpj->activity_photos : []);

        $hasRetainedDocSpec = $request->hasAny([
            'retained_documentation_photos',
            'existing_documentation_photos',
            'retained_photos',
            'existing_activity_photos',
        ]);
        $baseDocPhotos = $hasRetainedDocSpec
            ? $parseUrlList(
                $request->input('retained_documentation_photos')
                ?? $request->input('existing_documentation_photos')
                ?? $request->input('retained_photos')
                ?? $request->input('existing_activity_photos')
            )
            : $existingDocPhotos;

        $docUploaded = false;
        $seenDocHashes = [];
        $primaryDocField = $request->hasFile('documentation_photos')
            ? 'documentation_photos'
            : ($request->hasFile('activity_photos') ? 'activity_photos' : null);

        if ($primaryDocField) {
            foreach ($request->file($primaryDocField) as $photoFile) {
                if ($photoFile) {
                    $fileKey = $photoFile->getClientOriginalName() . '_' . $photoFile->getSize() . '_' . ($photoFile->getRealPath() ? @md5_file($photoFile->getRealPath()) : '');
                    if (isset($seenDocHashes[$fileKey])) {
                        continue;
                    }
                    $seenDocHashes[$fileKey] = true;
                    $uploaded = $this->fileUploadService->upload($photoFile, 'lpj_proofs');
                    $baseDocPhotos[] = $uploaded['url'];
                    $docUploaded = true;
                }
            }
        }

        // Tangani Bukti Kuitansi lama yang dipertahankan vs unggahan baru
        $existingReceiptPhotos = is_array($lpj->receipt_photos) ? $lpj->receipt_photos : [];
        $hasRetainedReceiptSpec = $request->hasAny(['retained_receipt_photos', 'existing_receipt_photos']);
        $baseReceiptPhotos = $hasRetainedReceiptSpec
            ? $parseUrlList(
                $request->input('retained_receipt_photos')
                ?? $request->input('existing_receipt_photos')
            )
            : $existingReceiptPhotos;

        $receiptUploaded = false;
        $seenReceiptHashes = [];
        if (! $isVolunteerOnly && $request->hasFile('receipt_photos')) {
            foreach ($request->file('receipt_photos') as $receiptFile) {
                if ($receiptFile) {
                    $fileKey = $receiptFile->getClientOriginalName() . '_' . $receiptFile->getSize() . '_' . ($receiptFile->getRealPath() ? @md5_file($receiptFile->getRealPath()) : '');
                    if (isset($seenReceiptHashes[$fileKey])) {
                        continue;
                    }
                    $seenReceiptHashes[$fileKey] = true;
                    $uploaded = $this->fileUploadService->upload($receiptFile, 'lpj_proofs');
                    $baseReceiptPhotos[] = $uploaded['url'];
                    $receiptUploaded = true;
                }
            }
        }

        if ($request->hasFile('proof_image')) {
            $uploadResult = $this->fileUploadService->upload(
                $request->file('proof_image'),
                'lpj_proofs'
            );
            $validated['proof_image_url'] = $uploadResult['url'];
            if ($isVolunteerOnly && ! $docUploaded) {
                $baseDocPhotos[] = $uploadResult['url'];
                $docUploaded = true;
            }
        }

        $cleanDocPhotos = array_values(array_unique($baseDocPhotos));
        if ($docUploaded || $hasRetainedDocSpec || is_null($lpj->documentation_photos)) {
            $validated['documentation_photos'] = $cleanDocPhotos;
            $validated['activity_photos'] = $cleanDocPhotos;
        }

        if ($isVolunteerOnly) {
            $validated['receipt_photos'] = [];
        } elseif ($receiptUploaded || $hasRetainedReceiptSpec) {
            $cleanReceipts = array_values(array_unique($baseReceiptPhotos));
            $validated['receipt_photos'] = $cleanReceipts;
            if (empty($validated['proof_image_url']) && count($cleanReceipts) > 0) {
                $validated['proof_image_url'] = $cleanReceipts[0];
            }
        }

        $effectiveReceipts = $validated['receipt_photos'] ?? $existingReceiptPhotos;
        if (isset($validated['documentation_photos'])) {
            $validated['documentation_photos'] = array_values(array_diff($validated['documentation_photos'], $effectiveReceipts));
            $validated['activity_photos'] = $validated['documentation_photos'];
        }

        if (empty($validated['proof_image_url']) && empty($lpj->proof_image_url)) {
            $validated['proof_image_url'] = ($validated['receipt_photos'][0] ?? null)
                ?? ($cleanDocPhotos[0] ?? '');
        }

        // Revisi oleh Inisiator mengembalikan status menjadi pending dan membersihkan alasan penolakan sebelumnya
        $validated['status'] = 'pending';
        $validated['verified_at'] = null;
        $validated['rejection_reason'] = null;

        $lpj->update($validated);
        $freshLpj = $lpj->fresh(['campaign.category', 'campaign.user']);

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil diperbarui dan diajukan ulang untuk verifikasi Admin.',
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
            'campaign:id,title,user_id,status,location,campaign_mode',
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
     * Ubah Status LPJ oleh Admin (Verifikasi Sah / Tolak Beralasan / Batal)
     *
     * Endpoint: PATCH/PUT /api/admin/lpj/{id}/status atau /api/admin/lpj/{id}
     */
    public function adminUpdateStatus(Request $request, $id): JsonResponse
    {
        $lpj = LpjReport::with('campaign')->findOrFail($id);

        if (! $request->filled('rejection_reason') && $request->filled('reason')) {
            $request->merge(['rejection_reason' => $request->input('reason')]);
        }

        $validated = $request->validate([
            'status' => 'required|in:verified,sah,pending,pending_audit,needs_review,rejected',
            'rejection_reason' => 'nullable|string|max:1000',
        ]);

        $status = strtolower($validated['status']);
        if ($status === 'sah') {
            $status = 'verified';
        } elseif (in_array($status, ['pending', 'needs_review'])) {
            $status = 'pending_audit';
        }

        if ($status === 'rejected') {
            if (strtolower((string) $lpj->status) === 'rejected') {
                return response()->json([
                    'success' => false,
                    'message' => 'LPJ ini sudah dalam status ditolak dan sedang menunggu revisi inisiator.',
                ], 422);
            }

            $request->validate([
                'rejection_reason' => 'required|string|min:5|max:1000',
            ], [
                'rejection_reason.required' => 'Alasan penolakan LPJ wajib diisi (minimal 5 karakter).',
                'rejection_reason.min' => 'Alasan penolakan LPJ minimal 5 karakter.',
            ]);
            $lpj->rejection_reason = trim((string) $request->input('rejection_reason'));
        } elseif ($status === 'verified') {
            $lpj->rejection_reason = null;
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
            : ($status === 'rejected'
                ? 'Laporan Pertanggungjawaban (LPJ) ditolak dengan alasan perbaikan untuk Inisiator.'
                : 'Status LPJ berhasil diubah menjadi: ' . $status);

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $lpj->fresh('campaign'),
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
        $lpj->rejection_reason = null;
        $lpj->verified_at = now();
        $lpj->save();

        // Otomatisasi Penutupan Kampanye jika LPJ Akhir disahkan
        if (($lpj->is_final || $lpj->report_type === 'final') && $lpj->campaign) {
            $lpj->campaign->update(['status' => 'closed']);
        }

        return response()->json([
            'success' => true,
            'message' => 'Laporan Pertanggungjawaban (LPJ) berhasil dinyatakan SAH dan Terverifikasi.' . (($lpj->is_final || $lpj->report_type === 'final') ? ' Kampanye terkait otomatis disahkan selesai (ditutup).' : ''),
            'data' => $lpj->fresh('campaign'),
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
        $lpj->rejection_reason = null;
        $lpj->verified_at = null;
        $lpj->save();

        // Revert status kampanye jika sebelumnya ditutup oleh LPJ ini
        if (($lpj->is_final || $lpj->report_type === 'final') && $lpj->campaign && $lpj->campaign->status === 'closed') {
            $lpj->campaign->update(['status' => 'active']);
        }

        return response()->json([
            'success' => true,
            'message' => 'Status verifikasi LPJ dibatalkan untuk peninjauan ulang.',
            'data' => $lpj->fresh('campaign'),
        ]);
    }
}
