"use client";

import type { ChangeEvent, RefObject } from "react";
import type {
  KegiatanIntiTahap,
  RubrikPenilaian,
  StructuredModulAjarData,
} from "@/types/modul";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import {
  InlineAutoText,
  InlineBulletList,
  InlineFieldRow,
} from "@/components/modul/InlineDocumentFields";

export const DOCUMENT_OUTLINE_SECTIONS = [
  { id: "bagian-1", number: "1", label: "Informasi Umum" },
  { id: "bagian-2", number: "2", label: "Tujuan Pembelajaran" },
  { id: "bagian-3", number: "3", label: "Profil Pelajar Pancasila" },
  { id: "bagian-4", number: "4", label: "Materi, Alat & Bahan" },
  { id: "bagian-5", number: "5", label: "Model Pembelajaran" },
  { id: "bagian-6", number: "6", label: "Kegiatan Pembelajaran" },
  { id: "bagian-7", number: "7", label: "Asesmen & Rubrik" },
  { id: "bagian-8", number: "8", label: "Refleksi Guru & Siswa" },
  { id: "bagian-9", number: "9", label: "Daftar Pustaka" },
  { id: "bagian-10", number: "10", label: "Pengayaan & Remedial" },
  { id: "bagian-pengesahan", number: "", label: "Lembar Pengesahan" },
] as const;

interface OfficialTablePreviewProps {
  data: StructuredModulAjarData;
  schoolLogo?: string;
  logoInputRef?: RefObject<HTMLInputElement | null>;
  onUploadLogo?: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveLogo?: () => void;
  onChangeData: (updated: StructuredModulAjarData) => void;
}

export default function OfficialTablePreview({
  data,
  schoolLogo = "",
  logoInputRef,
  onUploadLogo,
  onRemoveLogo,
  onChangeData,
}: OfficialTablePreviewProps) {
  const {
    informasiUmum,
    tujuanPembelajaran,
    profilPelajarPancasila,
    materiAlatBahan,
    modelPembelajaran,
    kegiatanPembelajaran,
    asesmen,
    refleksi,
    daftarPustaka,
    pengayaanRemedial,
    lembarPengesahan,
  } = data;

  const updateInfo = (
    field: keyof StructuredModulAjarData["informasiUmum"],
    value: string
  ) => {
    onChangeData({
      ...data,
      informasiUmum: {
        ...informasiUmum,
        [field]: value,
      },
    });
  };

  const updateTujuan = <
    K extends keyof StructuredModulAjarData["tujuanPembelajaran"]
  >(
    field: K,
    value: StructuredModulAjarData["tujuanPembelajaran"][K]
  ) => {
    onChangeData({
      ...data,
      tujuanPembelajaran: {
        ...tujuanPembelajaran,
        [field]: value,
      },
    });
  };

  const updateMateri = <
    K extends keyof StructuredModulAjarData["materiAlatBahan"]
  >(
    field: K,
    value: StructuredModulAjarData["materiAlatBahan"][K]
  ) => {
    onChangeData({
      ...data,
      materiAlatBahan: {
        ...materiAlatBahan,
        [field]: value,
      },
    });
  };

  const updateModel = <
    K extends keyof StructuredModulAjarData["modelPembelajaran"]
  >(
    field: K,
    value: StructuredModulAjarData["modelPembelajaran"][K]
  ) => {
    onChangeData({
      ...data,
      modelPembelajaran: {
        ...modelPembelajaran,
        [field]: value,
      },
    });
  };

  const updateKegiatan = <
    K extends keyof StructuredModulAjarData["kegiatanPembelajaran"]
  >(
    field: K,
    value: StructuredModulAjarData["kegiatanPembelajaran"][K]
  ) => {
    onChangeData({
      ...data,
      kegiatanPembelajaran: {
        ...kegiatanPembelajaran,
        [field]: value,
      },
    });
  };

  const updateIntiStep = (
    index: number,
    field: keyof KegiatanIntiTahap,
    value: string
  ) => {
    const next = [...(kegiatanPembelajaran.inti || [])];
    next[index] = { ...next[index], [field]: value };
    updateKegiatan("inti", next);
  };

  const addIntiStep = () => {
    const nextNum = (kegiatanPembelajaran.inti || []).length + 1;
    updateKegiatan("inti", [
      ...(kegiatanPembelajaran.inti || []),
      {
        tahapSintaks: `Tahap ${nextNum}`,
        aktivitasGuru: "",
        aktivitasSiswa: "",
      },
    ]);
  };

  const removeIntiStep = (index: number) => {
    updateKegiatan(
      "inti",
      (kegiatanPembelajaran.inti || []).filter((_, i) => i !== index)
    );
  };

  const updateAsesmen = <K extends keyof StructuredModulAjarData["asesmen"]>(
    field: K,
    value: StructuredModulAjarData["asesmen"][K]
  ) => {
    onChangeData({
      ...data,
      asesmen: {
        ...asesmen,
        [field]: value,
      },
    });
  };

  const updateRubrikRow = (
    index: number,
    field: keyof RubrikPenilaian,
    value: string | number
  ) => {
    const next = [...(asesmen.rubrik || [])];
    next[index] = { ...next[index], [field]: value };
    updateAsesmen("rubrik", next);
  };

  const addRubrikRow = () => {
    updateAsesmen("rubrik", [
      ...(asesmen.rubrik || []),
      { aspek: "", skorMaks: 25, kriteria: "" },
    ]);
  };

  const removeRubrikRow = (index: number) => {
    updateAsesmen(
      "rubrik",
      (asesmen.rubrik || []).filter((_, i) => i !== index)
    );
  };

  const updateRefleksi = (
    field: keyof StructuredModulAjarData["refleksi"],
    value: string[]
  ) => {
    onChangeData({
      ...data,
      refleksi: {
        ...refleksi,
        [field]: value,
      },
    });
  };

  const updatePengayaan = (
    field: keyof StructuredModulAjarData["pengayaanRemedial"],
    value: string
  ) => {
    onChangeData({
      ...data,
      pengayaanRemedial: {
        ...pengayaanRemedial,
        [field]: value,
      },
    });
  };

  const safePengesahan = {
    kotaTanggal:
      lembarPengesahan?.kotaTanggal ?? "..................., ................ 2026",
    kepalaSekolah: {
      nama: lembarPengesahan?.kepalaSekolah?.nama ?? "Kepala Sekolah",
      nip: lembarPengesahan?.kepalaSekolah?.nip ?? "-",
      jabatan: lembarPengesahan?.kepalaSekolah?.jabatan ?? "Kepala Sekolah",
    },
    guruPengajar: {
      nama:
        lembarPengesahan?.guruPengajar?.nama ??
        informasiUmum.namaPenyusun ??
        "Guru Pengajar",
      nip: lembarPengesahan?.guruPengajar?.nip ?? "-",
      jabatan:
        lembarPengesahan?.guruPengajar?.jabatan ?? "Guru Mata Pelajaran",
    },
  };

  const updatePengesahan = (
    updater: (
      prev: typeof safePengesahan
    ) => StructuredModulAjarData["lembarPengesahan"]
  ) => {
    onChangeData({
      ...data,
      lembarPengesahan: updater(safePengesahan),
    });
  };

  const totalRubrikScore = (asesmen.rubrik || []).reduce(
    (sum, item) => sum + (Number.isFinite(Number(item.skorMaks)) ? Number(item.skorMaks) : 0),
    0
  );

  const headingTitle = `MODUL AJAR ${
    informasiUmum.mataPelajaran ? `${informasiUmum.mataPelajaran.toUpperCase()} ` : ""
  }${
    informasiUmum.jenjangSekolah ? `${informasiUmum.jenjangSekolah.toUpperCase()} ` : ""
  }${informasiUmum.kelas ? `KELAS ${informasiUmum.kelas.toUpperCase()}` : ""}`.trim();

  return (
    <article
      aria-label="Lembar Modul Ajar Kurikulum Merdeka"
      className="w-full max-w-[816px] bg-white text-[#1a1917] px-6 py-8 sm:px-14 sm:py-12 rounded-[4px] border border-[#ddd6c9] shadow-[0_1px_3px_rgba(26,25,23,0.06)] print:shadow-none print:border-none print:rounded-none print:p-0 print:m-0 print:max-w-full"
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      {/* Kop Dokumen Resmi — selaras 1:1 dengan header DOCX (tanpa kotak stroke, 1 garis bawah teal) */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-[#2a7d6e] pb-3 mb-7">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {schoolLogo ? (
            <div className="group/logo relative h-11 w-11 shrink-0 flex items-center justify-center">
              <img
                src={schoolLogo}
                alt="Logo instansi"
                className="max-h-11 max-w-11 object-contain"
              />
              {onRemoveLogo && (
                <button
                  type="button"
                  onClick={onRemoveLogo}
                  aria-label="Hapus logo instansi"
                  title="Hapus logo instansi"
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1a1917] text-white opacity-0 hover:bg-[#b44332] focus-visible:opacity-100 group-hover/logo:opacity-100 print:hidden cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          ) : onUploadLogo ? (
            <button
              type="button"
              onClick={() => logoInputRef?.current?.click()}
              aria-label="Tambah logo instansi"
              title="Tambah logo instansi"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-[#cbc3b4] text-[#8d877c] hover:border-[#2a7d6e] hover:text-[#2a7d6e] hover:bg-[#f5f0e6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a7d6e] transition-colors duration-100 print:hidden cursor-pointer"
            >
              <ImagePlus size={16} />
            </button>
          ) : null}

          <div className="min-w-0 flex-1 leading-tight">
            <InlineAutoText
              value={informasiUmum.namaInstitusi || ""}
              onChange={(val) => updateInfo("namaInstitusi", val)}
              ariaLabel="Nama institusi pada kop dokumen"
              placeholder="Nama Sekolah / Institusi"
              singleLine
              className="font-bold text-[13.5px] text-[#1a1917]"
            />
            <p className="text-[11.5px] italic text-[#6b6862] mt-0.5">
              Modul Ajar Kurikulum Merdeka
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <img
            src="/header-kurikulum-merdeka.png"
            alt="Kurikulum Merdeka"
            className="h-10 sm:h-11 w-auto object-contain"
          />
        </div>
      </div>

      {/* Judul Dokumen */}
      <div className="text-center mb-6">
        <h2
          className="text-[19px] sm:text-[21px] font-bold uppercase tracking-normal text-[#1a1917] leading-snug"
          style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
        >
          {headingTitle}
        </h2>
        <p className="text-[16px] sm:text-[17px] font-bold text-[#2a7d6e] uppercase tracking-wide mt-0.5">
          KURIKULUM MERDEKA
        </p>
      </div>

      {/* Tabel 10 Komponen Resmi BSKAP */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-[#b9b2a6] text-[13.5px] leading-[1.6] text-[#1a1917]">
          <thead>
            <tr className="bg-[#2a7d6e] text-white">
              <th className="border border-[#2a7d6e] px-3 py-2.5 text-left w-[29%] font-bold text-[13.5px]">
                No. &amp; Komponen
              </th>
              <th className="border border-[#2a7d6e] px-3 py-2.5 text-left w-[71%] font-bold text-[13.5px]">
                Deskripsi / Keterangan
              </th>
            </tr>
          </thead>

          <tbody>
            {/* 1. Informasi Umum */}
            <tr id="bagian-1" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                1. Informasi Umum Perangkat Ajar
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-1">
                <InlineFieldRow
                  label="Nama Penyusun"
                  value={informasiUmum.namaPenyusun || ""}
                  onChange={(val) => updateInfo("namaPenyusun", val)}
                />
                <InlineFieldRow
                  label="Nama Institusi"
                  value={informasiUmum.namaInstitusi || ""}
                  onChange={(val) => updateInfo("namaInstitusi", val)}
                />
                <InlineFieldRow
                  label="Mata Pelajaran"
                  value={informasiUmum.mataPelajaran || ""}
                  onChange={(val) => updateInfo("mataPelajaran", val)}
                />
                <InlineFieldRow
                  label="Tahun Penyusunan"
                  value={informasiUmum.tahunPenyusunan || ""}
                  onChange={(val) => updateInfo("tahunPenyusunan", val)}
                />
                <InlineFieldRow
                  label="Semester"
                  value={informasiUmum.semester || ""}
                  onChange={(val) => updateInfo("semester", val)}
                  placeholder="Ganjil / Genap"
                />
                <InlineFieldRow
                  label="Jenjang Sekolah"
                  value={informasiUmum.jenjangSekolah || ""}
                  onChange={(val) => updateInfo("jenjangSekolah", val)}
                />
                <div className="grid grid-cols-[132px_10px_1fr] items-baseline gap-y-0.5 leading-relaxed">
                  <span className="font-semibold text-[#1a1917]">Fase / Kelas</span>
                  <span>:</span>
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span>Fase</span>
                    <div className="w-16">
                      <InlineAutoText
                        value={informasiUmum.fase || ""}
                        onChange={(val) => updateInfo("fase", val)}
                        ariaLabel="Fase"
                        placeholder="D"
                        singleLine
                      />
                    </div>
                    <span>/ Kelas</span>
                    <div className="w-20">
                      <InlineAutoText
                        value={informasiUmum.kelas || ""}
                        onChange={(val) => updateInfo("kelas", val)}
                        ariaLabel="Kelas"
                        placeholder="7"
                        singleLine
                      />
                    </div>
                  </div>
                </div>
                <InlineFieldRow
                  label="Alokasi Waktu"
                  value={informasiUmum.alokasiWaktu || ""}
                  onChange={(val) => updateInfo("alokasiWaktu", val)}
                />
              </td>
            </tr>

            {/* 2. Tujuan Pembelajaran */}
            <tr id="bagian-2" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                2. Tujuan Pembelajaran
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-3">
                <div>
                  <p className="font-bold text-[#1a1917]">
                    Fase Capaian Pembelajaran (CP):
                  </p>
                  <InlineAutoText
                    value={tujuanPembelajaran.faseCP || ""}
                    onChange={(val) => updateTujuan("faseCP", val)}
                    ariaLabel="Fase Capaian Pembelajaran"
                    placeholder="Tuliskan teks Capaian Pembelajaran..."
                    className="italic text-[#2a2926] mt-0.5"
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Elemen / Domain CP:
                  </p>
                  <InlineBulletList
                    items={tujuanPembelajaran.elemenCP || []}
                    onChange={(next) => updateTujuan("elemenCP", next)}
                    ariaLabelPrefix="Elemen CP"
                    addLabel="Tambah elemen"
                    placeholder="Tulis elemen CP..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Tujuan Pembelajaran:
                  </p>
                  <InlineBulletList
                    items={tujuanPembelajaran.tujuan || []}
                    onChange={(next) => updateTujuan("tujuan", next)}
                    ariaLabelPrefix="Tujuan pembelajaran"
                    addLabel="Tambah tujuan"
                    placeholder="Tulis tujuan pembelajaran..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Pertanyaan Pemantik:
                  </p>
                  <InlineBulletList
                    items={tujuanPembelajaran.pertanyaanPemantik || []}
                    onChange={(next) => updateTujuan("pertanyaanPemantik", next)}
                    ariaLabelPrefix="Pertanyaan pemantik"
                    addLabel="Tambah pertanyaan"
                    placeholder="Tulis pertanyaan pemantik..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917]">Lingkungan Belajar:</p>
                  <InlineAutoText
                    value={tujuanPembelajaran.lingkunganBelajar || ""}
                    onChange={(val) => updateTujuan("lingkunganBelajar", val)}
                    ariaLabel="Lingkungan belajar"
                    placeholder="Ruang kelas, laboratorium, atau luar kelas..."
                    className="mt-0.5"
                  />
                </div>
              </td>
            </tr>

            {/* 3. Profil Pelajar Pancasila */}
            <tr id="bagian-3" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                3. Profil Pelajar Pancasila
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3">
                <p className="font-bold text-[#1a1917] mb-1">
                  Dimensi Terpilih:
                </p>
                <InlineBulletList
                  items={profilPelajarPancasila || []}
                  onChange={(next) =>
                    onChangeData({ ...data, profilPelajarPancasila: next })
                  }
                  ariaLabelPrefix="Dimensi Profil Pelajar Pancasila"
                  addLabel="Tambah dimensi"
                  placeholder="Contoh: Bernalar Kritis — menganalisis langkah penyelesaian..."
                />
              </td>
            </tr>

            {/* 4. Materi, Alat, dan Bahan */}
            <tr id="bagian-4" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                4. Materi Ajar, Alat, dan Bahan
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-3">
                <div>
                  <p className="font-bold text-[#1a1917]">Materi Pokok:</p>
                  <InlineAutoText
                    value={materiAlatBahan.materiUtama || ""}
                    onChange={(val) => updateMateri("materiUtama", val)}
                    ariaLabel="Materi pokok"
                    placeholder="Tulis ringkasan materi utama..."
                    className="mt-0.5"
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Sumber Belajar:
                  </p>
                  <InlineBulletList
                    items={materiAlatBahan.sumberBelajar || []}
                    onChange={(next) => updateMateri("sumberBelajar", next)}
                    ariaLabelPrefix="Sumber belajar"
                    addLabel="Tambah sumber"
                    placeholder="Tulis buku atau bahan bacaan..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Sarana dan Prasarana:
                  </p>
                  <InlineBulletList
                    items={materiAlatBahan.fasilitas || []}
                    onChange={(next) => updateMateri("fasilitas", next)}
                    ariaLabelPrefix="Sarana dan prasarana"
                    addLabel="Tambah fasilitas"
                    placeholder="Tulis alat atau bahan belajar..."
                  />
                </div>
              </td>
            </tr>

            {/* 5. Model Pembelajaran */}
            <tr id="bagian-5" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                5. Model Pembelajaran
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-2">
                <InlineFieldRow
                  label="Model"
                  value={modelPembelajaran.namaModel || ""}
                  onChange={(val) => updateModel("namaModel", val)}
                />
                <div>
                  <p className="font-bold text-[#1a1917]">Fokus:</p>
                  <InlineAutoText
                    value={modelPembelajaran.fokus || ""}
                    onChange={(val) => updateModel("fokus", val)}
                    ariaLabel="Fokus model pembelajaran"
                    placeholder="Fokus pendekatan pembelajaran..."
                    className="mt-0.5"
                  />
                </div>
                <div>
                  <p className="font-bold text-[#1a1917]">Metode:</p>
                  <InlineAutoText
                    value={(modelPembelajaran.metode || []).join(", ")}
                    onChange={(val) =>
                      updateModel(
                        "metode",
                        val
                          .split(",")
                          .map((part) => part.trim())
                          .filter(Boolean)
                      )
                    }
                    ariaLabel="Metode pembelajaran"
                    placeholder="Pisahkan dengan koma, mis. Diskusi, Tanya Jawab, Eksplorasi"
                    singleLine
                    className="mt-0.5"
                  />
                </div>
              </td>
            </tr>

            {/* 6. Urutan Kegiatan Pembelajaran */}
            <tr id="bagian-6" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                6. Urutan Kegiatan Pembelajaran
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-4">
                <div>
                  <p className="font-bold text-[#1f6358] mb-1">A. Pendahuluan</p>
                  <InlineBulletList
                    items={kegiatanPembelajaran.pendahuluan || []}
                    onChange={(next) => updateKegiatan("pendahuluan", next)}
                    ariaLabelPrefix="Kegiatan pendahuluan"
                    addLabel="Tambah langkah pendahuluan"
                    placeholder="Tulis aktivitas pendahuluan..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1f6358] mb-2">
                    B. Kegiatan Inti ({modelPembelajaran.namaModel || "Sintaks Pembelajaran"})
                  </p>
                  <div className="space-y-3">
                    {(kegiatanPembelajaran.inti || []).map((tahap, idx) => (
                      <div
                        key={idx}
                        className="group/step relative border-l-2 border-[#d4cdc0] pl-3 py-0.5 space-y-1"
                      >
                        <div className="flex items-start gap-1.5 pr-6">
                          <span className="font-bold text-[#1a1917] shrink-0">
                            {idx + 1}.
                          </span>
                          <InlineAutoText
                            value={tahap.tahapSintaks}
                            onChange={(val) =>
                              updateIntiStep(idx, "tahapSintaks", val)
                            }
                            ariaLabel={`Nama tahap sintaks ${idx + 1}`}
                            placeholder="Nama fase / tahap sintaks..."
                            singleLine
                            className="font-bold text-[#1a1917]"
                          />
                        </div>

                        {(kegiatanPembelajaran.inti || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeIntiStep(idx)}
                            aria-label={`Hapus tahap sintaks ${idx + 1}`}
                            title="Hapus tahap"
                            className="absolute right-0 top-0 flex h-5 w-5 items-center justify-center rounded text-[#8d877c] opacity-0 hover:bg-[#f2ebe0] hover:text-[#b44332] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] group-hover/step:opacity-100 group-focus-within/step:opacity-100 print:hidden cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}

                        <div>
                          <span className="font-semibold text-[#2a2926]">
                            Aktivitas Guru:
                          </span>
                          <InlineAutoText
                            value={tahap.aktivitasGuru}
                            onChange={(val) =>
                              updateIntiStep(idx, "aktivitasGuru", val)
                            }
                            ariaLabel={`Aktivitas guru tahap ${idx + 1}`}
                            placeholder="Tulis peran dan instruksi guru..."
                            className="mt-0.5"
                          />
                        </div>

                        <div>
                          <span className="font-semibold text-[#2a2926]">
                            Aktivitas Siswa:
                          </span>
                          <InlineAutoText
                            value={tahap.aktivitasSiswa}
                            onChange={(val) =>
                              updateIntiStep(idx, "aktivitasSiswa", val)
                            }
                            ariaLabel={`Aktivitas siswa tahap ${idx + 1}`}
                            placeholder="Tulis kegiatan peserta didik..."
                            className="mt-0.5"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={addIntiStep}
                    className="mt-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#6b6862] hover:bg-[#f4f1ea] hover:text-[#2a7d6e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] active:scale-[0.98] transition-colors duration-100 print:hidden cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Tambah langkah sintaks</span>
                  </button>
                </div>

                <div>
                  <p className="font-bold text-[#1f6358] mb-1">C. Penutup</p>
                  <InlineBulletList
                    items={kegiatanPembelajaran.penutup || []}
                    onChange={(next) => updateKegiatan("penutup", next)}
                    ariaLabelPrefix="Kegiatan penutup"
                    addLabel="Tambah langkah penutup"
                    placeholder="Tulis aktivitas penutup..."
                  />
                </div>
              </td>
            </tr>

            {/* 7. Asesmen */}
            <tr id="bagian-7" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                7. Asesmen
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-2.5">
                <div>
                  <p className="font-bold text-[#1a1917]">Target Penilaian:</p>
                  <InlineAutoText
                    value={asesmen.targetPenilaian || ""}
                    onChange={(val) => updateAsesmen("targetPenilaian", val)}
                    ariaLabel="Target penilaian"
                    placeholder="Individu dan/atau kelompok..."
                    className="mt-0.5"
                  />
                </div>
                <div>
                  <p className="font-bold text-[#1a1917]">Jenis Asesmen:</p>
                  <InlineAutoText
                    value={(asesmen.jenisAsesmen || []).join(", ")}
                    onChange={(val) =>
                      updateAsesmen(
                        "jenisAsesmen",
                        val
                          .split(",")
                          .map((part) => part.trim())
                          .filter(Boolean)
                      )
                    }
                    ariaLabel="Jenis asesmen"
                    placeholder="Formatif, sumatif, observasi..."
                    className="mt-0.5"
                  />
                </div>
                <div>
                  <p className="font-bold text-[#1a1917]">
                    Kriteria Ketercapaian:
                  </p>
                  <InlineAutoText
                    value={asesmen.kriteriaKetercapaian || ""}
                    onChange={(val) =>
                      updateAsesmen("kriteriaKetercapaian", val)
                    }
                    ariaLabel="Kriteria ketercapaian tujuan pembelajaran"
                    placeholder="Kriteria ketuntasan peserta didik..."
                    className="mt-0.5"
                  />
                </div>
                <div>
                  <p className="font-bold text-[#1a1917]">Cara Penilaian:</p>
                  <InlineAutoText
                    value={asesmen.caraPenilaian || ""}
                    onChange={(val) => updateAsesmen("caraPenilaian", val)}
                    ariaLabel="Cara penilaian"
                    placeholder="Observasi, tes tertulis, rubrik unjuk kerja..."
                    className="mt-0.5"
                  />
                </div>

                <div className="pt-1">
                  <p className="font-bold text-[#1a1917] mb-1.5">
                    Rubrik Penilaian:
                  </p>
                  <table className="w-full border-collapse border border-[#b9b2a6] text-[12.5px]">
                    <thead>
                      <tr className="bg-[#f5f1e8] text-[#1a1917]">
                        <th className="border border-[#b9b2a6] px-2 py-1.5 text-left w-[28%] font-bold">
                          Aspek Penilaian
                        </th>
                        <th className="border border-[#b9b2a6] px-2 py-1.5 text-center w-[15%] font-bold">
                          Skor Maks
                        </th>
                        <th className="border border-[#b9b2a6] px-2 py-1.5 text-left font-bold">
                          Kriteria Indikator
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(asesmen.rubrik || []).map((row, idx) => (
                        <tr key={idx} className="group/rubrik align-top">
                          <td className="border border-[#b9b2a6] px-2 py-1.5 font-medium">
                            <InlineAutoText
                              value={row.aspek}
                              onChange={(val) =>
                                updateRubrikRow(idx, "aspek", val)
                              }
                              ariaLabel={`Aspek rubrik ${idx + 1}`}
                              placeholder="Nama aspek..."
                            />
                          </td>
                          <td className="border border-[#b9b2a6] px-2 py-1.5 text-center tabular-nums">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.skorMaks}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                updateRubrikRow(
                                  idx,
                                  "skorMaks",
                                  Number.isFinite(parsed) ? parsed : 0
                                );
                              }}
                              aria-label={`Skor maksimum aspek ${idx + 1}`}
                              className="w-12 bg-transparent text-center tabular-nums rounded-[3px] hover:bg-[#f4f1ea]/80 focus:bg-[#faf8f4] focus:outline-none focus:ring-1 focus:ring-[#2a7d6e]/45 print:hidden"
                            />
                            <span className="hidden print:inline tabular-nums">
                              {row.skorMaks}
                            </span>
                          </td>
                          <td className="border border-[#b9b2a6] px-2 py-1.5 relative pr-7">
                            <InlineAutoText
                              value={row.kriteria}
                              onChange={(val) =>
                                updateRubrikRow(idx, "kriteria", val)
                              }
                              ariaLabel={`Kriteria rubrik ${idx + 1}`}
                              placeholder="Deskripsi indikator capaian..."
                            />
                            {(asesmen.rubrik || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeRubrikRow(idx)}
                                aria-label={`Hapus baris rubrik ${idx + 1}`}
                                title="Hapus aspek"
                                className="absolute right-1 top-1.5 flex h-5 w-5 items-center justify-center rounded text-[#8d877c] opacity-0 hover:bg-[#f2ebe0] hover:text-[#b44332] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] group-hover/rubrik:opacity-100 group-focus-within/rubrik:opacity-100 print:hidden cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#faf8f4]">
                        <td className="border border-[#b9b2a6] px-2 py-1 text-left font-bold">
                          Total Skor
                        </td>
                        <td className="border border-[#b9b2a6] px-2 py-1 text-center font-bold tabular-nums">
                          {totalRubrikScore}
                        </td>
                        <td className="border border-[#b9b2a6] px-2 py-1 text-left font-sans text-[11px] text-[#6b6862]">
                          <button
                            type="button"
                            onClick={addRubrikRow}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[#6b6862] hover:bg-[#f4f1ea] hover:text-[#2a7d6e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2a7d6e] print:hidden cursor-pointer"
                          >
                            <Plus size={12} />
                            <span>Tambah aspek rubrik</span>
                          </button>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </td>
            </tr>

            {/* 8. Refleksi */}
            <tr id="bagian-8" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                8. Refleksi Guru dan Siswa
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-3">
                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Refleksi Guru:
                  </p>
                  <InlineBulletList
                    items={refleksi.refleksiGuru || []}
                    onChange={(next) => updateRefleksi("refleksiGuru", next)}
                    ariaLabelPrefix="Refleksi guru"
                    addLabel="Tambah refleksi guru"
                    placeholder="Tulis pertanyaan refleksi guru..."
                  />
                </div>

                <div>
                  <p className="font-bold text-[#1a1917] mb-0.5">
                    Refleksi Peserta Didik:
                  </p>
                  <InlineBulletList
                    items={refleksi.refleksiSiswa || []}
                    onChange={(next) => updateRefleksi("refleksiSiswa", next)}
                    ariaLabelPrefix="Refleksi siswa"
                    addLabel="Tambah refleksi siswa"
                    placeholder="Tulis pertanyaan refleksi siswa..."
                  />
                </div>
              </td>
            </tr>

            {/* 9. Daftar Pustaka */}
            <tr id="bagian-9" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                9. Daftar Pustaka
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3">
                <InlineBulletList
                  items={daftarPustaka || []}
                  onChange={(next) =>
                    onChangeData({ ...data, daftarPustaka: next })
                  }
                  ariaLabelPrefix="Daftar pustaka"
                  addLabel="Tambah rujukan"
                  placeholder="Tulis sumber rujukan resmi..."
                />
              </td>
            </tr>

            {/* 10. Pengayaan dan Remedial */}
            <tr id="bagian-10" className="align-top scroll-mt-32">
              <td className="border border-[#b9b2a6] px-3 py-3 font-bold bg-[#f8f5ef] text-[#1a1917]">
                10. Pengayaan dan Remedial
              </td>
              <td className="border border-[#b9b2a6] px-3.5 py-3 space-y-3">
                <div>
                  <p className="font-bold text-[#1a1917]">Pengayaan:</p>
                  <InlineAutoText
                    value={pengayaanRemedial.pengayaan || ""}
                    onChange={(val) => updatePengayaan("pengayaan", val)}
                    ariaLabel="Kegiatan pengayaan"
                    placeholder="Kegiatan lanjutan untuk peserta didik tuntas..."
                    className="mt-0.5"
                  />
                </div>
                <div>
                  <p className="font-bold text-[#1a1917]">Remedial:</p>
                  <InlineAutoText
                    value={pengayaanRemedial.remedial || ""}
                    onChange={(val) => updatePengayaan("remedial", val)}
                    ariaLabel="Kegiatan remedial"
                    placeholder="Bimbingan bagi peserta didik yang memerlukan pendampingan..."
                    className="mt-0.5"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Lembar Pengesahan — sunting langsung di atas blok tanda tangan */}
      <section
        id="bagian-pengesahan"
        aria-label="Lembar Pengesahan"
        className="mt-10 pt-2 scroll-mt-32"
      >
        <div className="grid grid-cols-2 gap-8 text-center text-[13.5px] leading-normal">
          <div>
            <p>Mengetahui,</p>
            <p className="font-bold">
              Kepala Sekolah {informasiUmum.namaInstitusi || "Sekolah"}
            </p>
            <div className="h-20" aria-hidden="true" />
            <InlineAutoText
              value={safePengesahan.kepalaSekolah.nama}
              onChange={(val) =>
                updatePengesahan((prev) => ({
                  ...prev,
                  kepalaSekolah: { ...prev.kepalaSekolah, nama: val },
                }))
              }
              ariaLabel="Nama Kepala Sekolah"
              placeholder="Nama Kepala Sekolah"
              singleLine
              align="center"
              className="font-bold underline uppercase"
            />
            <div className="mt-0.5 flex items-baseline justify-center gap-1">
              {!/^(NIP|NUPTK|NIY|NIK)\b/i.test(safePengesahan.kepalaSekolah.nip.trim()) && (
                <span>NIP.</span>
              )}
              <div className="w-48">
                <InlineAutoText
                  value={safePengesahan.kepalaSekolah.nip}
                  onChange={(val) =>
                    updatePengesahan((prev) => ({
                      ...prev,
                      kepalaSekolah: { ...prev.kepalaSekolah, nip: val },
                    }))
                  }
                  ariaLabel="NIP atau NUPTK Kepala Sekolah"
                  placeholder="-"
                  singleLine
                  align={
                    /^(NIP|NUPTK|NIY|NIK)\b/i.test(safePengesahan.kepalaSekolah.nip.trim())
                      ? "center"
                      : "left"
                  }
                />
              </div>
            </div>
          </div>

          <div>
            <InlineAutoText
              value={safePengesahan.kotaTanggal}
              onChange={(val) =>
                updatePengesahan((prev) => ({
                  ...prev,
                  kotaTanggal: val,
                }))
              }
              ariaLabel="Kota dan tanggal pengesahan"
              placeholder="Kota, tanggal bulan 2026"
              singleLine
              align="center"
            />
            <p className="font-bold">Guru Mata Pelajaran,</p>
            <div className="h-20" aria-hidden="true" />
            <InlineAutoText
              value={safePengesahan.guruPengajar.nama}
              onChange={(val) =>
                updatePengesahan((prev) => ({
                  ...prev,
                  guruPengajar: { ...prev.guruPengajar, nama: val },
                }))
              }
              ariaLabel="Nama Guru Mata Pelajaran"
              placeholder="Nama Guru Pengajar"
              singleLine
              align="center"
              className="font-bold underline uppercase"
            />
            <div className="mt-0.5 flex items-baseline justify-center gap-1">
              {!/^(NIP|NUPTK|NIY|NIK)\b/i.test(safePengesahan.guruPengajar.nip.trim()) && (
                <span>NIP.</span>
              )}
              <div className="w-48">
                <InlineAutoText
                  value={safePengesahan.guruPengajar.nip}
                  onChange={(val) =>
                    updatePengesahan((prev) => ({
                      ...prev,
                      guruPengajar: { ...prev.guruPengajar, nip: val },
                    }))
                  }
                  ariaLabel="NIP atau NUPTK Guru Mata Pelajaran"
                  placeholder="-"
                  singleLine
                  align={
                    /^(NIP|NUPTK|NIY|NIK)\b/i.test(safePengesahan.guruPengajar.nip.trim())
                      ? "center"
                      : "left"
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
