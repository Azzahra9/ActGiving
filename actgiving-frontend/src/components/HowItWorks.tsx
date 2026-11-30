import React, { useState } from 'react';
import {
  Zap,
  Users,
  Megaphone,
  MousePointerClick,
  Coins,
  QrCode,
  FileCheck,
  MapPin,
  UserCheck,
  Award,
  Layers,
  ClipboardCheck,
  Wallet,
  Camera,
  ArrowRight,
} from 'lucide-react';

interface HowItWorksProps {
  onOpenCreateCampaign: () => void;
  onOpenAuth: () => void;
  onTryDonate?: () => void;
  onExploreVolunteer?: () => void;
}

type RoleTab = 'donatur' | 'relawan' | 'inisiator';

export const HowItWorks: React.FC<HowItWorksProps> = ({
  onOpenCreateCampaign,
  onOpenAuth,
  onTryDonate,
  onExploreVolunteer,
}) => {
  const [activeTab, setActiveTab] = useState<RoleTab>('donatur');

  const handleDonateCta = () => {
    if (onTryDonate) {
      onTryDonate();
      return;
    }
    const el = document.getElementById('katalog-aksi');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleVolunteerCta = () => {
    if (onExploreVolunteer) {
      onExploreVolunteer();
      return;
    }
    onOpenAuth();
  };

  return (
    <section
      id="tutorial-interaktif"
      className="relative py-14 sm:py-20 bg-gradient-to-b from-white via-[#F4F8FF] to-[#EBF2FF]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 1. HEADER SECTION */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D63ED] text-[10px] font-bold uppercase tracking-wider mb-3">
            <span>CARA KERJA ACTGIVING</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1E45] tracking-tight font-sans">
            Cara Kerja ActGiving
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            Pilih peranmu dan lihat alur mudah berkontribusi tanpa hambatan birokrasi berbelit.
          </p>
        </div>

        {/* 2. PILL TAB SWITCHER */}
        <div className="flex justify-center mb-8 sm:mb-10">
          <div className="inline-flex flex-wrap sm:flex-nowrap justify-center bg-white shadow-sm border border-slate-200/80 p-1.5 rounded-2xl gap-1 max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('donatur')}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'donatur'
                  ? 'bg-[#1D63ED] text-white shadow-md shadow-[#1D63ED]/25'
                  : 'text-slate-600 hover:text-[#0B1E45] hover:bg-slate-50'
              }`}
            >
              <Zap className={`w-4 h-4 ${activeTab === 'donatur' ? 'text-white' : 'text-[#1D63ED]'}`} />
              <span>Jalur Donatur Cepat (Guest)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('relawan')}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'relawan'
                  ? 'bg-[#1D63ED] text-white shadow-md shadow-[#1D63ED]/25'
                  : 'text-slate-600 hover:text-[#0B1E45] hover:bg-slate-50'
              }`}
            >
              <Users className={`w-4 h-4 ${activeTab === 'relawan' ? 'text-white' : 'text-[#1D63ED]'}`} />
              <span>Jalur Relawan Bergerak</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('inisiator')}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'inisiator'
                  ? 'bg-[#1D63ED] text-white shadow-md shadow-[#1D63ED]/25'
                  : 'text-slate-600 hover:text-[#0B1E45] hover:bg-slate-50'
              }`}
            >
              <Megaphone className={`w-4 h-4 ${activeTab === 'inisiator' ? 'text-white' : 'text-[#1D63ED]'}`} />
              <span>Jalur Penggalang Aksi</span>
            </button>
          </div>
        </div>

        {/* 3. KARTU KONTAINER UTAMA & GRID 4 LANGKAH */}
        <div className="max-w-6xl mx-auto">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8">
            {/* TAB 1: JALUR DONATUR CEPAT (GUEST) */}
            {activeTab === 'donatur' && (
              <div className="animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1E45] flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1D63ED] shrink-0" />
                      <span>Alur Donasi Cepat Tanpa Login</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Terinspirasi model UNICEF: donasi langsung diproses tanpa kewajiban registrasi di awal.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDonateCta}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D63ED] border border-[#BFDBFE] text-xs font-bold transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    <span>Coba Donasi Sekarang</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      num: 1,
                      icon: MousePointerClick,
                      title: '1. Pilih Kampanye',
                      desc: 'Pilih aksi berlabel "Hanya Butuh Dana" atau "Dana & Relawan" yang masih dalam masa tenggat donasi.',
                    },
                    {
                      num: 2,
                      icon: Coins,
                      title: '2. Tentukan Nominal',
                      desc: 'Pilih nominal instan (10rb, 25rb, 50rb, 100rb, atau kustom) dan opsi anonim ("Hamba Allah").',
                    },
                    {
                      num: 3,
                      icon: QrCode,
                      title: '3. Scan QRIS / Salin VA',
                      desc: 'Sistem menggenerasi QRIS dinamis atau nomor VA dengan timer aktif 15 menit.',
                    },
                    {
                      num: 4,
                      icon: FileCheck,
                      title: '4. Bukti Terbit & Pantau LPJ',
                      desc: 'Invoice digital terbit seketika dengan kode referensi unik dan realisasi dana dapat dipantau lewat LPJ.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="bg-[#F8FAFC] hover:bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="w-7 h-7 rounded-full bg-[#DBEAFE] text-[#1D63ED] text-xs font-extrabold flex items-center justify-center">
                          {step.num}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] border border-blue-100 flex items-center justify-center">
                          <step.icon className="w-5 h-5" />
                        </div>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#0B1E45] mb-1.5">{step.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: JALUR RELAWAN BERGERAK */}
            {activeTab === 'relawan' && (
              <div className="animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1E45] flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1D63ED] shrink-0" />
                      <span>Alur Kontribusi Relawan Lapangan</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Bergabung langsung dalam jadwal misi sosial terverifikasi dan catat rekam jejak kontribusimu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleVolunteerCta}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D63ED] border border-[#BFDBFE] text-xs font-bold transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    <span>Gabung Jadi Relawan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      num: 1,
                      icon: MapPin,
                      title: '1. Pilih Misi Terdekat',
                      desc: 'Temukan kampanye berlabel "Hanya Butuh Relawan" atau "Dana & Relawan" sesuai domisili dan keahlianmu.',
                    },
                    {
                      num: 2,
                      icon: UserCheck,
                      title: '2. Daftar & Lengkapi Profil',
                      desc: 'Ajukan diri sebagai relawan lapangan dan pastikan kontak WhatsApp serta keahlian siap bertugas.',
                    },
                    {
                      num: 3,
                      icon: QrCode,
                      title: '3. Hadir & Scan QR Presensi',
                      desc: 'Tunjukkan kode QR atau lakukan presensi pada tiap jadwal misi di hari-H bersama inisiator.',
                    },
                    {
                      num: 4,
                      icon: Award,
                      title: '4. Jam & E-Sertifikat Terbit',
                      desc: 'Durasi jam kontribusi, poin reputasi, dan E-Sertifikat resmi terbit otomatis setelah misi selesai.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="bg-[#F8FAFC] hover:bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="w-7 h-7 rounded-full bg-[#DBEAFE] text-[#1D63ED] text-xs font-extrabold flex items-center justify-center">
                          {step.num}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] border border-blue-100 flex items-center justify-center">
                          <step.icon className="w-5 h-5" />
                        </div>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#0B1E45] mb-1.5">{step.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: JALUR PENGGALANG AKSI */}
            {activeTab === 'inisiator' && (
              <div className="animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1E45] flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1D63ED] shrink-0" />
                      <span>Alur Inisiasi &amp; Akuntabilitas Aksi</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Kelola penggalangan dana dan relawan secara terstruktur dengan standar transparansi penuh.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCreateCampaign}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D63ED] border border-[#BFDBFE] text-xs font-bold transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    <span>Buka Galang Aksi</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      num: 1,
                      icon: Layers,
                      title: '1. Buat Kampanye & Misi',
                      desc: 'Tentukan mode aksi, batas akhir donasi, serta jadwal dan SOP misi pertama (atau simpan sebagai draft).',
                    },
                    {
                      num: 2,
                      icon: ClipboardCheck,
                      title: '2. Seleksi & Presensi Relawan',
                      desc: 'Terima notifikasi pendaftar baru, setujui relawan, dan catat kehadiran mereka saat kegiatan berlangsung.',
                    },
                    {
                      num: 3,
                      icon: Wallet,
                      title: '3. Ajukan Pencairan Dana',
                      desc: 'Cairkan dana donasi terkumpul sesuai kebutuhan operasional aksi secara bertahap dan teraudit.',
                    },
                    {
                      num: 4,
                      icon: Camera,
                      title: '4. Wajib Unggah LPJ Publik',
                      desc: 'Unggah bukti foto dan kuitansi realisasi setelah pencairan atau misi selesai agar dapat dipantau publik.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="bg-[#F8FAFC] hover:bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-blue-300 hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="w-7 h-7 rounded-full bg-[#DBEAFE] text-[#1D63ED] text-xs font-extrabold flex items-center justify-center">
                          {step.num}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D63ED] border border-blue-100 flex items-center justify-center">
                          <step.icon className="w-5 h-5" />
                        </div>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#0B1E45] mb-1.5">{step.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
