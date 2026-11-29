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
        'status',
        'campaign_mode',
        'image_url',
    ];

    protected $appends = [
        'can_upload_lpj',
        'lpj_required',
        'lpj_lock_reason',
    ];

    protected function casts(): array
    {
        return [
            'target_amount' => 'decimal:2',
            'current_amount' => 'decimal:2',
            'target_volunteers' => 'integer',
            'current_volunteers' => 'integer',
            'activity_date' => 'date',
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
            ->orderBy('start_time', 'asc');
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
                'lpj_lock_reason' => 'Kampanye masih berstatus draft. Terbitkan kampanye terlebih dahulu sebelum mengunggah LPJ.',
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
}
