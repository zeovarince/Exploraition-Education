"use client";

import type {
  LkpdAktivitas,
  LkpdPertanyaan,
  LkpdRubrikAspek,
  StructuredLkpdData,
} from "@/types/lkpd";
import { LKPD_JENIS, sectionLetter } from "@/constants/template-lkpd";

interface LkpdPreviewProps {
  data: StructuredLkpdData;
}

const SERIF = '"Times New Roman", Times, serif';

function SectionHeading({
  letter,
  title,
}: {
  letter: string;
  title: string;
}) {
  return (
    <div className="mt-6 mb-2 flex items-baseline gap-2 border-b border-[#1a1917]/50 pb-1">
      <span className="font-bold text-[14px]">{letter}.</span>
      <h3 className="font-bold text-[14px] uppercase tracking-[0.02em]">
        {title}
      </h3>
    </div>
  );
}

function AnswerLines({ count = 2 }: { count?: number }) {
  const safeCount = Math.max(1, Math.min(5, count || 1));

  return (
    <div className="mt-2">
      {Array.from({ length: safeCount }).map((_, index) => (
        <div
          key={index}
          className="h-7 border-b border-dotted border-[#9a948a]"
        />
      ))}
    </div>
  );
}

function PilihanGanda({ pertanyaan }: { pertanyaan: LkpdPertanyaan }) {
  const opsi = pertanyaan.opsi ?? [];
  if (opsi.length === 0) return <AnswerLines count={pertanyaan.barisJawaban} />;

  return (
    <ul className="mt-1.5 space-y-1 pl-1">
      {opsi.map((item, index) => (
        <li key={index} className="flex items-start gap-2 text-[13px]">
          <span className="shrink-0 font-semibold">
            {String.fromCharCode(65 + index)}.
          </span>
          <span>{item}</span>
        </li>
      ))}
      <li className="pt-1 text-[12px] text-[#444340]">
        Jawaban: <span className="inline-block w-24 border-b border-dotted border-[#9a948a]">&nbsp;</span>
      </li>
    </ul>
  );
}

function AktivitasBlock({
  aktivitas,
  letter,
}: {
  aktivitas: LkpdAktivitas;
  letter: string;
}) {
  const kolom = aktivitas.tabel?.kolom ?? [];
  const baris = aktivitas.tabel?.baris ?? [];
  const barisKosong = aktivitas.tabel?.barisKosongTambahan ?? 0;

  return (
    <section className="mt-6 break-inside-avoid">
      <SectionHeading letter={letter} title={aktivitas.judul} />

      <p className="text-[13px] italic text-[#2a2926]">{aktivitas.instruksi}</p>

      {aktivitas.stimulus && (
        <div className="mt-2 border-l-[3px] border-[#2a7d6e] bg-[#f5f5f2] px-3 py-2">
          {aktivitas.stimulus.judul && (
            <p className="font-semibold text-[13px] mb-1">
              {aktivitas.stimulus.judul}
            </p>
          )}
          {aktivitas.stimulus.paragraf.map((paragraf, index) => (
            <p
              key={index}
              className="text-[13px] leading-relaxed text-justify mb-1.5 last:mb-0"
            >
              {paragraf}
            </p>
          ))}
        </div>
      )}

      {aktivitas.alatBahan && aktivitas.alatBahan.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-[13px]">Alat dan Bahan:</p>
          <ul className="list-disc pl-5 text-[13px]">
            {aktivitas.alatBahan.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {aktivitas.langkahKerja && aktivitas.langkahKerja.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-[13px]">Langkah Kerja:</p>
          <ol className="list-decimal pl-5 text-[13px] space-y-0.5">
            {aktivitas.langkahKerja.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ol>
        </div>
      )}

      {aktivitas.kataKunci && aktivitas.kataKunci.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-[13px]">Kata Kunci:</p>
          <ol className="list-decimal pl-5 text-[13px] space-y-1">
            {aktivitas.kataKunci.map((kata, index) => (
              <li key={index}>
                <span className="font-semibold">{kata.kata}</span>
                {kata.jenisDiharapkan ? (
                  <span className="italic">
                    {" "}
                    (jenis yang diharapkan: {kata.jenisDiharapkan})
                  </span>
                ) : null}
                <span className="block text-[12px] text-[#444340] mt-0.5">
                  Kalimat saya :
                </span>
                <AnswerLines count={1} />
              </li>
            ))}
          </ol>
        </div>
      )}

      {aktivitas.pertanyaan && aktivitas.pertanyaan.length > 0 && (
        <ol className="mt-2 space-y-3">
          {aktivitas.pertanyaan.map((pertanyaan, index) => (
            <li key={index} className="text-[13px] break-inside-avoid">
              <div className="flex items-start gap-2">
                <span className="font-semibold shrink-0">
                  {pertanyaan.nomor ?? index + 1}.
                </span>
                <span>{pertanyaan.teks}</span>
              </div>

              <div className="ml-5">
                {pertanyaan.tipeJawaban === "pilihan_ganda" ? (
                  <PilihanGanda pertanyaan={pertanyaan} />
                ) : pertanyaan.tipeJawaban === "centang" ? (
                  <p className="mt-1 text-[13px]">
                    <span className="inline-block h-4 w-4 border border-[#1a1917] align-middle mr-1.5" />
                    <span className="text-[12px] text-[#444340]">
                      (centang bila sesuai)
                    </span>
                  </p>
                ) : pertanyaan.tipeJawaban === "isian_singkat" ? (
                  <div className="mt-2 border-b border-dotted border-[#9a948a] h-6" />
                ) : (
                  <AnswerLines count={pertanyaan.barisJawaban ?? 2} />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {kolom.length > 0 && (
        <table className="mt-3 w-full border-collapse text-[12px]">
          <thead>
            <tr>
              {kolom.map((judul, index) => (
                <th
                  key={index}
                  className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold"
                >
                  {judul}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {kolom.map((_, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="border border-[#1a1917] px-2 py-1.5 align-top min-h-[28px]"
                  >
                    {row[cellIndex] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
            {Array.from({ length: barisKosong }).map((_, rowIndex) => (
              <tr key={`kosong-${rowIndex}`}>
                {kolom.map((_, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="border border-[#1a1917] px-2 py-1.5 h-7"
                  >
                    &nbsp;
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function RubrikRow({ aspek }: { aspek: LkpdRubrikAspek }) {
  return (
    <tr>
      <td className="border border-[#1a1917] px-2 py-1.5 font-semibold align-top">
        {aspek.aspek}
      </td>
      <td className="border border-[#1a1917] px-2 py-1.5 align-top">
        {aspek.sangatBaik}
      </td>
      <td className="border border-[#1a1917] px-2 py-1.5 align-top">
        {aspek.baik}
      </td>
      <td className="border border-[#1a1917] px-2 py-1.5 align-top">
        {aspek.cukup}
      </td>
      <td className="border border-[#1a1917] px-2 py-1.5 align-top">
        {aspek.perluBimbingan}
      </td>
      <td className="border border-[#1a1917] px-2 py-1.5 align-middle text-center w-14">
        &nbsp;
      </td>
    </tr>
  );
}

export default function LkpdPreview({ data }: LkpdPreviewProps) {
  const aktivitas = data.aktivitas ?? [];
  const jenisLabel =
    LKPD_JENIS.find((item) => item.id === data.jenis)?.label || "Latihan";
  const modeLabel =
    data.modePengerjaan === "kelompok" ? "Kelompok" : "Individu";

  const refleksiLetter = sectionLetter(3 + aktivitas.length);
  const rubrikLetter = sectionLetter(4 + aktivitas.length);

  const pojok = data.pojokLiterasi;
  const rubrik = data.rubrik;
  const guru = data.lembarPengesahan?.guru;

  return (
    <div
      id="lkpd-print-area"
      className="bg-white text-[#1a1917] px-8 py-9 sm:px-12 sm:py-11"
      style={{ fontFamily: SERIF }}
    >
      {/* Kop dokumen */}
      <div className="text-center border-b-[3px] border-double border-[#1a1917] pb-3">
        <p className="text-[11px] uppercase tracking-[0.18em]">
          {data.identitas.namaInstitusi}
        </p>
        <h1 className="text-[19px] sm:text-[21px] font-bold uppercase tracking-wide mt-1">
          Lembar Kerja Peserta Didik
        </h1>
        <h2 className="text-[15px] font-semibold mt-1">
          {data.identitas.materi}
        </h2>
        <p className="text-[11px] mt-1">
          {data.identitas.mataPelajaran} &middot; Kelas{" "}
          {data.identitas.kelas} &middot; Fase {data.identitas.fase} &middot;{" "}
          {data.identitas.alokasiWaktu}
        </p>
        <p className="text-[10px] uppercase tracking-wide mt-0.5">
          {jenisLabel} &middot; {modeLabel}
        </p>
      </div>

      {/* Identitas peserta didik */}
      <table className="w-full mt-4 text-[12px] border-collapse">
        <tbody>
          <tr>
            <td className="w-[18%] py-0.5 align-bottom">Nama</td>
            <td className="w-[4%] py-0.5 align-bottom">:</td>
            <td className="w-[38%] py-0.5 align-bottom border-b border-dotted border-[#9a948a]">
              &nbsp;
            </td>
            <td className="w-[16%] py-0.5 pl-4 align-bottom">Kelas</td>
            <td className="w-[4%] py-0.5 align-bottom">:</td>
            <td className="py-0.5 align-bottom border-b border-dotted border-[#9a948a]">
              {data.identitas.kelas}
            </td>
          </tr>
          <tr>
            <td className="py-0.5 align-bottom">No. Presensi</td>
            <td className="py-0.5 align-bottom">:</td>
            <td className="py-0.5 align-bottom border-b border-dotted border-[#9a948a]">
              &nbsp;
            </td>
            <td className="py-0.5 pl-4 align-bottom">Hari, Tanggal</td>
            <td className="py-0.5 align-bottom">:</td>
            <td className="py-0.5 align-bottom border-b border-dotted border-[#9a948a]">
              &nbsp;
            </td>
          </tr>
        </tbody>
      </table>

      {/* A. Tujuan Pembelajaran */}
      <SectionHeading letter="A" title="Tujuan Pembelajaran" />
      <ol className="list-decimal pl-5 text-[13px] space-y-1">
        {data.tujuanPembelajaran.map((tujuan, index) => (
          <li key={index} className="leading-relaxed">
            {tujuan}
          </li>
        ))}
      </ol>

      {/* B. Petunjuk Belajar */}
      <SectionHeading letter="B" title="Petunjuk Belajar" />
      <ol className="list-decimal pl-5 text-[13px] space-y-1">
        {data.petunjukBelajar.map((petunjuk, index) => (
          <li key={index} className="leading-relaxed">
            {petunjuk}
          </li>
        ))}
      </ol>

      {/* C. Pojok Literasi */}
      {pojok && (
        <>
          <SectionHeading letter="C" title="Pojok Literasi" />
          {pojok.hook && (
            <p className="text-[12px] font-bold mt-1">{pojok.hook}</p>
          )}
          <h4 className="text-[14px] font-semibold mt-1">{pojok.judul}</h4>
          {pojok.paragraf.map((paragraf, index) => (
            <p
              key={index}
              className="text-[13px] leading-relaxed text-justify mt-1.5"
            >
              {paragraf}
            </p>
          ))}

          {pojok.contoh.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {pojok.contoh.map((contoh, index) => (
                <p key={index} className="text-[13px] leading-relaxed">
                  <span className="font-bold">📌 Contoh:</span>{" "}
                  <span>{contoh.teks}</span>
                  {contoh.keterangan && (
                    <span className="italic text-[#2a2926]">
                      {" "}
                      ({contoh.keterangan})
                    </span>
                  )}
                </p>
              ))}
            </div>
          )}

          {pojok.istilahKunci && pojok.istilahKunci.length > 0 && (
            <div className="mt-3">
              <p className="text-[12px] font-bold uppercase tracking-wide">
                Istilah Kunci
              </p>
              <dl className="mt-1 text-[12px]">
                {pojok.istilahKunci.map((istilah, index) => (
                  <div
                    key={index}
                    className="flex gap-2 leading-relaxed py-0.5 border-b border-dotted border-[#d8d2c7] last:border-b-0"
                  >
                    <dt className="font-semibold min-w-[120px]">
                      {istilah.istilah}
                    </dt>
                    <dd className="flex-1">{istilah.definisi}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}

      {/* D.. Aktivitas */}
      {aktivitas.map((item, index) => (
        <AktivitasBlock
          key={item.id || index}
          aktivitas={item}
          letter={sectionLetter(3 + index)}
        />
      ))}

      {/* Refleksi */}
      <SectionHeading
        letter={refleksiLetter}
        title="Refleksi Pembelajaran"
      />
      <p className="text-[13px] leading-relaxed">{data.refleksi.instruksi}</p>
      <table className="mt-2 w-full border-collapse text-[12px]">
        <thead>
          <tr>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-left font-semibold">
              Pernyataan
            </th>
            {data.refleksi.skala.map((skala, index) => (
              <th
                key={index}
                className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold w-[16%]"
              >
                {skala}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.refleksi.pernyataan.map((pernyataan, rowIndex) => (
            <tr key={rowIndex}>
              <td className="border border-[#1a1917] px-2 py-1.5 align-top">
                {pernyataan}
              </td>
              {data.refleksi.skala.map((_, cellIndex) => (
                <td
                  key={cellIndex}
                  className="border border-[#1a1917] px-2 py-1.5 text-center align-middle"
                >
                  <span className="inline-block h-4 w-4 border border-[#1a1917]" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Rubrik */}
      <SectionHeading
        letter={rubrikLetter}
        title="Rubrik dan Catatan Penilaian Guru"
      />
      <p className="text-[13px] leading-relaxed">{rubrik.instruksi}</p>
      <table className="mt-2 w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-left font-semibold w-[18%]">
              Aspek
            </th>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold">
              Sangat Baik (4)
            </th>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold">
              Baik (3)
            </th>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold">
              Cukup (2)
            </th>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold">
              Perlu Bimbingan (1)
            </th>
            <th className="border border-[#1a1917] bg-[#ece7dc] px-2 py-1.5 text-center font-semibold w-[9%]">
              Skor
            </th>
          </tr>
        </thead>
        <tbody>
          {rubrik.aspek.map((aspek, index) => (
            <RubrikRow key={index} aspek={aspek} />
          ))}
          <tr>
            <td
              colSpan={5}
              className="border border-[#1a1917] px-2 py-1.5 text-right font-semibold bg-[#f5f2eb]"
            >
              Skor Maksimum
            </td>
            <td className="border border-[#1a1917] px-2 py-1.5 text-center font-bold bg-[#f5f2eb]">
              {rubrik.skorMaks}
            </td>
          </tr>
          <tr>
            <td
              colSpan={5}
              className="border border-[#1a1917] px-2 py-1.5 text-right font-semibold bg-[#f5f2eb]"
            >
              Nilai Akhir ({rubrik.rumusNilai})
            </td>
            <td className="border border-[#1a1917] px-2 py-1.5 text-center">
              &nbsp;
            </td>
          </tr>
        </tbody>
      </table>

      <div className="mt-3">
        <p className="text-[12px] font-semibold">Catatan Guru:</p>
        <AnswerLines count={3} />
      </div>

      {/* Pengesahan */}
      <div className="mt-7 flex justify-end break-inside-avoid">
        <div className="text-center text-[12px] w-[240px]">
          <p>
            {data.lembarPengesahan?.kotaTanggal ||
              "...................., ...................."}
          </p>
          <p className="mt-0.5">
            {guru?.jabatan ||
              `Guru Kelas ${data.identitas.kelas} / ${data.identitas.mataPelajaran}`}
            ,
          </p>
          <div className="h-16" />
          <p className="font-semibold underline decoration-1 underline-offset-2">
            {guru?.nama || data.identitas.namaPenyusun}
          </p>
          <p>NIP. {guru?.nip || "-"}</p>
        </div>
      </div>

      <p className="mt-6 text-[10px] text-[#6b6862] text-center">
        Disusun dengan Modulin &middot; {data.identitas.tahunPenyusunan}
      </p>
    </div>
  );
}
