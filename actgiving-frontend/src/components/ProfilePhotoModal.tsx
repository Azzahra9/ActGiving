import React, { useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../lib/axios';
import { UserProfile } from '../types';
import { UserAvatar } from './UserAvatar';

interface ProfilePhotoModalProps {
  isOpen: boolean;
  user: UserProfile;
  onClose: () => void;
  onAvatarUpdated: (newAvatarUrl: string | undefined) => void;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({
  isOpen,
  user,
  onClose,
  onAvatarUpdated,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setErrorMsg('Format foto harus JPG, PNG, atau WEBP.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('Ukuran file maksimal 2 MB.');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await api.post('/profile/photo', formData, {
        headers: { 'Content-Type': undefined as any },
      });
      const nextUrl: string | undefined =
        res?.data?.data?.avatar_url || res?.data?.data?.user?.avatar_url || undefined;
      onAvatarUpdated(nextUrl);
      setSuccessMsg('Foto profil berhasil diperbarui!');
    } catch (err: any) {
      const msg =
        err?.response?.data?.errors?.photo?.[0] ||
        err?.response?.data?.message ||
        'Gagal mengunggah foto profil.';
      setErrorMsg(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeletePhoto = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsUploading(true);
    try {
      await api.delete('/profile/photo');
      onAvatarUpdated(undefined);
      setSuccessMsg('Foto profil berhasil dihapus.');
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Gagal menghapus foto profil.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isUploading) onClose();
      }}
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6"
    >
      <div className="relative w-full max-w-[95vw] sm:max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#1D63ED] text-white">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-sky-200" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">Pengaturan Foto Profil</h3>
              <p className="text-[11px] text-blue-200 truncate">Format JPG, PNG, WEBP • Maks. 2 MB</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            aria-label="Tutup modal foto profil"
            className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center cursor-pointer touch-manipulation text-blue-200 hover:text-white hover:bg-white/15 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="relative">
              <UserAvatar
                user={user}
                size="xl"
                className="border-2 border-blue-500 shadow-lg"
              />
              {isUploading && (
                <div className="absolute inset-0 rounded-full bg-slate-950/60 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelected}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#1D63ED] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{user.avatarUrl ? 'Ganti Foto Baru' : 'Unggah Foto Profil'}</span>
            </button>

            {user.avatarUrl && (
              <button
                type="button"
                disabled={isUploading}
                onClick={handleDeletePhoto}
                className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
