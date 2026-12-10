"use client";

import { useState, useEffect, useRef, useCallback, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import OfficialTablePreview, {
  DOCUMENT_OUTLINE_SECTIONS,
} from "@/components/modul/OfficialTablePreview";
import WorkspaceTour from "@/components/tour/WorkspaceTour";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  Printer,
  Save,
  Trash2,
} from "lucide-react";
import type { StructuredModulAjarData } from "@/types/modul";
import { normalizeModulAjarData } from "@/lib/ai/modul-normalize";
import { structuredModulToHtml } from "@/lib/modul/to-html";
import {
  isDemoAccountIdentity,
  resolveCloudSaveErrorMessage,
} from "@/lib/modul/cloud-save-message";
import type { ModuleRecord } from "@/types/lkpd";
import {
  loadModuleRecords,
  migrateHistoryV2,
  moduleRecordFromCloud,
  rebindModuleRecordId,
  saveModuleRecord,
} from "@/lib/storage/history";

const DEFAULT_FALLBACK_DATA: StructuredModulAjarData = {
  informasiUmum: {
    namaPenyusun: "Guru Pengajar, S.Pd",
    namaInstitusi: "SMA / SMK Negeri",
    mataPelajaran: "Bahasa Inggris",
    tahunPenyusunan: "2026",
    jenjangSekolah: "SMK",
    fase: "E",
    kelas: "10",
    alokasiWaktu: "2 x 45 menit (1 Pertemuan)",
  },
  tujuanPembelajaran: {
    faseCP:
      "Pada akhir Fase E, peserta didik menggunakan teks lisan, tulisan, dan visual dalam bahasa Inggris untuk berkomunikasi sesuai dengan situasi, tujuan, dan pemirsa/pembacanya.",
    elemenCP: [
      "Menyimak - Berbicara",
      "Membaca - Memirsa",
      "Menulis - Mempresentasikan",
    ],
    tujuan: [
      "Mengidentifikasi konteks, ide pokok, dan detail spesifik dari teks deskriptif lisan dan tulis tentang atlet berprestasi.",
      "Memproduksi teks deskriptif tulis sederhana mengenai great athletes dengan struktur dan tata bahasa yang tepat.",
    ],
    pertanyaanPemantik: [
      "Do you like sports? Who is your favorite athlete?",
      "What qualities make someone a great world champion?",
    ],
    lingkunganBelajar: "Ruang kelas dan laboratorium multimedia",
  },
  profilPelajarPancasila: ["Bernalar Kritis", "Gotong Royong", "Mandiri"],
  materiAlatBahan: {
    materiUtama: "Descriptive Text: Great Athletes & Sportsmanship",
    sumberBelajar: [
      "Buku Bahasa Inggris Kelas X Kurikulum Merdeka Kemendikbudristek",
      "Video dokumenter atlet inspiratif",
    ],
    fasilitas: [
      "Laptop",
      "LCD Proyektor",
      "Lembar Kerja Peserta Didik (LKPD)",
      "Akses Internet",
    ],
  },
  modelPembelajaran: {
    namaModel: "Project-Based Learning (PjBL)",
    kodeModel: "pjbl",
    fokus: "Menghasilkan produk nyata (infografis biografi atlet)",
    metode: [
      "Diskusi Kelompok",
      "Riset Terbimbing",
      "Pembuatan Karya",
      "Presentasi Galeri",
    ],
  },
  kegiatanPembelajaran: {
    pendahuluan: [
      "Guru menyapa peserta didik dengan salam dan doa pembuka.",
      "Guru memeriksa kehadiran dan kesiapan belajar peserta didik.",
      "Apersepsi: Guru menampilkan klip video atlet berprestasi dan memantik diskusi singkat.",
      "Guru menyampaikan tujuan pembelajaran, cakupan materi, dan rencana proyek profil atlet.",
    ],
    inti: [
      {
        tahapSintaks: "Fase 1: Penentuan Pertanyaan Mendasar",
        aktivitasGuru:
          "Guru memfasilitasi eksplorasi teks deskriptif dan menantang peserta didik membuat profil inspiratif atlet dunia.",
        aktivitasSiswa:
          "Peserta didik menyimak contoh profil dan menentukan atlet pilihan kelompok.",
      },
      {
        tahapSintaks: "Fase 2: Perancangan Desain Proyek",
        aktivitasGuru:
          "Guru membimbing pembagian peran dalam kelompok dan struktur draf biografi (identifikasi, deskripsi kepribadian, prestasi).",
        aktivitasSiswa:
          "Peserta didik membagi tugas riset kosakata dan rancangan poster biografi.",
      },
    ],
    penutup: [
      "Guru dan peserta didik menyimpulkan esensi pembelajaran dan kaidah teks deskripsi.",
      "Pembelajaran ditutup dengan refleksi singkat dan doa bersama.",
    ],
  },
  asesmen: {
    targetPenilaian: "Peserta didik reguler / tipikal (Individu dan Kelompok)",
    jenisAsesmen: [
      "Asesmen Formatif: Observasi keaktifan diskusi dan rubrik draf teks",
      "Asesmen Sumatif: Penilaian unjuk kerja poster biografi atlet",
    ],
    kriteriaKetercapaian:
      "Peserta didik mencapai minimal 75% kriteria rubrik penulisan teks deskripsi.",
    caraPenilaian:
      "Rubrik holistik unjuk kerja menulis dan observasi sikap profil Pancasila.",
    rubrik: [
      {
        aspek: "Struktur Teks (Identification & Description)",
        skorMaks: 30,
        kriteria:
          "Menyajikan struktur teks deskriptif yang runut dan lengkap sesuai kaidah genre.",
      },
      {
        aspek: "Kaidah Kebahasaan (Language Features)",
        skorMaks: 35,
        kriteria:
          "Penggunaan simple present tense, kata sifat, dan ejaan yang tepat serta minim kesalahan.",
      },
      {
        aspek: "Kreativitas & Orisinalitas Konten",
        skorMaks: 20,
        kriteria:
          "Penyajian informasi menarik, inspiratif, dan dilengkapi rujukan fakta yang akurat.",
      },
      {
        aspek: "Kerja Sama Tim & Presentasi",
        skorMaks: 15,
        kriteria:
          "Partisipasi aktif seluruh anggota kelompok saat penyusunan dan penyampaian hasil.",
      },
    ],
  },
  refleksi: {
    refleksiGuru: [
      "Apakah seluruh kelompok dapat menyelesaikan proyek tepat waktu sesuai alokasi jadwal?",
      "Bagian sintaks mana yang membutuhkan pendampingan guru paling intensif?",
    ],
    refleksiSiswa: [
      "Kosakata baru apa saja yang kamu kuasai hari ini?",
      "Tantangan apa yang paling seru saat berkolaborasi dalam kelompok?",
    ],
  },
  daftarPustaka: [
    "Kementerian Pendidikan, Kebudayaan, Riset, dan Teknologi. (2024). Panduan Pembelajaran dan Asesmen Kurikulum Merdeka.",
  ],
  pengayaanRemedial: {
    pengayaan:
      "Peserta didik yang telah melampaui kriteria ketuntasan diarahkan menyusun teks komparasi antara dua atlet dunia.",
    remedial:
      "Bimbingan perorangan terfokus pada penyusunan kalimat sederhana dengan bantuan kosakata panduan.",
  },
  lembarPengesahan: {
    kotaTanggal: "Jepara, 15 Juli 2026",
    kepalaSekolah: {
      nama: "Kepala Sekolah, M.Pd",
      nip: "-",
      jabatan: "Kepala Sekolah",
    },
    guruPengajar: {
      nama: "Guru Pengajar, S.Pd",
      nip: "-",
      jabatan: "Guru Mata Pelajaran",
    },
  },
};

function formatClock(date: Date): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function EditorPage() {
  const router = useRouter();
  const [selectedFromHistory, setSelectedFromHistory] = useState<boolean>(false);
  const [structuredData, setStructuredData] =
    useState<StructuredModulAjarData | null>(null);
  const [moduleTitle, setModuleTitle] = useState<string>("Modul Ajar");
  const [status, setStatus] = useState<"draft" | "final">("draft");
  const [schoolLogo, setSchoolLogo] = useState<string>("");
  const [activeSectionId, setActiveSectionId] = useState<string>("bagian-1");
  const [localSavedAt, setLocalSavedAt] = useState<Date | null>(null);
  const [isExportingWord, setIsExportingWord] = useState<boolean>(false);
  const [isSavingCloud, setIsSavingCloud] = useState<boolean>(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: "ok" | "error";
  } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // /editor hanya membuka record yang diminta; tanpa parameter, arahkan ke /riwayat.
  useEffect(() => {
    try {
      migrateHistoryV2();
      const params = new URLSearchParams(window.location.search);
      const requestedId = params.get("moduleId");
      const openActiveModule = params.get("active") === "1";

      const openRecord = (
        rawData: StructuredModulAjarData,
        title: string,
        id?: string
      ) => {
        const data = normalizeModulAjarData(rawData);
        const sessionLogo =
          data.schoolLogo || sessionStorage.getItem("modulin_school_logo") || "";
        const withLogo: StructuredModulAjarData = sessionLogo
          ? { ...data, schoolLogo: sessionLogo }
          : data;

        setStructuredData(withLogo);
        setSchoolLogo(sessionLogo);
        setModuleTitle(title);
        setSelectedFromHistory(true);

        if (id) localStorage.setItem("modulin_active_id", id);
        localStorage.setItem("modulin_active_structured", JSON.stringify(withLogo));
        localStorage.setItem("modulin_active_title", title);
        localStorage.setItem("modulin_active_html", structuredModulToHtml(withLogo));
      };

      if (requestedId) {
        const record = loadModuleRecords().find(
          (item) => item.id === requestedId
        );
        if (record) {
          openRecord(record.data, record.title, record.id);
          return;
        }
        fetch("/api/modules", { cache: "no-store" })
          .then((response) => response.json())
          .then((result) => {
            const remoteRecords = Array.isArray(result?.data)
              ? result.data
                  .map(moduleRecordFromCloud)
                  .filter(
                    (
                      item: ModuleRecord<StructuredModulAjarData> | null
                    ): item is ModuleRecord<StructuredModulAjarData> =>
                      item !== null
                  )
              : [];
            const remoteRecord = remoteRecords.find(
              (item: ModuleRecord<StructuredModulAjarData>) =>
                item.id === requestedId
            );
            if (remoteRecord) {
              openRecord(remoteRecord.data, remoteRecord.title, remoteRecord.id);
            } else {
              router.replace("/riwayat");
            }
          })
          .catch(() => router.replace("/riwayat"));
        return;
      }

      if (openActiveModule) {
        const savedStructured = localStorage.getItem("modulin_active_structured");
        if (savedStructured) {
          const parsed = JSON.parse(savedStructured) as StructuredModulAjarData;
          const savedTitle =
            localStorage.getItem("modulin_active_title") ||
            `Modul Ajar ${parsed.informasiUmum?.mataPelajaran || ""} Kelas ${parsed.informasiUmum?.kelas || ""}`.trim();
          openRecord(
            parsed,
            savedTitle,
            localStorage.getItem("modulin_active_id") || undefined
          );
          return;
        }
      }

      router.replace("/riwayat");
    } catch (err) {
      console.error("Gagal membuka Modul dari riwayat:", err);
      router.replace("/riwayat");
    }
  }, [router]);

  // Highlight bagian aktif pada daftar isi kiri saat dokumen digulir
  useEffect(() => {
    if (!selectedFromHistory) return;
    const elements = DOCUMENT_OUTLINE_SECTIONS.map((sec) =>
      document.getElementById(sec.id)
    ).filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top
          );
        if (visible[0]?.target.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: "-120px 0px -60% 0px", threshold: 0 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [selectedFromHistory]);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const persistLocalChanges = useCallback((updated: StructuredModulAjarData) => {
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      try {
        const activeId = localStorage.getItem("modulin_active_id") || updated.id;
        const withId: StructuredModulAjarData = activeId
          ? { ...updated, id: activeId }
          : updated;
        const computedTitle = withId.informasiUmum.mataPelajaran
          ? `Modul Ajar ${withId.informasiUmum.mataPelajaran} Kelas ${withId.informasiUmum.kelas || ""}`.trim()
          : moduleTitle;

        localStorage.setItem("modulin_active_structured", JSON.stringify(withId));
        localStorage.setItem("modulin_active_html", structuredModulToHtml(withId));
        localStorage.setItem("modulin_active_title", computedTitle);
        localStorage.setItem("modulin_edited", "true");
        saveModuleRecord(withId);
        setModuleTitle(computedTitle);
        setLocalSavedAt(new Date());
      } catch (err) {
        console.error("Gagal menyimpan perubahan lokal:", err);
      }
    }, 240);
  }, [moduleTitle]);

  const handleChangeData = useCallback(
    (updated: StructuredModulAjarData) => {
      setStructuredData(updated);
      persistLocalChanges(updated);
    },
    [persistLocalChanges]
  );

  const handleUploadLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast("Ukuran logo maksimal 5 MB.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (!base64) return;
      setSchoolLogo(base64);
      try {
        sessionStorage.setItem("modulin_school_logo", base64);
      } catch {
        // Abaikan bila kuota sessionStorage penuh
      }
      const base = structuredData || DEFAULT_FALLBACK_DATA;
      handleChangeData({ ...base, schoolLogo: base64 });
      showToast("Logo instansi terpasang pada kop dokumen.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleRemoveLogo = () => {
    setSchoolLogo("");
    try {
      sessionStorage.removeItem("modulin_school_logo");
    } catch {
      // Abaikan
    }
    const base = structuredData || DEFAULT_FALLBACK_DATA;
    handleChangeData({ ...base, schoolLogo: "" });
    showToast("Logo instansi dihapus.");
  };

  const handleSaveToCloud = async () => {
    setIsSavingCloud(true);
    try {
      const activeId = localStorage.getItem("modulin_active_id");
      const currentStructured = structuredData || DEFAULT_FALLBACK_DATA;
      const previousId = activeId || currentStructured.id || undefined;
      const syncedHtml = structuredModulToHtml(currentStructured);
      const displayTitle = currentStructured.informasiUmum.mataPelajaran
        ? `Modul Ajar ${currentStructured.informasiUmum.mataPelajaran} Kelas ${currentStructured.informasiUmum.kelas || ""}`.trim()
        : moduleTitle;

      const payload = JSON.stringify({
        id: previousId,
        structuredData: currentStructured,
        htmlContent: syncedHtml,
        status,
        title: displayTitle,
      });
      const send = (endpoint: string, method: "PUT" | "POST") =>
        fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: payload,
        });

      let res = await send(
        activeId ? `/api/modules/${activeId}` : "/api/modules",
        activeId ? "PUT" : "POST"
      );
      if (activeId && res.status === 404) {
        res = await send("/api/modules", "POST");
      }

      const resData = await res
        .json()
        .catch(
          () => ({} as { success?: boolean; error?: string; module?: { id?: string } })
        );
      if (!res.ok || !resData.success) {
        const isDemoAccount = isDemoAccountIdentity({
          role: localStorage.getItem("modulin_user_role"),
          email: localStorage.getItem("modulin_user_email"),
          name: localStorage.getItem("modulin_user_name"),
        });
        throw new Error(
          resolveCloudSaveErrorMessage({
            status: res.status,
            serverError: resData.error,
            isDemoAccount,
          })
        );
      }

      if (resData.module?.id) {
        const cloudId = resData.module.id;
        const syncedStructured: StructuredModulAjarData = {
          ...currentStructured,
          id: cloudId,
        };
        setStructuredData(syncedStructured);
        localStorage.setItem("modulin_active_id", cloudId);
        localStorage.setItem(
          "modulin_active_structured",
          JSON.stringify(syncedStructured)
        );
        localStorage.setItem("modulin_active_html", syncedHtml);
        rebindModuleRecordId(previousId || cloudId, cloudId, syncedStructured);
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams(window.location.search);
          if (urlParams.get("moduleId") && urlParams.get("moduleId") !== cloudId) {
            window.history.replaceState(
              null,
              "",
              `/editor?moduleId=${encodeURIComponent(cloudId)}`
            );
          }
        }
      }
      setLocalSavedAt(new Date());
      showToast("Modul berhasil disimpan ke cloud.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menyimpan ke cloud. Pastikan sudah masuk.";
      showToast(msg, "error");
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleDownloadDocx = async () => {
    setIsExportingWord(true);
    try {
      const basePayload: StructuredModulAjarData =
        structuredData || DEFAULT_FALLBACK_DATA;
      const activeLogo =
        schoolLogo ||
        basePayload.schoolLogo ||
        (typeof window !== "undefined"
          ? sessionStorage.getItem("modulin_school_logo")
          : null);
      const payload: StructuredModulAjarData = {
        ...basePayload,
        schoolLogo: activeLogo || undefined,
      };

      const res = await fetch("/api/modules/export/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(
          "Gagal menyiapkan dokumen Word (.docx). Silakan coba lagi."
        );
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeMapel = (payload.informasiUmum.mataPelajaran || "Modul").replace(
        /[^a-zA-Z0-9-_]/g,
        "_"
      );
      a.download = `Modul_Ajar_${safeMapel}_Kelas_${payload.informasiUmum.kelas || "Umum"}.docx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      localStorage.setItem("modulin_exported", "true");
      showToast("Berkas Word (.docx) berhasil diunduh.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengunduh berkas Word.";
      showToast(msg, "error");
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleJumpSection = (sectionId: string) => {
    setActiveSectionId(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "auto", block: "start" });
    }
  };

  const currentData = structuredData || DEFAULT_FALLBACK_DATA;
  const displayHeading = currentData.informasiUmum.mataPelajaran
    ? `Modul Ajar ${currentData.informasiUmum.mataPelajaran} · Kelas ${currentData.informasiUmum.kelas || "-"}`
    : moduleTitle;

  return (
    <div className="flex-1 bg-[#f4f1ea] text-[#1a1917] min-h-[calc(100vh-60px)] pb-16 print:bg-white print:text-black print:pb-0">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        onChange={handleUploadLogo}
        className="hidden"
        aria-label="Pilih berkas logo instansi"
      />

      {!selectedFromHistory ? (
        <div className="mx-auto max-w-5xl px-4 py-20 text-center text-sm text-[#6b6862]">
          Membuka dokumen...
        </div>
      ) : (
        <>
          <WorkspaceTour page="editor" />

          {/* Notifikasi ringkas */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-md border px-4 py-2.5 text-[13px] font-medium shadow-md print:hidden ${
                toast.tone === "error"
                  ? "border-[#e6c4be] bg-[#fff5f3] text-[#9e3626]"
                  : "border-[#c4ded8] bg-[#ffffff] text-[#1a1917]"
              }`}
            >
              <CheckCircle2
                size={15}
                className={
                  toast.tone === "error" ? "text-[#c4503d]" : "text-[#2a7d6e]"
                }
              />
              <span>{toast.message}</span>
            </div>
          )}

          {/* Bilah Kontrol Tunggal (tanpa duplikasi aksi) */}
          <div className="sticky top-[48px] z-40 h-[44px] bg-[#faf8f4] border-b border-[#e2dbd0] px-4 sm:px-6 flex items-center print:hidden">
            <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-2.5">
              {/* Kiri: Kembali, judul ringkas, status draf/final */}
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => router.push("/riwayat")}
                  aria-label="Kembali ke riwayat"
                  className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-[12px] font-medium text-[#5c5852] hover:bg-[#eee9de] hover:text-[#1a1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 cursor-pointer shrink-0"
                >
                  <ArrowLeft size={13} />
                  <span className="hidden sm:inline">Riwayat</span>
                </button>

                <span className="h-3.5 w-px bg-[#dfd8cc] shrink-0" aria-hidden="true" />

                <h1 className="truncate font-sans text-[12.5px] font-semibold tracking-normal text-[#1a1917]">
                  {displayHeading}
                </h1>

                <button
                  type="button"
                  onClick={() => {
                    const nextStatus = status === "draft" ? "final" : "draft";
                    setStatus(nextStatus);
                    showToast(
                      nextStatus === "final"
                        ? "Status dokumen ditandai final."
                        : "Status dokumen kembali ke draf."
                    );
                  }}
                  title="Klik untuk ubah status Draf / Final"
                  className="hidden md:inline-flex h-7 items-center gap-1.5 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#444340] hover:border-[#cbc3b4] hover:text-[#1a1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 cursor-pointer shrink-0"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      status === "final" ? "bg-[#2a7d6e]" : "bg-[#d4940a]"
                    }`}
                  />
                  <span>{status === "final" ? "Final" : "Draf"}</span>
                </button>

                {localSavedAt && (
                  <span
                    className="hidden xl:inline-flex items-center gap-1 text-[11.5px] text-[#7c776e] tabular-nums shrink-0"
                    aria-live="polite"
                  >
                    <Check size={12} className="text-[#2a7d6e]" />
                    <span>{formatClock(localSavedAt)}</span>
                  </span>
                )}
              </div>

              {/* Kanan: 3 aksi sekunder + 1 aksi utama */}
              <div
                data-tour="editor-actions"
                className="flex items-center gap-1.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  title={schoolLogo ? "Ganti logo instansi" : "Pasang logo instansi"}
                  className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#2a2926] hover:bg-[#f2ede3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 cursor-pointer"
                >
                  <ImagePlus size={13} className="text-[#5c5852]" />
                  <span className="hidden md:inline">
                    {schoolLogo ? "Ganti Logo" : "Logo"}
                  </span>
                </button>

                {schoolLogo && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    aria-label="Hapus logo instansi"
                    title="Hapus logo instansi"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-[#e2dbd0] bg-white text-[#7c776e] hover:border-[#e6c4be] hover:bg-[#fff5f3] hover:text-[#b44332] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveToCloud}
                  disabled={isSavingCloud}
                  title="Simpan perubahan ke akun"
                  className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#2a2926] hover:bg-[#f2ede3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] disabled:opacity-50 transition-colors duration-100 cursor-pointer"
                >
                  {isSavingCloud ? (
                    <Loader2 size={13} className="animate-spin text-[#2a7d6e]" />
                  ) : (
                    <Save size={13} className="text-[#5c5852]" />
                  )}
                  <span className="hidden sm:inline">
                    {isSavingCloud ? "Menyimpan..." : "Simpan"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Cetak atau simpan sebagai PDF"
                  className="inline-flex h-7 items-center gap-1 rounded-sm border border-[#e2dbd0] bg-white px-2 text-[11.5px] font-medium text-[#2a2926] hover:bg-[#f2ede3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 cursor-pointer"
                >
                  <Printer size={13} className="text-[#5c5852]" />
                  <span className="hidden sm:inline">Cetak / PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadDocx}
                  disabled={isExportingWord}
                  title="Unduh berkas Word (.docx)"
                  className="inline-flex h-7 items-center gap-1 rounded-sm bg-[#2a7d6e] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#1f6358] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] focus-visible:ring-offset-1 active:scale-[0.98] disabled:opacity-50 transition-colors duration-100 cursor-pointer"
                >
                  {isExportingWord ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Download size={13} />
                  )}
                  <span>{isExportingWord ? "Menyiapkan..." : "Unduh Word"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Ruang Kerja Utama: Outline Kiri Ramping + Lembar Kertas A4 Editable */}
          <div className="mx-auto flex w-full max-w-[1120px] items-start gap-6 px-4 sm:px-6 pt-4 print:block print:p-0 print:m-0 print:max-w-full">
            {/* Outline 10 Komponen (Desktop) */}
            <aside
              data-tour="editor-outline"
              aria-label="Daftar bagian modul ajar"
              className="hidden lg:block w-[196px] shrink-0 sticky top-[104px] print:hidden"
            >
              <p className="px-2.5 pb-1.5 text-[11.5px] font-medium text-[#6b6862]">
                Susunan Dokumen
              </p>
              <nav className="space-y-0.5">
                {DOCUMENT_OUTLINE_SECTIONS.map((sec) => {
                  const isActive = activeSectionId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleJumpSection(sec.id)}
                      className={`flex w-full items-baseline gap-2 rounded-sm px-2.5 py-1.5 text-left text-[12.5px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] cursor-pointer ${
                        isActive
                          ? "bg-[#e9e3d7] text-[#1a1917] font-medium"
                          : "text-[#5c5852] hover:bg-[#ece7dc] hover:text-[#1a1917]"
                      }`}
                    >
                      {sec.number ? (
                        <span className="w-4 shrink-0 text-[11.5px] tabular-nums text-[#8a847a]">
                          {sec.number}.
                        </span>
                      ) : (
                        <span className="w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{sec.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="mt-4 border-t border-[#e2dbd0] pt-3 px-2.5 space-y-1.5 text-[11.5px] leading-relaxed text-[#6b6862]">
                <p>
                  Klik teks mana saja pada lembar A4 untuk langsung menyunting.
                </p>
                <p>
                  Model:{" "}
                  <span className="text-[#2a2926] font-medium">
                    {currentData.modelPembelajaran?.namaModel ||
                      "Kurikulum Merdeka"}
                  </span>
                </p>
              </div>
            </aside>

            {/* Lembar Kertas A4 Editable */}
            <div
              data-tour="editor-paper"
              className="flex-1 min-w-0 flex flex-col items-center print:block"
            >
              <OfficialTablePreview
                data={currentData}
                schoolLogo={schoolLogo}
                logoInputRef={logoInputRef}
                onUploadLogo={handleUploadLogo}
                onRemoveLogo={handleRemoveLogo}
                onChangeData={handleChangeData}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
