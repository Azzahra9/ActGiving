import React, { useState, useEffect, useMemo } from 'react';
import campaignService from '../services/campaignService';
import {
  RefreshCw,
  AlertCircle,
  WifiOff,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  MapPin,
  Filter,
  X,
} from 'lucide-react';
import { Campaign, VolunteerRegistrationEntry, VolunteerRegistrationStatus } from '../types';
import { CampaignCard } from './CampaignCard';

interface CampaignCatalogProps {
  campaigns: Campaign[];
  volunteerStatusMap?: Record<string, VolunteerRegistrationStatus>;
  volunteerRegistrations?: VolunteerRegistrationEntry[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onDonateClick: (campaign: Campaign) => void;
  onVolunteerClick: (campaign: Campaign) => void;
  onGoToVolunteerSchedule?: () => void;
  onViewLpjClick: (campaign: Campaign) => void;
  onDetailClick?: (campaign: Campaign) => void;
  onReportClick?: (campaign: Campaign) => void;
  onResetFilters: () => void;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  selectedCity?: string;
  onSelectCity?: (city: string) => void;
  selectedMode?: string;
  onSelectMode?: (mode: string) => void;
  isExpanded?: boolean;
  onToggleExpanded?: (expanded: boolean) => void;
}

export const CampaignCatalog: React.FC<CampaignCatalogProps> = ({
  campaigns,
  volunteerStatusMap,
  volunteerRegistrations,
  isLoading = false,
  error = null,
  onRetry,
  onDonateClick,
  onVolunteerClick,
  onGoToVolunteerSchedule,
  onViewLpjClick,
  onDetailClick,
  onReportClick,
  onResetFilters,
  selectedCategory: propCategory,
  onSelectCategory,
  searchQuery = '',
  onSearchQueryChange,
  selectedCity = 'Semua Kota',
  onSelectCity,
  selectedMode = 'all',
  onSelectMode,
  isExpanded: propExpanded,
  onToggleExpanded,
}) => {
  const [internalCategory, setInternalCategory] = useState('Semua Kategori');
  const [internalExpanded, setInternalExpanded] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [apiCategories, setApiCategories] = useState<{ id: number; category_name: string }[]>([]);

  const isExpanded = propExpanded !== undefined ? propExpanded : internalExpanded;
  const setExpanded = (val: boolean) => {
    if (onToggleExpanded) onToggleExpanded(val);
    else setInternalExpanded(val);
  };

  useEffect(() => {
    campaignService
      .getCategories()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setApiCategories(data);
        }
      })
      .catch((err) => {
        console.warn('Gagal memuat kategori dari backend:', err);
      });
  }, []);

  const currentCategory = propCategory !== undefined ? propCategory : internalCategory;

  const handleCategoryClick = (categoryValue: string) => {
    if (onSelectCategory) {
      onSelectCategory(categoryValue);
    } else {
      setInternalCategory(categoryValue);
    }
    setCarouselIndex(0);
  };

  // Lapis Pengaman: hanya kampanye active, closed, atau completed yang tampil di katalog publik
  const approvedCampaigns = useMemo(() => {
    return (campaigns || [])
      .filter((c) => {
        if (!c) return false;
        return c.status === 'active' || c.status === 'closed' || c.status === 'completed';
      })
      .filter((item, index, self) => index === self.findIndex((t) => t.id === item.id));
  }, [campaigns]);

  const displayedCampaigns = useMemo(() => {
    return propCategory !== undefined
      ? approvedCampaigns
      : currentCategory === 'Semua Kategori'
      ? approvedCampaigns
      : approvedCampaigns.filter((c) => c.category === currentCategory);
  }, [approvedCampaigns, propCategory, currentCategory]);

  const uniqueCities = useMemo(() => {
    const cities = Array.from(
      new Set(approvedCampaigns.map((c) => c.locationCity).filter(Boolean))
    );
    return ['Semua Kota', ...cities];
  }, [approvedCampaigns]);

  const categoryOptions = useMemo(() => {
    if (apiCategories.length > 0) return apiCategories;
    return Array.from(new Set(approvedCampaigns.map((c) => c.category).filter(Boolean))).map(
      (name) => ({ category_name: name })
    );
  }, [apiCategories, approvedCampaigns]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    selectedCity !== 'Semua Kota' ||
    currentCategory !== 'Semua Kategori' ||
    selectedMode !== 'all';

  // Clamp carousel index when campaign list changes
  const maxCarouselStart = Math.max(0, displayedCampaigns.length - 3);
  const safeCarouselIndex = Math.min(carouselIndex, maxCarouselStart);

  const visibleCarouselCampaigns = useMemo(() => {
    if (displayedCampaigns.length <= 3) return displayedCampaigns;
    return displayedCampaigns.slice(safeCarouselIndex, safeCarouselIndex + 3);
  }, [displayedCampaigns, safeCarouselIndex]);

  const handlePrev = () => {
    setCarouselIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setCarouselIndex((prev) => Math.min(maxCarouselStart, prev + 1));
  };

  const handleResetAll = () => {
    onResetFilters();
    if (onSelectCategory) onSelectCategory('Semua Kategori');
    else setInternalCategory('Semua Kategori');
    setCarouselIndex(0);
  };

  return (
    <section id="katalog-aksi" className="py-12 sm:py-16 bg-[#F8FAFC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* SECTION HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D63ED] text-[10px] font-bold uppercase tracking-wider mb-2.5">
              <span>KAMPANYE TERBARU</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1E45] tracking-tight font-sans">
              Temukan Kampanye yang Membutuhkan Bantuan
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setExpanded(!isExpanded)}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#1D63ED] hover:text-[#1752C9] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>{isExpanded ? 'Tampilkan Ringkasan Carousel' : 'Lihat Semua Kampanye'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* EXPANDED CATALOG SEARCH & FILTER BAR (Preserves full multi-filter exploration) */}
        {(isExpanded || hasActiveFilter) && (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 mb-8 shadow-xs space-y-4 animate-in fade-in duration-200">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search Input */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    onSearchQueryChange?.(e.target.value);
                    setCarouselIndex(0);
                  }}
                  placeholder="Cari judul kampanye, deskripsi, atau inisiator..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-[#0B1E45] placeholder-slate-400 focus:outline-none focus:border-[#1D63ED] focus:bg-white transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange?.('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* City Filter */}
              <div className="md:col-span-3 relative">
                <MapPin className="w-4 h-4 text-[#1D63ED] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedCity}
                  onChange={(e) => {
                    onSelectCity?.(e.target.value);
                    setCarouselIndex(0);
                  }}
                  aria-label="Filter Kota"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-[#0B1E45] font-medium focus:outline-none focus:border-[#1D63ED] focus:bg-white transition-colors cursor-pointer"
                >
                  {uniqueCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mode Filter */}
              <div className="md:col-span-4 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { value: 'all', label: 'Semua Mode' },
                  { value: 'dana', label: 'Butuh Dana' },
                  { value: 'relawan', label: 'Butuh Relawan' },
                  { value: 'keduanya', label: 'Dana & Relawan' },
                ].map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => {
                      onSelectMode?.(m.value);
                      setCarouselIndex(0);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      selectedMode === m.value
                        ? 'bg-[#0B1E45] text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter Pills + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 mr-1 shrink-0">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Kategori:</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCategoryClick('Semua Kategori')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    currentCategory === 'Semua Kategori' || !currentCategory
                      ? 'bg-[#1D63ED] text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  Semua
                </button>
                {categoryOptions.map((cat, idx) => {
                  const isActive = currentCategory === cat.category_name;
                  return (
                    <button
                      key={cat.category_name || idx}
                      type="button"
                      onClick={() => handleCategoryClick(cat.category_name)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-[#1D63ED] text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                    >
                      {cat.category_name}
                    </button>
                  );
                })}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>
        )}

        {/* CONTENT STATES */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs p-4 space-y-4">
                <div className="w-full h-48 bg-slate-200 rounded-xl" />
                <div className="space-y-2">
                  <div className="h-4 bg-slate-200 rounded-md w-3/4" />
                  <div className="h-3 bg-slate-200 rounded-md w-1/2" />
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full w-full" />
                <div className="flex justify-between items-center pt-2">
                  <div className="h-3 bg-slate-200 rounded-md w-1/3" />
                  <div className="h-8 bg-slate-200 rounded-full w-28" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 sm:p-10 text-center max-w-lg mx-auto shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <WifiOff className="w-7 h-7" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#0B1E45] mb-2">
              Gagal Memuat Kampanye
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              {error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D63ED] hover:bg-[#1752C9] text-white text-xs font-bold rounded-full transition-colors shadow-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Muat Ulang</span>
              </button>
            )}
          </div>
        ) : displayedCampaigns.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-8 sm:p-12 text-center max-w-lg mx-auto shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] text-[#1D63ED] flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#0B1E45] mb-2">
              Tidak Ada Kampanye yang Cocok
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              {hasActiveFilter
                ? 'Tidak ada kampanye aktif yang sesuai dengan kriteria filter saat ini.'
                : 'Belum ada kampanye aktif yang tersedia di database saat ini.'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0B1E45] hover:bg-[#1D63ED] text-white text-xs font-semibold rounded-full transition-colors shadow-xs cursor-pointer"
              >
                Reset Filter &amp; Tampilkan Semua
              </button>
            )}
          </div>
        ) : isExpanded || hasActiveFilter ? (
          /* FULL GRID VIEW WHEN EXPANDED OR FILTERED */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedCampaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                volunteerStatus={volunteerStatusMap?.[campaign.id]}
                volunteerRegistrations={volunteerRegistrations}
                onDonateClick={onDonateClick}
                onVolunteerClick={onVolunteerClick}
                onGoToVolunteerSchedule={onGoToVolunteerSchedule}
                onViewLpjClick={onViewLpjClick}
                onDetailClick={onDetailClick}
                onReportClick={onReportClick}
              />
            ))}
          </div>
        ) : (
          /* DEFAULT 3-CARD CAROUSEL WITH OUTER WHITE CIRCULAR ARROWS */
          <div className="relative">
            {displayedCampaigns.length > 3 && (
              <button
                type="button"
                onClick={handlePrev}
                disabled={safeCarouselIndex === 0}
                aria-label="Kampanye Sebelumnya"
                className={`hidden xl:flex items-center justify-center w-10 h-10 rounded-full bg-white border border-slate-200 shadow-md absolute -left-14 top-1/2 -translate-y-1/2 z-10 transition-all ${
                  safeCarouselIndex === 0
                    ? 'opacity-40 cursor-not-allowed text-slate-300'
                    : 'text-[#0B1E45] hover:border-[#1D63ED] hover:text-[#1D63ED] cursor-pointer hover:scale-105'
                }`}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleCarouselCampaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  volunteerStatus={volunteerStatusMap?.[campaign.id]}
                  volunteerRegistrations={volunteerRegistrations}
                  onDonateClick={onDonateClick}
                  onVolunteerClick={onVolunteerClick}
                  onGoToVolunteerSchedule={onGoToVolunteerSchedule}
                  onViewLpjClick={onViewLpjClick}
                  onDetailClick={onDetailClick}
                  onReportClick={onReportClick}
                />
              ))}
            </div>

            {displayedCampaigns.length > 3 && (
              <button
                type="button"
                onClick={handleNext}
                disabled={safeCarouselIndex >= maxCarouselStart}
                aria-label="Kampanye Berikutnya"
                className={`hidden xl:flex items-center justify-center w-10 h-10 rounded-full bg-white border border-slate-200 shadow-md absolute -right-14 top-1/2 -translate-y-1/2 z-10 transition-all ${
                  safeCarouselIndex >= maxCarouselStart
                    ? 'opacity-40 cursor-not-allowed text-slate-300'
                    : 'text-[#0B1E45] hover:border-[#1D63ED] hover:text-[#1D63ED] cursor-pointer hover:scale-105'
                }`}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            {/* Mobile / Tablet Carousel Controls */}
            {displayedCampaigns.length > 3 && (
              <div className="flex xl:hidden items-center justify-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={safeCarouselIndex === 0}
                  aria-label="Kampanye Sebelumnya"
                  className="w-9 h-9 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-[#0B1E45] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-slate-500">
                  {safeCarouselIndex + 1} - {Math.min(safeCarouselIndex + 3, displayedCampaigns.length)} dari {displayedCampaigns.length}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={safeCarouselIndex >= maxCarouselStart}
                  aria-label="Kampanye Berikutnya"
                  className="w-9 h-9 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-[#0B1E45] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
