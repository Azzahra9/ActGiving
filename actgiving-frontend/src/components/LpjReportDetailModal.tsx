import React, { useEffect } from 'react';
import {
  X,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MapPin,
  Calendar,
  Users,
  Camera,
  Receipt,
  Check,
  Layers,
  ExternalLink,
  ShieldCheck,
  Printer,
} from 'lucide-react';
import { CampaignMode, LpjBudgetItem } from '../types';
import { formatRupiah } from '../utils/format';

export interface FormalLpjDetailData {
  id: string;
  title: string;
  campaignTitle: string;
  campaignMode?: CampaignMode;
  campaignCategory?: string;
  digitalRegNumber?: string;
  date: string;
  fieldLocation?: string;
  realizedAmount: number;
  beneficiariesCount?: number;
  volunteersInvolved?: number;
  description: string;
  budgetItems?: LpjBudgetItem[];
  documentationPhotos: string[];
  receiptPhotos: string[];
  status?: string;
  rejectionReason?: string | null;
  isFinal?: boolean;
  reportType?: 'progress' | 'final';
  initiatorName?: string;
}

interface LpjReportDetailModalProps {
  isOpen: boolean;
  report: FormalLpjDetailData | null;
  isAdmin?: boolean;
  isProcessing?: boolean;
  onClose: () => void;
  onApprove?: (lpjId: string) => void;
  onRequestReject?: (lpjId: string) => void;
  onUnverify?: (lpjId: string) => void;
}

export const LpjReportDetailModal: React.FC<LpjReportDetailModalProps> = ({
  isOpen,
  report,
  isAdmin = false,
  isProcessing = false,
  onClose,
  onApprove,
  onRequestReject,
  onUnverify,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onClose]);

  if (!isOpen || !report) return null;

  const isVerified = report.status === 'verified' || report.status === 'sah';
  const isRejected = report.status === 'rejected';
  const isVolunteerOnly = report.campaignMode === 'relawan';
  const uniqueReceiptPhotos = Array.from(new Set(report.receiptPhotos || []));
  const receiptSet = new Set(uniqueReceiptPhotos);
  const uniqueDocPhotos = Array.from(new Set(report.documentationPhotos || [])).filter(
    (url) => !receiptSet.has(url)
  );
  const docNumber = report.digitalRegNumber || `LPJ/AG/${new Date().getFullYear()}/${String(report.id).padStart(4, '0')}`;

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6"
    >
      <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-3xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Kop Dokumen Resmi */}
        <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#1D63ED] text-white">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-5 h-5 text-sky-200" />
            </div>
            <div className="min-w-0 space-y-1 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-200 truncate">
                LAPORAN PERTANGGUNGJAWABAN (LPJ) REALISASI AKSI
              </div>
              <h3 className="text-sm sm:text-lg font-bold text-white leading-snug">
                {report.title}
              </h3>
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap pt-0.5">
                <span className="text-[11px] font-mono font-semibold text-sky-100 bg-white/10 px-2 py-0.5 rounded-md border border-white/20">
                  No. {docNumber}
                </span>
                {report.isFinal || report.reportType === 'final' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/30 text-purple-100 border border-purple-300/40">
                    <ShieldCheck className="w-3 h-3" />
                    LPJ Akhir (Final)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/30 text-sky-100 border border-sky-300/40">
                    <Layers className="w-3 h-3" />
                    LPJ Progress (Tahapan)
                  </span>
                )}
                {isVerified ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/30 text-emerald-100 border border-emerald-300/40">
                    <CheckCircle2 className="w-3 h-3" />
                    Terverifikasi Sah
                  </span>
                ) : isRejected ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/30 text-rose-100 border border-rose-300/40">
                    <XCircle className="w-3 h-3" />
                    Ditolak Admin
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/30 text-amber-100 border border-amber-300/40">
                    <AlertTriangle className="w-3 h-3" />
                    Menunggu Verifikasi
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            aria-label="Tutup modal detail LPJ"
            className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center cursor-pointer touch-manipulation text-blue-200 hover:text-white hover:bg-white/15 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Isi Dokumen Laporan Formal */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5 text-xs bg-slate-50/40">
          {/* Kotak Alasan Penolakan dari Admin */}
          {isRejected && report.rejectionReason && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 text-rose-950 space-y-1.5">
              <div className="font-bold text-rose-800 flex items-center gap-1.5 text-xs">
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Alasan Penolakan &amp; Catatan Perbaikan dari Admin</span>
              </div>
              <p className="text-xs text-rose-900 leading-relaxed whitespace-pre-line">
                {report.rejectionReason}
              </p>
            </div>
          )}

          {/* Tabel Identitas Kegiatan */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              Identitas Kegiatan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="p-4 space-y-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Nama Program Kampanye</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">{report.campaignTitle}</div>
                </div>
                {report.campaignCategory && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Kategori</div>
                    <div className="text-xs font-semibold text-slate-700 mt-0.5">{report.campaignCategory}</div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Penanggung Jawab (Inisiator)</div>
                  <div className="text-xs font-semibold text-slate-800 mt-0.5">{report.initiatorName || 'Inisiator Kampanye'}</div>
                </div>
              </div>
              <div className="p-4 space-y-2.5">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Lokasi Titik Aksi</div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5">{report.fieldLocation || '-'}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Tanggal Pelaksanaan</div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5">{report.date}</div>
                  </div>
                </div>
                <div className="flex items-center gap-4 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-slate-600">Penerima Manfaat: <strong className="text-slate-900">{report.beneficiariesCount ?? 0} Jiwa</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-600" />
                    <span className="text-slate-600">Relawan: <strong className="text-slate-900">{report.volunteersInvolved ?? 0} Orang</strong></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bagian I — Ringkasan & Kronologi Pelaksanaan */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 shadow-2xs">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              Bagian I — Ringkasan &amp; Kronologi Pelaksanaan
            </h4>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line pt-1">
              {report.description || '-'}
            </p>
          </div>

          {/* Bagian II — Rincian Realisasi Penggunaan Dana / Kontribusi Relawan */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3 shadow-2xs">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              {isVolunteerOnly
                ? 'Bagian II — Ringkasan Kontribusi Relawan Lapangan'
                : 'Bagian II — Rincian Realisasi Penggunaan Dana'}
            </h4>
            {isVolunteerOnly ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Relawan Terlibat</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">{report.volunteersInvolved ?? 0} Orang</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Total Penerima Manfaat</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">{report.beneficiariesCount ?? 0} Jiwa</div>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full min-w-[360px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2.5 px-3.5 w-12">No.</th>
                      <th className="py-2.5 px-3.5">Uraian Pos Belanja / Kebutuhan</th>
                      <th className="py-2.5 px-3.5 text-right">Nominal (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.budgetItems && report.budgetItems.length > 0 ? (
                      report.budgetItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-3.5 text-slate-500 font-mono">{idx + 1}</td>
                          <td className="py-2.5 px-3.5 text-slate-800 font-medium">{item.name}</td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-bold text-slate-900">
                            {formatRupiah(Number(item.amount || 0))}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="py-2.5 px-3.5 text-slate-500 font-mono">1</td>
                        <td className="py-2.5 px-3.5 text-slate-800 font-medium">Realisasi Penyaluran Lapangan</td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-slate-900">
                          {formatRupiah(report.realizedAmount)}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-blue-50/80 border-t-2 border-blue-200">
                      <td colSpan={2} className="py-3 px-3.5 font-bold text-blue-950">
                        Total Realisasi Anggaran
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-blue-700 text-sm">
                        {formatRupiah(report.realizedAmount)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bagian III — Lampiran Dokumentasi Kegiatan & Bukti Kuitansi */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-5 shadow-2xs">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              Bagian III — Lampiran Dokumentasi Kegiatan &amp; Bukti Kuitansi
            </h4>

            {/* A. Foto Dokumentasi Kegiatan Lapangan */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>A. Foto Dokumentasi Kegiatan Lapangan ({uniqueDocPhotos.length})</span>
              </div>
              {uniqueDocPhotos.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-400">
                  Belum ada foto dokumentasi kegiatan yang dilampirkan.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {uniqueDocPhotos.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100 block shadow-2xs"
                    >
                      <img
                        src={url}
                        alt={`Foto Kegiatan ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute top-2 right-2 p-1 rounded-lg bg-slate-950/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* B. Bukti Kuitansi / Nota Pembelanjaan */}
            {!isVolunteerOnly && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  <span>B. Bukti Kuitansi / Nota Pembelanjaan ({uniqueReceiptPhotos.length})</span>
                </div>
                {uniqueReceiptPhotos.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-400">
                    Tidak ada lampiran bukti kuitansi terpisah pada laporan ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {uniqueReceiptPhotos.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative aspect-video rounded-xl overflow-hidden border border-emerald-200 bg-emerald-50/40 block shadow-2xs"
                      >
                        <img
                          src={url}
                          alt={`Bukti Kuitansi ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-semibold">
                          Kuitansi #{idx + 1}
                        </span>
                        <span className="absolute top-2 right-2 p-1 rounded-lg bg-slate-950/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stempel Verifikasi Digital ActGiving */}
          <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isVerified
                  ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                  : isRejected
                  ? 'bg-rose-100 text-rose-700 border-rose-300'
                  : 'bg-blue-100 text-blue-700 border-blue-300'
              }`}>
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-900">
                  Stempel Verifikasi Digital ActGiving
                </div>
                <div className="text-[10px] text-slate-500">
                  Dokumen tercatat secara elektronik • No. {docNumber}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-mono text-slate-500">
              {isVerified ? 'STATUS: SAH TERVERIFIKASI' : isRejected ? 'STATUS: PERLU REVISI' : 'STATUS: MENUNGGU AUDIT'}
            </span>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600" />
            <span>Cetak / Simpan PDF</span>
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Tutup
            </button>

          {isAdmin && isRejected && (
            <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              Menunggu Revisi Inisiator
            </span>
          )}

          {isAdmin && isVerified && onUnverify && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onUnverify(report.id)}
              className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Batalkan Verifikasi Sah
            </button>
          )}

          {isAdmin && !isVerified && !isRejected && onRequestReject && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onRequestReject(report.id)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              <span>Tolak LPJ</span>
            </button>
          )}

          {isAdmin && !isVerified && !isRejected && onApprove && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onApprove(report.id)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>Terima &amp; Verifikasi LPJ</span>
            </button>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
