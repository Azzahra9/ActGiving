<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignDeadlineExtension;
use App\Models\CampaignReport;
use App\Models\Disbursement;
use App\Models\LpjReport;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * @group Administrator
 *
 * Endpoint moderasi kampanye dan verifikasi pengguna khusus Admin.
 */
class AdminController extends Controller
{
    /**
     * Semua Kampanye (Moderasi Admin)
     *
     * Admin: Melihat daftar semua kampanye untuk moderasi.
     */
    public function indexCampaigns(Request $request): JsonResponse
    {
        $query = Campaign::with(['category', 'user:id,name,email,role,avatar,is_verified,verified_at', 'lpjReports', 'disbursements', 'schedules', 'deadlineExtensions']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $campaigns = $query->latest()->get();

        return response()->json([
            'success' => true,
            'data' => $campaigns,
        ]);
    }

    /**
     * Ubah Status Kampanye (Admin)
     *
     * Admin: Moderasi status kampanye (active / rejected / closed / suspended).
     */
    public function updateCampaignStatus(Request $request, $id): JsonResponse
    {
        $campaign = Campaign::findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|in:active,rejected,closed,completed,suspended,stopped',
            'rejection_reason' => 'nullable|string|max:1000',
            'reason' => 'nullable|string|max:1000',
            'stop_reason' => 'nullable|string|max:1000',
            'admin_note' => 'nullable|string|max:1000',
            'admin_notes' => 'nullable|string|max:1000',
        ]);

        if ($validated['status'] === 'completed') {
            $eligibility = $campaign->evaluateCompletionEligibility();
            if (! ($eligibility['can_mark_completed'] ?? false)) {
                return response()->json([
                    'success' => false,
                    'message' => $eligibility['completion_lock_reason'] ?? 'Kampanye belum memenuhi syarat untuk diselesaikan (completed).',
                ], 422);
            }
        }

        $campaign->status = $validated['status'];
        if ($validated['status'] === 'rejected') {
            $reason = trim((string) ($validated['rejection_reason'] ?? $validated['admin_notes'] ?? ''));
            $campaign->rejection_reason = $reason !== '' ? $reason : null;
        } elseif (in_array($validated['status'], ['suspended', 'stopped'], true)) {
            $stopReason = trim((string) ($validated['stop_reason'] ?? $validated['reason'] ?? $validated['admin_note'] ?? $validated['admin_notes'] ?? ''));
            if ($stopReason !== '') {
                $campaign->stop_reason = $stopReason;
                $campaign->admin_note = $stopReason;
            }
            $campaign->stopped_at = now();
            $campaign->is_donation_closed = true;
        } elseif ($validated['status'] === 'active') {
            $campaign->rejection_reason = null;
            $campaign->stop_reason = null;
            $campaign->admin_note = null;
            $campaign->stopped_at = null;
        }
        $campaign->save();

        return response()->json([
            'success' => true,
            'message' => "Status kampanye berhasil diubah menjadi: {$campaign->status}.",
            'data' => $campaign,
        ]);
    }

    /**
     * Hentikan Kampanye (Admin)
     *
     * Admin: Menghentikan kampanye secara paksa dengan menyimpan alasan penghentian.
     */
    public function suspendCampaign(Request $request, $id): JsonResponse
    {
        return $this->haltCampaign($request, $id, 'suspended');
    }

    /**
     * Hentikan Kampanye (Admin - alias endpoint /stop)
     */
    public function stopCampaign(Request $request, $id): JsonResponse
    {
        return $this->haltCampaign($request, $id, 'stopped');
    }

    private function haltCampaign(Request $request, $id, string $defaultStatus = 'suspended'): JsonResponse
    {
        $campaign = Campaign::findOrFail($id);

        $rawReason = trim((string) (
            $request->input('reason') ??
            $request->input('stop_reason') ??
            $request->input('admin_note') ??
            ''
        ));

        if ($rawReason === '') {
            $request->validate([
                'reason' => 'required|string|min:5|max:1000',
            ], [
                'reason.required' => 'Alasan penghentian kampanye wajib diisi (minimal 5 karakter).',
                'reason.min' => 'Alasan penghentian kampanye minimal 5 karakter.',
            ]);
        } elseif (mb_strlen($rawReason) < 5) {
            return response()->json([
                'success' => false,
                'message' => 'Alasan penghentian kampanye minimal 5 karakter.',
                'errors' => [
                    'reason' => ['Alasan penghentian kampanye minimal 5 karakter.'],
                ],
            ], 422);
        }

        $targetStatus = in_array($request->input('status'), ['suspended', 'stopped'], true)
            ? (string) $request->input('status')
            : $defaultStatus;

        $campaignTitle = $campaign->title;
        $campaign->status = $targetStatus;
        $campaign->stop_reason = $rawReason;
        $campaign->admin_note = $rawReason;
        $campaign->stopped_at = now();
        $campaign->is_donation_closed = true;
        $campaign->save();

        return response()->json([
            'success' => true,
            'message' => "Kampanye '{$campaignTitle}' berhasil dihentikan ({$targetStatus}) oleh Admin.",
            'reason' => $rawReason,
            'data' => $campaign->fresh(),
        ]);
    }

    /**
     * Ringkasan Antrean Notifikasi Admin
     *
     * Mengembalikan jumlah item berstatus pending pada tiap modul moderasi Admin.
     */
    public function summary(): JsonResponse
    {
        $pendingCampaigns = Campaign::where('status', 'pending')->count();
        $pendingDisbursements = Disbursement::where('status', 'pending')->count();
        $pendingLpjs = LpjReport::whereIn('status', ['pending', 'pending_audit'])->count();
        $pendingDeadlineExtensions = CampaignDeadlineExtension::where('status', 'pending')->count();
        $pendingReports = CampaignReport::where('status', 'pending')->count();
        $unverifiedInitiators = User::where(function ($q) {
            $q->where('role', 'inisiator')->orWhereHas('campaigns');
        })
            ->where(function ($q) {
                $q->whereNull('role')->orWhere('role', '!=', 'admin');
            })
            ->where('is_verified', false)
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'pending_campaigns' => $pendingCampaigns,
                'pending_disbursements' => $pendingDisbursements,
                'pending_lpjs' => $pendingLpjs,
                'pending_deadline_extensions' => $pendingDeadlineExtensions,
                'pending_reports' => $pendingReports,
                'unverified_initiators' => $unverifiedInitiators,
            ],
        ]);
    }

    /**
     * Daftar Pengguna (Admin - Pengelola Pengguna)
     *
     * Admin: Melihat daftar seluruh pengguna tanpa menyertakan dokumen legalitas.
     */
    public function indexUsers(Request $request): JsonResponse
    {
        $query = User::select(
            'id',
            'name',
            'email',
            'role',
            'phone_whatsapp',
            'is_verified',
            'is_suspended',
            'suspension_reason',
            'created_at'
        );

        if ($request->filled('role')) {
            $query->where('role', $request->role);
        }

        if ($request->has('is_verified')) {
            $query->where('is_verified', $request->boolean('is_verified'));
        }

        if ($request->has('is_suspended')) {
            $query->where('is_suspended', $request->boolean('is_suspended'));
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%")
                  ->orWhere('phone_whatsapp', 'like', "%{$search}%");
            });
        }

        $perPage = (int) $request->input('per_page', 50);
        $users = $query->latest()->paginate($perPage);
        $users->getCollection()->transform(function (User $u) {
            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'phone' => $u->phone_whatsapp,
                'phone_whatsapp' => $u->phone_whatsapp,
                'is_verified' => (bool) $u->is_verified,
                'is_suspended' => (bool) ($u->is_suspended ?? false),
                'suspension_reason' => $u->suspension_reason,
                'created_at' => $u->created_at,
            ];
        });

        return response()->json([
            'success' => true,
            'data' => $users,
        ]);
    }

    /**
     * Hentikan / Aktifkan Kembali Pengguna (Admin)
     */
    public function toggleSuspendUser(Request $request, $id): JsonResponse
    {
        $user = User::findOrFail($id);

        if ($request->user() && (int) $request->user()->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak dapat menghentikan akun Anda sendiri.',
            ], 422);
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:1000',
            'suspension_reason' => 'nullable|string|max:1000',
        ]);

        $nextSuspended = ! (bool) ($user->is_suspended ?? false);
        $reason = trim((string) ($validated['reason'] ?? $validated['suspension_reason'] ?? ''));

        if ($nextSuspended) {
            $user->is_suspended = true;
            $user->suspension_reason = $reason !== '' ? $reason : null;
            $user->tokens()->delete();
        } else {
            $user->is_suspended = false;
            $user->suspension_reason = null;
        }
        $user->save();

        return response()->json([
            'success' => true,
            'message' => $user->is_suspended
                ? "Akun pengguna {$user->name} berhasil dihentikan."
                : "Akun pengguna {$user->name} berhasil diaktifkan kembali.",
            'data' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'phone' => $user->phone_whatsapp,
                'phone_whatsapp' => $user->phone_whatsapp,
                'is_verified' => (bool) $user->is_verified,
                'is_suspended' => (bool) $user->is_suspended,
                'suspension_reason' => $user->suspension_reason,
                'created_at' => $user->created_at,
            ],
        ]);
    }

    /**
     * Hapus Pengguna (Admin)
     */
    public function destroyUser(Request $request, $id): JsonResponse
    {
        $user = User::findOrFail($id);

        if ($request->user() && (int) $request->user()->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak dapat menghapus akun Anda sendiri.',
            ], 422);
        }

        $userName = $user->name;
        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json([
            'success' => true,
            'message' => "Pengguna {$userName} berhasil dihapus.",
        ]);
    }

    /**
     * Verifikasi Pengguna / Inisiator (Admin - AUTH-04)
     *
     * Admin: Verifikasi akun/dokumen identitas pengguna menjadi inisiator terverifikasi.
     */
    public function verifyUser(Request $request, $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $request->validate([
            'is_verified' => 'nullable|boolean',
        ]);

        // Default ke true jika tidak disertakan dalam body (misal PATCH tanpa payload)
        $isVerified = $request->has('is_verified')
            ? $request->boolean('is_verified')
            : true;

        $user->is_verified = $isVerified;
        $user->verified_at = $isVerified ? now() : null;
        if (strtolower((string) ($user->role ?? '')) !== 'admin') {
            $user->role = 'inisiator';
        }
        $user->save();

        return response()->json([
            'success' => true,
            'message' => $user->is_verified
                ? "Pengguna {$user->name} berhasil diverifikasi sebagai Inisiator Terpercaya."
                : "Status verifikasi pengguna {$user->name} berhasil dicabut.",
            'data' => $user,
        ]);
    }

    /**
     * Daftar Akun Inisiator (Admin - Verifikasi Inisiator)
     *
     * Mengembalikan seluruh pengguna dengan role 'inisiator' atau pernah membuat kampanye.
     */
    public function indexInitiators(Request $request): JsonResponse
    {
        $query = User::query()
            ->withCount('campaigns')
            ->where(function ($q) {
                $q->where('role', 'inisiator')->orWhereHas('campaigns');
            })
            ->where(function ($q) {
                $q->whereNull('role')->orWhere('role', '!=', 'admin');
            });

        if ($request->has('is_verified')) {
            $query->where('is_verified', $request->boolean('is_verified'));
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('city_domicile', 'like', "%{$search}%");
            });
        }

        $initiators = $query
            ->orderBy('is_verified', 'asc')
            ->latest()
            ->get()
            ->map(function (User $u) {
                return [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'role' => $u->role,
                    'phone_whatsapp' => $u->phone_whatsapp,
                    'city_domicile' => $u->city_domicile,
                    'avatar_url' => $u->avatar_url,
                    'campaigns_count' => (int) ($u->campaigns_count ?? 0),
                    'is_verified' => (bool) $u->is_verified,
                    'verified_at' => $u->verified_at?->toIso8601String(),
                    'is_suspended' => (bool) ($u->is_suspended ?? false),
                    'created_at' => $u->created_at?->toIso8601String(),
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $initiators,
        ]);
    }

    /**
     * Toggle Verifikasi Inisiator (Admin)
     */
    public function toggleVerifyInitiator(Request $request, $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $request->validate([
            'is_verified' => 'nullable|boolean',
        ]);

        $nextVerified = $request->has('is_verified')
            ? $request->boolean('is_verified')
            : ! (bool) $user->is_verified;

        $user->is_verified = $nextVerified;
        $user->verified_at = $nextVerified ? now() : null;
        if (strtolower((string) ($user->role ?? '')) !== 'admin') {
            $user->role = 'inisiator';
        }
        $user->save();

        return response()->json([
            'success' => true,
            'message' => $user->is_verified
                ? "Akun {$user->name} berhasil diverifikasi sebagai Inisiator Terverifikasi."
                : "Status verifikasi inisiator {$user->name} berhasil dibatalkan.",
            'data' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'is_verified' => (bool) $user->is_verified,
                'verified_at' => $user->verified_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * Ubah Role Pengguna (Admin)
     *
     * Admin: Menetapkan atau mencabut peran Administrator pada pengguna.
     */
    public function updateUserRole(Request $request, $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $validated = $request->validate([
            'role' => 'required|in:admin,user',
        ], [
            'role.required' => 'Peran (role) wajib dipilih.',
            'role.in' => 'Peran tidak valid. Pilihan yang tersedia: admin, user.',
        ]);

        if ($request->user() && $request->user()->id === $user->id && $validated['role'] !== 'admin') {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak dapat mencabut peran admin dari akun Anda sendiri.',
            ], 422);
        }

        $user->role = $validated['role'];
        if ($user->role === 'admin') {
            $user->is_verified = true;
        }
        $user->save();

        return response()->json([
            'success' => true,
            'message' => "Peran pengguna {$user->name} berhasil diubah menjadi: {$user->role}.",
            'data' => $user,
        ]);
    }

    /**
     * Antrean Pencairan Dana (Admin - DIS-02)
     *
     * Admin: Mengambil semua data pencairan beserta relasi campaign dan user.
     * Urutkan dari yang berstatus pending terlebih dahulu, kemudian terbaru.
     */
    public function indexDisbursements(Request $request): JsonResponse
    {
        $query = Disbursement::with([
            'campaign' => function ($q) {
                $q->select('id', 'user_id', 'category_id', 'title', 'target_amount', 'current_amount', 'status');
            },
            'campaign.user:id,name,email',
            'user:id,name,email,phone_whatsapp,city_domicile',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('bank_name', 'like', "%{$search}%")
                  ->orWhere('account_number', 'like', "%{$search}%")
                  ->orWhere('account_name', 'like', "%{$search}%")
                  ->orWhere('reason', 'like', "%{$search}%")
                  ->orWhereHas('campaign', function ($cq) use ($search) {
                      $cq->where('title', 'like', "%{$search}%");
                  })
                  ->orWhereHas('user', function ($uq) use ($search) {
                      $uq->where('name', 'like', "%{$search}%");
                  });
            });
        }

        $disbursements = $query
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Daftar pengajuan pencairan dana berhasil dimuat.',
            'data' => $disbursements,
        ]);
    }

    /**
     * Validasi Status Pencairan Dana (Admin - DIS-02)
     *
     * Admin: Memvalidasi payload (status hanya boleh approved atau rejected).
     * Ubah status pencairan tersebut di database secara ACID.
     */
    public function updateDisbursementStatus(Request $request, $id): JsonResponse
    {
        $request->validate([
            'status' => 'required|in:approved,rejected',
            'admin_notes' => 'nullable|string|max:1000',
            'reason' => 'nullable|string|max:1000',
            'notes' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($request, $id) {
            $disbursement = Disbursement::where('id', $id)
                ->lockForUpdate()
                ->first();

            if (! $disbursement) {
                return response()->json([
                    'success' => false,
                    'message' => 'Data pengajuan pencairan dana tidak ditemukan.',
                ], 404);
            }

            if ($disbursement->status !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => "Pengajuan ini telah diproses sebelumnya dengan status: {$disbursement->status}.",
                ], 422);
            }

            $campaign = Campaign::where('id', $disbursement->campaign_id)
                ->lockForUpdate()
                ->first();

            $newStatus = $request->status;

            // UC-04 A2: dana kampanye yang dibekukan/dihentikan tidak boleh dicairkan
            if ($newStatus === 'approved' && $campaign && in_array($campaign->status, ['suspended', 'stopped'], true)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Kampanye sedang dibekukan. Pencairan tidak dapat disetujui.',
                ], 422);
            }

            if ($newStatus === 'approved' && $campaign) {
                if ($campaign->current_amount < $disbursement->amount) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Saldo kampanye saat ini tidak mencukupi untuk dicairkan.',
                    ], 400);
                }

                $campaign->current_amount -= $disbursement->amount;
                $campaign->save();
            }

            $adminNotes = $request->input('admin_notes')
                ?? $request->input('reason')
                ?? $request->input('notes')
                ?? ($newStatus === 'approved' ? 'Disetujui oleh Administrator' : 'Ditolak oleh Administrator');

            $disbursement->status = $newStatus;
            $disbursement->admin_notes = $adminNotes;
            $disbursement->save();

            $disbursement->load(['campaign.user:id,name,email', 'user:id,name,email']);

            return response()->json([
                'success' => true,
                'message' => 'Status pencairan berhasil diperbarui.',
                'data' => [
                    'disbursement' => $disbursement,
                    'campaign_current_amount' => $campaign?->current_amount,
                ],
            ]);
        });
    }

    /**
     * Daftar Laporan Aduan Kampanye (Admin - REP-02)
     *
     * Admin: Mengambil seluruh data laporan aduan beserta relasi campaign dan user,
     * diurutkan dari status 'pending' terlebih dahulu.
     */
    public function indexReports(Request $request): JsonResponse
    {
        $query = CampaignReport::with([
            'campaign:id,title,user_id,status,location,image_url',
            'campaign.user:id,name,email',
            'user:id,name,email',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('reporter_name', 'like', "%{$search}%")
                  ->orWhere('reporter_email', 'like', "%{$search}%")
                  ->orWhere('category', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%")
                  ->orWhereHas('campaign', function ($cq) use ($search) {
                      $cq->where('title', 'like', "%{$search}%");
                  });
            });
        }

        $perPage = (int) $request->input('per_page', 50);

        $reports = $query
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 WHEN status = 'investigating' THEN 1 WHEN status = 'resolved' THEN 2 ELSE 3 END")
            ->latest()
            ->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Daftar laporan aduan kampanye berhasil dimuat.',
            'data' => $reports,
        ]);
    }

    /**
     * Ubah Status Laporan Aduan (Admin - REP-02)
     *
     * Admin: Mengubah status aduan menjadi investigating, resolved, dismissed, atau pending.
     */
    public function updateReportStatus(Request $request, $id): JsonResponse
    {
        $report = CampaignReport::findOrFail($id);

        $validated = $request->validate([
            'status' => 'required|in:pending,investigating,resolved,dismissed',
        ], [
            'status.required' => 'Status laporan aduan wajib diisi.',
            'status.in' => 'Status laporan tidak valid. Pilihan: pending, investigating, resolved, dismissed.',
        ]);

        $report->status = $validated['status'];
        $report->save();

        $report->load([
            'campaign:id,title,user_id,status,location,image_url',
            'campaign.user:id,name,email',
            'user:id,name,email',
        ]);

        return response()->json([
            'success' => true,
            'message' => "Status laporan aduan berhasil diubah menjadi: {$report->status}.",
            'data' => $report,
        ]);
    }

    /**
     * Daftar Pengajuan Perpanjangan Tenggat Donasi & Log Perpanjangan Otomatis (Admin)
     * Endpoint: GET /api/admin/deadline-extensions
     */
    public function indexDeadlineExtensions(Request $request): JsonResponse
    {
        $query = CampaignDeadlineExtension::with([
            'campaign:id,title,user_id,donation_deadline,deadline_extension_count,status,campaign_mode',
            'user:id,name,email',
            'reviewer:id,name',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $extensions = $query
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->latest()
            ->get();

        // Kumpulkan pula log perpanjangan otomatis ke-1 untuk keperluan audit Admin
        $campaignsWithLogs = Campaign::with('user:id,name,email')
            ->where('deadline_extension_count', '>', 0)
            ->get(['id', 'user_id', 'title', 'donation_deadline', 'deadline_extension_count', 'deadline_extension_logs', 'status']);

        $autoLogs = [];
        foreach ($campaignsWithLogs as $camp) {
            $logs = is_array($camp->deadline_extension_logs) ? $camp->deadline_extension_logs : [];
            foreach ($logs as $log) {
                $autoLogs[] = [
                    'campaign_id' => $camp->id,
                    'campaign_title' => $camp->title,
                    'initiator_name' => $camp->user?->name ?? 'Inisiator',
                    'extension_number' => $log['extension_number'] ?? 1,
                    'old_deadline' => $log['old_deadline'] ?? null,
                    'new_deadline' => $log['new_deadline'] ?? null,
                    'reason' => $log['reason'] ?? '',
                    'approved_by' => $log['approved_by'] ?? 'Sistem',
                    'approved_at' => $log['approved_at'] ?? null,
                    'type' => $log['type'] ?? 'auto_first_extension',
                ];
            }
        }

        return response()->json([
            'success' => true,
            'data' => $extensions,
            'auto_logs' => $autoLogs,
        ]);
    }

    /**
     * Setujui Pengajuan Perpanjangan Tenggat Ke-2+ (Admin)
     * Endpoint: POST /api/admin/deadline-extensions/{id}/approve
     */
    public function approveDeadlineExtension(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($request, $id, $validated) {
            $extension = CampaignDeadlineExtension::where('id', $id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($extension->status !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => "Pengajuan perpanjangan ini sudah diproses dengan status: {$extension->status}.",
                ], 422);
            }

            $campaign = Campaign::where('id', $extension->campaign_id)
                ->lockForUpdate()
                ->firstOrFail();

            $newDeadlineStr = Carbon::parse($extension->new_deadline)->format('Y-m-d');
            $oldDeadlineStr = $campaign->donation_deadline
                ? Carbon::parse($campaign->donation_deadline)->format('Y-m-d')
                : ($extension->old_deadline ? Carbon::parse($extension->old_deadline)->format('Y-m-d') : null);

            $nextCount = ((int) ($campaign->deadline_extension_count ?? 0)) + 1;
            $logs = is_array($campaign->deadline_extension_logs) ? $campaign->deadline_extension_logs : [];
            $logs[] = [
                'extension_number' => $nextCount,
                'old_deadline' => $oldDeadlineStr,
                'new_deadline' => $newDeadlineStr,
                'reason' => $extension->reason,
                'approved_by' => 'Admin: ' . ($request->user()?->name ?? 'Administrator'),
                'approved_at' => now('Asia/Jakarta')->toIso8601String(),
                'type' => 'admin_approved_extension',
                'admin_note' => $validated['admin_note'] ?? null,
            ];

            $campaign->donation_deadline = $newDeadlineStr;
            $campaign->deadline_extension_count = $nextCount;
            $campaign->deadline_extension_logs = $logs;
            $campaign->save();

            $extension->status = 'approved';
            $extension->admin_note = $validated['admin_note'] ?? null;
            $extension->reviewed_by = $request->user()?->id;
            $extension->reviewed_at = now();
            $extension->save();

            return response()->json([
                'success' => true,
                'message' => 'Pengajuan perpanjangan tenggat donasi berhasil disetujui.',
                'data' => [
                    'extension' => $extension->fresh(['campaign', 'user:id,name,email', 'reviewer:id,name']),
                    'campaign' => $campaign->fresh(),
                ],
            ]);
        });
    }

    /**
     * Tolak Pengajuan Perpanjangan Tenggat Ke-2+ (Admin)
     * Endpoint: POST /api/admin/deadline-extensions/{id}/reject
     */
    public function rejectDeadlineExtension(Request $request, $id): JsonResponse
    {
        $validated = $request->validate([
            'admin_note' => 'nullable|string|max:1000',
        ]);

        return DB::transaction(function () use ($request, $id, $validated) {
            $extension = CampaignDeadlineExtension::where('id', $id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($extension->status !== 'pending') {
                return response()->json([
                    'success' => false,
                    'message' => "Pengajuan perpanjangan ini sudah diproses dengan status: {$extension->status}.",
                ], 422);
            }

            $extension->status = 'rejected';
            $extension->admin_note = $validated['admin_note'] ?? null;
            $extension->reviewed_by = $request->user()?->id;
            $extension->reviewed_at = now();
            $extension->save();

            return response()->json([
                'success' => true,
                'message' => 'Pengajuan perpanjangan tenggat donasi telah ditolak.',
                'data' => $extension->fresh(['campaign', 'user:id,name,email', 'reviewer:id,name']),
            ]);
        });
    }

    /**
     * Setujui & Verifikasi LPJ (Admin)
     */
    public function approveLpj(Request $request, $id): JsonResponse
    {
        $request->merge(['status' => 'verified']);

        return app(LPJController::class)->adminUpdateStatus($request, $id);
    }

    /**
     * Tolak LPJ dengan Alasan Wajib (Admin)
     */
    public function rejectLpj(Request $request, $id): JsonResponse
    {
        $request->merge(['status' => 'rejected']);

        return app(LPJController::class)->adminUpdateStatus($request, $id);
    }
}
