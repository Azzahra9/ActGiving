<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Category;
use App\Models\Donation;
use App\Models\LpjReport;
use App\Models\User;
use App\Models\VolunteerRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicStatsTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_stats_and_campaigns_summary_reflect_real_database_records(): void
    {
        $initiator = User::create([
            'name' => 'Inisiator Stats',
            'email' => 'initiator-stats@actgiving.com',
            'password' => bcrypt('password123'),
            'role' => 'user',
            'is_verified' => true,
        ]);

        $volunteer1 = User::create([
            'name' => 'Relawan Satu',
            'email' => 'relawan1@actgiving.com',
            'password' => bcrypt('password123'),
            'role' => 'user',
        ]);

        $volunteer2 = User::create([
            'name' => 'Relawan Dua',
            'email' => 'relawan2@actgiving.com',
            'password' => bcrypt('password123'),
            'role' => 'user',
        ]);

        $category = Category::create(['category_name' => 'Pendidikan']);

        $activeCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Beasiswa Anak Negeri',
            'description' => 'Kampanye aktif terverifikasi.',
            'target_amount' => 10000000,
            'current_amount' => 3500000,
            'target_volunteers' => 10,
            'current_volunteers' => 2,
            'location' => 'Makassar',
            'status' => 'active',
            'campaign_mode' => 'both',
        ]);

        $completedCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Perpustakaan Desa',
            'description' => 'Kampanye selesai.',
            'target_amount' => 5000000,
            'current_amount' => 5000000,
            'target_volunteers' => 5,
            'current_volunteers' => 3,
            'location' => 'Bandung',
            'status' => 'completed',
            'campaign_mode' => 'both',
        ]);

        // Draft campaign should NOT be counted in public stats
        $draftCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Draft Rahasia',
            'description' => 'Belum dipublikasi.',
            'target_amount' => 99999999,
            'current_amount' => 50000000,
            'target_volunteers' => 100,
            'current_volunteers' => 99,
            'location' => 'Jakarta',
            'status' => 'draft',
            'campaign_mode' => 'both',
        ]);

        Donation::create([
            'campaign_id' => $activeCampaign->id,
            'amount' => 1500000,
            'donor_name' => 'Donatur Baik',
            'donor_email' => 'donor@example.com',
            'is_anonymous' => true,
            'payment_channel' => 'qris',
            'reference_code' => 'INV-TEST-001',
            'status' => 'paid',
            'expires_at' => now()->addHours(24),
        ]);

        Donation::create([
            'campaign_id' => $draftCampaign->id,
            'amount' => 5000000,
            'donor_name' => 'Draft Donor',
            'donor_email' => 'draft@example.com',
            'is_anonymous' => false,
            'payment_channel' => 'qris',
            'reference_code' => 'INV-TEST-002',
            'status' => 'paid',
            'expires_at' => now()->addHours(24),
        ]);

        VolunteerRegistration::create([
            'campaign_id' => $activeCampaign->id,
            'user_id' => $volunteer1->id,
            'skills' => 'Logistik',
            'status' => 'accepted',
        ]);

        VolunteerRegistration::create([
            'campaign_id' => $activeCampaign->id,
            'user_id' => $volunteer2->id,
            'skills' => 'Medis',
            'status' => 'pending',
        ]);

        // 1 verified LPJ + 1 pending LPJ => 50% verified
        LpjReport::create([
            'campaign_id' => $completedCampaign->id,
            'status' => 'verified',
            'title' => 'Penyaluran Buku',
            'description' => 'Buku sudah diterima oleh siswa desa.',
            'amount_spent' => 4500000,
            'beneficiaries_count' => 120,
            'volunteers_involved' => 3,
            'field_location' => 'Bandung Barat',
            'proof_image_url' => '/api/media/lpj_proofs/sample1.jpg',
            'verified_at' => now(),
        ]);

        LpjReport::create([
            'campaign_id' => $activeCampaign->id,
            'status' => 'pending',
            'title' => 'Laporan Awal',
            'description' => 'Menunggu review admin.',
            'amount_spent' => 1000000,
            'beneficiaries_count' => 999,
            'volunteers_involved' => 2,
            'field_location' => 'Makassar',
            'proof_image_url' => '/api/media/lpj_proofs/sample2.jpg',
        ]);

        $statsRes = $this->getJson('/api/public-stats');
        $statsRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_donations_rp', 8500000)
            ->assertJsonPath('data.total_beneficiaries', 120)
            ->assertJsonPath('data.total_active_volunteers', 5)
            ->assertJsonPath('data.verified_lpj_count', 1)
            ->assertJsonPath('data.total_lpj_count', 2)
            ->assertJsonPath('data.verified_lpj_percentage', 50)
            ->assertJsonPath('data.completed_programs_count', 1)
            ->assertJsonPath('data.active_campaigns_count', 1);

        // Anonymous donor name should be masked as Hamba Allah
        $this->assertEquals('Hamba Allah', $statsRes->json('data.recent_donations.0.donor_name'));

        // GET /api/campaigns should also include stats summary
        $campaignsRes = $this->getJson('/api/campaigns');
        $campaignsRes->assertStatus(200)
            ->assertJsonPath('stats.total_donations_rp', 8500000)
            ->assertJsonPath('stats.total_beneficiaries', 120)
            ->assertJsonPath('stats.total_active_volunteers', 5)
            ->assertJsonPath('stats.verified_lpj_percentage', 50);
    }
}
