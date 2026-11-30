import React, { useState, useRef, useEffect } from 'react';
import {
  Heart,
  User,
  Menu,
  X,
  ChevronDown,
  LogOut,
  ShieldCheck,
  Building2,
  Award,
  Compass,
  Camera,
  Activity,
  BookOpen,
} from 'lucide-react';
import { UserProfile, ActiveView, DEFAULT_GUEST_USER } from '../types';
import { useAuth } from '../context/AuthContext';
import { UserAvatar } from './UserAvatar';

interface HeaderProps {
  currentUser: UserProfile;
  activeView: ActiveView;
  onNavigateView: (view: ActiveView) => void;
  onOpenCreateCampaign: () => void;
  onOpenAuth: () => void;
  onOpenSourceModal?: () => void;
  onOpenWireframeModal?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenRelawanActivity?: () => void;
  onOpenInisiatorDashboard?: () => void;
  onReturnToWorkspace?: () => void;
  onExploreCatalog?: () => void;
  onOpenLiveTransparency?: () => void;
  onSelectUser: (user: UserProfile) => void;
  onOpenProfilePhotoModal?: () => void;
  onToggleMobileSidebar?: () => void;
  isCollapsedDesktop?: boolean;
  onToggleCollapseDesktop?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeView,
  onNavigateView,
  onOpenAuth,
  onReturnToWorkspace,
  onExploreCatalog,
  onOpenLiveTransparency,
  onSelectUser,
  onOpenProfilePhotoModal,
  onToggleMobileSidebar,
  onToggleCollapseDesktop,
}) => {
  const { user: authUser, isAuthenticated, logout } = useAuth();
  const effectiveUser = currentUser && currentUser.role !== 'guest' ? currentUser : authUser;

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setUserDropdownOpen(false);
    setIsMobileMenuOpen(false);
    try {
      await logout();
    } catch (err) {
      console.warn('Logout error:', err);
    }
    if (onSelectUser) {
      onSelectUser(DEFAULT_GUEST_USER);
    }
    onNavigateView('public');
  };

  const scrollToSection = (id: string) => {
    setIsMobileMenuOpen(false);
    if (activeView !== 'public') {
      onNavigateView('public');
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavCatalog = () => {
    setIsMobileMenuOpen(false);
    if (onExploreCatalog) {
      onExploreCatalog();
    } else {
      scrollToSection('katalog-aksi');
    }
  };

  const handleNavTransparency = () => {
    setIsMobileMenuOpen(false);
    scrollToSection('transparansi-terpadu');
    if (onOpenLiveTransparency) {
      // Tetap scroll halus ke Transparansi Terpadu di halaman utama
    }
  };

  const isPublicView = activeView === 'public';

  return (
    <header
      className={
        isPublicView
          ? 'sticky top-0 z-40 pt-3 sm:pt-4 pb-2 px-3 sm:px-6 lg:px-8 bg-gradient-to-b from-[#F8FAFC] via-[#F8FAFC]/85 to-transparent pointer-events-none'
          : 'sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs'
      }
    >
      <div
        className={
          isPublicView
            ? 'max-w-7xl mx-auto pointer-events-auto bg-[#071530]/95 backdrop-blur-md rounded-2xl lg:rounded-full border border-blue-900/60 shadow-lg shadow-slate-950/20 px-4 sm:px-6'
            : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        <div className={`flex items-center justify-between gap-3 ${isPublicView ? 'h-16 sm:h-[68px]' : 'h-20'}`}>
          {/* 1. LEFT: BRAND LOGO */}
          <div className="flex items-center gap-3 shrink-0">
            {!isPublicView && (
              <button
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    onToggleMobileSidebar?.();
                  } else {
                    onToggleCollapseDesktop?.();
                  }
                }}
                className="p-2 text-slate-700 hover:text-[#1D63ED] hover:bg-blue-50/70 rounded-xl border border-slate-200 transition-colors shrink-0 cursor-pointer"
                aria-label="Toggle Sidebar"
              >
                <Menu className="w-5 h-5 text-slate-700" />
              </button>
            )}

            <button
              onClick={() => {
                onNavigateView('public');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 group text-left cursor-pointer"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform shrink-0 ${
                  isPublicView ? 'bg-blue-600 shadow-blue-600/30' : 'bg-[#1D63ED] shadow-[#1D63ED]/25'
                }`}
              >
                <Heart className="w-4.5 h-4.5 fill-white" />
              </div>
              <span
                className={`text-lg sm:text-xl font-extrabold tracking-tight font-sans ${
                  isPublicView ? 'text-white' : 'text-[#0B1E45]'
                }`}
              >
                Act<span className={isPublicView ? 'text-blue-400' : 'text-[#1D63ED]'}>Giving</span>
              </span>
            </button>
          </div>

          {/* 2. CENTER: 4 NAVIGATION LINKS WITH SMALL ICONS */}
          <nav
            className={`hidden xl:flex items-center gap-6 2xl:gap-7 text-xs sm:text-[13px] font-semibold whitespace-nowrap ${
              isPublicView ? 'text-slate-200' : 'text-slate-600'
            }`}
          >
            {isPublicView ? (
              <>
                <button
                  onClick={handleNavCatalog}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-4 h-4 text-blue-400" />
                  <span>Eksplorasi Katalog</span>
                </button>
                <button
                  onClick={() => scrollToSection('galeri-kegiatan')}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-blue-400" />
                  <span>Foto Kegiatan &amp; LPJ</span>
                </button>
                <button
                  onClick={handleNavTransparency}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Activity className="w-4 h-4 text-blue-400" />
                  <span>Transparansi Live</span>
                </button>
                <button
                  onClick={() => scrollToSection('tutorial-interaktif')}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-blue-400" />
                  <span>Panduan Donatur</span>
                </button>
              </>
            ) : null}
          </nav>

          {/* 3. RIGHT: CTA & USER PROFILE */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {isPublicView && (
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="flex xl:hidden items-center justify-center p-2 rounded-xl border transition-colors cursor-pointer shrink-0 text-slate-200 hover:text-white hover:bg-white/10 border-white/15"
                aria-label="Toggle Menu"
                title="Menu Navigasi"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            <button
              onClick={() => scrollToSection('katalog-aksi')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-[13px] font-bold shadow-md shadow-blue-600/30 transition-all hover:scale-[1.02] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Heart className="w-3.5 h-3.5 fill-white" />
              <span>Donasi Sekarang</span>
            </button>

            {effectiveUser?.role === 'admin' && (
              <button
                onClick={() => onNavigateView(activeView === 'admin_dashboard' ? 'public' : 'admin_dashboard')}
                className={`hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isPublicView
                    ? 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
                    : activeView === 'admin_dashboard'
                      ? 'bg-slate-100 hover:bg-slate-200 text-[#0B1E45] border border-slate-200'
                      : 'bg-[#0B1E45] hover:bg-[#132C5C] text-white'
                }`}
                title={activeView === 'admin_dashboard' ? 'Lihat Beranda & Katalog Publik' : 'Buka Panel Dashboard Admin'}
              >
                {activeView === 'admin_dashboard' ? (
                  <>
                    <Compass className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>Katalog Publik</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                    <span>Panel Admin</span>
                  </>
                )}
              </button>
            )}

            {!isAuthenticated && (!effectiveUser || effectiveUser.role === 'guest') ? (
              <button
                onClick={onOpenAuth}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  isPublicView
                    ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
                    : 'border-slate-200 bg-white hover:bg-blue-50/70 hover:border-blue-300 text-slate-600 hover:text-[#1D63ED]'
                }`}
                title="Masuk / Daftar Akun"
                aria-label="Masuk atau Daftar Akun"
              >
                <User className="w-4 h-4" />
              </button>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                    isPublicView
                      ? 'border-white/15 bg-white/10 hover:bg-white/15'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                  }`}
                  aria-label="Menu Profil Pengguna"
                >
                  <UserAvatar
                    user={effectiveUser}
                    size="sm"
                    className="border border-blue-400"
                  />
                  <span
                    className={`hidden md:inline text-xs font-semibold max-w-[100px] truncate ${
                      isPublicView ? 'text-white' : 'text-[#0B1E45]'
                    }`}
                  >
                    {effectiveUser?.name?.split(' ')[0]}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 ${isPublicView ? 'text-slate-300' : 'text-slate-500'}`} />
                </button>

                {userDropdownOpen && effectiveUser && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95">
                    <div className="p-3 border-b border-slate-100 bg-slate-50 rounded-xl mb-1.5">
                      <p className="font-bold text-xs text-[#0B1E45] truncate">{effectiveUser.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{effectiveUser.email}</p>
                      <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-[#1D63ED]">
                        {effectiveUser.role}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs">
                      {effectiveUser.role !== 'admin' && effectiveUser.role !== 'guest' && (
                        <>
                          {isPublicView && onReturnToWorkspace && (
                            <button
                              onClick={() => {
                                setUserDropdownOpen(false);
                                onReturnToWorkspace();
                              }}
                              className="w-full text-left px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl flex items-center justify-between font-bold cursor-pointer mb-1"
                            >
                              <span className="flex items-center gap-2">
                                {effectiveUser.role === 'inisiator' ? (
                                  <Building2 className="w-4 h-4 text-white" />
                                ) : (
                                  <Award className="w-4 h-4 text-white" />
                                )}
                                <span>
                                  Kembali ke Workspace {effectiveUser.role === 'inisiator' ? 'Inisiator' : 'Relawan'}
                                </span>
                              </span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setUserDropdownOpen(false);
                              onSelectUser({ ...effectiveUser, role: 'inisiator' });
                              onNavigateView('inisiator_dashboard');
                            }}
                            className={`w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center justify-between font-semibold cursor-pointer ${
                              activeView === 'inisiator_dashboard' ? 'text-[#1D63ED] bg-blue-50/70 font-bold' : 'text-slate-700'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-[#1D63ED]" />
                              <span>Workspace Inisiator</span>
                            </span>
                            {effectiveUser.role === 'inisiator' && (
                              <span className="text-[9px] bg-blue-100 text-[#1D63ED] px-1.5 py-0.5 rounded-full font-bold">Aktif</span>
                            )}
                          </button>

                          <button
                            onClick={() => {
                              setUserDropdownOpen(false);
                              onSelectUser({ ...effectiveUser, role: 'relawan' });
                              onNavigateView('relawan_dashboard');
                            }}
                            className={`w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center justify-between font-semibold cursor-pointer ${
                              activeView === 'relawan_dashboard' ? 'text-[#1D63ED] bg-blue-50/70 font-bold' : 'text-slate-700'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Award className="w-4 h-4 text-[#1D63ED]" />
                              <span>Workspace Relawan</span>
                            </span>
                            {effectiveUser.role === 'relawan' && (
                              <span className="text-[9px] bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded-full font-bold">Aktif</span>
                            )}
                          </button>

                          {activeView !== 'public' && (
                            <button
                              onClick={() => {
                                setUserDropdownOpen(false);
                                onNavigateView('public');
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
                            >
                              <Compass className="w-4 h-4 text-slate-500" />
                              <span>Lihat Portal Publik</span>
                            </button>
                          )}
                        </>
                      )}

                      {effectiveUser.role === 'admin' && (
                        <>
                          <button
                            onClick={() => {
                              setUserDropdownOpen(false);
                              onNavigateView('admin_dashboard');
                            }}
                            className={`w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center gap-2 font-semibold cursor-pointer ${
                              activeView === 'admin_dashboard' ? 'text-[#1D63ED] bg-blue-50/70 font-bold' : 'text-slate-700'
                            }`}
                          >
                            <ShieldCheck className="w-4 h-4 text-[#1D63ED]" />
                            <span>Panel Admin</span>
                          </button>

                          {activeView !== 'public' && (
                            <button
                              onClick={() => {
                                setUserDropdownOpen(false);
                                onNavigateView('public');
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
                            >
                              <Compass className="w-4 h-4 text-slate-500" />
                              <span>Lihat Portal Publik</span>
                            </button>
                          )}
                        </>
                      )}

                      {onOpenProfilePhotoModal && (
                        <button
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onOpenProfilePhotoModal();
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-100 rounded-xl flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-blue-600" />
                          <span>Ubah Foto Profil</span>
                        </button>
                      )}

                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-3 py-2 hover:bg-rose-50 text-rose-600 rounded-xl flex items-center gap-2 font-semibold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Keluar Akun</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Dropdown Menu (Hanya untuk tampilan publik) */}
        {isPublicView && isMobileMenuOpen && (
          <div
            className={`xl:hidden py-4 border-t space-y-2 animate-in fade-in ${
              isPublicView ? 'border-blue-900/60' : 'border-slate-100'
            }`}
          >
            <button
              onClick={handleNavCatalog}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                isPublicView ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Compass className={`w-4 h-4 ${isPublicView ? 'text-blue-400' : 'text-[#1D63ED]'}`} />
              <span>Eksplorasi Katalog</span>
            </button>
            <button
              onClick={() => scrollToSection('galeri-kegiatan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                isPublicView ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Camera className={`w-4 h-4 ${isPublicView ? 'text-blue-400' : 'text-[#1D63ED]'}`} />
              <span>Foto Kegiatan &amp; LPJ</span>
            </button>
            <button
              onClick={handleNavTransparency}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                isPublicView ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Activity className={`w-4 h-4 ${isPublicView ? 'text-blue-400' : 'text-[#1D63ED]'}`} />
              <span>Transparansi Live</span>
            </button>
            <button
              onClick={() => scrollToSection('tutorial-interaktif')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                isPublicView ? 'text-slate-200 hover:text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookOpen className={`w-4 h-4 ${isPublicView ? 'text-blue-400' : 'text-[#1D63ED]'}`} />
              <span>Panduan Donatur</span>
            </button>
            <div className="pt-2">
              <button
                onClick={() => scrollToSection('katalog-aksi')}
                className="w-full py-3 px-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-md shadow-blue-600/30 text-center cursor-pointer flex items-center justify-center gap-2 transition-all"
              >
                <Heart className="w-4 h-4 fill-white" />
                <span>Donasi Sekarang</span>
              </button>
            </div>

            {effectiveUser?.role === 'admin' && (
              <div className="pt-1">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onNavigateView('admin_dashboard');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-center cursor-pointer flex items-center justify-center gap-2 transition-colors bg-white/10 hover:bg-white/15 border border-white/15 text-white"
                >
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  <span>Buka Panel Admin</span>
                </button>
              </div>
            )}

            {!isAuthenticated && (!effectiveUser || effectiveUser.role === 'guest') && (
              <div className="pt-1">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl border text-xs font-bold text-center cursor-pointer transition-colors ${
                    isPublicView
                      ? 'border-white/15 bg-white/10 hover:bg-white/15 text-white'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  Masuk / Daftar Akun
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
