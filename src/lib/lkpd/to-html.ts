import { sectionLetter } from "@/constants/template-lkpd";
import type {
  LkpdAktivitas,
  LkpdRubrikAspek,
  StructuredLkpdData,
} from "@/types/lkpd";

/**
 * Renderer HTML untuk `StructuredLkpdData`.
 *
 * Dipakai untuk menyimpan `modulin_lkpd_active_html` dan sebagai fallback cetak.
 * Pratinjau utama di UI tetap dirender dari data terstruktur (React), bukan
 * dari string HTML ini.
 */

const STYLE = {
  title: "font-size:16pt;font-weight:bold;text-align:center;margin:0 0 4pt 0;",
  subtitle: "font-size:10pt;text-align:center;margin:0 0 12pt 0;",
  heading: "font-size:12pt;font-weight:bold;margin:14pt 0 6pt 0;",
  subheading: "font-size:11pt;font-weight:bold;margin:8pt 0 4pt 0;",
  paragraph: "font-size:11pt;margin:0 0 4pt 0;text-align:justify;",
  table: "width:100%;border-collapse:collapse;margin:4pt 0 8pt 0;",
  cell: "border:1px solid #cccccc;padding:4pt;font-size:11pt;vertical-align:top;",
  cellHead: "border:1px solid #cccccc;padding:4pt;font-size:11pt;font-weight:bold;background:#f2f2f2;vertical-align:top;",
  answerLine:
    "border-bottom:1px dotted #999999;height:1.1em;margin:0 0 3px 0;",
  dots: "font-size:11pt;margin:0 0 2pt 0;",
} as const;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function answerLines(count: number): string {
  const total = Math.min(8, Math.max(1, count || 2));
  return Array.from({ length: total })
    .map(() => `<div style="${STYLE.answerLine}"></div>`)
    .join("");
}

function renderTable(
  kolom: string[],
  baris: string[][],
  withHeader = true
): string {
  const head = withHeader
    ? `<tr>${kolom
        .map(
          (kolomItem) =>
            `<th style="${STYLE.cellHead}">${escapeHtml(kolomItem)}</th>`
        )
        .join("")}</tr>`
    : "";

  const body = baris
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td style="${STYLE.cell}">${escapeHtml(cell ?? "")}</td>`)
          .join("")}</tr>`
    )
    .join("");

  return `<table style="${STYLE.table}">${head}${body}</table>`;
}

function renderAktivitas(
  aktivitas: LkpdAktivitas,
  letter: string
): string {
  const parts: string[] = [];

  parts.push(
    `<h2 style="${STYLE.heading}">${letter}. ${escapeHtml(aktivitas.judul)}</h2>`
  );
  parts.push(`<p style="${STYLE.paragraph}">${escapeHtml(aktivitas.instruksi)}</p>`);

  if (aktivitas.stimulus) {
    if (aktivitas.stimulus.judul) {
      parts.push(
        `<p style="${STYLE.subheading}">${escapeHtml(aktivitas.stimulus.judul)}</p>`
      );
    }
    aktivitas.stimulus.paragraf.forEach((paragraf) => {
      parts.push(`<p style="${STYLE.paragraph}">${escapeHtml(paragraf)}</p>`);
    });
  }

  if (aktivitas.alatBahan?.length) {
    parts.push(`<p style="${STYLE.subheading}">Alat dan Bahan</p>`);
    parts.push(
      `<ul style="${STYLE.paragraph}">${aktivitas.alatBahan
        .map((alat) => `<li>${escapeHtml(alat)}</li>`)
        .join("")}</ul>`
    );
  }

  if (aktivitas.langkahKerja?.length) {
    parts.push(`<p style="${STYLE.subheading}">Langkah Kerja</p>`);
    parts.push(
      `<ol style="${STYLE.paragraph}">${aktivitas.langkahKerja
        .map((langkah) => `<li>${escapeHtml(langkah)}</li>`)
        .join("")}</ol>`
    );
  }

  if (aktivitas.pertanyaan?.length) {
    aktivitas.pertanyaan.forEach((pertanyaan, index) => {
      const nomor = pertanyaan.nomor || index + 1;
      parts.push(
        `<p style="${STYLE.paragraph}">${nomor}. ${escapeHtml(pertanyaan.teks)}</p>`
      );

      if (
        pertanyaan.tipeJawaban === "pilihan_ganda" &&
        pertanyaan.opsi?.length
      ) {
        const opsi = pertanyaan.opsi
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("");
        parts.push(`<ol type="A" style="${STYLE.paragraph}">${opsi}</ol>`);
      } else if (pertanyaan.tipeJawaban === "centang") {
        parts.push(
          `<p style="${STYLE.dots}">[ ] Ya&nbsp;&nbsp;&nbsp;&nbsp;[ ] Tidak</p>`
        );
      } else if (pertanyaan.tipeJawaban === "isian_singkat") {
        parts.push(`<div style="${STYLE.answerLine}"></div>`);
      } else {
        parts.push(answerLines(pertanyaan.barisJawaban ?? 2));
      }
    });
  }

  if (aktivitas.tabel) {
    const baris = [...aktivitas.tabel.baris];
    for (let i = 0; i < (aktivitas.tabel.barisKosongTambahan ?? 0); i += 1) {
      baris.push(aktivitas.tabel.kolom.map(() => ""));
    }
    parts.push(renderTable(aktivitas.tabel.kolom, baris));
  }

  if (aktivitas.kataKunci?.length) {
    aktivitas.kataKunci.forEach((kata, index) => {
      parts.push(
        `<p style="${STYLE.paragraph}"><strong>${index + 1}. ${escapeHtml(kata.kata)}</strong>${
          kata.jenisDiharapkan
            ? ` <em>(jenis yang diharapkan: ${escapeHtml(kata.jenisDiharapkan)})</em>`
            : ""
        }</p>`
      );
      parts.push(`<p style="${STYLE.dots}">Kalimat saya :</p>`);
      parts.push(answerLines(1));
    });
  }

  return parts.join("\n");
}

function renderRubrik(aspek: LkpdRubrikAspek[]): string {
  return renderTable(
    ["Aspek Penilaian", "Sangat Baik (4)", "Baik (3)", "Cukup (2)", "Perlu Bimbingan (1)"],
    aspek.map((item) => [
      item.aspek,
      item.sangatBaik,
      item.baik,
      item.cukup,
      item.perluBimbingan,
    ])
  );
}

export function structuredLkpdToHtml(data: StructuredLkpdData): string {
  const parts: string[] = [];

  /* ---------------- Header ---------------- */
  parts.push(
    `<h1 style="${STYLE.title}">LEMBAR KERJA PESERTA DIDIK (LKPD)</h1>`
  );
  parts.push(
    `<p style="${STYLE.subtitle}">Mata Pelajaran: ${escapeHtml(
      data.identitas.mataPelajaran
    )} &bull; Kelas ${escapeHtml(data.identitas.kelas)} &bull; Kurikulum Merdeka</p>`
  );

  /* ---------------- Identitas siswa ---------------- */
  const titik = "..................................................";
  const isFondasi =
    data.identitas.fase.toLowerCase().includes("fondasi") ||
    data.identitas.jenjang.toLowerCase().includes("paud") ||
    data.identitas.jenjang.toLowerCase().includes("tk");
  const labelPresensi = isFondasi ? "Kelompok" : "No. Presensi";

  parts.push(
    renderTable(
      ["", ""],
      [
        [`Nama Lengkap : ${titik}`, `Kelas / Fase : ${titik}`],
        [`${labelPresensi} : ${titik}`, `Hari, Tanggal : ${titik}`],
      ],
      false
    )
  );

  /* ---------------- A. Tujuan Pembelajaran ---------------- */
  parts.push(`<h2 style="${STYLE.heading}">A. Tujuan Pembelajaran</h2>`);
  parts.push(
    `<ol style="${STYLE.paragraph}">${data.tujuanPembelajaran
      .map((tujuan) => `<li>${escapeHtml(tujuan)}</li>`)
      .join("")}</ol>`
  );

  /* ---------------- B. Petunjuk Belajar ---------------- */
  parts.push(`<h2 style="${STYLE.heading}">B. Petunjuk Belajar</h2>`);
  parts.push(
    `<ol style="${STYLE.paragraph}">${data.petunjukBelajar
      .map((petunjuk) => `<li>${escapeHtml(petunjuk)}</li>`)
      .join("")}</ol>`
  );

  /* ---------------- C. Pojok Literasi ---------------- */
  parts.push(
    `<h2 style="${STYLE.heading}">C. Pojok Literasi: ${escapeHtml(
      data.pojokLiterasi.judul
    )}</h2>`
  );
  if (data.pojokLiterasi.hook) {
    parts.push(
      `<p style="${STYLE.subheading}">${escapeHtml(data.pojokLiterasi.hook)}</p>`
    );
  }
  data.pojokLiterasi.paragraf.forEach((paragraf) => {
    parts.push(`<p style="${STYLE.paragraph}">${escapeHtml(paragraf)}</p>`);
  });
  if (data.pojokLiterasi.contoh.length > 0) {
    parts.push(`<p style="${STYLE.subheading}">Contoh</p>`);
    parts.push(
      `<ul style="${STYLE.paragraph}">${data.pojokLiterasi.contoh
        .map(
          (contoh) =>
            `<li>📌 Contoh: ${escapeHtml(contoh.teks)}${
              contoh.keterangan ? ` &mdash; ${escapeHtml(contoh.keterangan)}` : ""
            }</li>`
        )
        .join("")}</ul>`
    );
  }
  if (data.pojokLiterasi.istilahKunci?.length) {
    parts.push(`<p style="${STYLE.subheading}">Istilah Kunci</p>`);
    parts.push(
      renderTable(
        ["Istilah", "Definisi"],
        data.pojokLiterasi.istilahKunci.map((item) => [
          item.istilah,
          item.definisi,
        ])
      )
    );
  }

  /* ---------------- D-F. Aktivitas ---------------- */
  data.aktivitas.forEach((aktivitas, index) => {
    parts.push(renderAktivitas(aktivitas, sectionLetter(3 + index)));
  });

  /* ---------------- G. Refleksi ---------------- */
  const refleksiLetter = sectionLetter(3 + data.aktivitas.length);
  parts.push(
    `<h2 style="${STYLE.heading}">${refleksiLetter}. Refleksi Pembelajaran</h2>`
  );
  parts.push(`<p style="${STYLE.paragraph}">${escapeHtml(data.refleksi.instruksi)}</p>`);
  parts.push(
    renderTable(
      ["No.", "Pernyataan Pemahaman", ...data.refleksi.skala],
      data.refleksi.pernyataan.map((pernyataan, index) => [
        `${index + 1}.`,
        pernyataan,
        ...data.refleksi.skala.map(() => "[       ]"),
      ])
    )
  );

  /* ---------------- H. Rubrik ---------------- */
  const rubrikLetter = sectionLetter(4 + data.aktivitas.length);
  parts.push(
    `<h2 style="${STYLE.heading}">${rubrikLetter}. Rubrik &amp; Catatan Penilaian Guru</h2>`
  );
  parts.push(`<p style="${STYLE.paragraph}">${escapeHtml(data.rubrik.instruksi)}</p>`);
  parts.push(renderRubrik(data.rubrik.aspek));
  parts.push(`<p style="${STYLE.subheading}">NILAI AKHIR</p>`);
  parts.push(
    `<p style="${STYLE.paragraph}">Skor: ${escapeHtml(data.rubrik.rumusNilai)}</p>`
  );
  parts.push(`<p style="${STYLE.subheading}">CATATAN GURU :</p>`);
  parts.push(answerLines(3));

  /* ---------------- Tanda tangan ---------------- */
  parts.push(
    `<table style="${STYLE.table}"><tr>` +
      `<td style="width:50%;"></td>` +
      `<td style="width:50%;font-size:11pt;vertical-align:top;">` +
      `Mengetahui,<br/>${escapeHtml(
        data.lembarPengesahan.guru.jabatan ||
          `Guru Kelas ${data.identitas.kelas} / ${data.identitas.mataPelajaran}`
      )}<br/><br/><br/><br/>` +
      `( ${escapeHtml(data.lembarPengesahan.guru.nama)} )<br/>` +
      `NIP. ${escapeHtml(data.lembarPengesahan.guru.nip || "-")}` +
      `</td></tr></table>`
  );

  return parts.join("\n");
}
