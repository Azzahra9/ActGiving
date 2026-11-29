<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\User;
use App\Models\VolunteerRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VolunteerMissionCertificateAndMediaTest extends TestCase
{
    use RefreshDatabase;

    public function test_volunteer_registrations_and_schedules_resolve_campaign_image_url_and_filter_pending(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::firstOrCreate(['category_name' => 'Bencana Alam']);

        $acceptedCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Evakuasi Banjir',
            'description' => 'Aksi cepat tanggap darurat banjir.',
            'location' => 'Bekasi',
            'status' => 'active',
            'campaign_mode' => 'volunteer_only',
            'target_volunteers' => 20,
            'current_volunteers' => 1,
            'image_url' => '/api/media/campaigns/evakuasi.jpg',
        ]);

        $pendingCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Dapur Umum',
            'description' => 'Dapur umum relawan.',
            'location' => 'Depok',
            'status' => 'active',
            'campaign_mode' => 'volunteer_only',
            'target_volunteers' => 10,
            'current_volunteers' => 0,
            'image_url' => null,
        ]);

        VolunteerRegistration::create([
            'campaign_id' => $acceptedCampaign->id,
            'user_id' => $volunteer->id,
            'skills' => 'P3K',
            'status' => 'accepted',
        ]);

        VolunteerRegistration::create([
            'campaign_id' => $pendingCampaign->id,
            'user_id' => $volunteer->id,
            'skills' => 'Logistik',
            'status' => 'pending',
        ]);

        CampaignSchedule::create([
            'campaign_id' => $acceptedCampaign->id,
            'event_date' => now()->subDay()->toDateString(),
            'start_time' => '08:00:00',
            'end_time' => '15:00:00',
            'title' => 'Distribusi Logistik Hari 1',
            'description_tasks' => 'Penyaluran paket sembako.',
        ]);

        CampaignSchedule::create([
            'campaign_id' => $pendingCampaign->id,
            'event_date' => now()->subDay()->toDateString(),
            'start_time' => '08:00:00',
            'end_time' => '15:00:00',
            'title' => 'Jadwal Pending Yang Tidak Boleh Muncul',
            'description_tasks' => 'Tugas dapur umum.',
        ]);

        $regRes = $this->actingAs($volunteer, 'sanctum')
            ->getJson('/api/my-volunteer-registrations')
            ->assertOk();

        $regItems = collect($regRes->json('data.data'))->keyBy('campaign_id');
        $this->assertStringContainsString('/api/media/campaigns/evakuasi.jpg', (string) $regItems[$acceptedCampaign->id]['campaign']['image_url']);
        $this->assertStringStartsWith('http', (string) $regItems[$acceptedCampaign->id]['campaign']['image_url']);
        $this->assertNull($regItems[$pendingCampaign->id]['campaign']['image_url']);

        $schedRes = $this->actingAs($volunteer, 'sanctum')
            ->getJson('/api/my-volunteer-schedules')
            ->assertOk();

        $schedItems = $schedRes->json('data');
        $this->assertCount(1, $schedItems);
        $this->assertEquals($acceptedCampaign->id, $schedItems[0]['campaign_id']);
        $this->assertStringContainsString('/api/media/campaigns/evakuasi.jpg', (string) $schedItems[0]['campaign']['image_url']);
    }
}
