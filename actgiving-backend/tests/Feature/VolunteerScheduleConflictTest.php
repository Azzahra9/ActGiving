<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\User;
use App\Models\VolunteerRegistration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VolunteerScheduleConflictTest extends TestCase
{
    use RefreshDatabase;

    private function createVolunteerCampaign(
        User $initiator,
        Category $category,
        string $title,
        string $missionTitle,
        string $eventDate,
        string $startTime,
        string $endTime,
        string $status = 'active'
    ): Campaign {
        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => $title,
            'description' => 'Aksi lapangan kerelawanan.',
            'location' => 'Bandung',
            'campaign_mode' => 'volunteer_only',
            'target_volunteers' => 20,
            'current_volunteers' => 0,
            'status' => $status,
        ]);

        CampaignSchedule::create([
            'campaign_id' => $campaign->id,
            'title' => $missionTitle,
            'event_date' => $eventDate,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'description_tasks' => 'Koordinasi lapangan.',
        ]);

        return $campaign->load('schedules');
    }

    public function test_overlapping_schedule_registration_is_rejected_with_422_and_marked_in_campaigns_list(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Sosial']);

        $campA = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Dapur Umum Pagi',
            'Masak & Distribusi Pagi',
            '2026-12-20',
            '08:00',
            '12:00'
        );

        $campB = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Posko Medis Siang',
            'Tenda Kesehatan Lapangan',
            '2026-12-20',
            '10:00',
            '14:00'
        );

        // 1. Daftar misi A berhasil (pending)
        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campA->id}/volunteer-register", ['skills' => 'Logistik'])
            ->assertStatus(201);

        // 2. Cek GET /api/campaigns menandai campB memiliki bentrok jadwal
        $listRes = $this->actingAs($volunteer, 'sanctum')->getJson('/api/campaigns');
        $listRes->assertOk();
        $campBFromList = collect($listRes->json('data.data'))->firstWhere('id', $campB->id);
        $this->assertNotNull($campBFromList);
        $this->assertTrue((bool) $campBFromList['has_schedule_conflict']);
        $this->assertStringContainsString("Masak & Distribusi Pagi", (string) $campBFromList['conflict_reason']);

        // 3. Mendaftar misi B dengan jam bertabrakan (10:00-14:00 vs 08:00-12:00) -> 422
        $conflictRes = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campB->id}/volunteer-register", ['skills' => 'Medis']);

        $conflictRes->assertStatus(422)
            ->assertJsonPath('success', false);
        $this->assertStringContainsString("Jadwal bentrok dengan misi 'Masak & Distribusi Pagi'", (string) $conflictRes->json('message'));
        $this->assertStringContainsString('08:00–12:00', (string) $conflictRes->json('message'));
        $this->assertEquals(1, VolunteerRegistration::where('user_id', $volunteer->id)->count());
    }

    public function test_same_date_non_overlapping_registration_succeeds_with_same_day_warning(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Pendidikan']);

        $campMorning = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Mengajar Pagi',
            'Kelas Literasi Pagi',
            '2026-12-22',
            '08:00',
            '12:00'
        );

        $campAfternoon = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Bersih Lingkungan Sore',
            'Aksi Bersih Taman',
            '2026-12-22',
            '13:00',
            '17:00'
        );

        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campMorning->id}/volunteer-register", ['skills' => 'Mengajar'])
            ->assertStatus(201)
            ->assertJsonPath('same_day_warning', false);

        // Tanggal sama, jam berbeda (13:00-17:00) -> tetap diterima dengan same_day_warning = true
        $secondRes = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campAfternoon->id}/volunteer-register", ['skills' => 'Kebersihan']);

        $secondRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('same_day_warning', true)
            ->assertJsonPath('data.same_day_warning', true)
            ->assertJsonCount(1, 'same_day_missions');

        $this->assertEquals(2, VolunteerRegistration::where('user_id', $volunteer->id)->count());
    }

    public function test_overnight_schedule_conflict_detection_across_midnight(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Bencana']);

        $campNight = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Jaga Posko Malam',
            'Shift Posko Lintas Tengah Malam',
            '2026-12-25',
            '22:00',
            '02:00'
        );

        $campMidnightOverlap = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Patroli Tengah Malam',
            'Patroli Logistik Malam',
            '2026-12-25',
            '23:00',
            '01:00'
        );

        $campNextDayEarlyOverlap = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Distribusi Dini Hari',
            'Distribusi Subuh Awal',
            '2026-12-26',
            '01:00',
            '03:00'
        );

        $campEveningNonOverlap = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Persiapan Sore',
            'Briefing Persiapan Sebelum Shift',
            '2026-12-25',
            '19:00',
            '22:00'
        );

        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campNight->id}/volunteer-register", ['skills' => 'Jaga Posko'])
            ->assertStatus(201);

        // Bentrok pada malam yang sama (23:00-01:00 vs 22:00-02:00)
        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campMidnightOverlap->id}/volunteer-register", ['skills' => 'Patroli'])
            ->assertStatus(422);

        // Bentrok pada dini hari hari berikutnya (2026-12-26 01:00-03:00 vs 2026-12-25 22:00 -> 2026-12-26 02:00)
        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campNextDayEarlyOverlap->id}/volunteer-register", ['skills' => 'Logistik'])
            ->assertStatus(422);

        // Persiapan 19:00-22:00 (persis sebelum 22:00) tidak bertabrakan -> diizinkan dengan same_day_warning = true
        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campEveningNonOverlap->id}/volunteer-register", ['skills' => 'Koordinasi'])
            ->assertStatus(201)
            ->assertJsonPath('same_day_warning', true);
    }

    public function test_rejected_registration_does_not_block_new_registration_and_initiator_approval_checks_accepted_conflicts(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Kesehatan']);

        $campRejected = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Misi A (Ditolak)',
            'Posko A',
            '2026-12-28',
            '08:00',
            '12:00'
        );

        $campNew = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Misi B (Baru)',
            'Posko B',
            '2026-12-28',
            '09:00',
            '11:00'
        );

        // Pendaftaran lama berstatus rejected tidak memblokir misi baru pada jam yang sama
        VolunteerRegistration::create([
            'campaign_id' => $campRejected->id,
            'user_id' => $volunteer->id,
            'skills' => 'Medis',
            'status' => 'rejected',
        ]);

        $regNewRes = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$campNew->id}/volunteer-register", ['skills' => 'Medis']);
        $regNewRes->assertStatus(201);
        $regNewId = $regNewRes->json('data.id');

        // Simulasikan kasus relawan memiliki misi lain yang sudah accepted di jam bertabrakan
        $campAccepted = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Misi C (Sudah Diterima)',
            'Posko C',
            '2026-12-28',
            '10:00',
            '13:00'
        );
        VolunteerRegistration::create([
            'campaign_id' => $campAccepted->id,
            'user_id' => $volunteer->id,
            'skills' => 'Medis',
            'status' => 'accepted',
        ]);

        // Saat inisiator menyetujui pendaftaran Misi B menjadi accepted, sistem menolak dengan 422 karena bentrok dengan Misi C yang sudah accepted
        $this->actingAs($initiator, 'sanctum')
            ->patchJson("/api/volunteer-registrations/{$regNewId}/status", ['status' => 'accepted'])
            ->assertStatus(422);
    }

    public function test_volunteer_can_cancel_pending_registration_and_choose_conflicting_mission(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Lingkungan']);

        $camp1 = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Aksi Bersih Sungai',
            'Pembersihan Hulu',
            '2026-12-30',
            '08:00',
            '11:00'
        );

        $camp2 = $this->createVolunteerCampaign(
            $initiator,
            $category,
            'Aksi Tanam Pohon',
            'Penanaman Bibit',
            '2026-12-30',
            '09:00',
            '12:00'
        );

        // 1. Relawan mendaftar Misi 1 (pending) -> Misi 2 bentrok (422)
        $reg1 = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$camp1->id}/volunteer-register", ['skills' => 'Logistik']);
        $reg1->assertStatus(201);
        $reg1Id = $reg1->json('data.id');

        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$camp2->id}/volunteer-register", ['skills' => 'Logistik'])
            ->assertStatus(422);

        // 2. Relawan membatalkan pengajuan pending pada Misi 1
        $cancelRes = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/volunteer-registrations/{$reg1Id}/cancel");
        $cancelRes->assertStatus(200)
            ->assertJsonPath('data.status', 'cancelled');

        // 3. Setelah dibatalkan, Misi 2 tidak lagi bentrok dan dapat didaftar
        $reg2 = $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$camp2->id}/volunteer-register", ['skills' => 'Logistik']);
        $reg2->assertStatus(201);
        $reg2Id = $reg2->json('data.id');

        // 4. Jika Inisiator menolak Misi 2, relawan otomatis bisa mendaftar ulang Misi 1
        $this->actingAs($initiator, 'sanctum')
            ->patchJson("/api/volunteer-registrations/{$reg2Id}/status", ['status' => 'rejected'])
            ->assertStatus(200);

        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$camp1->id}/volunteer-register", ['skills' => 'Logistik'])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'pending');
    }
}
