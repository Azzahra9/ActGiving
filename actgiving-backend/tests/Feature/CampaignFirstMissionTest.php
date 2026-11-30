<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CampaignFirstMissionTest extends TestCase
{
    use RefreshDatabase;

    public function test_volunteer_campaign_without_first_mission_is_rejected_with_422(): void
    {
        $user = User::factory()->create();
        $category = Category::create(['category_name' => 'Bencana Alam']);

        foreach (['volunteer_only', 'both'] as $mode) {
            $payload = [
                'category_id' => $category->id,
                'title' => "Kampanye {$mode} Tanpa Misi",
                'description' => 'Deskripsi kampanye.',
                'campaign_mode' => $mode,
                'target_amount' => $mode === 'both' ? 10000000 : 0,
                'target_volunteers' => 15,
                'location' => 'Jakarta',
            ];

            $this->actingAs($user, 'sanctum')
                ->postJson('/api/campaigns', $payload)
                ->assertStatus(422)
                ->assertJsonValidationErrors([
                    'first_mission_title',
                    'first_mission_date',
                    'first_mission_start_time',
                    'first_mission_end_time',
                    'first_mission_description',
                ]);
        }

        $this->assertEquals(0, Campaign::count());
        $this->assertEquals(0, CampaignSchedule::count());
    }

    public function test_volunteer_campaign_rejects_end_time_not_after_start_time(): void
    {
        $user = User::factory()->create();
        $category = Category::create(['category_name' => 'Kemanusiaan']);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/campaigns', [
                'category_id' => $category->id,
                'title' => 'Aksi Jam Tidak Valid',
                'description' => 'Deskripsi kampanye.',
                'campaign_mode' => 'volunteer_only',
                'target_volunteers' => 10,
                'location' => 'Bandung',
                'first_mission_title' => 'Briefing Awal',
                'first_mission_date' => '2026-12-20',
                'first_mission_start_time' => '14:00',
                'first_mission_end_time' => '12:00',
                'first_mission_description' => 'Briefing koordinasi posko.',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['first_mission_end_time']);

        $this->assertEquals(0, Campaign::count());
        $this->assertEquals(0, CampaignSchedule::count());
    }

    public function test_volunteer_campaign_with_first_mission_creates_campaign_and_schedule_atomically(): void
    {
        $user = User::factory()->create();
        $category = Category::create(['category_name' => 'Lingkungan']);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/campaigns', [
                'category_id' => $category->id,
                'title' => 'Bersih Sungai Ciliwung',
                'description' => 'Gerakan bersih sungai dan edukasi warga.',
                'campaign_mode' => 'both',
                'target_amount' => 5000000,
                'target_volunteers' => 30,
                'location' => 'Bogor',
                'donation_deadline' => now('Asia/Jakarta')->addDays(14)->format('Y-m-d'),
                'first_mission_title' => 'Pembersihan Sektor Hilir',
                'first_mission_date' => '2026-12-22',
                'first_mission_start_time' => '07:30',
                'first_mission_end_time' => '11:30',
                'first_mission_description' => 'Menggunakan sepatu boots, sarung tangan, dan karung sampah.',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.title', 'Pembersihan Sektor Hilir')
            ->assertJsonPath('data.schedules.0.start_time', '07:30')
            ->assertJsonPath('data.schedules.0.end_time', '11:30');

        $this->assertEquals(1, Campaign::count());
        $this->assertEquals(1, CampaignSchedule::count());

        $this->assertDatabaseHas('campaign_schedules', [
            'campaign_id' => $response->json('data.id'),
            'title' => 'Pembersihan Sektor Hilir',
            'start_time' => '07:30',
            'end_time' => '11:30',
            'description_tasks' => 'Menggunakan sepatu boots, sarung tangan, dan karung sampah.',
        ]);
    }

    public function test_fund_only_campaign_succeeds_without_first_mission_and_creates_no_schedule(): void
    {
        $user = User::factory()->create();
        $category = Category::create(['category_name' => 'Kesehatan']);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/campaigns', [
                'category_id' => $category->id,
                'title' => 'Bantuan Alat Medis Klinik Desa',
                'description' => 'Penggalangan dana murni untuk pengadaan alat kesehatan.',
                'campaign_mode' => 'fund_only',
                'target_amount' => 25000000,
                'location' => 'Yogyakarta',
                'donation_deadline' => now('Asia/Jakarta')->addDays(14)->format('Y-m-d'),
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonCount(0, 'data.schedules');

        $this->assertEquals(1, Campaign::count());
        $this->assertEquals(0, CampaignSchedule::count());
    }
}
