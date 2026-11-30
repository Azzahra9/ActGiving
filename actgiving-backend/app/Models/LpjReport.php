<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LpjReport extends Model
{
    use HasFactory;

    protected $fillable = [
        'campaign_id',
        'status',
        'rejection_reason',
        'is_final',
        'report_type',
        'title',
        'description',
        'amount_spent',
        'budget_items',
        'beneficiaries_count',
        'volunteers_involved',
        'field_location',
        'proof_image_url',
        'activity_photos',
        'documentation_photos',
        'receipt_photos',
        'verified_at',
    ];

    protected $casts = [
        'is_final' => 'boolean',
        'activity_photos' => 'array',
        'documentation_photos' => 'array',
        'receipt_photos' => 'array',
        'budget_items' => 'array',
        'amount_spent' => 'decimal:2',
        'beneficiaries_count' => 'integer',
        'volunteers_involved' => 'integer',
        'verified_at' => 'datetime',
    ];

    protected $appends = [
        'total_realisasi',
        'realized_amount',
    ];

    /**
     * Accessor untuk total_realisasi agar konsisten dengan payload frontend
     */
    public function getTotalRealisasiAttribute(): float
    {
        return (float) ($this->amount_spent ?? 0);
    }

    /**
     * Accessor untuk realized_amount
     */
    public function getRealizedAmountAttribute(): float
    {
        return (float) ($this->amount_spent ?? 0);
    }

    /**
     * Pastikan documentation_photos & receipt_photos selalu tersedia dalam array JSON response.
     */
    public function toArray(): array
    {
        $array = parent::toArray();

        $activity = is_array($array['activity_photos'] ?? null) ? $array['activity_photos'] : [];
        $receipts = is_array($array['receipt_photos'] ?? null)
            ? array_values(array_unique(array_filter($array['receipt_photos'])))
            : [];
        $docs = is_array($array['documentation_photos'] ?? null)
            ? $array['documentation_photos']
            : $activity;

        $array['receipt_photos'] = $receipts;
        $array['documentation_photos'] = array_values(array_diff(array_unique(array_filter($docs)), $receipts));
        if (! array_key_exists('rejection_reason', $array)) {
            $array['rejection_reason'] = null;
        }

        return $array;
    }

    /**
     * Kampanye yang dilaporkan.
     */
    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class, 'campaign_id');
    }
}
