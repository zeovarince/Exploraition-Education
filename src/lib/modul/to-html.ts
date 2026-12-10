import type { ModulSection, StructuredModulAjarData } from "@/types/modul";

function escapeHtml(value: string | undefined | null): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function listHtml(items: string[] | undefined): string {
  const safe = (items || []).filter((item) => item.trim().length > 0);
  if (safe.length === 0) return "<p>-</p>";
  return `<ul>${safe.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

/**
 * Mengubah StructuredModulAjarData menjadi 10 section HTML terstruktur yang aman
 * (tanpa sintaks Markdown mentah) untuk sinkronisasi riwayat & penyimpanan cloud.
 */
export function structuredModulToSections(
  data: StructuredModulAjarData
): ModulSection[] {
  const info = data.informasiUmum;
  const tujuan = data.tujuanPembelajaran;
  const materi = data.materiAlatBahan;
  const model = data.modelPembelajaran;
  const kegiatan = data.kegiatanPembelajaran;
  const asesmen = data.asesmen;
  const refleksi = data.refleksi;
  const pengayaan = data.pengayaanRemedial;

  return [
    {
      id: "informasi-umum",
      judul: "1. Informasi Umum Perangkat Ajar",
      urutan: 1,
      aktif: true,
      konten: [
        `<p><strong>Nama Penyusun:</strong> ${escapeHtml(info?.namaPenyusun || "-")}</p>`,
        `<p><strong>Nama Institusi:</strong> ${escapeHtml(info?.namaInstitusi || "-")}</p>`,
        `<p><strong>Mata Pelajaran:</strong> ${escapeHtml(info?.mataPelajaran || "-")}</p>`,
        `<p><strong>Tahun Penyusunan:</strong> ${escapeHtml(info?.tahunPenyusunan || "2026")}</p>`,
        ...(info?.semester
          ? [`<p><strong>Semester:</strong> ${escapeHtml(info.semester)}</p>`]
          : []),
        `<p><strong>Jenjang Sekolah:</strong> ${escapeHtml(info?.jenjangSekolah || "-")}</p>`,
        `<p><strong>Fase / Kelas:</strong> Fase ${escapeHtml(info?.fase || "-")} / Kelas ${escapeHtml(info?.kelas || "-")}</p>`,
        `<p><strong>Alokasi Waktu:</strong> ${escapeHtml(info?.alokasiWaktu || "-")}</p>`,
      ].join(""),
    },
    {
      id: "tujuan-pembelajaran",
      judul: "2. Tujuan Pembelajaran",
      urutan: 2,
      aktif: true,
      konten: [
        `<p><strong>Fase Capaian Pembelajaran (CP):</strong></p><p>${escapeHtml(tujuan?.faseCP || "")}</p>`,
        `<p><strong>Elemen / Domain CP:</strong></p>${listHtml(tujuan?.elemenCP)}`,
        `<p><strong>Tujuan Pembelajaran:</strong></p>${listHtml(tujuan?.tujuan)}`,
        `<p><strong>Pertanyaan Pemantik:</strong></p>${listHtml(tujuan?.pertanyaanPemantik)}`,
        `<p><strong>Lingkungan Belajar:</strong> ${escapeHtml(tujuan?.lingkunganBelajar || "")}</p>`,
      ].join(""),
    },
    {
      id: "profil-pelajar-pancasila",
      judul: "3. Profil Pelajar Pancasila",
      urutan: 3,
      aktif: true,
      konten: listHtml(data.profilPelajarPancasila),
    },
    {
      id: "materi-alat-bahan",
      judul: "4. Materi Ajar, Alat, dan Bahan",
      urutan: 4,
      aktif: true,
      konten: [
        `<p><strong>Materi Ajar Utama:</strong> ${escapeHtml(materi?.materiUtama || "")}</p>`,
        `<p><strong>Sumber Belajar:</strong></p>${listHtml(materi?.sumberBelajar)}`,
        `<p><strong>Fasilitas / Sarana &amp; Prasarana:</strong></p>${listHtml(materi?.fasilitas)}`,
      ].join(""),
    },
    {
      id: "model-pembelajaran",
      judul: "5. Model Pembelajaran",
      urutan: 5,
      aktif: true,
      konten: [
        `<p><strong>Model:</strong> ${escapeHtml(model?.namaModel || "")}</p>`,
        `<p><strong>Fokus:</strong> ${escapeHtml(model?.fokus || "")}</p>`,
        `<p><strong>Metode:</strong> ${escapeHtml((model?.metode || []).join(", "))}</p>`,
      ].join(""),
    },
    {
      id: "kegiatan-pembelajaran",
      judul: "6. Urutan Kegiatan Pembelajaran",
      urutan: 6,
      aktif: true,
      konten: [
        `<h4>A. Pendahuluan</h4>${listHtml(kegiatan?.pendahuluan)}`,
        `<h4>B. Kegiatan Inti (${escapeHtml(model?.namaModel || "")})</h4>`,
        (kegiatan?.inti || [])
          .map(
            (t, i) =>
              `<div><p><strong>${i + 1}. ${escapeHtml(t.tahapSintaks)}</strong></p>` +
              `<p><strong>Aktivitas Guru:</strong> ${escapeHtml(t.aktivitasGuru)}</p>` +
              `<p><strong>Aktivitas Siswa:</strong> ${escapeHtml(t.aktivitasSiswa)}</p></div>`
          )
          .join(""),
        `<h4>C. Penutup</h4>${listHtml(kegiatan?.penutup)}`,
      ].join(""),
    },
    {
      id: "asesmen",
      judul: "7. Asesmen",
      urutan: 7,
      aktif: true,
      konten: [
        `<p><strong>Target Penilaian:</strong> ${escapeHtml(asesmen?.targetPenilaian || "")}</p>`,
        `<p><strong>Jenis Asesmen:</strong> ${escapeHtml((asesmen?.jenisAsesmen || []).join(", "))}</p>`,
        `<p><strong>Kriteria Ketercapaian TP:</strong> ${escapeHtml(asesmen?.kriteriaKetercapaian || "")}</p>`,
        `<p><strong>Cara Penilaian:</strong> ${escapeHtml(asesmen?.caraPenilaian || "")}</p>`,
        `<p><strong>Rubrik Penilaian:</strong></p>`,
        `<table><thead><tr><th>Aspek</th><th>Skor Maks</th><th>Kriteria</th></tr></thead><tbody>`,
        (asesmen?.rubrik || [])
          .map(
            (r) =>
              `<tr><td>${escapeHtml(r.aspek)}</td><td>${escapeHtml(String(r.skorMaks))}</td><td>${escapeHtml(r.kriteria)}</td></tr>`
          )
          .join(""),
        `</tbody></table>`,
      ].join(""),
    },
    {
      id: "refleksi",
      judul: "8. Refleksi Guru dan Siswa",
      urutan: 8,
      aktif: true,
      konten: [
        `<p><strong>Refleksi Guru:</strong></p>${listHtml(refleksi?.refleksiGuru)}`,
        `<p><strong>Refleksi Peserta Didik:</strong></p>${listHtml(refleksi?.refleksiSiswa)}`,
      ].join(""),
    },
    {
      id: "daftar-pustaka",
      judul: "9. Daftar Pustaka",
      urutan: 9,
      aktif: true,
      konten: listHtml(data.daftarPustaka),
    },
    {
      id: "pengayaan-remedial",
      judul: "10. Pengayaan dan Remedial",
      urutan: 10,
      aktif: true,
      konten: [
        `<p><strong>Pengayaan:</strong> ${escapeHtml(pengayaan?.pengayaan || "")}</p>`,
        `<p><strong>Remedial:</strong> ${escapeHtml(pengayaan?.remedial || "")}</p>`,
      ].join(""),
    },
  ];
}

/** Menghasilkan representasi HTML lengkap dari StructuredModulAjarData untuk arsip cloud. */
export function structuredModulToHtml(data: StructuredModulAjarData): string {
  return structuredModulToSections(data)
    .map((section) => `<section><h2>${escapeHtml(section.judul)}</h2>${section.konten}</section>`)
    .join("\n");
}
