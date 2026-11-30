import React, { useState, useMemo } from 'react';
import {
  Camera,
  MapPin,
  Calendar,
  Users,
  Coins,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { Campaign } from '../types';
import { formatRupiah } from '../utils/format';
import { resolveImageUrl } from '../services/campaignService';

interface ActivityPhotoGalleryProps {
  campaigns: Campaign[];
  onViewLpj: (campaign: Campaign) => void;
}

export interface ActivityItem {
  id: string;
  lpjId: string;
  photoUrl?: string;
  allPhotos: string[];
  title: string;
  campaignId: string;
  campaignTitle: string;
  category: string;
  date: string;
  timestamp: number;
  realizedAmount: number;
  beneficiariesCount?: number;
  volunteersInvolved?: number;
  fieldLocation: string;
  description: string;
  digitalRegNumber?: string;
  isFinal: boolean;
  reportType: 'progress' | 'final';
  campaign: Campaign;
}

export const ActivityPhotoGallery: React.FC<ActivityPhotoGalleryProps> = ({
  campaigns,
  onViewLpj,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  // Ekstrak seluruh laporan LPJ berstatus 'verified' atau 'sah' dari kampanye active/closed/completed
  const activityItems: ActivityItem[] = useMemo(() => {
    const list = (campaigns || [])
      .filter(
        (campaign) =>
          campaign &&
          (campaign.status === 'active' ||
            campaign.status === 'closed' ||
            campaign.status === 'completed')
      )
      .flatMap((campaign) => {
        const reports = Array.isArray(campaign.lpjReports) ? campaign.lpjReports : [];
        return reports
          .filter((lpj) => lpj && (lpj.status === 'verified' || lpj.status === 'sah'))
          .map((lpj) => {
            const rawPhotos = [
              ...(Array.isArray(lpj.activityPhotos) ? lpj.activityPhotos : []),
              ...(Array.isArray((lpj as any).activity_photos) ? (lpj as any).activity_photos : []),
              ...(Array.isArray((lpj as any).photos) ? (lpj as any).photos : []),
              lpj.photoUrl,
              lpj.receiptUrl,
              campaign.imageUrl,
            ];
            const photos = Array.from(
              new Set(
                rawPhotos.map((p) => resolveImageUrl(p)).filter((p): p is string => Boolean(p))
              )
            );
            const primaryPhoto = photos[0];

            const rawDate =
              (lpj as any).verified_at ||
              lpj.date ||
              lpj.createdAt ||
              (lpj as any).created_at ||
              (lpj as any).tanggal_kegiatan ||
              (lpj as any).report_date;
            let formattedDate = 'Terbaru';
            let timestamp = Number(lpj.id) || 0;
            if (rawDate) {
              const d = new Date(rawDate);
              if (!Number.isNaN(d.getTime())) {
                timestamp = d.getTime();
                formattedDate = d.toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });
              } else {
                formattedDate = String(rawDate);
              }
            }

            const isFinal = Boolean(
              lpj.isFinal ||
                lpj.reportType === 'final' ||
                (lpj as any).is_final ||
                (lpj as any).report_type === 'final'
            );

            const reportType = (lpj.reportType ||
              (lpj as any).report_type ||
              (isFinal ? 'final' : 'progress')) as 'progress' | 'final';
            const reportLocation =
              lpj.fieldLocation ||
              (lpj as any).location ||
              (lpj as any).field_location ||
              campaign.locationCity ||
              'Posko Aksi Lapangan';

            return {
              id: `lpj-${lpj.id}`,
              lpjId: String(lpj.id),
              photoUrl: primaryPhoto,
              allPhotos: photos,
              title: lpj.title || `Dokumentasi Aksi: ${campaign.title}`,
              campaignId: campaign.id,
              campaignTitle: campaign.title,
              category: campaign.category,
              date: formattedDate,
              timestamp,
              realizedAmount: Number(
                lpj.realizedAmount || (lpj as any).amount_spent || (lpj as any).realized_amount || 0
              ),
              beneficiariesCount: Number(
                lpj.beneficiariesCount || (lpj as any).beneficiaries_count || 0
              ),
              volunteersInvolved: Number(
                lpj.volunteersInvolved || (lpj as any).volunteers_involved || 0
              ),
              fieldLocation: reportLocation,
              description:
                lpj.description ||
                'Penyaluran bantuan kemanusiaan dan dokumentasi pelaksanaan aksi relawan di lokasi posko.',
              digitalRegNumber:
                lpj.digitalRegNumber || (lpj as any).digital_signature_hash || `LPJ-${lpj.id}`,
              isFinal,
              reportType,
              campaign,
            };
          });
      })
      .filter((item, index, self) => index === self.findIndex((t) => t.lpjId === item.lpjId));

    list.sort((a, b) => b.timestamp - a.timestamp);
    return list;
  }, [campaigns]);

  const categories = useMemo(() => {
    const dynamicCats = Array.from(new Set(activityItems.map((i) => i.category).filter(Boolean)));
    return ['Semua', ...dynamicCats];
  }, [activityItems]);

  const filteredItems =
    selectedCategory === 'Semua'
      ? activityItems
      : activityItems.filter((item) => item.category === selectedCategory);

  const visibleItems = isExpanded ? filteredItems : filteredItems.slice(0, 4);

  return (
    <section id="galeri-kegiatan" className="py-12 sm:py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* SECTION HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D63ED] text-[10px] font-bold uppercase tracking-wider mb-2.5">
              <span>DOKUMENTASI KEGIATAN</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1E45] tracking-tight font-sans">
              Cerita Nyata dari Lapangan
            </h2>
          </div>

          {activityItems.length > 0 && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#1D63ED] hover:text-[#1752C9] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
            >
              <span>
                {isExpanded
                  ? 'Tampilkan Ringkasan (4 Foto)'
                  : `Lihat Semua Dokumentasi (${activityItems.length})`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Pills when expanded */}
        {isExpanded && categories.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#1D63ED] text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* GALLERY GRID */}
        {visibleItems.length === 0 ? (
          <div className="text-center py-12 bg-[#F8FAFC] rounded-3xl border border-slate-200/80">
            <Camera className="w-8 h-8 text-[#1D63ED]/60 mx-auto mb-2.5" />
            <p className="text-sm font-bold text-[#0B1E45]">
              Belum Ada Dokumentasi LPJ Terverifikasi
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Dokumentasi foto lapangan akan tampil otomatis setelah laporan pertanggungjawaban (LPJ) kampanye diverifikasi oleh Admin.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {visibleItems.map((item) => (
              <div
                key={item.id}
                onClick={() => onViewLpj(item.campaign)}
                title="Klik untuk membuka detail dokumentasi & formulir LPJ digital"
                className="group relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-xs hover:shadow-xl hover:border-blue-200 transition-all duration-300 cursor-pointer flex flex-col"
              >
                {/* Photo Box */}
                <div className="relative aspect-[16/11] w-full overflow-hidden bg-gradient-to-br from-[#1D63ED] to-[#0B1E45]">
                  {item.photoUrl && !failedPhotoIds[item.id] ? (
                    <>
                      <img
                        src={item.photoUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() =>
                          setFailedPhotoIds((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B1E45]/85 via-[#0B1E45]/20 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-white/90 text-center">
                      <FileText className="w-8 h-8 mb-1.5 opacity-85" />
                      <span className="text-[11px] font-semibold">Laporan LPJ Terverifikasi</span>
                    </div>
                  )}

                  {/* Top Badges */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 pointer-events-none">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0B1E45]/75 backdrop-blur-md text-white text-[10px] font-semibold border border-white/10 truncate max-w-[55%]">
                      {item.category}
                    </span>
                    {item.isFinal ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600/90 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>LPJ Akhir</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[#1D63ED]/90 text-white text-[10px] font-semibold inline-flex items-center gap-1 shrink-0">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        <span>LPJ Sah</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom Info Overlay */}
                  <div className="absolute bottom-2.5 left-3 right-3 text-white pointer-events-none">
                    <div className="flex items-center gap-1 text-[10px] text-sky-200 font-medium mb-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{item.fieldLocation}</span>
                    </div>
                    <h3 className="text-xs font-bold leading-snug line-clamp-1">
                      {item.title}
                    </h3>
                  </div>
                </div>

                {/* Extra metadata visible in Expanded view */}
                {isExpanded && (
                  <div className="p-4 bg-white flex-1 flex flex-col justify-between space-y-2.5">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{item.date}</span>
                        <span>•</span>
                        <span className="text-[#1D63ED] font-semibold truncate">
                          {item.campaignTitle}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        {item.realizedAmount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#1D63ED] font-bold bg-[#EFF6FF] px-2 py-0.5 rounded-md">
                            <Coins className="w-3 h-3" />
                            {formatRupiah(item.realizedAmount)}
                          </span>
                        )}
                        {item.beneficiariesCount && item.beneficiariesCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                            <Users className="w-3 h-3 text-slate-400" />
                            {item.beneficiariesCount}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[11px] font-bold text-[#1D63ED] group-hover:underline">
                        Buka LPJ →
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
