import React, { useState } from 'react';
import {
  Heart,
  ShieldCheck,
  CheckCircle2,
  Mail,
  Phone,
  MapPin,
  Clock,
  ChevronRight,
  FileText,
  Lock,
  HelpCircle,
  FileCheck,
  X,
  Instagram,
  Linkedin,
  Github,
  Twitter,
  Youtube,
} from 'lucide-react';
import { ActiveView, UserProfile } from '../types';

interface FooterProps {
  currentUser?: UserProfile;
  totalDonationRp?: number;
  totalVolunteers?: number;
  formatRupiah?: (val: number) => string;
  onOpenCreateCampaign: () => void;
  onOpenAuth: () => void;
  onNavigateView?: (view: ActiveView) => void;
  onExploreCatalog?: () => void;
  onFilterCategory?: (keywords: string[]) => void;
  onExploreVolunteer?: () => void;
  onOpenLiveTransparency?: () => void;
}

type LegalModalType = 'privacy' | 'terms' | 'faq' | null;

export const Footer: React.FC<FooterProps> = ({
  currentUser,
  onOpenCreateCampaign,
  onOpenAuth,
  onNavigateView,
  onExploreCatalog,
  onFilterCategory,
  onExploreVolunteer,
  onOpenLiveTransparency,
}) => {
  const [activeModal, setActiveModal] = useState<LegalModalType>(null);

  const scrollTo = (elementId: string) => {
    if (onNavigateView) {
      onNavigateView('public');
    }
    setTimeout(() => {
      const element = document.getElementById(elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);
  };

  const scrollToTop = () => {
    if (onNavigateView) {
      onNavigateView('public');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleWorkspaceNavigate = (view: ActiveView) => {
    if (!currentUser || currentUser.role === 'guest') {
      onOpenAuth();
      return;
    }
    onNavigateView?.(view);
  };

  return (
    <footer className="relative bg-gradient-to-b from-[#061026] to-[#081736] text-slate-400 mt-auto font-sans border-t border-slate-800/60 overflow-hidden">
      {/* 1. GRID UTAMA 4 KOLOM */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-16 pb-12 lg:pb-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* KOLOM 1: IDENTITAS BRAND, KONTAK & BADGE KEAMANAN */}
          <div className="lg:col-span-4 space-y-4">
            <button
              type="button"
              onClick={scrollToTop}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#1D63ED] flex items-center justify-center text-white shadow-md shadow-[#1D63ED]/30 group-hover:scale-105 transition-transform shrink-0">
                <Heart className="w-4.5 h-4.5 fill-white" />
              </div>
              <div>
                <span className="font-extrabold text-white text-xl tracking-tight block leading-none">
                  Act<span className="text-[#3B82F6]">Giving</span>
                </span>
                <span className="block text-[10px] text-sky-400 font-bold tracking-wider uppercase mt-1">
                  PORTAL DONASI &amp; LPJ DIGITAL TERBUKA
                </span>
              </div>
            </button>

            <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed pr-2">
              Platform sistem informasi terpadu yang memadukan penggalangan donasi transparan, mobilisasi relawan lapangan, dan standar akuntabilitas 100% LPJ digital terbuka untuk seluruh masyarakat Indonesia.
            </p>

            {/* Daftar Informasi Kontak */}
            <div className="pt-1 space-y-2.5 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span className="leading-snug">
                  Gedung Menara Kemanusiaan Lt. 5, Jl. Jenderal Sudirman Kav. 49, Jakarta Selatan 12190, Indonesia
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                <a href="mailto:bantuan@actgiving.org" className="hover:text-white transition-colors">
                  bantuan@actgiving.org
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-sky-400 shrink-0" />
                <a
                  href="https://wa.me/6281234567890"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  +62 812-3456-7890 (WhatsApp Customer Care)
                </a>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span className="leading-snug text-slate-400">
                  Senin – Jumat: 08.00 – 17.00 WIB (Layanan Darurat &amp; Donasi Digital 24 Jam)
                </span>
              </div>
            </div>

            {/* Dua Badge Keamanan */}
            <div className="pt-2 flex flex-wrap gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] font-medium text-slate-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Audit Terbuka 100%</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] font-medium text-slate-200">
                <Lock className="w-3.5 h-3.5 text-sky-400" />
                <span>Enkripsi SSL 256-Bit</span>
              </div>
            </div>
          </div>

          {/* KOLOM 2: EKSPLORASI & PROGRAM */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="text-xs sm:text-sm font-bold text-white tracking-wider uppercase font-sans">
              EKSPLORASI &amp; PROGRAM
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={scrollToTop}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Beranda Utama</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => (onExploreCatalog ? onExploreCatalog() : scrollTo('katalog-aksi'))}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Katalog Kampanye Terbuka</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollTo('galeri-kegiatan')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Dokumentasi &amp; LPJ Terhubung</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollTo('tutorial-interaktif')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Panduan Donatur &amp; Relawan</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onFilterCategory
                      ? onFilterCategory(['Bencana', 'Kemanusiaan', 'Sosial'])
                      : scrollTo('katalog-aksi')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Tanggap Bencana &amp; Kemanusiaan</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onFilterCategory ? onFilterCategory(['Pendidikan']) : scrollTo('katalog-aksi')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Pendidikan &amp; Beasiswa Anak</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onFilterCategory ? onFilterCategory(['Kesehatan']) : scrollTo('katalog-aksi')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Kesehatan &amp; Bantuan Medis</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onFilterCategory ? onFilterCategory(['Lingkungan']) : scrollTo('katalog-aksi')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Konservasi Lingkungan Hidup</span>
                </button>
              </li>
            </ul>
          </div>

          {/* KOLOM 3: PARTISIPASI */}
          <div className="lg:col-span-2 space-y-3.5">
            <h4 className="text-xs sm:text-sm font-bold text-white tracking-wider uppercase font-sans">
              PARTISIPASI
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={onOpenCreateCampaign}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Buat Kampanye Baru</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onExploreVolunteer ? onExploreVolunteer() : scrollTo('katalog-aksi')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Daftar Relawan Aksi</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Masuk / Buat Akun</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleWorkspaceNavigate('relawan_dashboard')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Dashboard Relawan</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleWorkspaceNavigate('inisiator_dashboard')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Dashboard Inisiator</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleWorkspaceNavigate('admin_dashboard')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Portal Audit &amp; Admin</span>
                </button>
              </li>
            </ul>
          </div>

          {/* KOLOM 4: BANTUAN & LEGAL + KARTU AKUNTABILITAS TERVERIFIKASI */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="text-xs sm:text-sm font-bold text-white tracking-wider uppercase font-sans">
              BANTUAN &amp; LEGAL
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveModal('privacy')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Kebijakan Privasi</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveModal('terms')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Syarat &amp; Ketentuan</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveModal('faq')}
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Pusat Bantuan &amp; FAQ</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onOpenLiveTransparency
                      ? onOpenLiveTransparency()
                      : scrollTo('transparansi-terpadu')
                  }
                  className="hover:text-white transition-all flex items-center gap-1.5 text-left text-slate-400 hover:translate-x-1 duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Standar Audit LPJ Digital</span>
                </button>
              </li>
            </ul>

            <div className="bg-white/[0.04] border border-blue-400/20 rounded-2xl p-4 mt-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <FileCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Akuntabilitas Terverifikasi</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Setiap rupiah donasi dilengkapi invoice PDF otomatis dan bukti kuitansi pembelanjaan di lapangan.
              </p>
            </div>
          </div>
        </div>

        {/* 2. BARIS SOSIAL MEDIA */}
        <div className="mt-10 pt-7 border-t border-slate-800/80 flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-300">Ikuti Kami:</span>
          <div className="flex items-center gap-2">
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram ActGiving"
              className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn ActGiving"
              className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Linkedin className="w-4 h-4" />
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub ActGiving"
              className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Github className="w-4 h-4" />
            </a>
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter X ActGiving"
              className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Twitter className="w-4 h-4" />
            </a>
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube ActGiving"
              className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Youtube className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* 3. BARIS BAWAH: METODE PEMBAYARAN, JAMINAN & HAK CIPTA */}
        <div className="mt-7 pt-6 border-t border-slate-800/80">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 text-center md:text-left">
              <span className="font-semibold text-slate-200">Dukungan Pembayaran Resmi:</span>
              <span>
                QRIS Instan • Bank Mandiri • BCA • BNI • BRI • GoPay • OVO • DANA
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>100% Bebas Potongan Tersembunyi</span>
              </span>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
                <Heart className="w-3.5 h-3.5" />
                <span>Amanah Untuk Kebaikan</span>
              </span>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500 mt-4">
            © 2026 ActGiving Platform. Bersama, kita bisa lebih baik.
          </p>
        </div>
      </div>

      {/* MODAL TERPADU: PRIVACY POLICY, TERMS & FAQ */}
      {activeModal && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6 animate-in fade-in duration-200">
          <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-[#0B1E45] border border-white/15 rounded-2xl sm:rounded-3xl text-slate-200 max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10">
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  {activeModal === 'privacy' ? 'Kebijakan Privasi' : activeModal === 'terms' ? 'Syarat & Ketentuan' : 'Pusat Bantuan (FAQ)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">

            {activeModal === 'privacy' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-5 h-5 text-sky-400" />
                  <h3 className="text-lg font-bold text-white">Kebijakan Privasi ActGiving</h3>
                </div>
                <p className="text-xs text-slate-400">
                  Terakhir diperbarui: 2026. Kepercayaan dan keamanan data donatur dan relawan adalah prioritas utama kami.
                </p>
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                  <div>
                    <h4 className="font-semibold text-white">1. Pengumpulan Informasi</h4>
                    <p className="text-slate-400 mt-0.5">
                      Kami mengumpulkan informasi yang Anda berikan saat berdonasi, mendaftar sebagai relawan, atau mengajukan kampanye (nama, email, nomor telepon/WhatsApp, dan kota domisili).
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">2. Opsi Donasi Anonim (Hamba Allah)</h4>
                    <p className="text-slate-400 mt-0.5">
                      Donatur berhak memilih opsi &quot;Donasi Anonim&quot;, di mana identitas donatur akan disembunyikan sepenuhnya dari publik dan hanya dicatat oleh sistem audit internal.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">3. Keamanan Data</h4>
                    <p className="text-slate-400 mt-0.5">
                      Seluruh transaksi keuangan dan komunikasi data dilindungi dengan standar enkripsi SSL 256-bit dan autentikasi token aman.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeModal === 'terms' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-lg font-bold text-white">Syarat &amp; Ketentuan Layanan</h3>
                </div>
                <p className="text-xs text-slate-400">
                  Aturan penggunaan platform ActGiving bagi Donatur, Relawan, dan Inisiator Kampanye.
                </p>
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                  <div>
                    <h4 className="font-semibold text-white">1. Akuntabilitas Penggalangan Dana</h4>
                    <p className="text-slate-400 mt-0.5">
                      Inisiator wajib mengunggah Laporan Pertanggungjawaban (LPJ) beserta bukti struk/kuitansi digital paling lambat 14 hari kerja setelah pencairan dana donasi.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">2. Komitmen Relawan</h4>
                    <p className="text-slate-400 mt-0.5">
                      Relawan yang terdaftar berkomitmen hadir dan mengikuti kode etik kemanusiaan di lokasi kegiatan lapangan yang ditentukan.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">3. Penyaluran Dana Bertahap</h4>
                    <p className="text-slate-400 mt-0.5">
                      Pencairan dana dilakukan secara bertahap berbasis verifikasi milestone kegiatan lapangan oleh tim audit ActGiving.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeModal === 'faq' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5 text-amber-400" />
                  <h3 className="text-lg font-bold text-white">Pusat Bantuan &amp; FAQ</h3>
                </div>
                <p className="text-xs text-slate-400">
                  Pertanyaan yang sering diajukan mengenai donasi, relawan, dan LPJ digital.
                </p>
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                  <div>
                    <h4 className="font-semibold text-white">Bagaimana cara mendapatkan bukti invoice donasi?</h4>
                    <p className="text-slate-400 mt-0.5">
                      Invoice digital dengan kode referensi unik diterbitkan langsung di layar setelah transaksi berhasil dan dikirimkan otomatis ke email Anda.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">Apakah saya bisa berdonasi tanpa mendaftar akun?</h4>
                    <p className="text-slate-400 mt-0.5">
                      Bisa! ActGiving mendukung Guest Checkout instan sehingga donatur dapat berdonasi secara cepat tanpa proses pendaftaran yang rumit.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">Bagaimana cara memeriksa laporan LPJ kegiatan?</h4>
                    <p className="text-slate-400 mt-0.5">
                      Klik pada kartu kampanye atau kunjungi seksi &quot;Dokumentasi Kegiatan&quot; dan &quot;Transparansi Terpadu&quot; untuk melihat rincian belanja dan foto kegiatan lapangan.
                    </p>
                  </div>
                </div>
              </div>
            )}

            </div>

            <div className="shrink-0 border-t border-white/10 px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-5 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-full transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
