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
  Wallet,
} from 'lucide-react';
import { CampaignMode, LpjBudgetItem } from '../types';
import { formatRupiah } from '../utils/format';

export interface FormalLpjDetailData {
  id: string;
  title: string;
  campaignTitle: string;
  campaignMode?: CampaignMode;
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

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Dokumen Resmi */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#1D63ED] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-5 h-5 text-sky-200" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-blue-100 border border-white/20">
                  Laporan Pertanggungjawaban (LPJ)
                </span>
                {report.digitalRegNumber && (
                  <span className="text-[10px] font-mono font-bold text-sky-200">
                    {report.digitalRegNumber}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                {report.title}
              </h3>
              <p className="text-xs text-blue-200 truncate">
                Kampanye: <strong className="text-white">{report.campaignTitle}</strong>
                {report.initiatorName ? ` • Inisiator: ${report.initiatorName}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="w-8 h-8 rounded-full text-blue-200 hover:text-white hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Isi Laporan Read-Only */}
        <div className="p-6 sm:p-7 overflow-y-auto space-y-6 text-xs bg-slate-50/40">
          {/* Status & Metadata Baris Atas */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              {isVerified ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Terverifikasi Sah Admin
                </span>
              ) : isRejected ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  Ditolak Admin (Perlu Perbaikan)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  Menunggu Verifikasi Admin
                </span>
              )}

              {report.isFinal || report.reportType === 'final' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                  LPJ Akhir (Final)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                  <Layers className="w-3.5 h-3.5 text-sky-600" />
                  LPJ Progress (Tahapan)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {report.date}
              </span>
              {report.fieldLocation && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {report.fieldLocation}
                </span>
              )}
            </div>
          </div>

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

          {/* Ringkasan Realisasi & Dampak */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!isVolunteerOnly && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-blue-600" />
                  <span>Total Realisasi Dana</span>
                </div>
                <div className="text-base font-bold text-blue-700 font-mono mt-1">
                  {formatRupiah(report.realizedAmount)}
                </div>
              </div>
            )}
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                <span>Penerima Manfaat</span>
              </div>
              <div className="text-base font-bold text-slate-900 mt-1">
                {report.beneficiariesCount ?? 0} Jiwa
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                <span>Relawan Terlibat</span>
              </div>
              <div className="text-base font-bold text-slate-900 mt-1">
                {report.volunteersInvolved ?? 0} Orang
              </div>
            </div>
          </div>

          {/* Uraian Kegiatan */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Uraian Pelaksanaan Kegiatan
            </h4>
            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {report.description || '-'}
            </p>
          </div>

          {/* Rincian Pos Belanja (jika mode dana / campuran dan tersedia) */}
          {!isVolunteerOnly && report.budgetItems && report.budgetItems.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Rincian Penggunaan Anggaran ({report.budgetItems.length} Pos)
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2.5 px-3.5">Uraian Pos Belanja</th>
                      <th className="py-2.5 px-3.5 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.budgetItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3.5 text-slate-800 font-medium">{item.name}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-slate-900">
                          {formatRupiah(Number(item.amount || 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Galeri Foto Kegiatan Lapangan */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>Foto Kegiatan Lapangan ({report.documentationPhotos.length})</span>
              </h4>
            </div>
            {report.documentationPhotos.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-400">
                Belum ada foto dokumentasi kegiatan yang dilampirkan.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {report.documentationPhotos.map((url, idx) => (
                  <a
                    key={idx}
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

          {/* Bagian Terpisah: Bukti Kuitansi / Nota (Hanya untuk kampanye yang melibatkan dana) */}
          {!isVolunteerOnly && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  <span>Bukti Kuitansi / Nota Pembelanjaan ({report.receiptPhotos.length})</span>
                </h4>
              </div>
              {report.receiptPhotos.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-400">
                  Tidak ada lampiran bukti kuitansi terpisah pada laporan ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {report.receiptPhotos.map((url, idx) => (
                    <a
                      key={idx}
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

        {/* Footer Modal */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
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
  );
};
