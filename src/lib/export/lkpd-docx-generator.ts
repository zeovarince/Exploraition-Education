import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import type {
  LkpdAktivitas,
  LkpdPertanyaan,
  LkpdRubrikAspek,
  StructuredLkpdData,
} from "@/types/lkpd";
import { sectionLetter } from "@/constants/template-lkpd";
import {
  COLOR_BORDER_HEX,
  COLOR_PRIMARY_HEX,
  FONT_FAMILY,
  createCell,
  createPara,
  tableBorders,
} from "@/lib/export/docx-helpers";

const BODY_SIZE = 22;
const IDENTITY_BORDER = {
  bottom: {
    style: BorderStyle.SINGLE,
    size: 1,
    color: COLOR_BORDER_HEX,
  },
};
const ANSWER_BORDER = {
  bottom: {
    style: BorderStyle.SINGLE,
    size: 1,
    color: "999999",
  },
};

function isFaseA(data: StructuredLkpdData): boolean {
  return data.identitas.fase.trim().toUpperCase() === "A";
}

function bodySize(data: StructuredLkpdData): number {
  return isFaseA(data) ? 24 : BODY_SIZE;
}

function isPaud(data: StructuredLkpdData): boolean {
  const level = `${data.identitas.jenjang} ${data.identitas.fase}`.toLowerCase();
  return level.includes("paud") || level.includes("tk") || level.includes("fondasi");
}

function labelKelas(data: StructuredLkpdData): string {
  const jenjang = data.identitas.jenjang.trim();
  const isEarlyYears = /paud|tk/i.test(jenjang);
  return isEarlyYears
    ? `Kelas ${data.identitas.kelas} ${jenjang}`.trim()
    : `Kelas ${data.identitas.kelas}`;
}

function sectionTitle(letter: string, title: string, size: number) {
  return createPara(`${letter}. ${title}`, {
    bold: true,
    size: size + 2,
    color: COLOR_PRIMARY_HEX,
    spacingBefore: 180,
    spacingAfter: 80,
    keepNext: true,
  });
}

function answerLines(count: number, size: number): Paragraph[] {
  const safeCount = Math.max(1, Math.min(5, count || 1));
  return Array.from({ length: safeCount }, () =>
    createPara(" ", {
      size,
      spacingBefore: 0,
      spacingAfter: 100,
      border: ANSWER_BORDER,
    }),
  );
}

function cell(text: string, widthPercent: number, size: number, bold = false) {
  return createCell(
    [
      createPara(text || " ", {
        size,
        bold,
        spacingBefore: 35,
        spacingAfter: 35,
      }),
    ],
    { widthPercent, bold },
  );
}

function buildIdentityTable(data: StructuredLkpdData, size: number): Table {
  const fields = isPaud(data)
    ? [
        "Nama Lengkap:",
        "Kelas / Fase:",
        "Kelompok:",
        "Hari, Tanggal:",
      ]
    : [
        "Nama Lengkap:",
        "Kelas / Fase:",
        "No. Presensi:",
        "Hari, Tanggal:",
      ];

  const rows = [0, 1].map((rowIndex) =>
    new TableRow({
      cantSplit: true,
      height: { value: 520, rule: HeightRule.ATLEAST },
      children: [0, 1].map((columnIndex) => {
        const label = fields[rowIndex * 2 + columnIndex];
        return createCell(
          [
            createPara(`${label} `, {
              size,
              spacingBefore: 100,
              spacingAfter: 120,
              border: IDENTITY_BORDER,
            }),
          ],
          { widthPercent: 50 },
        );
      }),
    }),
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows,
  });
}

function buildTextTable(
  headers: string[],
  rows: string[][],
  size: number,
  minimumRowHeight = 360,
): Table {
  const columnWidth = Math.floor(100 / headers.length);
  const widths = headers.map((_, index) =>
    index === headers.length - 1
      ? 100 - columnWidth * (headers.length - 1)
      : columnWidth,
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: headers.map((header, index) =>
          createCell(
            [
              createPara(header, {
                size: size - 2,
                bold: true,
                spacingBefore: 35,
                spacingAfter: 35,
              }),
            ],
            {
              widthPercent: widths[index],
              shadingColor: "F0ECE4",
              verticalAlign: VerticalAlign.CENTER,
            },
          ),
        ),
      }),
      ...rows.map(
        (row) =>
          new TableRow({
            cantSplit: true,
            height: { value: minimumRowHeight, rule: HeightRule.ATLEAST },
            children: headers.map((_, index) =>
              cell(row[index] ?? "", widths[index], size - 2),
            ),
          }),
      ),
    ],
  });
}

function questionContent(
  question: LkpdPertanyaan,
  index: number,
  size: number,
): Paragraph[] {
  const paragraphs = [
    createPara(`${question.nomor ?? index + 1}. ${question.teks}`, {
      size,
      spacingBefore: 90,
      spacingAfter: 30,
      keepNext: true,
    }),
  ];

  if (question.tipeJawaban === "pilihan_ganda") {
    for (const [optionIndex, option] of (question.opsi ?? []).entries()) {
      paragraphs.push(
        createPara(`${String.fromCharCode(65 + optionIndex)}. ${option}`, {
          size,
          spacingBefore: 0,
          spacingAfter: 20,
        }),
      );
    }
    paragraphs.push(
      createPara("Jawaban: [    ]", {
        size,
        spacingBefore: 20,
        spacingAfter: 80,
      }),
    );
  } else if (question.tipeJawaban === "centang") {
    paragraphs.push(
      createPara("[    ]", { size, spacingBefore: 20, spacingAfter: 80 }),
    );
  } else {
    paragraphs.push(
      ...answerLines(
        question.tipeJawaban === "isian_singkat"
          ? 1
          : question.barisJawaban ?? 2,
        size,
      ),
    );
  }

  return paragraphs;
}

function activityContent(
  activity: LkpdAktivitas,
  index: number,
  data: StructuredLkpdData,
): Array<Paragraph | Table> {
  const size = bodySize(data);
  const content: Array<Paragraph | Table> = [
    sectionTitle(sectionLetter(3 + index), activity.judul, size),
    createPara(activity.instruksi, {
      size,
      spacingAfter: 80,
      keepNext: Boolean(
        activity.stimulus ||
          activity.alatBahan?.length ||
          activity.langkahKerja?.length ||
          activity.pertanyaan?.length ||
          activity.tabel ||
          activity.kataKunci?.length,
      ),
    }),
  ];

  if (activity.stimulus) {
    if (activity.stimulus.judul) {
      content.push(
        createPara(activity.stimulus.judul, {
          size,
          bold: true,
          spacingBefore: 40,
          spacingAfter: 20,
          keepNext: true,
        }),
      );
    }
    content.push(
      ...activity.stimulus.paragraf.map((paragraph) =>
        createPara(paragraph, {
          size,
          spacingAfter: 60,
          keepLines: true,
        }),
      ),
    );
  }

  if (activity.alatBahan?.length) {
    content.push(
      createPara("Alat dan Bahan", {
        size,
        bold: true,
        spacingBefore: 70,
        spacingAfter: 20,
        keepNext: true,
      }),
      ...activity.alatBahan.map((item, itemIndex) =>
        createPara(`${itemIndex + 1}. ${item}`, { size, spacingAfter: 20 }),
      ),
    );
  }

  if (activity.langkahKerja?.length) {
    content.push(
      createPara("Langkah Kerja", {
        size,
        bold: true,
        spacingBefore: 70,
        spacingAfter: 20,
        keepNext: true,
      }),
      ...activity.langkahKerja.map((item, itemIndex) =>
        createPara(`${itemIndex + 1}. ${item}`, { size, spacingAfter: 20 }),
      ),
    );
  }

  if (activity.kataKunci?.length) {
    content.push(
      createPara("Kata Kunci", {
        size,
        bold: true,
        spacingBefore: 70,
        spacingAfter: 20,
        keepNext: true,
      }),
    );
    for (const [keywordIndex, keyword] of activity.kataKunci.entries()) {
      content.push(
        createPara(
          `${keywordIndex + 1}. ${keyword.kata}${keyword.jenisDiharapkan ? ` (${keyword.jenisDiharapkan})` : ""}`,
          { size, spacingAfter: 20, keepNext: true },
        ),
        createPara("Kalimat saya:", {
          size,
          spacingAfter: 30,
          keepNext: true,
        }),
        ...answerLines(1, size),
      );
    }
  }

  if (activity.pertanyaan?.length) {
    activity.pertanyaan.forEach((question, questionIndex) => {
      content.push(
        ...questionContent(question, questionIndex, size),
      );
    });
  }

  if (activity.tabel) {
    const tableRows = [...activity.tabel.baris];
    const blankRows = Math.max(
      0,
      Math.min(activity.tabel.barisKosongTambahan ?? 0, 20),
    );
    for (let row = 0; row < blankRows; row += 1) {
      tableRows.push(activity.tabel.kolom.map(() => ""));
    }
    content.push(
      buildTextTable(activity.tabel.kolom, tableRows, size, 500),
    );
  }

  return content;
}

function rubricRow(aspect: LkpdRubrikAspek, size: number, paud: boolean) {
  const descriptors = paud
    ? [aspect.perluBimbingan, aspect.cukup, aspect.baik, aspect.sangatBaik]
    : [aspect.sangatBaik, aspect.baik, aspect.cukup, aspect.perluBimbingan];
  const values = [aspect.aspek, ...descriptors];
  const widths = [22, 19, 19, 19, 21];

  return new TableRow({
    cantSplit: true,
    children: values.map((value, index) =>
      createCell(
        [
          createPara(value || " ", {
            size: size - 3,
            bold: index === 0,
            spacingBefore: 35,
            spacingAfter: 35,
          }),
        ],
        { widthPercent: widths[index], verticalAlign: VerticalAlign.TOP },
      ),
    ),
  });
}

function buildRubricTable(data: StructuredLkpdData, size: number): Table {
  const paud = isPaud(data);
  const headers = paud
    ? ["Aspek", "BB", "MB", "BSH", "BSB"]
    : [
        "Aspek",
        "Sangat Baik (4)",
        "Baik (3)",
        "Cukup (2)",
        "Perlu Bimbingan (1)",
      ];
  const widths = [22, 19, 19, 19, 21];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: headers.map((header, index) =>
          createCell(
            [
              createPara(header, {
                size: size - 3,
                bold: true,
                spacingBefore: 35,
                spacingAfter: 35,
              }),
            ],
            {
              widthPercent: widths[index],
              shadingColor: "F0ECE4",
              verticalAlign: VerticalAlign.CENTER,
            },
          ),
        ),
      }),
      ...data.rubrik.aspek.map((aspect) => rubricRow(aspect, size, paud)),
    ],
  });
}

function buildSignature(data: StructuredLkpdData, size: number): Paragraph[] {
  const locationDate = data.lembarPengesahan.kotaTanggal?.trim();
  const teacher = data.lembarPengesahan.guru;
  const position =
    teacher.jabatan?.trim() ||
    `Guru Kelas ${data.identitas.kelas} / ${data.identitas.mataPelajaran}`;

  return [
    createPara(locationDate || "...................., ....................", {
      size,
      align: AlignmentType.RIGHT,
      spacingBefore: 120,
      spacingAfter: 20,
      keepNext: true,
    }),
    createPara("Mengetahui,", {
      size,
      align: AlignmentType.RIGHT,
      spacingAfter: 10,
      keepNext: true,
    }),
    createPara(position, {
      size,
      align: AlignmentType.RIGHT,
      spacingAfter: 10,
      keepNext: true,
    }),
    createPara(" ", {
      size,
      align: AlignmentType.RIGHT,
      spacingBefore: 420,
      spacingAfter: 20,
      keepNext: true,
    }),
    createPara(teacher.nama || data.identitas.namaPenyusun || "Nama Guru", {
      size,
      bold: true,
      align: AlignmentType.RIGHT,
      spacingAfter: 10,
      keepNext: true,
    }),
    createPara(`NIP. ${teacher.nip || "........................"}`, {
      size,
      align: AlignmentType.RIGHT,
    }),
  ];
}

export async function generateDocxLkpd(
  data: StructuredLkpdData,
  options?: { includePageNumbers?: boolean },
): Promise<Buffer> {
  const size = bodySize(data);
  const aktivitas = data.aktivitas ?? [];
  const classLabel = labelKelas(data);
  const literacy = data.pojokLiterasi;
  const children: Array<Paragraph | Table> = [
    createPara("LEMBAR KERJA PESERTA DIDIK (LKPD)", {
      bold: true,
      size: 32,
      align: AlignmentType.CENTER,
      spacingBefore: 0,
      spacingAfter: 60,
      keepNext: true,
    }),
    createPara(
      `${data.identitas.mataPelajaran} • ${classLabel} • Kurikulum Merdeka`,
      {
        size: 22,
        align: AlignmentType.CENTER,
        spacingBefore: 0,
        spacingAfter: 150,
      },
    ),
    buildIdentityTable(data, size),
    sectionTitle("A", "Tujuan Pembelajaran", size),
    ...data.tujuanPembelajaran.map((item, index) =>
      createPara(`${index + 1}. ${item}`, { size, spacingAfter: 30 }),
    ),
    sectionTitle("B", "Petunjuk Belajar", size),
    ...data.petunjukBelajar.map((item, index) =>
      createPara(`${index + 1}. ${item}`, { size, spacingAfter: 30 }),
    ),
    sectionTitle("C", `Pojok Literasi: ${literacy.judul}`, size),
  ];

  if (literacy.hook) {
    children.push(
      createPara(literacy.hook, {
        size,
        bold: true,
        spacingAfter: 50,
        keepNext: true,
      }),
    );
  }
  children.push(
    ...literacy.paragraf.map((paragraph) =>
      createPara(paragraph, { size, spacingAfter: 60, keepLines: true }),
    ),
  );

  if (literacy.contoh.length) {
    children.push(
      createPara("Contoh", {
        size,
        bold: true,
        spacingBefore: 50,
        spacingAfter: 20,
        keepNext: true,
      }),
      ...literacy.contoh.map((example, index) =>
        createPara(
          `${index + 1}. ${example.teks}${example.keterangan ? ` — ${example.keterangan}` : ""}`,
          { size, spacingAfter: 30 },
        ),
      ),
    );
  }

  if (literacy.istilahKunci?.length) {
    children.push(
      createPara("Istilah Kunci", {
        size,
        bold: true,
        spacingBefore: 50,
        spacingAfter: 30,
        keepNext: true,
      }),
      buildTextTable(
        ["Istilah", "Definisi"],
        literacy.istilahKunci.map((item) => [item.istilah, item.definisi]),
        size,
      ),
    );
  }

  aktivitas.forEach((activity, index) => {
    children.push(...activityContent(activity, index, data));
  });

  const reflectionLetter = sectionLetter(3 + aktivitas.length);
  const paud = isPaud(data);
  children.push(
    sectionTitle(reflectionLetter, "Refleksi Pembelajaran", size),
    createPara(data.refleksi.instruksi, {
      size,
      spacingAfter: 50,
      keepNext: true,
    }),
    buildTextTable(
      ["No.", "Pernyataan Pemahaman", ...data.refleksi.skala],
      data.refleksi.pernyataan.map((statement, index) => [
        String(index + 1),
        statement,
        ...data.refleksi.skala.map(() => "[    ]"),
      ]),
      size,
      430,
    ),
    sectionTitle(
      sectionLetter(4 + aktivitas.length),
      "Rubrik & Catatan Penilaian Guru",
      size,
    ),
    createPara(data.rubrik.instruksi, {
      size,
      spacingAfter: 50,
      keepNext: true,
    }),
    buildRubricTable(data, size),
    createPara(
      paud
        ? "CAPAIAN PERKEMBANGAN: [  ] BB  [  ] MB  [  ] BSH  [  ] BSB"
        : `NILAI AKHIR: ________ / ${data.rubrik.skorMaks}`,
      {
      size,
      bold: true,
      spacingBefore: 120,
      spacingAfter: 80,
      keepNext: true,
      },
    ),
    createPara("CATATAN GURU:", {
      size,
      bold: true,
      spacingBefore: 60,
      spacingAfter: 20,
      keepNext: true,
    }),
    ...answerLines(4, size),
    ...buildSignature(data, size),
  );

  const footer =
    options?.includePageNumbers === false
      ? undefined
      : new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: "Halaman ", font: FONT_FAMILY, size: 18 }),
                new TextRun({ children: [PageNumber.CURRENT] }),
              ],
            }),
          ],
        });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: {
              top: 1418,
              right: 1134,
              bottom: 1134,
              left: 1418,
            },
          },
        },
        footers: footer ? { default: footer } : undefined,
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
