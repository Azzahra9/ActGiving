import React, { useState, useEffect } from 'react';
import {
  Heart,
  Users,
  Megaphone,
  MousePointerClick,
  Coins,
  QrCode,
  FileCheck,
  MapPin,
  LogIn,
  Send,
  CheckCircle,
  UserPlus,
  Layers,
  ShieldCheck,
  BarChart3,
  ArrowRight,
  ChevronDown,
  X,
} from 'lucide-react';

interface HowItWorksProps {
  onOpenCreateCampaign: () => void;
  onOpenAuth: () => void;
  selectedGuideRole?: 'donatur' | 'relawan' | 'inisiator' | null;
}

export const HowItWorks: React.FC<HowItWorksProps> = ({
  onOpenCreateCampaign,
  onOpenAuth,
  selectedGuideRole,
}) => {
  const [activeTab, setActiveTab] = useState<'donatur' | 'relawan' | 'inisiator' | null>(null);

  useEffect(() => {
    if (selectedGuideRole) {
      setActiveTab(selectedGuideRole);
    }
  }, [selectedGuideRole]);

  const handleCardClick = (role: 'donatur' | 'relawan' | 'inisiator') => {
    setActiveTab((prev) => (prev === role ? null : role));
  };

  return (
    <section
      id="tutorial-interaktif"
      className="relative overflow-hidden py-14 sm:py-20 bg-gradient-to-b from-[#EDF4FF] via-[#F4F8FF] to-[#E8F1FF]"
    >
      {/* Top Soft Wave Transition from White Gallery Section */}
      <div className="absolute top-0 inset-x-0 pointer-events-none leading-none">
        <svg viewBox="0 0 1440 70" className="w-full h-10 sm:h-14 text-white" preserveAspectRatio="none">
          <path
            fill="currentColor"
            d="M0,0 L1440,0 L1440,28 C1180,68 920,8 620,38 C320,68 140,18 0,36 Z"
          />
        </svg>
      </div>

      {/* Thin Line-Art Heart Watermark (Left & Right decorative SVG) */}
      <svg
        viewBox="0 0 260 240"
        fill="none"
        className="absolute -left-14 top-12 w-64 h-64 text-[#1D63ED]/12 pointer-events-none select-none"
        aria-hidden="true"
      >
        <path
          d="M130 210 C80 170 28 130 28 78 C28 45 54 22 84 22 C104 22 120 33 130 48 C140 33 156 22 176 22 C206 22 232 45 232 78 C232 130 180 170 130 210 Z"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M18 135 C55 170 95 192 145 215"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 pt-4">
        {/* SECTION HEADER */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center px-3.5 py-1 rounded-full bg-white border border-[#BFDBFE] text-[#1D63ED] text-[10px] font-bold uppercase tracking-wider mb-3 shadow-2xs">
            <span>CARA KERJA ACTGIVING</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1E45] tracking-tight font-sans">
            Tiga Jalur Kontribusi
          </h2>
        </div>

        {/* 3 INTERACTIVE WHITE ROLE CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {/* Card 1: Donatur */}
          <button
            type="button"
            onClick={() => handleCardClick('donatur')}
            className={`text-left bg-white rounded-2xl p-6 border transition-all duration-300 shadow-[0_8px_28px_rgba(11,30,69,0.05)] hover:shadow-[0_14px_32px_rgba(29,99,237,0.12)] hover:-translate-y-0.5 flex items-start gap-4 cursor-pointer group ${
              activeTab === 'donatur'
                ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/20'
                : 'border-white hover:border-blue-200'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100 group-hover:bg-[#1D63ED] group-hover:text-white transition-colors">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0B1E45]">Donatur</h3>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    activeTab === 'donatur' ? 'rotate-180 text-[#1D63ED]' : ''
                  }`}
                />
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                Salurkan bantuan untuk mereka yang membutuhkan.
              </p>
            </div>
          </button>

          {/* Card 2: Relawan */}
          <button
            type="button"
            onClick={() => handleCardClick('relawan')}
            className={`text-left bg-white rounded-2xl p-6 border transition-all duration-300 shadow-[0_8px_28px_rgba(11,30,69,0.05)] hover:shadow-[0_14px_32px_rgba(29,99,237,0.12)] hover:-translate-y-0.5 flex items-start gap-4 cursor-pointer group ${
              activeTab === 'relawan'
                ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/20'
                : 'border-white hover:border-blue-200'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100 group-hover:bg-[#1D63ED] group-hover:text-white transition-colors">
              <Users className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0B1E45]">Relawan</h3>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    activeTab === 'relawan' ? 'rotate-180 text-[#1D63ED]' : ''
                  }`}
                />
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                Ikuti aksi sosial dan berkontribusi langsung.
              </p>
            </div>
          </button>

          {/* Card 3: Inisiator */}
          <button
            type="button"
            onClick={() => handleCardClick('inisiator')}
            className={`text-left bg-white rounded-2xl p-6 border transition-all duration-300 shadow-[0_8px_28px_rgba(11,30,69,0.05)] hover:shadow-[0_14px_32px_rgba(29,99,237,0.12)] hover:-translate-y-0.5 flex items-start gap-4 cursor-pointer group ${
              activeTab === 'inisiator'
                ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/20'
                : 'border-white hover:border-blue-200'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0 border border-blue-100 group-hover:bg-[#1D63ED] group-hover:text-white transition-colors">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0B1E45]">Inisiator</h3>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    activeTab === 'inisiator' ? 'rotate-180 text-[#1D63ED]' : ''
                  }`}
                />
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                Buat kampanye dan ajak lebih banyak kebaikan.
              </p>
            </div>
          </button>
        </div>

        {/* EXPANDABLE 4-STEP INTERACTIVE GUIDE (PANDUAN DONATUR / RELAWAN / INISIATOR) */}
        {activeTab && (
          <div className="mt-8 bg-white border border-blue-100 rounded-3xl p-6 sm:p-8 shadow-xl shadow-blue-950/5 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-100">
              <div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1E45] flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1D63ED]" />
                  <span>
                    {activeTab === 'donatur'
                      ? 'Panduan Donatur Cepat Tanpa Login'
                      : activeTab === 'relawan'
                      ? 'Panduan Pendaftaran Relawan Lapangan'
                      : 'Panduan Inisiator Penggalang Aksi'}
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {activeTab === 'donatur'
                    ? 'Donasi langsung diproses melalui QRIS & Virtual Account tanpa kewajiban registrasi awal.'
                    : activeTab === 'relawan'
                    ? 'Bantu langsung di lapangan dengan transparansi rincian tugas dan jadwal yang pasti.'
                    : 'Buka penggalangan dana, rekrutmen relawan, atau keduanya dalam satu pintu teraudit.'}
                </p>
              </div>

              <div className="flex items-center gap-2.5 self-start sm:self-auto">
                {activeTab === 'donatur' && (
                  <a
                    href="#katalog-aksi"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#1D63ED] hover:bg-[#1752C9] px-4 py-2 rounded-full transition-colors shadow-xs"
                  >
                    <span>Coba Donasi Sekarang</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                )}
                {activeTab === 'relawan' && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#1D63ED] hover:bg-[#1752C9] px-4 py-2 rounded-full transition-colors shadow-xs cursor-pointer"
                  >
                    <span>Daftar Akun Relawan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {activeTab === 'inisiator' && (
                  <button
                    type="button"
                    onClick={onOpenCreateCampaign}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#1D63ED] hover:bg-[#1752C9] px-4 py-2 rounded-full transition-colors shadow-xs cursor-pointer"
                  >
                    <span>Buat Kampanye Baru</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab(null)}
                  aria-label="Tutup panduan"
                  className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeTab === 'donatur' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                {[
                  {
                    step: 1,
                    icon: MousePointerClick,
                    title: '1. Pilih Kampanye',
                    desc: 'Pilih aksi berlabel "Butuh Dana" atau "Dana & Relawan" di katalog sesuai kepedulianmu.',
                  },
                  {
                    step: 2,
                    icon: Coins,
                    title: '2. Tentukan Nominal',
                    desc: 'Pilih nominal instan (10rb, 25rb, 50rb, 100rb, atau kustom) beserta opsi anonim.',
                  },
                  {
                    step: 3,
                    icon: QrCode,
                    title: '3. Scan QRIS / Salin VA',
                    desc: 'Sistem membuat QRIS dinamis atau nomor Virtual Account dengan batas waktu aktif.',
                  },
                  {
                    step: 4,
                    icon: FileCheck,
                    title: '4. Bukti Terbit Instan',
                    desc: 'Invoice digital terbit seketika dengan kode referensi unik dan dikirim ke email Anda.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center mb-3">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-bold text-[#0B1E45] mb-1">{item.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'relawan' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                {[
                  {
                    step: 1,
                    icon: MapPin,
                    title: '1. Temukan Aksi',
                    desc: 'Cari kegiatan berlabel "Butuh Relawan" atau "Dana & Relawan" di kota terdekat.',
                  },
                  {
                    step: 2,
                    icon: LogIn,
                    title: '2. Masuk / Daftar Akun',
                    desc: 'Gunakan akun dual-role untuk memverifikasi kontak WhatsApp dan domisili.',
                  },
                  {
                    step: 3,
                    icon: Send,
                    title: '3. Lamar Relawan',
                    desc: 'Setujui jadwal misi pelaksanaan dan cantumkan keahlian lapangan yang relevan.',
                  },
                  {
                    step: 4,
                    icon: CheckCircle,
                    title: '4. Konfirmasi & Presensi',
                    desc: 'Terima persetujuan inisiator, lakukan presensi kegiatan, dan raih e-sertifikat.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center mb-3">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-bold text-[#0B1E45] mb-1">{item.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'inisiator' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                {[
                  {
                    step: 1,
                    icon: UserPlus,
                    title: '1. Registrasi Akun',
                    desc: 'Daftar akun inisiator dan lengkapi profil verifikasi organisasi atau komunitas.',
                  },
                  {
                    step: 2,
                    icon: Layers,
                    title: '2. Pilih Mode Kampanye',
                    desc: 'Tentukan mode: Butuh Dana, Butuh Relawan, atau Keduanya beserta jadwal misi.',
                  },
                  {
                    step: 3,
                    icon: ShieldCheck,
                    title: '3. Verifikasi Admin',
                    desc: 'Tim moderator memvalidasi kelayakan narasi, target anggaran, dan lokasi aksi.',
                  },
                  {
                    step: 4,
                    icon: BarChart3,
                    title: '4. Publikasi & Unggah LPJ',
                    desc: 'Kelola pencairan dana, seleksi relawan, dan unggah LPJ beserta bukti kuitansi.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center mb-3">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-bold text-[#0B1E45] mb-1">{item.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
