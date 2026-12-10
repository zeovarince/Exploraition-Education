import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { importTs } from "./helpers/load-ts.mjs";

const { generateDocxModulAjar } = await importTs("src/lib/export/docx-generator.ts");

/** Ekstrak entry teks dari buffer ZIP (.docx) tanpa dependensi eksternal. */
function readZipEntryText(zipBuffer, targetName) {
  let offset = 0;
  while (offset + 30 <= zipBuffer.length) {
    const sig = zipBuffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const compressionMethod = zipBuffer.readUInt16LE(offset + 8);
    const compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const nameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);
    const name = zipBuffer.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    // Bila data descriptor digunakan (bit 3 flag), cari dari Central Directory
    if (compressedSize === 0 && (zipBuffer.readUInt16LE(offset + 6) & 0x08) !== 0) {
      break;
    }
    const payload = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    if (name === targetName) {
      if (compressionMethod === 0) return payload.toString("utf8");
      if (compressionMethod === 8) return zlib.inflateRawSync(payload).toString("utf8");
    }
    offset = dataStart + compressedSize;
  }

  // Fallback: baca dari End of Central Directory (mendukung data descriptor OOXML)
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65558); i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  let pos = cdOffset;
  while (pos < cdOffset + cdSize) {
    if (zipBuffer.readUInt32LE(pos) !== 0x02014b50) break;
    const method = zipBuffer.readUInt16LE(pos + 10);
    const compSize = zipBuffer.readUInt32LE(pos + 20);
    const fnLen = zipBuffer.readUInt16LE(pos + 28);
    const exLen = zipBuffer.readUInt16LE(pos + 30);
    const cmLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);
    const name = zipBuffer.subarray(pos + 46, pos + 46 + fnLen).toString("utf8");
    if (name === targetName) {
      const lFnLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const lExLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lFnLen + lExLen;
      const payload = zipBuffer.subarray(dataStart, dataStart + compSize);
      if (method === 0) return payload.toString("utf8");
      if (method === 8) return zlib.inflateRawSync(payload).toString("utf8");
    }
    pos += 46 + fnLen + exLen + cmLen;
  }
  return null;
}

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("DOCX header kop tidak memiliki stroke kotak/tengah tabel dan hanya menyisakan garis bawah teal", async () => {
  const buffer = await generateDocxModulAjar({
    schoolLogo: TINY_PNG_DATA_URL,
    informasiUmum: {
      namaPenyusun: "Zakaria Mujur Prasetyo",
      namaInstitusi: "Universitas Trunodjoyo Madura",
      mataPelajaran: "Matematika",
      tahunPenyusunan: "2026",
      semester: "Ganjil",
      jenjangSekolah: "SD",
      fase: "A",
      kelas: "1",
      alokasiWaktu: "2 x 35 menit",
    },
    tujuanPembelajaran: {
      faseCP: "**Capaian:** Memahami penjumlahan sampai 20.",
      elemenCP: ["- **Bilangan**"],
      tujuan: ["- Menghitung *penjumlahan* dengan tepat."],
      pertanyaanPemantik: ["Berapa hasil 2 + 3?"],
      lingkunganBelajar: "Ruang kelas",
    },
    profilPelajarPancasila: ["**Mandiri**"],
    materiAlatBahan: {
      materiUtama: "Penjumlahan Bilangan Cacah",
      sumberBelajar: ["Buku Matematika SD Kelas 1"],
      fasilitas: ["Papan tulis"],
    },
    modelPembelajaran: {
      namaModel: "Problem-Based Learning",
      kodeModel: "PBL",
      fokus: "Pemecahan masalah",
      metode: ["Diskusi"],
    },
    kegiatanPembelajaran: {
      pendahuluan: ["Salam dan doa."],
      inti: [
        {
          tahapSintaks: "Orientasi Masalah",
          aktivitasGuru: "Menjelaskan **soal** cerita.",
          aktivitasSiswa: "Menyimak *penjelasan*.",
        },
      ],
      penutup: ["Refleksi bersama."],
    },
    asesmen: {
      targetPenilaian: "Individu",
      jenisAsesmen: ["Formatif"],
      kriteriaKetercapaian: "Minimal 75% benar.",
      caraPenilaian: "Tes lisan",
      rubrik: [{ aspek: "Ketepatan", skorMaks: 100, kriteria: "Benar semua" }],
    },
    refleksi: {
      refleksiGuru: ["Apakah siswa aktif?"],
      refleksiSiswa: ["Apakah pelajaran menyenangkan?"],
    },
    daftarPustaka: ["Kemendikbudristek (2024). Matematika Kelas 1."],
    pengayaanRemedial: {
      pengayaan: "Soal cerita tambahan.",
      remedial: "Latihan berhitung dengan benda konkret.",
    },
    lembarPengesahan: {
      kotaTanggal: "Bangkalan, 10 Desember 2026",
      kepalaSekolah: { nama: "Dra. Siti Aminah, M.Pd.", nip: "19740510 199903 2 002" },
      guruPengajar: { nama: "Zakaria Mujur Prasetyo", nip: "NUPTK. 8432761662200012" },
    },
  });

  const headerXml = readZipEntryText(buffer, "word/header1.xml");
  assert.ok(headerXml, "word/header1.xml harus ada di dalam berkas .docx");

  // Level tabel kop harus explisit NONE di semua 6 sisi agar tidak muncul stroke kotak/tengah
  assert.match(headerXml, /<w:tblBorders>/);
  assert.match(headerXml, /<w:top w:val="none"/);
  assert.match(headerXml, /<w:left w:val="none"/);
  assert.match(headerXml, /<w:right w:val="none"/);
  assert.match(headerXml, /<w:insideH w:val="none"/);
  assert.match(headerXml, /<w:insideV w:val="none"/);

  // Garis bawah sel kop memakai teal #2A7D6E
  assert.match(headerXml, /<w:bottom w:val="single"[^>]*w:color="2A7D6E"/);

  // Konten dokumen bebas sintaks Markdown mentah dan judul berwarna gelap (bukan biru default Word)
  const docXml = readZipEntryText(buffer, "word/document.xml");
  assert.ok(docXml, "word/document.xml harus ada di dalam berkas .docx");
  assert.equal(docXml.includes("**"), false, "DOCX tidak boleh mengandung sintaks bold Markdown **");
  assert.match(docXml, /w:val="1A1917"/, "Judul dokumen harus memakai warna gelap eksplisit");
  assert.ok(docXml.includes("Semester: Ganjil"), "DOCX harus menyertakan Semester bila diisi");
  assert.ok(docXml.includes("NIP. 19740510 199903 2 002"), "DOCX harus memformat NIP kepala sekolah dengan awalan NIP.");
  assert.ok(docXml.includes("NUPTK. 8432761662200012"), "DOCX harus mempertahankan awalan NUPTK");
  assert.equal(docXml.includes("NIP. NUPTK"), false, "DOCX tidak boleh menggandakan awalan NIP. di depan NUPTK");
});
