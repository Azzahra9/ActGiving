<?php

namespace App\Models;

use App\Services\FileUploadService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Campaign extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'category_id',
        'title',
        'description',
        'target_amount',
        'current_amount',
        'target_volunteers',
        'current_volunteers',
        'location',
        'activity_date',
        'donation_deadline',
        'is_donation_closed',
        'deadline_extension_count',
        'deadline_extension_logs',
        'status',
        'rejection_reason',
        'stop_reason',
        'admin_note',
        'stopped_at',
        'campaign_mode',
        'image_url',
    ];

    protected $appends = [
        'can_upload_lpj',
        'lpj_required',
        'lpj_lock_reason',
        'is_donation_open',
        'is_target_exceeded',
        'disbursed_amount',
        'remaining_disbursable_amount',
        'can_mark_completed',
        'completion_lock_reason',
    ];

    protected function casts(): array
    {
        return [
            'target_amount' => 'decimal:2',
            'current_amount' => 'decimal:2',
            'target_volunteers' => 'integer',
            'current_volunteers' => 'integer',
            'activity_date' => 'date',
            'donation_deadline' => 'date:Y-m-d',
            'stopped_at' => 'datetime',
            'is_donation_closed' => 'boolean',
            'deadline_extension_count' => 'integer',
            'deadline_extension_logs' => 'array',
        ];
    }

    /**
     * Pastikan image_url selalu ter-resolve secara konsisten ke URL media publik yang valid.
     */
    protected function imageUrl(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => FileUploadService::resolvePublicUrl($value),
        );
    }

    /**
     * Inisiator pembuat kampanye.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Kategori kampanye.
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    /**
     * Daftar donasi untuk kampanye ini.
     */
    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class, 'campaign_id');
    }

    /**
     * Daftar pendaftaran relawan untuk kampanye ini.
     */
    public function volunteerRegistrations(): HasMany
    {
        return $this->hasMany(VolunteerRegistration::class, 'campaign_id');
    }

    /**
     * Laporan Pertanggungjawaban (LPJ) untuk kampanye ini.
     */
    public function lpjReports(): HasMany
    {
        return $this->hasMany(LpjReport::class, 'campaign_id');
    }

    /**
     * Riwayat pencairan dana (disbursements) kampanye ini.
     */
    public function disbursements(): HasMany
    {
        return $this->hasMany(Disbursement::class, 'campaign_id');
    }

    /**
     * Laporan aduan kampanye fiktif/penipuan dari publik.
     */
    public function reports(): HasMany
    {
        return $this->hasMany(CampaignReport::class, 'campaign_id');
    }

    /**
     * Jadwal / misi harian lapangan kampanye.
     */
    public function schedules(): HasMany
    {
        return $this->hasMany(CampaignSchedule::class, 'campaign_id')
            ->orderBy('event_date', 'asc')
            ->orderBy('start_time', 'asc')
            ->orderBy('id', 'asc');
    }

    /**
     * Pengajuan perpanjangan tenggat donasi kampanye ini.
     */
    public function deadlineExtensions(): HasMany
    {
        return $this->hasMany(CampaignDeadlineExtension::class, 'campaign_id')
            ->latest();
    }

    /**
     * Evaluasi kelayakan & kewajiban unggah LPJ berdasarkan status, mode kampanye,
     * pencairan dana yang disetujui, serta jadwal misi yang sudah selesai.
     */
    public function evaluateLpjEligibility(): array
    {
        $status = strtolower((string) ($this->status ?? 'pending'));

        if ($status === 'draft') {
            return [
                'can_upload_lpj' => false,
                'lpj_required' => false,
                'lpj_lock_reason' => 'Kampanye masih berstatus draft. Ajukan & tunggu persetujuan Admin sebelum mengunggah LPJ.',
            ];
        }

        if ($status === 'pending') {
            return [
                'can_upload_lpj' => false,
                'lpj_required' => false,
                'lpj_lock_reason' => 'Kampanye masih menunggu persetujuan Admin dan belum tayang ke publik.',
            ];
        }

        if ($status === 'rejected') {
            return [
                'can_upload_lpj' => false,
                'lpj_required' => false,
                'lpj_lock_reason' => 'Kampanye berstatus ditolak dan tidak dapat mengunggah LPJ.',
            ];
        }

        $disbursements = $this->relationLoaded('disbursements')
            ? $this->disbursements
            : $this->disbursements()->get();

        $schedules = $this->relationLoaded('schedules')
            ? $this->schedules
            : $this->schedules()->get();

        $hasLpj = ($this->relationLoaded('lpjReports') && $this->lpjReports->isNotEmpty())
            ? true
            : $this->lpjReports()->exists();

        $hasApprovedDisbursement = $disbursements->contains(function ($disbursement) {
            return in_array(strtolower((string) ($disbursement->status ?? '')), ['approved', 'disbursed'], true);
        });

        $nowJakarta = Carbon::now('Asia/Jakarta');
        $hasCompletedSchedule = $schedules->contains(function ($schedule) use ($nowJakarta) {
            if (empty($schedule->event_date)) {
                return false;
            }
            $dateStr = Carbon::parse($schedule->event_date)->format('Y-m-d');
            $endTimeStr = trim((string) ($schedule->end_time ?? ''));
            if ($endTimeStr === '') {
                $endTimeStr = '23:59:59';
            } elseif (preg_match('/^\d{1,2}:\d{2}$/', $endTimeStr)) {
                $endTimeStr .= ':00';
            }
            try {
                $scheduleEnd = Carbon::parse("{$dateStr} {$endTimeStr}", 'Asia/Jakarta');

                return $scheduleEnd->lessThanOrEqualTo($nowJakarta);
            } catch (\Throwable $e) {
                return false;
            }
        });

        $mode = (string) ($this->campaign_mode ?? 'both');

        if ($mode === 'fund_only') {
            $canUpload = $hasApprovedDisbursement;

            return [
                'can_upload_lpj' => $canUpload,
                'lpj_required' => $canUpload && ! $hasLpj,
                'lpj_lock_reason' => $canUpload ? null : 'Tersedia setelah pencairan dana disetujui oleh Admin.',
            ];
        }

        if ($mode === 'volunteer_only') {
            $canUpload = $hasCompletedSchedule;

            return [
                'can_upload_lpj' => $canUpload,
                'lpj_required' => $canUpload && ! $hasLpj,
                'lpj_lock_reason' => $canUpload ? null : 'Tersedia setelah jadwal misi selesai dilaksanakan.',
            ];
        }

        $canUpload = $hasApprovedDisbursement || $hasCompletedSchedule;

        return [
            'can_upload_lpj' => $canUpload,
            'lpj_required' => $canUpload && ! $hasLpj,
            'lpj_lock_reason' => $canUpload ? null : 'Tersedia setelah pencairan dana disetujui atau jadwal misi selesai dilaksanakan.',
        ];
    }

    public function getCanUploadLpjAttribute(): bool
    {
        return (bool) ($this->evaluateLpjEligibility()['can_upload_lpj'] ?? false);
    }

    public function getLpjRequiredAttribute(): bool
    {
        return (bool) ($this->evaluateLpjEligibility()['lpj_required'] ?? false);
    }

    public function getLpjLockReasonAttribute(): ?string
    {
        return $this->evaluateLpjEligibility()['lpj_lock_reason'] ?? null;
    }

    /**
     * Apakah penerimaan donasi saat ini masih terbuka.
     */
    public function isDonationOpen(): bool
    {
        if (strtolower((string) ($this->status ?? '')) !== 'active') {
            return false;
        }

        if ($this->campaign_mode === 'volunteer_only') {
            return false;
        }

        if ((bool) $this->is_donation_closed) {
            return false;
        }

        if (! empty($this->donation_deadline)) {
            $deadlineYmd = Carbon::parse($this->donation_deadline)->format('Y-m-d');
            $deadlineEnd = Carbon::parse($deadlineYmd, 'Asia/Jakarta')->endOfDay();
            if (Carbon::now('Asia/Jakarta')->greaterThan($deadlineEnd)) {
                return false;
            }
        }

        return true;
    }

    public function getIsDonationOpenAttribute(): bool
    {
        return $this->isDonationOpen();
    }

    public function getIsTargetExceededAttribute(): bool
    {
        return (float) ($this->target_amount ?? 0) > 0
            && (float) ($this->current_amount ?? 0) > (float) ($this->target_amount ?? 0);
    }

    public function getDisbursedAmountAttribute(): float
    {
        $disbursements = $this->relationLoaded('disbursements')
            ? $this->disbursements
            : $this->disbursements()->get();

        return (float) $disbursements
            ->filter(fn ($d) => in_array(strtolower((string) ($d->status ?? '')), ['approved', 'disbursed'], true))
            ->sum('amount');
    }

    public function getRemainingDisbursableAmountAttribute(): float
    {
        return max(0.0, (float) ($this->current_amount ?? 0) - $this->disbursed_amount);
    }

    /**
     * Evaluasi syarat penuntasan kampanye menjadi status 'completed'.
     * - Minimal 1 LPJ telah diunggah.
     * - Mode berbasis relawan ('volunteer_only' / 'both'): seluruh jadwal misi telah selesai.
     * - Mode berbasis dana ('fund_only' / 'both'): penerimaan donasi sudah berakhir/ditutup & dana dicairkan.
     */
    public function evaluateCompletionEligibility(): array
    {
        $status = strtolower((string) ($this->status ?? 'pending'));
        if (in_array($status, ['draft', 'pending', 'rejected', 'suspended', 'stopped'], true)) {
            return [
                'can_mark_completed' => false,
                'completion_lock_reason' => 'Kampanye harus berstatus aktif sebelum dapat diselesaikan.',
            ];
        }

        $hasLpj = ($this->relationLoaded('lpjReports') && $this->lpjReports->isNotEmpty())
            ? true
            : $this->lpjReports()->exists();

        if (! $hasLpj) {
            return [
                'can_mark_completed' => false,
                'completion_lock_reason' => 'Minimal 1 Laporan Pertanggungjawaban (LPJ) wajib diunggah sebelum kampanye ditandai selesai.',
            ];
        }

        $mode = (string) ($this->campaign_mode ?? 'both');
        $involvesFunds = in_array($mode, ['fund_only', 'both'], true);
        $involvesVolunteers = in_array($mode, ['volunteer_only', 'both'], true);

        if ($involvesFunds) {
            if ($this->isDonationOpen()) {
                return [
                    'can_mark_completed' => false,
                    'completion_lock_reason' => 'Masa penerimaan donasi belum berakhir atau belum ditutup.',
                ];
            }

            if ((float) ($this->current_amount ?? 0) > 0 && $this->disbursed_amount <= 0) {
                return [
                    'can_mark_completed' => false,
                    'completion_lock_reason' => 'Dana donasi yang terkumpul belum memiliki pencairan yang disetujui.',
                ];
            }
        }

        if ($involvesVolunteers) {
            $schedules = $this->relationLoaded('schedules')
                ? $this->schedules
                : $this->schedules()->get();

            if ($schedules->isEmpty()) {
                return [
                    'can_mark_completed' => false,
                    'completion_lock_reason' => 'Kampanye relawan belum memiliki jadwal misi yang diselesaikan.',
                ];
            }

            $nowJakarta = Carbon::now('Asia/Jakarta');
            $hasUnfinishedSchedule = $schedules->contains(function ($schedule) use ($nowJakarta) {
                if (empty($schedule->event_date)) {
                    return true;
                }
                $dateStr = Carbon::parse($schedule->event_date)->format('Y-m-d');
                $endTimeStr = trim((string) ($schedule->end_time ?? ''));
                if ($endTimeStr === '') {
                    $endTimeStr = '23:59:59';
                } elseif (preg_match('/^\d{1,2}:\d{2}$/', $endTimeStr)) {
                    $endTimeStr .= ':00';
                }
                try {
                    $scheduleEnd = Carbon::parse("{$dateStr} {$endTimeStr}", 'Asia/Jakarta');

                    return $scheduleEnd->greaterThan($nowJakarta);
                } catch (\Throwable $e) {
                    return true;
                }
            });

            if ($hasUnfinishedSchedule) {
                return [
                    'can_mark_completed' => false,
                    'completion_lock_reason' => 'Masih ada jadwal misi relawan yang belum selesai dilaksanakan.',
                ];
            }
        }

        return [
            'can_mark_completed' => true,
            'completion_lock_reason' => null,
        ];
    }

    public function getCanMarkCompletedAttribute(): bool
    {
        return (bool) ($this->evaluateCompletionEligibility()['can_mark_completed'] ?? false);
    }

    public function getCompletionLockReasonAttribute(): ?string
    {
        return $this->evaluateCompletionEligibility()['completion_lock_reason'] ?? null;
    }
}
