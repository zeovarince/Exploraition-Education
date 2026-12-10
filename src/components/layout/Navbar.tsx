"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  LogOut,
  ChevronDown,
  PlusCircle,
  LayoutDashboard,
  User,
  Edit3,
  Check,
  Info,
  Compass,
} from "lucide-react";
import { useSession, signOut } from "next-auth/react";
import { supabase } from "@/lib/supabase/client";
import { ENABLE_LKPD } from "@/constants/features";
import {
  resolvePageInfoGuide,
  TOUR_EVENT_NAME,
} from "@/components/tour/tour-steps";

interface UserProfileState {
  name: string;
  email: string;
  image: string | null;
  role: string;
}

export default function Navbar() {
  const { data: session, status } = useSession();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // State untuk profile pengguna
  const [userProfile, setUserProfile] = useState<UserProfileState>({
    name: "Guru Pengajar",
    email: "",
    image: null,
    role: "Guru Pengajar",
  });

  // Modal edit profil
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editNameInput, setEditNameInput] = useState("");
  const [editRoleInput, setEditRoleInput] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Sinkronisasi data user dari NextAuth (Google), Supabase, dan localStorage
  const syncProfile = () => {
    if (typeof window === "undefined") return;

    const savedName = localStorage.getItem("modulin_user_name");
    const savedRole = localStorage.getItem("modulin_user_role");
    const savedEmail = localStorage.getItem("modulin_user_email");
    const loggedInFlag = localStorage.getItem("modulin_logged_in");

    // 1. Jika terautentikasi lewat Google (NextAuth)
    if (session?.user) {
      setIsLoggedIn(true);
      setUserProfile({
        name: savedName || session.user.name || "Guru Pengajar",
        email: session.user.email || "",
        image: session.user.image || null,
        role: savedRole || "Guru Pengajar",
      });
      return;
    }

    // 2. Jika bukan NextAuth, periksa Supabase Auth
    supabase.auth
      .getUser()
      .then(({ data }) => {
        const sbUser = data?.user;
        if (sbUser) {
          setIsLoggedIn(true);
          const isDemo = sbUser.email === "guru.demo@modulin.id";
          const metaName = sbUser.user_metadata?.full_name;
          setUserProfile({
            name:
              savedName ||
              metaName ||
              (isDemo ? "Guru Demo Modulin" : sbUser.email?.split("@")[0] || "Guru Pengajar"),
            email: sbUser.email || "",
            image: sbUser.user_metadata?.avatar_url || null,
            role: savedRole || (isDemo ? "Pendidik (Akun Demo)" : "Guru Pengajar"),
          });
        } else if (loggedInFlag === "true" && savedName) {
          setIsLoggedIn(true);
          setUserProfile({
            name: savedName,
            email: savedEmail || "",
            image: null,
            role: savedRole || "Guru Pengajar",
          });
        } else {
          setIsLoggedIn(false);
        }
      })
      .catch(() => {
        if (loggedInFlag === "true" && savedName) {
          setIsLoggedIn(true);
          setUserProfile({
            name: savedName,
            email: savedEmail || "",
            image: null,
            role: savedRole || "Guru Pengajar",
          });
        } else {
          setIsLoggedIn(false);
        }
      });
  };

  useEffect(() => {
    syncProfile();
    setImageError(false);
  }, [pathname, session, status]);

  // Listener untuk update custom event dari modal/halaman lain
  useEffect(() => {
    const handleCustomUpdate = () => {
      syncProfile();
    };
    window.addEventListener("modulin_user_updated", handleCustomUpdate);
    return () => window.removeEventListener("modulin_user_updated", handleCustomUpdate);
  }, []);

  // Handle click outside profile dropdown & info popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsProfileDropdownOpen(false);
      }
      if (
        infoRef.current &&
        !infoRef.current.contains(event.target as Node)
      ) {
        setIsInfoOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProfileDropdownOpen(false);
        setIsInfoOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("modulin_logged_in");
      localStorage.removeItem("modulin_user_name");
      localStorage.removeItem("modulin_user_role");
    }
    setIsLoggedIn(false);
    setIsProfileDropdownOpen(false);

    try {
      await supabase.auth.signOut();
    } catch {}

    if (session) {
      await signOut({ callbackUrl: "/" });
    } else {
      window.location.href = "/";
    }
  };

  const openEditModal = () => {
    setEditNameInput(userProfile.name);
    setEditRoleInput(userProfile.role);
    setIsEditModalOpen(true);
    setIsProfileDropdownOpen(false);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNameInput.trim()) return;

    localStorage.setItem("modulin_user_name", editNameInput.trim());
    if (editRoleInput.trim()) {
      localStorage.setItem("modulin_user_role", editRoleInput.trim());
    }

    setUserProfile((prev) => ({
      ...prev,
      name: editNameInput.trim(),
      role: editRoleInput.trim() || prev.role,
    }));

    setSaveSuccess(true);
    window.dispatchEvent(new Event("modulin_user_updated"));

    setTimeout(() => {
      setSaveSuccess(false);
      setIsEditModalOpen(false);
    }, 600);
  };

  const getInitials = (name: string) => {
    if (!name) return "G";
    const parts = name.trim().split(" ").filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  };

  const renderAvatar = (size: "sm" | "md" = "sm", lightChrome = false) => {
    const dimensions = size === "sm" ? "w-6 h-6 text-[10px]" : "w-9 h-9 text-[11px]";

    if (userProfile.image && !imageError) {
      return (
        <img
          src={userProfile.image}
          alt={userProfile.name}
          className={`${size === "sm" ? "w-6 h-6" : "w-9 h-9"} rounded-full object-cover border ${
            lightChrome ? "border-[#e2dbd0]" : "border-white/30"
          } shrink-0`}
          onError={() => setImageError(true)}
        />
      );
    }

    return (
      <div
        className={`${dimensions} rounded-full ${
          lightChrome
            ? "bg-[#e6f3f0] text-[#1f6358] border border-[#cde3dd]"
            : "bg-[#2a7d6e] text-white border border-white/25"
        } font-semibold flex items-center justify-center shrink-0`}
      >
        {getInitials(userProfile.name)}
      </div>
    );
  };

  const publicNavItems = [
    { label: "Beranda", href: "/" },
    { label: "Tentang", href: "/tentang" },
    { label: "Fitur", href: "/fitur" },
    { label: "Template", href: "/editor" },
  ];

  const loggedInNavItems = [
    { label: "Dashboard", href: "/dashboard", matchPrefix: "/dashboard" },
    { label: "Buat Modul", href: "/create", matchPrefix: "/create" },
    ...(ENABLE_LKPD ? [{ label: "LKPD", href: "/lkpd/create", matchPrefix: "/lkpd" }] : []),
    { label: "Asesmen", href: "/assesmen/sumber", matchPrefix: "/assesmen" },
    { label: "Riwayat", href: "/riwayat", matchPrefix: "/riwayat" },
  ];

  const currentNavItems = isLoggedIn ? loggedInNavItems : publicNavItems;

  const checkIsActive = (item: { href: string; matchPrefix?: string }) => {
    if (item.href === "/") {
      return pathname === "/";
    }
    if (item.matchPrefix) {
      return pathname?.startsWith(item.matchPrefix);
    }
    return pathname?.startsWith(item.href);
  };

  const isWorkspaceRoute = Boolean(
    isLoggedIn ||
      pathname?.startsWith("/dashboard") ||
      pathname?.startsWith("/create") ||
      pathname?.startsWith("/editor") ||
      pathname?.startsWith("/riwayat") ||
      pathname?.startsWith("/lkpd") ||
      pathname?.startsWith("/assesmen")
  );

  const isHeroPage =
    !isWorkspaceRoute &&
    (pathname === "/" || pathname === "/tentang" || pathname === "/fitur");
  const isSolid = !isHeroPage || isScrolled || isMobileMenuOpen;

  const pageGuide = resolvePageInfoGuide(pathname);

  const handleStartPageTour = () => {
    setIsInfoOpen(false);
    if (!pageGuide.tourPage) return;
    window.dispatchEvent(
      new CustomEvent(TOUR_EVENT_NAME, {
        detail: { page: pageGuide.tourPage },
      })
    );
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 w-full z-50 flex items-center print:hidden transition-colors duration-150 ${
          isWorkspaceRoute
            ? "h-[48px] bg-[#faf8f4] border-b border-[#e2dbd0]"
            : isSolid
              ? "h-[60px] bg-[#1a5c50] border-b border-white/10"
              : "h-[70px] bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto w-full px-4 md:px-6 h-full flex items-center justify-between gap-3">
          {/* Kiri: Logotype Modulin */}
          <Link
            href={isLoggedIn ? "/dashboard" : "/"}
            className="flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] rounded-sm"
          >
            <Image
              src="/modulin-icon-only.png"
              alt="Modulin"
              width={22}
              height={22}
              className="h-[22px] w-auto object-contain"
            />
            <span
              className={`font-display font-bold text-[17.5px] md:text-[18.5px] tracking-tight ${
                isWorkspaceRoute ? "text-[#1a1917]" : "text-white"
              }`}
            >
              Modulin
            </span>
          </Link>

          {/* Tengah: Menu Navigasi Desktop */}
          <nav
            aria-label="Navigasi utama"
            className={`hidden md:flex items-center ${
              isWorkspaceRoute ? "gap-0.5" : "gap-6"
            }`}
          >
            {currentNavItems.map((item) => {
              const active = checkIsActive(item);
              if (isWorkspaceRoute) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-2.5 py-1 rounded-sm text-[12px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] ${
                      active
                        ? "bg-[#ece7dc] text-[#1a1917] font-semibold"
                        : "text-[#5c5852] hover:text-[#1a1917] hover:bg-[#f2ede3] font-medium"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-[14.5px] transition-colors duration-150 ${
                    active
                      ? "text-white font-semibold"
                      : "text-white/80 hover:text-white font-medium"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Kanan: Ikon Info (i) + Profil/Dropdown jika Logged In, atau Tombol Masuk */}
          <div className="flex items-center gap-2">
            {isWorkspaceRoute && (
              <div className="relative" ref={infoRef}>
                <button
                  type="button"
                  data-tour="navbar-info-button"
                  onClick={() => {
                    setIsInfoOpen((prev) => !prev);
                    setIsProfileDropdownOpen(false);
                  }}
                  aria-expanded={isInfoOpen}
                  aria-haspopup="dialog"
                  aria-label="Informasi halaman dan panduan tur"
                  title="Informasi halaman & panduan"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-sm border transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] ${
                    isInfoOpen
                      ? "border-[#2a7d6e] bg-[#e6f3f0] text-[#1f6358]"
                      : "border-[#e2dbd0] bg-white text-[#5c5852] hover:bg-[#f2ede3] hover:text-[#1a1917]"
                  }`}
                >
                  <Info size={14} />
                </button>

                {isInfoOpen && (
                  <div
                    role="dialog"
                    aria-label={pageGuide.title}
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-24px)] rounded-md border border-[#e2dbd0] bg-white p-4 shadow-lg z-50 text-[#1a1917]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13.5px] font-semibold text-[#1a1917]">
                          {pageGuide.title}
                        </p>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-[#5c5852]">
                          {pageGuide.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsInfoOpen(false)}
                        aria-label="Tutup informasi"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-[#7c776e] hover:bg-[#f2ede3] hover:text-[#1a1917] cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <ul className="mt-3 space-y-1.5 border-t border-[#ebe5db] pt-3 text-[12px] leading-relaxed text-[#444340]">
                      {pageGuide.tips.map((tip, index) => (
                        <li key={index} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#2a7d6e]" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>

                    {pageGuide.tourPage && (
                      <div className="mt-3.5 border-t border-[#ebe5db] pt-3">
                        <button
                          type="button"
                          onClick={handleStartPageTour}
                          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-sm bg-[#2a7d6e] px-3 text-[12px] font-medium text-white hover:bg-[#1f6358] active:scale-[0.98] transition-colors duration-100 cursor-pointer"
                        >
                          <Compass size={14} />
                          <span>Mulai Tur Interaktif</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {isLoggedIn ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileDropdownOpen(!isProfileDropdownOpen);
                    setIsInfoOpen(false);
                  }}
                  aria-expanded={isProfileDropdownOpen}
                  aria-haspopup="menu"
                  className={`flex items-center gap-1.5 rounded-sm pl-1 pr-2 py-0.5 transition-colors duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] max-w-[200px] ${
                    isWorkspaceRoute
                      ? "bg-white hover:bg-[#f2ede3] border border-[#e2dbd0] text-[#1a1917]"
                      : "bg-white/10 hover:bg-white/20 border border-white/20 text-white"
                  }`}
                >
                  {renderAvatar("sm", isWorkspaceRoute)}
                  <div className="hidden sm:flex flex-col text-left leading-tight overflow-hidden">
                    <span
                      className={`text-[11.5px] font-semibold truncate max-w-[112px] ${
                        isWorkspaceRoute ? "text-[#1a1917]" : "text-white"
                      }`}
                    >
                      {userProfile.name}
                    </span>
                    <span
                      className={`text-[9.5px] truncate max-w-[112px] ${
                        isWorkspaceRoute ? "text-[#6b6862]" : "text-white/75"
                      }`}
                    >
                      {userProfile.role}
                    </span>
                  </div>
                  <ChevronDown
                    size={12}
                    className={`shrink-0 transition-transform duration-150 ${
                      isWorkspaceRoute ? "text-[#6b6862]" : "text-white/80"
                    } ${isProfileDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {/* Profile Dropdown Menu — datar, bersih, kontras terang */}
                {isProfileDropdownOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-72 bg-white border border-[#e2dbd0] rounded-md shadow-lg py-1.5 z-50 text-[#1a1917] divide-y divide-[#ebe5db]"
                  >
                    <div className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {renderAvatar("md", true)}
                        <div className="overflow-hidden flex-1">
                          <p className="text-[13px] font-semibold text-[#1a1917] truncate">
                            {userProfile.name}
                          </p>
                          {userProfile.email && (
                            <p className="text-[11.5px] text-[#6b6862] truncate">
                              {userProfile.email}
                            </p>
                          )}
                          <p className="text-[11px] text-[#2a7d6e] font-medium mt-0.5 truncate">
                            {userProfile.role}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={openEditModal}
                        className="mt-3 w-full flex items-center justify-center gap-1.5 text-[12px] font-medium py-1.5 px-3 bg-[#faf8f4] hover:bg-[#f2ede3] text-[#1a1917] rounded-sm border border-[#e2dbd0] transition-colors duration-100 cursor-pointer"
                      >
                        <Edit3 size={13} className="text-[#5c5852]" />
                        <span>Ubah Nama &amp; Gelar</span>
                      </button>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/dashboard"
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-[12.5px] font-medium text-[#2a2926] hover:bg-[#f5f0e6] transition-colors duration-100"
                      >
                        <LayoutDashboard size={14} className="text-[#6b6862]" />
                        <span>Dashboard</span>
                      </Link>
                      <Link
                        href="/create"
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-[12.5px] font-medium text-[#2a2926] hover:bg-[#f5f0e6] transition-colors duration-100"
                      >
                        <PlusCircle size={14} className="text-[#6b6862]" />
                        <span>Buat Modul Baru</span>
                      </Link>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-[12.5px] font-medium text-[#b44332] hover:bg-[#fff5f3] transition-colors duration-100 cursor-pointer text-left"
                      >
                        <LogOut size={14} />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className={`hidden md:inline-flex h-8 text-[13px] font-semibold rounded-sm px-3.5 transition-colors duration-150 items-center justify-center cursor-pointer ${
                  isWorkspaceRoute
                    ? "bg-[#2a7d6e] text-white hover:bg-[#1f6358]"
                    : "bg-[#ef4444] text-white hover:bg-[#dc2626]"
                }`}
              >
                Masuk
              </Link>
            )}

            {/* Hamburger Mobile */}
            <button
              type="button"
              className={`md:hidden p-1.5 rounded-sm cursor-pointer ${
                isWorkspaceRoute
                  ? "text-[#1a1917] hover:bg-[#ece7dc]"
                  : "text-white hover:bg-white/10"
              }`}
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Buka menu navigasi"
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Menu Navigasi Mobile Overlay */}
        {isMobileMenuOpen && (
          <div
            className={`absolute left-0 w-full md:hidden border-b flex flex-col py-3 px-4 gap-1 ${
              isWorkspaceRoute
                ? "top-[48px] bg-[#faf8f4] border-[#e2dbd0] shadow-md"
                : "top-[60px] bg-[#1a5c50] border-white/10 shadow-lg"
            }`}
          >
            {currentNavItems.map((item) => {
              const active = checkIsActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`py-2.5 px-3 rounded-md text-[14.5px] transition-colors ${
                    isWorkspaceRoute
                      ? active
                        ? "bg-[#ece7dc] text-[#1a1917] font-semibold"
                        : "text-[#444340] hover:bg-[#f2ede3] font-medium"
                      : active
                        ? "bg-white/15 text-white font-semibold"
                        : "text-white/90 hover:bg-white/10 font-medium"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {isLoggedIn ? (
              <div
                className={`mt-2 pt-3 border-t flex flex-col gap-2 ${
                  isWorkspaceRoute ? "border-[#e2dbd0]" : "border-white/15"
                }`}
              >
                <div
                  className={`flex items-center justify-between px-3 py-2 rounded-md ${
                    isWorkspaceRoute
                      ? "bg-white border border-[#e2dbd0]"
                      : "bg-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    {renderAvatar("sm", isWorkspaceRoute)}
                    <div
                      className={`text-xs overflow-hidden ${
                        isWorkspaceRoute ? "text-[#1a1917]" : "text-white"
                      }`}
                    >
                      <p className="font-semibold truncate">{userProfile.name}</p>
                      <p
                        className={`truncate ${
                          isWorkspaceRoute ? "text-[#6b6862]" : "text-white/75"
                        }`}
                      >
                        {userProfile.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      openEditModal();
                    }}
                    className={`p-1.5 rounded-md shrink-0 ml-2 cursor-pointer ${
                      isWorkspaceRoute
                        ? "text-[#5c5852] hover:bg-[#f2ede3]"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                    aria-label="Ubah nama profil"
                  >
                    <Edit3 size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className={`h-10 text-sm font-medium rounded-md flex items-center justify-center gap-2 cursor-pointer ${
                    isWorkspaceRoute
                      ? "border border-[#e6c4be] bg-[#fff5f3] text-[#b44332] hover:bg-[#fdebe8]"
                      : "bg-red-600/90 text-white"
                  }`}
                >
                  <LogOut size={15} />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className="h-10 bg-[#2a7d6e] text-white text-sm font-semibold rounded-md mt-2 flex items-center justify-center"
              >
                Masuk
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Modal Dialog Edit Nama & Gelar Pengajar */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1a1917]/40">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-heading"
            className="bg-white w-full max-w-md rounded-md shadow-lg border border-[#e2dbd0] overflow-hidden"
          >
            <div className="bg-[#faf8f4] border-b border-[#e2dbd0] px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <User size={16} className="text-[#2a7d6e]" />
                <div>
                  <h3
                    id="edit-profile-heading"
                    className="font-sans font-semibold text-[14px] text-[#1a1917]"
                  >
                    Profil Pengajar
                  </h3>
                  <p className="text-[11.5px] text-[#6b6862]">
                    Nama resmi dan gelar untuk dokumen perangkat ajar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                aria-label="Tutup dialog profil"
                className="text-[#6b6862] hover:text-[#1a1917] p-1 rounded-sm hover:bg-[#ece7dc] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="edit-profile-name"
                  className="block text-[12.5px] font-medium text-[#1a1917] mb-1.5"
                >
                  Nama lengkap dan gelar akademik
                </label>
                <input
                  id="edit-profile-name"
                  type="text"
                  required
                  value={editNameInput}
                  onChange={(e) => setEditNameInput(e.target.value)}
                  placeholder="Contoh: Muhammad Zakaria, S.Pd., M.Pd."
                  className="w-full h-9 px-3 bg-[#faf8f4] border border-[#d6cfc4] rounded-sm text-[13.5px] text-[#1a1917] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2a7d6e]/25 focus:border-[#2a7d6e]"
                />
                <p className="text-[11px] text-[#6b6862] mt-1">
                  Otomatis dipakai pada identitas modul ajar dan lembar pengesahan.
                </p>
              </div>

              <div>
                <label
                  htmlFor="edit-profile-role"
                  className="block text-[12.5px] font-medium text-[#1a1917] mb-1.5"
                >
                  Peran atau mata pelajaran
                </label>
                <input
                  id="edit-profile-role"
                  type="text"
                  value={editRoleInput}
                  onChange={(e) => setEditRoleInput(e.target.value)}
                  placeholder="Contoh: Guru Pengajar / Guru IPA SMP"
                  className="w-full h-9 px-3 bg-[#faf8f4] border border-[#d6cfc4] rounded-sm text-[13.5px] text-[#1a1917] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2a7d6e]/25 focus:border-[#2a7d6e]"
                />
              </div>

              <div className="pt-1.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3 h-8 text-[12.5px] font-medium text-[#5c5852] hover:text-[#1a1917] hover:bg-[#f2ede3] rounded-sm transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saveSuccess}
                  className="px-3.5 h-8 bg-[#2a7d6e] hover:bg-[#1f6358] active:scale-[0.98] text-white text-[12.5px] font-medium rounded-sm transition-all duration-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-80"
                >
                  {saveSuccess ? (
                    <>
                      <Check size={14} />
                      <span>Tersimpan</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
