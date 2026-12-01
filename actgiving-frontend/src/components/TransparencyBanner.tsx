import React, { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  BarChart3,
  Check,
  Activity,
  X,
  Coins,
  Users,
  ArrowUpRight,
  Building2,
  MapPin,
} from 'lucide-react';
import { Campaign, PublicStats } from '../types';
import { formatRupiah, formatNumber } from '../utils/format';

interface TransparencyBannerProps {
  publicStats?: PublicStats | null;
  campaigns?: Campaign[];
  onViewLpj?: (campaign: Campaign) => void;
  isLiveModalOpen?: boolean;
  onOpenLiveModal?: () => void;
  onCloseLiveModal?: () => void;
}

export const TransparencyBanner: React.FC<TransparencyBannerProps> = ({
  publicStats,
  campaigns = [],
  onViewLpj,
  isLiveModalOpen: externalOpen,
  onOpenLiveModal,
  onCloseLiveModal,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeLogTab, setActiveLogTab] = useState<'donations' | 'lpj' | 'disbursements'>('donations');

  const isModalOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const openModal = () => {
    if (onOpenLiveModal) onOpenLiveModal();
    else setInternalOpen(true);
  };
  const closeModal = () => {
    if (onCloseLiveModal) onCloseLiveModal();
    else setInternalOpen(false);
  };

  const recentDonations = publicStats?.recent_donations || [];
  const recentLpjs = publicStats?.recent_verified_lpjs || [];
  const recentDisbursements = publicStats?.recent_disbursements || [];

  const formatDateTime = (iso?: string) => {
    if (!iso) return 'Terbaru';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Terbaru';
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleOpenLpjCampaign = (campaignId: number | string) => {
    const found = campaigns.find((c) => String(c.id) === String(campaignId));
    if (found && onViewLpj) {
      closeModal();
      onViewLpj(found);
    }
  };

  return (
    <section
      id="transparansi-terpadu"
      className="relative w-full overflow-hidden bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#112B63] text-white py-14 sm:py-16 border-y border-white/10"
    >
      {/* Subtle ambient glow & dot pattern across full-bleed banner */}
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#1D63ED]/25 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-sky-400/10 blur-3xl pointer-events-none" />
      <div className="absolute inset-0 opacity-[0.06] bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      <div id="transparansi-counter" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* LEFT TEXT COLUMN */}
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-sky-300 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                <span>TRANSPARANSI TERPADU</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-white">
                Bukan Sekadar Janji.
                <span className="block mt-0.5">Semua Tercatat.</span>
              </h2>

              <p className="text-xs sm:text-sm text-blue-100/80 leading-relaxed max-w-md">
                Pantau perjalanan donasi dari transaksi hingga penyaluran dan laporan pertanggungjawaban.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openModal}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1D63ED] hover:bg-[#2563EB] text-white text-xs font-bold shadow-lg shadow-blue-950/40 transition-all cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-sky-200" />
                  <span>Lihat Log Transparansi Live</span>
                </button>
                <a
                  href="#tutorial-interaktif"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-200 hover:text-white transition-colors"
                >
                  <span>Panduan Donatur</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* MIDDLE 3 PILLARS WITH VERTICAL DIVIDERS */}
            <div className="lg:col-span-4 grid grid-cols-3 md:divide-x md:divide-white/15 gap-3 md:gap-0">
              <div className="flex flex-col items-center text-center px-2 sm:px-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 mb-3">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-blue-50 leading-snug">
                  Verifikasi dan Audit Digital
                </p>
              </div>

              <div className="flex flex-col items-center text-center px-2 sm:px-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 mb-3">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-blue-50 leading-snug">
                  Bukti Penyaluran dan LPJ
                </p>
              </div>

              <div className="flex flex-col items-center text-center px-2 sm:px-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 mb-3">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-blue-50 leading-snug">
                  Transparansi Transaksi
                </p>
              </div>
            </div>

            {/* RIGHT ANALYTICS LAPTOP ILLUSTRATION + CHECKMARK BADGE */}
            <div className="lg:col-span-3 flex justify-center lg:justify-end">
              <div
                onClick={openModal}
                className="relative w-full max-w-[270px] cursor-pointer group"
                title="Klik untuk membuka Log Transparansi Live"
              >
                {/* Laptop Screen */}
                <div className="bg-slate-900 rounded-t-2xl p-2 border border-slate-700/80 shadow-2xl transform lg:rotate-2 group-hover:rotate-0 transition-transform duration-300">
                  <div className="bg-white rounded-xl p-3 text-[#0B1E45] space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#1D63ED]" />
                        <span className="text-[10px] font-extrabold tracking-tight text-[#0B1E45]">
                          ActGiving Audit
                        </span>
                      </div>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#1D63ED]">
                        LIVE
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="bg-[#F4F8FF] rounded-lg p-2">
                        <div className="text-[8px] text-slate-500 font-medium">Donasi Sah</div>
                        <div className="text-[10px] font-extrabold text-[#0B1E45] truncate">
                          {formatRupiah(publicStats?.total_donations_rp ?? 0)}
                        </div>
                      </div>
                      <div className="bg-[#F4F8FF] rounded-lg p-2">
                        <div className="text-[8px] text-slate-500 font-medium">LPJ Terverifikasi</div>
                        <div className="text-[10px] font-extrabold text-[#1D63ED]">
                          {publicStats?.verified_lpj_percentage ?? 0}%
                        </div>
                      </div>
                    </div>

                    {/* Mini Bar Chart */}
                    <div className="flex items-end gap-1.5 h-12 pt-1 px-1">
                      <div className="flex-1 bg-blue-100 rounded-t-sm h-5" />
                      <div className="flex-1 bg-blue-200 rounded-t-sm h-7" />
                      <div className="flex-1 bg-blue-300 rounded-t-sm h-6" />
                      <div className="flex-1 bg-blue-400 rounded-t-sm h-9" />
                      <div className="flex-1 bg-[#1D63ED] rounded-t-sm h-11" />
                      <div className="flex-1 bg-sky-400 rounded-t-sm h-8" />
                    </div>
                  </div>
                </div>
                {/* Laptop Base */}
                <div className="h-2.5 bg-gradient-to-r from-slate-700 via-slate-500 to-slate-700 rounded-b-xl mx-auto w-[108%] -ml-[4%] shadow-md" />

                {/* Floating Royal Blue Checkmark Badge */}
                <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#1D63ED] border-2 border-white shadow-xl flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                  <Check className="w-5 h-5 stroke-[3]" />
                </div>
              </div>
            </div>
        </div>
      </div>

      {/* TRANSPARANSI LIVE AUDIT LOG MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] bg-[#081736]/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6">
          <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-3xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10 bg-gradient-to-r from-[#0B1E45] to-[#132C5C] text-white">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-1">
                  <Activity className="w-3.5 h-3.5 shrink-0" />
                  <span>Transparansi Live Database</span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold tracking-tight leading-snug">
                  Rekam Jejak Donasi, Pencairan &amp; LPJ Terverifikasi
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup Log Transparansi"
                className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Summary Bar */}
            <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 p-3.5 sm:px-6 bg-[#F4F8FF] border-b border-slate-200/80">
              <div className="bg-white rounded-xl p-3 border border-blue-100">
                <div className="text-[10px] font-semibold text-slate-500">Total Donasi</div>
                <div className="text-sm font-extrabold text-[#0B1E45] mt-0.5 truncate">
                  {formatRupiah(publicStats?.total_donations_rp ?? 0)}
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-blue-100">
                <div className="text-[10px] font-semibold text-slate-500">Penerima Manfaat</div>
                <div className="text-sm font-extrabold text-[#0B1E45] mt-0.5">
                  {formatNumber(publicStats?.total_beneficiaries ?? 0)} Jiwa
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-blue-100">
                <div className="text-[10px] font-semibold text-slate-500">Relawan Aktif</div>
                <div className="text-sm font-extrabold text-[#0B1E45] mt-0.5">
                  {formatNumber(publicStats?.total_active_volunteers ?? 0)} Orang
                </div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-blue-100">
                <div className="text-[10px] font-semibold text-slate-500">LPJ Terverifikasi</div>
                <div className="text-sm font-extrabold text-[#1D63ED] mt-0.5">
                  {publicStats?.verified_lpj_percentage ?? 0}% ({publicStats?.verified_lpj_count ?? 0}/{publicStats?.total_lpj_count ?? 0})
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-4 flex items-center gap-2 border-b border-slate-100 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveLogTab('donations')}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeLogTab === 'donations'
                    ? 'border-[#1D63ED] text-[#1D63ED]'
                    : 'border-transparent text-slate-500 hover:text-[#0B1E45]'
                }`}
              >
                Donasi Masuk ({recentDonations.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveLogTab('lpj')}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeLogTab === 'lpj'
                    ? 'border-[#1D63ED] text-[#1D63ED]'
                    : 'border-transparent text-slate-500 hover:text-[#0B1E45]'
                }`}
              >
                LPJ Terverifikasi ({recentLpjs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveLogTab('disbursements')}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeLogTab === 'disbursements'
                    ? 'border-[#1D63ED] text-[#1D63ED]'
                    : 'border-transparent text-slate-500 hover:text-[#0B1E45]'
                }`}
              >
                Pencairan Dana ({recentDisbursements.length})
              </button>
            </div>

            {/* Feed Body */}
            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {activeLogTab === 'donations' && (
                recentDonations.length === 0 ? (
                  <div className="text-center py-10 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200/70">
                    Belum ada transaksi donasi terbayar yang tercatat di database.
                  </div>
                ) : (
                  recentDonations.map((d) => (
                    <div
                      key={d.id}
                      className="p-3.5 rounded-2xl border border-slate-200/80 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center shrink-0">
                          <Coins className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B1E45] truncate">
                            {d.donor_name} <span className="font-normal text-slate-500">berdonasi ke</span> {d.campaign_title}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Kanal: {String(d.payment_channel || 'QRIS').toUpperCase()} • {formatDateTime(d.created_at)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-[#1D63ED] shrink-0">
                        {formatRupiah(d.amount)}
                      </span>
                    </div>
                  ))
                )
              )}

              {activeLogTab === 'lpj' && (
                recentLpjs.length === 0 ? (
                  <div className="text-center py-10 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200/70">
                    Belum ada laporan LPJ terverifikasi di database.
                  </div>
                ) : (
                  recentLpjs.map((lpj) => (
                    <div
                      key={lpj.id}
                      className="p-4 rounded-2xl border border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {lpj.is_final ? 'LPJ Akhir Sah' : 'LPJ Progress Sah'}
                          </span>
                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {lpj.field_location}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#0B1E45] truncate">{lpj.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{lpj.campaign_title}</p>
                        <div className="flex items-center gap-3 text-[11px] text-slate-600 pt-0.5">
                          <span className="font-bold text-[#1D63ED]">{formatRupiah(lpj.amount_spent)}</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-slate-400" />
                            {lpj.beneficiaries_count} Penerima
                          </span>
                        </div>
                      </div>
                      {onViewLpj && campaigns.some((c) => String(c.id) === String(lpj.campaign_id)) && (
                        <button
                          type="button"
                          onClick={() => handleOpenLpjCampaign(lpj.campaign_id)}
                          className="px-3.5 py-1.5 rounded-full border border-[#1D63ED] text-[#1D63ED] hover:bg-[#1D63ED] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-center"
                        >
                          Buka Dokumen LPJ
                        </button>
                      )}
                    </div>
                  ))
                )
              )}

              {activeLogTab === 'disbursements' && (
                recentDisbursements.length === 0 ? (
                  <div className="text-center py-10 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200/70">
                    Belum ada catatan pencairan dana yang disetujui di database.
                  </div>
                ) : (
                  recentDisbursements.map((disb) => (
                    <div
                      key={disb.id}
                      className="p-3.5 rounded-2xl border border-slate-200/80 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B1E45] truncate">
                            {disb.campaign_title}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Bank {disb.bank_name} • {formatDateTime(disb.created_at)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-700 shrink-0">
                        {formatRupiah(disb.amount)}
                      </span>
                    </div>
                  ))
                )
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={closeModal}
                className="px-5 py-2 rounded-full bg-[#0B1E45] hover:bg-[#132C5C] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
