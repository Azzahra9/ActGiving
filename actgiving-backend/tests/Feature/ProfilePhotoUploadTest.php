<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProfilePhotoUploadTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_upload_replace_and_delete_profile_photo(): void
    {
        Storage::fake('public');

        $user = User::factory()->create([
            'email' => 'avatar_user@actgiving.com',
            'role' => 'user',
        ]);

        // 1. Unggah foto profil pertama
        $firstFile = UploadedFile::fake()->image('avatar1.jpg', 300, 300);
        $uploadRes = $this->actingAs($user, 'sanctum')
            ->post('/api/profile/photo', [
                'photo' => $firstFile,
            ], ['Accept' => 'application/json']);

        $uploadRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $user->refresh();
        $this->assertNotEmpty($user->avatar);
        $this->assertNotNull($uploadRes->json('data.avatar_url'));
        Storage::disk('public')->assertExists($user->avatar);
        $firstPath = $user->avatar;

        // 2. Pastikan GET /api/user mengembalikan avatar_url
        $meRes = $this->actingAs($user, 'sanctum')->getJson('/api/user');
        $meRes->assertStatus(200)
            ->assertJsonPath('data.avatar_url', $user->avatar_url);

        // 3. Ganti dengan foto baru -> foto lama terhapus
        $secondFile = UploadedFile::fake()->image('avatar2.png', 300, 300);
        $replaceRes = $this->actingAs($user, 'sanctum')
            ->post('/api/profile/photo', [
                'avatar' => $secondFile,
            ], ['Accept' => 'application/json']);

        $replaceRes->assertStatus(200);
        $user->refresh();
        $this->assertNotSame($firstPath, $user->avatar);
        Storage::disk('public')->assertMissing($firstPath);
        Storage::disk('public')->assertExists($user->avatar);

        // 4. Hapus foto profil
        $deleteRes = $this->actingAs($user, 'sanctum')->deleteJson('/api/profile/photo');
        $deleteRes->assertStatus(200)
            ->assertJsonPath('data.avatar_url', null);

        $user->refresh();
        $this->assertNull($user->avatar);
    }

    public function test_profile_photo_upload_rejects_non_image_or_oversized_file(): void
    {
        Storage::fake('public');

        $user = User::factory()->create([
            'email' => 'avatar_invalid@actgiving.com',
            'role' => 'user',
        ]);

        $pdfFile = UploadedFile::fake()->create('document.pdf', 100, 'application/pdf');
        $this->actingAs($user, 'sanctum')
            ->post('/api/profile/photo', ['photo' => $pdfFile], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $tooBig = UploadedFile::fake()->image('huge.jpg')->size(3000);
        $this->actingAs($user, 'sanctum')
            ->post('/api/profile/photo', ['photo' => $tooBig], ['Accept' => 'application/json'])
            ->assertStatus(422);
    }
}
