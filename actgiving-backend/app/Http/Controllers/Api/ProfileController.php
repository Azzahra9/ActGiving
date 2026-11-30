<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FileUploadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfileController extends Controller
{
    public function __construct(
        private readonly FileUploadService $fileUploadService
    ) {}

    /**
     * Unggah atau ganti foto profil pengguna yang sedang login.
     */
    public function uploadPhoto(Request $request): JsonResponse
    {
        $field = (! $request->hasFile('photo') && $request->hasFile('avatar')) ? 'avatar' : 'photo';

        $request->validate([
            $field => 'required|image|mimes:jpeg,png,jpg,webp|max:2048',
        ], [
            "{$field}.required" => 'Berkas foto profil wajib dipilih.',
            "{$field}.image" => 'Berkas harus berupa gambar yang valid.',
            "{$field}.mimes" => 'Format foto profil harus JPG, JPEG, PNG, atau WEBP.',
            "{$field}.max" => 'Ukuran foto profil maksimal 2 MB.',
        ]);

        $user = $request->user();

        if (! empty($user->avatar)) {
            $this->fileUploadService->delete($user->avatar);
        }

        $uploaded = $this->fileUploadService->upload($request->file($field), 'avatars');
        $user->avatar = $uploaded['path'];
        $user->save();

        $freshUser = $user->fresh();

        return response()->json([
            'success' => true,
            'message' => 'Foto profil berhasil diperbarui!',
            'data' => [
                'user' => $freshUser,
                'avatar_url' => $freshUser?->avatar_url,
            ],
        ]);
    }

    /**
     * Hapus foto profil pengguna dan kembalikan ke avatar inisial.
     */
    public function deletePhoto(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! empty($user->avatar)) {
            $this->fileUploadService->delete($user->avatar);
        }

        $user->avatar = null;
        $user->save();

        $freshUser = $user->fresh();

        return response()->json([
            'success' => true,
            'message' => 'Foto profil berhasil dihapus.',
            'data' => [
                'user' => $freshUser,
                'avatar_url' => null,
            ],
        ]);
    }
}
