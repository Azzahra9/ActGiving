import React, { useEffect } from 'react';
import {
  X,
  DollarSign,
  Building2,
  CreditCard,
  User,
  Calendar,
  FileText,
  CheckCircle2,
  Clock,
  XCircle,
  Check,
  Wallet,
  MessageSquare,
} from 'lucide-react';
import { DisbursementRecord } from '../types';
import { formatRupiah } from '../utils/format';

interface DisbursementDetailModalProps {
  isOpen: boolean;
  disbursement: DisbursementRecord | null;
  campaignContext?: {
    title?: string;
    collectedFunds?: number;
    targetFunds?: number;
  };
  isAdmin?: boolean;
  isProcessing?: boolean;
  onClose: () => void;
  onApprove?: (id: number | string) => void;
  onReject?: (id: number | string) => void;
}

export const DisbursementDetailModal: React.FC<DisbursementDetailModalProps> = ({
  isOpen,
  disbursement,
  campaignContext,
  isAdmin = false,
  isProcessing = false,
  onClose,
  onApprove,
  onReject,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onClose]);

  if (!isOpen || !disbursement) return null;

  const campaignTitle =
    disbursement.campaign?.title ||
    campaignContext?.title ||
    `Kampanye #${disbursement.campaign_id}`;
  const requestedAmount = Number(disbursement.amount || 0);
  const currentCollected = Number(
    disbursement.campaign?.current_amount ?? campaignContext?.collectedFunds ?? 0
  );
  // Apabila masih pending/rejected, currentCollected belum dikurangi nominal pengajuan ini
  const totalFundsDisplay =
    disbursement.status === 'approved'
      ? currentCollected + requestedAmount
      : currentCollected;
  const remainingAfter =
    disbursement.status === 'approved'
      ? Math.max(0, currentCollected)
      : Math.max(0, totalFundsDisplay - requestedAmount);

  const accountNumber =
    disbursement.account_number || disbursement.bank_account || '-';
  const initiatorName =
    disbursement.user?.name ||
    disbursement.campaign?.user?.name ||
    disbursement.account_name ||
    'Inisiator Kampanye';
  const submittedDate = disbursement.created_at
    ? new Date(disbursement.created_at).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-6"
    >
      <div className="relative w-full max-w-[95vw] sm:max-w-xl md:max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="shrink-0 relative z-20 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-gradient-to-r from-[#071530] via-[#0B1E45] to-[#1D63ED] text-white">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <DollarSign className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200 truncate">
                Detail Pencairan Dana #{disbursement.id}
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                {campaignTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            aria-label="Tutup detail pencairan"
            className="shrink-0 relative z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-blue-200 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4 text-xs">
          {/* Status & Tanggal */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              {disbursement.status === 'pending' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Menunggu Validasi Admin
                </span>
              )}
              {disbursement.status === 'approved' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Disetujui &amp; Dicairkan
                </span>
              )}
              {disbursement.status === 'rejected' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  Ditolak Admin
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Diajukan: {submittedDate}</span>
            </div>
          </div>

          {/* Ringkasan Keuangan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-blue-600" />
                <span>Total Dana Terkumpul</span>
              </div>
              <div className="text-sm font-bold text-slate-900 font-mono mt-1">
                {formatRupiah(totalFundsDisplay)}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] text-emerald-800 font-semibold">
                Nominal Pencairan
              </div>
              <div className="text-sm font-bold text-emerald-700 font-mono mt-1">
                {formatRupiah(requestedAmount)}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200">
              <div className="text-[11px] text-blue-800 font-semibold">
                Sisa Saldo Setelah Cair
              </div>
              <div className="text-sm font-bold text-blue-700 font-mono mt-1">
                {formatRupiah(remainingAfter)}
              </div>
            </div>
          </div>

          {/* Rekening Tujuan */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Informasi Rekening Tujuan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-start gap-2">
                <Building2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 block">Bank Tujuan</span>
                  <strong className="text-slate-900">{disbursement.bank_name}</strong>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CreditCard className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 block">Nomor Rekening</span>
                  <strong className="text-slate-900 font-mono">{accountNumber}</strong>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <User className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 block">Nama Pemilik Rekening</span>
                  <strong className="text-slate-900">{disbursement.account_name}</strong>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <User className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] text-slate-500 block">Pemohon (Inisiator)</span>
                  <strong className="text-slate-900">{initiatorName}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Tujuan Penggunaan Dana */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Tujuan &amp; Rincian Penggunaan Dana</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
              {disbursement.reason || 'Tidak ada rincian tambahan yang dicantumkan.'}
            </p>
          </div>

          {/* Catatan Admin */}
          {disbursement.admin_notes && (
            <div
              className={`p-4 rounded-2xl border space-y-1 ${
                disbursement.status === 'rejected'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-blue-50 border-blue-200 text-blue-950'
              }`}
            >
              <div className="text-[11px] font-bold flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {disbursement.status === 'rejected'
                    ? 'Alasan Penolakan Administrator'
                    : 'Catatan Administrator'}
                </span>
              </div>
              <p className="text-xs leading-relaxed">{disbursement.admin_notes}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            Tutup
          </button>
          {isAdmin && disbursement.status === 'pending' && onReject && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onReject(disbursement.id)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tolak Pencairan</span>
            </button>
          )}
          {isAdmin && disbursement.status === 'pending' && onApprove && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onApprove(disbursement.id)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Setujui Pencairan</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
