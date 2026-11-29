<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\Disbursement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LPJEligibilityAndDisbursementRuleTest extends TestCase
{
    use RefreshDatabase;

    private function createInitiator(string $email = 'inisiator_rule@actgiving.com'): User
    {
        return User::create([
            'name' => 'Inisiator Uji Aturan',
            'email' => $email,
            'password' => bcrypt('password123'),
            'role' => 'user',
            'is_verified' => true,
        ]);
    }

    public function test_draft_campaign_cannot_upload_lpj_and_not_marked_required(): void
    {
        Storage::fake('public');
        $initiator = $this->createInitiator('draft_lpj@actgiving.com');
        $category = Category::create(['category_name' => 'Sosial']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Kampanye Draft Uji LPJ',
            'description' => 'Draft belum diterbitkan',
            'target_amount' => 5000000,
            'current_amount' => 0,
            'location' => 'Jakarta',
            'status' => 'draft',
            'campaign_mode' => 'fund_only',
        ]);

        $file = UploadedFile::fake()->image('draft_bukti.jpg', 600, 600);
        $res = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'description' => 'Mencoba unggah LPJ pada kampanye draft.',
            'proof_image' => $file,
        ]);

        $res->assertStatus(422);

        $myCampaignsRes = $this->actingAs($initiator, 'sanctum')->getJson('/api/my-campaigns');
        $myCampaignsRes->assertStatus(200);
        $item = $myCampaignsRes->json('data.data.0');
        $this->assertFalse($item['can_upload_lpj']);
        $this->assertFalse($item['lpj_required']);
    }

    public function test_fund_only_campaign_lpj_locked_before_approved_disbursement_and_unlocked_after(): void
    {
        Storage::fake('public');
        $initiator = $this->createInitiator('fund_lpj@actgiving.com');
        $category = Category::create(['category_name' => 'Pendidikan']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Beasiswa Anak Negeri',
            'description' => 'Penggalangan dana pendidikan',
            'target_amount' => 10000000,
            'current_amount' => 5000000,
            'location' => 'Bandung',
            'status' => 'active',
            'campaign_mode' => 'fund_only',
        ]);

        // Pending disbursement tidak cukup untuk membuka LPJ
        $disbursement = Disbursement::create([
            'campaign_id' => $campaign->id,
            'user_id' => $initiator->id,
            'amount' => 2000000,
            'bank_name' => 'BCA',
            'bank_account' => '1122334455',
            'account_number' => '1122334455',
            'account_name' => 'Inisiator',
            'status' => 'pending',
        ]);

        $file = UploadedFile::fake()->image('bukti_1.jpg', 600, 600);
        $lockedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'description' => 'Mencoba upload LPJ sebelum pencairan dana disetujui.',
            'proof_image' => $file,
        ]);
        $lockedRes->assertStatus(422);

        // Setujui pencairan dana -> LPJ langsung terbuka & wajib
        $disbursement->update(['status' => 'approved']);

        $myRes = $this->actingAs($initiator, 'sanctum')->getJson('/api/my-campaigns');
        $myRes->assertStatus(200);
        $item = $myRes->json('data.data.0');
        $this->assertTrue($item['can_upload_lpj']);
        $this->assertTrue($item['lpj_required']);

        $unlockedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'title' => 'LPJ Penyaluran Tahap 1',
            'description' => 'Dana pencairan tahap 1 telah disalurkan untuk perlengkapan sekolah.',
            'total_realisasi' => 2000000,
            'proof_image' => UploadedFile::fake()->image('bukti_2.jpg', 600, 600),
        ]);
        $unlockedRes->assertStatus(201);

        // Setelah ada LPJ, lpj_required menjadi false
        $myResAfter = $this->actingAs($initiator, 'sanctum')->getJson('/api/my-campaigns');
        $itemAfter = $myResAfter->json('data.data.0');
        $this->assertTrue($itemAfter['can_upload_lpj']);
        $this->assertFalse($itemAfter['lpj_required']);
    }

    public function test_volunteer_only_campaign_lpj_locked_until_schedule_ends(): void
    {
        Storage::fake('public');
        $initiator = $this->createInitiator('vol_lpj@actgiving.com');
        $category = Category::create(['category_name' => 'Lingkungan']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Tanam Bakau Pesisir',
            'description' => 'Aksi relawan lingkungan',
            'target_amount' => 0,
            'current_amount' => 0,
            'target_volunteers' => 20,
            'current_volunteers' => 10,
            'location' => 'Surabaya',
            'status' => 'active',
            'campaign_mode' => 'volunteer_only',
        ]);

        // Jadwal masih di masa depan
        $schedule = CampaignSchedule::create([
            'campaign_id' => $campaign->id,
            'event_date' => now('Asia/Jakarta')->addDays(2)->format('Y-m-d'),
            'start_time' => '08:00',
            'end_time' => '12:00',
            'title' => 'Penanaman Gelombang 1',
            'description_tasks' => 'Menanam bibit bakau',
        ]);

        $lockedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'description' => 'Mencoba upload LPJ sebelum jadwal misi selesai.',
            'proof_image' => UploadedFile::fake()->image('future.jpg', 600, 600),
        ]);
        $lockedRes->assertStatus(422);

        // Ubah jadwal menjadi sudah lewat
        $schedule->update([
            'event_date' => now('Asia/Jakarta')->subDay()->format('Y-m-d'),
            'end_time' => '12:00',
        ]);

        $unlockedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'title' => 'LPJ Penanaman Bakau Gelombang 1',
            'description' => 'Seluruh bibit bakau berhasil ditanam bersama relawan lokal.',
            'proof_image' => UploadedFile::fake()->image('done.jpg', 600, 600),
        ]);
        $unlockedRes->assertStatus(201);
    }

    public function test_subsequent_disbursement_is_blocked_when_previous_approved_disbursement_has_no_lpj(): void
    {
        Storage::fake('public');
        $initiator = $this->createInitiator('disb_gate@actgiving.com');
        $category = Category::create(['category_name' => 'Bencana Alam']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Bantuan Logistik Banjir',
            'description' => 'Bantuan tanggap darurat',
            'target_amount' => 10000000,
            'current_amount' => 8000000,
            'location' => 'Semarang',
            'status' => 'active',
            'campaign_mode' => 'fund_only',
        ]);

        // Pencairan pertama sudah disetujui, namun belum ada LPJ
        Disbursement::create([
            'campaign_id' => $campaign->id,
            'user_id' => $initiator->id,
            'amount' => 2000000,
            'bank_name' => 'BCA',
            'bank_account' => '9988776655',
            'account_number' => '9988776655',
            'account_name' => 'Inisiator',
            'status' => 'approved',
        ]);

        $blockedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/disbursements", [
            'amount' => 1500000,
            'bank_name' => 'BCA',
            'account_number' => '9988776655',
            'account_name' => 'Inisiator',
            'reason' => 'Pengajuan tahap 2',
        ]);
        $blockedRes->assertStatus(422);
        $blockedRes->assertJsonFragment([
            'message' => 'Harap unggah LPJ dari pencairan dana sebelumnya sebelum mengajukan pencairan tahap berikutnya.',
        ]);

        // Unggah LPJ pencairan sebelumnya
        $lpjRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/lpj", [
            'title' => 'LPJ Pencairan Tahap 1',
            'description' => 'Penyaluran tahap 1 telah selesai didistribusikan ke posko utama.',
            'total_realisasi' => 2000000,
            'proof_image' => UploadedFile::fake()->image('lpj_tahap1.jpg', 600, 600),
        ]);
        $lpjRes->assertStatus(201);

        // Pengajuan pencairan tahap 2 kini diizinkan
        $allowedRes = $this->actingAs($initiator, 'sanctum')->postJson("/api/campaigns/{$campaign->id}/disbursements", [
            'amount' => 1500000,
            'bank_name' => 'BCA',
            'account_number' => '9988776655',
            'account_name' => 'Inisiator',
            'reason' => 'Pengajuan tahap 2 setelah LPJ tahap 1 terbit',
        ]);
        $allowedRes->assertStatus(201);
    }
}
