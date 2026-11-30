import React, { useState } from 'react';
import {
  Heart,
  Lock,
  FileText,
  HelpCircle,
  X,
  Instagram,
  Linkedin,
  Github,
  Youtube,
  Compass,
  Megaphone,
  Award,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { ActiveView } from '../types';

interface FooterProps {
  totalDonationRp?: number;
  totalVolunteers?: number;
  formatRupiah?: (val: number) => string;
  onOpenCreateCampaign: () => void;
  onOpenAuth: () => void;
  onNavigateView?: (view: ActiveView) => void;
}

type FooterModalType = 'legal' | 'partisipasi' | null;
type LegalTabType = 'privacy' | 'terms' | 'faq';

export const Footer: React.FC<FooterProps> = ({
  onOpenCreateCampaign,
  onOpenAuth,
  onNavigateView,
}) => {
  const [activeModal, setActiveModal] = useState<FooterModalType>(null);
  const [legalTab, setLegalTab] = useState<LegalTabType>('privacy');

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

  return (
    <footer className="relative bg-[#081736] text-slate-300 mt-auto font-sans overflow-hidden">
      {/* Curved Wave Transition from Soft Blue HowItWorks Section into Dark Navy */}
      <div className="bg-[#E8F1FF] leading-none pointer-events-none">
        <svg viewBox="0 0 1440 80" className="w-full h-10 sm:h-16 text-[#081736]" preserveAspectRatio="none">
          <path
            fill="currentColor"
            d="M0,44 C260,8 520,76 820,42 C1080,14 1280,26 1440,56 L1440,80 L0,80 Z"
          />
        </svg>
      </div>

      {/* Subtle decorative wave line inside dark navy footer */}
      <svg
        viewBox="0 0 1440 160"
        fill="none"
        className="absolute inset-x-0 bottom-0 w-full h-36 text-white/[0.04] pointer-events-none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,90 C320,25 640,140 960,80 C1180,38 1340,70 1440,95"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M0,120 C360,65 720,165 1080,105 C1260,75 1370,95 1440,115"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 relative z-10">
        {/* Main Footer Row */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-8 pb-8 border-b border-white/10">
          {/* LEFT: Logo & Tagline */}
          <div className="flex flex-col items-center md:items-start text-center md:text-left max-w-xs">
            <button
              type="button"
              onClick={() => {
                onNavigateView?.('public');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-[#1D63ED] flex items-center justify-center text-white shadow-md shadow-[#1D63ED]/30">
                <Heart className="w-4.5 h-4.5 fill-white" />
              </div>
              <span className="font-extrabold text-white text-xl tracking-tight">
                Act<span className="text-[#3B82F6]">Giving</span>
              </span>
            </button>
            <p className="text-xs text-slate-400 mt-2.5 leading-relaxed">
              Satu platform untuk menghubungkan kebaikan dengan transparansi.
            </p>
          </div>

          {/* CENTER: Navigation Links (Eksplorasi • Partisipasi • Bantuan & Legal) */}
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs sm:text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => scrollTo('katalog-aksi')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Eksplorasi
            </button>
            <span className="text-slate-600">•</span>
            <button
              type="button"
              onClick={() => setActiveModal('partisipasi')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Partisipasi
            </button>
            <span className="text-slate-600">•</span>
            <button
              type="button"
              onClick={() => {
                setLegalTab('privacy');
                setActiveModal('legal');
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Bantuan &amp; Legal
            </button>
          </div>

          {/* RIGHT: Social Media Icons */}
          <div className="flex items-center gap-2.5">
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram ActGiving"
              className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn ActGiving"
              className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Linkedin className="w-4 h-4" />
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub ActGiving"
              className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Github className="w-4 h-4" />
            </a>
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube ActGiving"
              className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#1D63ED] hover:border-[#1D63ED] transition-all cursor-pointer"
            >
              <Youtube className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="pt-6 text-center text-xs text-slate-400">
          © 2026 ActGiving Platform. Bersama, kita bisa lebih baik.
        </div>
      </div>

      {/* MODAL: PARTISIPASI QUICK MENU */}
      {activeModal === 'partisipasi' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-[#0B1E45] border border-white/15 w-full max-w-md rounded-3xl p-6 text-slate-200 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Tutup"
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-extrabold text-white mb-1">Partisipasi &amp; Akses Peran</h3>
            <p className="text-xs text-slate-400 mb-5">
              Pilih jalur keterlibatan atau buka workspace peran Anda di ActGiving.
            </p>

            <div className="space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onOpenCreateCampaign();
                }}
                className="w-full p-3.5 rounded-2xl bg-white/5 hover:bg-[#1D63ED] border border-white/10 text-left flex items-center gap-3 text-white font-semibold transition-colors cursor-pointer"
              >
                <Megaphone className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Buat Kampanye Baru (Inisiator)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  scrollTo('katalog-aksi');
                }}
                className="w-full p-3.5 rounded-2xl bg-white/5 hover:bg-[#1D63ED] border border-white/10 text-left flex items-center gap-3 text-white font-semibold transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Donasi &amp; Daftar Relawan di Katalog</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onOpenAuth();
                }}
                className="w-full p-3.5 rounded-2xl bg-white/5 hover:bg-[#1D63ED] border border-white/10 text-left flex items-center gap-3 text-white font-semibold transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Masuk / Daftar Akun ActGiving</span>
              </button>

              <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onNavigateView?.('relawan_dashboard');
                  }}
                  className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-center flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Award className="w-4 h-4 text-sky-300" />
                  <span className="text-[11px] font-semibold">Relawan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onNavigateView?.('inisiator_dashboard');
                  }}
                  className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-center flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-sky-300" />
                  <span className="text-[11px] font-semibold">Inisiator</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onNavigateView?.('admin_dashboard');
                  }}
                  className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-center flex flex-col items-center gap-1 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-sky-300" />
                  <span className="text-[11px] font-semibold">Admin</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BANTUAN & LEGAL (PRIVACY, TERMS, FAQ) */}
      {activeModal === 'legal' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-[#0B1E45] border border-white/15 w-full max-w-2xl rounded-3xl p-6 sm:p-8 text-slate-200 max-h-[85vh] overflow-y-auto shadow-2xl relative">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-5 overflow-x-auto pb-1 pr-8">
              <button
                type="button"
                onClick={() => setLegalTab('privacy')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  legalTab === 'privacy'
                    ? 'bg-[#1D63ED] text-white'
                    : 'bg-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Kebijakan Privasi</span>
              </button>
              <button
                type="button"
                onClick={() => setLegalTab('terms')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  legalTab === 'terms'
                    ? 'bg-[#1D63ED] text-white'
                    : 'bg-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Syarat &amp; Ketentuan</span>
              </button>
              <button
                type="button"
                onClick={() => setLegalTab('faq')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  legalTab === 'faq'
                    ? 'bg-[#1D63ED] text-white'
                    : 'bg-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Pusat Bantuan &amp; FAQ</span>
              </button>
            </div>

            {legalTab === 'privacy' && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-white">Kebijakan Privasi ActGiving</h3>
                <p className="text-xs text-slate-400">
                  Terakhir diperbarui: 2026. Kepercayaan dan keamanan data donatur serta relawan adalah prioritas utama kami.
                </p>
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                  <div>
                    <h4 className="font-semibold text-white">1. Pengumpulan Informasi</h4>
                    <p className="text-slate-400 mt-0.5">
                      Kami mengumpulkan informasi yang Anda berikan saat berdonasi, mendaftar sebagai relawan, atau mengajukan kampanye (nama, email, nomor WhatsApp, dan domisili).
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">2. Opsi Donasi Anonim (Hamba Allah)</h4>
                    <p className="text-slate-400 mt-0.5">
                      Donatur berhak memilih opsi &quot;Donasi Anonim&quot;, di mana identitas donatur disembunyikan sepenuhnya dari log publik.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">3. Keamanan Data</h4>
                    <p className="text-slate-400 mt-0.5">
                      Seluruh transaksi dan komunikasi data dilindungi dengan enkripsi SSL 256-bit dan autentikasi token aman.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {legalTab === 'terms' && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-white">Syarat &amp; Ketentuan Layanan</h3>
                <p className="text-xs text-slate-400">
                  Aturan penggunaan platform ActGiving bagi Donatur, Relawan, dan Inisiator Kampanye.
                </p>
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                  <div>
                    <h4 className="font-semibold text-white">1. Akuntabilitas Penggalangan Dana</h4>
                    <p className="text-slate-400 mt-0.5">
                      Inisiator wajib mengunggah Laporan Pertanggungjawaban (LPJ) beserta bukti kuitansi digital paling lambat 14 hari kerja setelah pencairan dana.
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
                      Pencairan dana dilakukan secara bertahap berbasis verifikasi milestone kegiatan lapangan dan audit Admin ActGiving.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {legalTab === 'faq' && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-white">Pusat Bantuan &amp; FAQ</h3>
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
                      Bisa! ActGiving mendukung Guest Checkout instan sehingga donatur dapat berdonasi cepat tanpa pendaftaran.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-white">Bagaimana cara memeriksa laporan LPJ kegiatan?</h4>
                    <p className="text-slate-400 mt-0.5">
                      Klik kartu kampanye untuk melihat detail saldo &amp; LPJ, atau kunjungi seksi &quot;Dokumentasi Kegiatan&quot; dan &quot;Transparansi Terpadu&quot;.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-white/10 flex justify-end">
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
