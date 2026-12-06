// Data uji bersama untuk suite asesmen. Tidak memuat data pengguna nyata.

export function modulEkosistem() {
  return {
    informasiUmum: {
      namaPenyusun: "Guru Uji",
      namaInstitusi: "SMP Uji",
      mataPelajaran: "IPA",
      tahunPenyusunan: "2026",
      jenjangSekolah: "SMP",
      fase: "D",
      kelas: "VII",
      alokasiWaktu: "2 x 40 menit",
    },
    tujuanPembelajaran: {
      faseCP: "Peserta didik mengidentifikasi interaksi antarmakhluk hidup dan lingkungannya.",
      elemenCP: ["Pemahaman IPA"],
      tujuan: [
        "Peserta didik dapat menjelaskan komponen biotik dan abiotik dalam ekosistem.",
        "Peserta didik dapat menyusun rantai makanan sederhana.",
      ],
      pertanyaanPemantik: ["Mengapa ikan di kolam membutuhkan tumbuhan air?"],
      lingkunganBelajar: "Kelas dan halaman sekolah",
    },
    profilPelajarPancasila: ["Bernalar kritis"],
    materiAlatBahan: {
      materiUtama:
        "Ekosistem adalah kesatuan interaksi antara komponen biotik dan abiotik. Komponen biotik meliputi produsen, konsumen, dan pengurai. Komponen abiotik meliputi air, tanah, cahaya matahari, dan suhu. Rantai makanan menggambarkan perpindahan energi dari produsen ke konsumen tingkat berikutnya.",
      sumberBelajar: ["Buku IPA Kelas VII"],
      fasilitas: ["Proyektor"],
    },
    modelPembelajaran: { namaModel: "Discovery Learning", kodeModel: "dl", fokus: "Penemuan", metode: ["Diskusi"] },
    kegiatanPembelajaran: {
      pendahuluan: ["Guru menyapa peserta didik."],
      inti: [
        {
          tahapSintaks: "Stimulasi",
          aktivitasGuru: "Guru menayangkan video kolam ikan.",
          aktivitasSiswa: "Peserta didik mengamati produsen dan konsumen di kolam.",
        },
        {
          tahapSintaks: "Pengumpulan data",
          aktivitasGuru: "Guru membagikan lembar pengamatan.",
          aktivitasSiswa: "Peserta didik mencatat komponen biotik dan abiotik di halaman sekolah.",
        },
      ],
      penutup: ["Refleksi bersama."],
    },
    asesmen: {
      targetPenilaian: "Pemahaman ekosistem",
      jenisAsesmen: ["Formatif"],
      kriteriaKetercapaian: "Peserta didik dapat menyebutkan minimal tiga komponen biotik.",
      caraPenilaian: "Tes tertulis",
      rubrik: [{ aspek: "Ketepatan konsep", skorMaks: 4, kriteria: "Menjelaskan komponen ekosistem dengan benar." }],
    },
    refleksi: { refleksiGuru: ["Apakah tujuan tercapai?"], refleksiSiswa: ["Apa yang saya pelajari?"] },
    daftarPustaka: ["Kemendikbudristek. 2022. IPA Kelas VII."],
    pengayaanRemedial: {
      pengayaan: "Peserta didik membuat jaring-jaring makanan ekosistem sawah.",
      remedial: "Peserta didik mengulang identifikasi komponen biotik dengan gambar.",
    },
    lembarPengesahan: {
      kepalaSekolah: { nama: "Kepala Uji", nip: "-" },
      guruPengajar: { nama: "Guru Uji", nip: "-" },
    },
  };
}

export function lkpdPencemaranAir() {
  return {
    jenis: "latihan",
    modePengerjaan: "kelompok",
    identitas: {
      namaPenyusun: "Guru Uji",
      namaInstitusi: "SMP Uji",
      mataPelajaran: "IPA",
      jenjang: "SMP",
      fase: "D",
      kelas: "VII",
      materi: "Pencemaran Air",
      alokasiWaktu: "2 x 40 menit",
      tahunPenyusunan: "2026",
      semester: "Ganjil",
    },
    tujuanPembelajaran: [
      "Peserta didik dapat menjelaskan penyebab pencemaran air.",
      "Peserta didik dapat mengusulkan upaya mengurangi pencemaran air.",
    ],
    petunjukBelajar: ["Bacalah teks dengan saksama."],
    pojokLiterasi: {
      judul: "Sungai yang Berubah Warna",
      hook: "Pernahkah kamu melihat sungai berbusa?",
      paragraf: [
        "Pencemaran air terjadi ketika limbah rumah tangga, limbah industri, dan pupuk pertanian masuk ke sungai. Limbah deterjen menyebabkan busa dan menurunkan kadar oksigen terlarut.",
        "Pupuk berlebih memicu eutrofikasi, yaitu ledakan pertumbuhan alga yang menutupi permukaan air sehingga ikan kekurangan oksigen.",
      ],
      contoh: [{ teks: "Sungai berbusa di dekat permukiman", keterangan: "Akibat limbah deterjen" }],
      istilahKunci: [{ istilah: "Eutrofikasi", definisi: "Pengayaan nutrien berlebih pada perairan." }],
    },
    aktivitas: [
      {
        id: "a1",
        judul: "Menganalisis Sumber Pencemar",
        tipe: "tabel_analisis",
        instruksi: "Identifikasi sumber pencemar air di sekitar sekolah.",
        stimulus: { paragraf: ["Amati saluran air di belakang kantin sekolah."] },
        pertanyaan: [{ nomor: 1, teks: "Apa dampak limbah deterjen bagi ikan?", tipeJawaban: "uraian" }],
      },
    ],
    refleksi: { instruksi: "Isi refleksi.", pernyataan: ["Saya memahami pencemaran air."], skala: ["Ya", "Tidak"] },
    rubrik: {
      instruksi: "Gunakan rubrik berikut.",
      aspek: [
        {
          aspek: "Analisis sumber pencemar",
          sangatBaik: "Menyebutkan tiga sumber pencemar dengan dampaknya.",
          baik: "Menyebutkan dua sumber pencemar.",
          cukup: "Menyebutkan satu sumber pencemar.",
          perluBimbingan: "Belum dapat menyebutkan sumber pencemar.",
        },
      ],
      skorMaks: 100,
      rumusNilai: "(skor / skor maksimum) x 100",
    },
    lembarPengesahan: { guru: { nama: "Guru Uji", nip: "-" } },
  };
}

/** Item AI valid untuk satu slot manifest (dipakai mock LLM). */
export function makeAiItem(slot, tag = "") {
  const base = {
    slotIndex: slot.slotIndex,
    prompt: `Soal ${slot.number}${tag}: berdasarkan materi ${slot.chapter}, ${slot.indicator}?`,
    options: [],
    pairs: [],
    answerKey: "",
    rubric: [],
    sourceRefs: ["S1"],
  };
  if (slot.kind === "pg" || slot.kind === "pg_kompleks") {
    base.options = ["A", "B", "C", "D"].map((label, index) => ({
      label,
      text: `Pilihan ${label} untuk soal ${slot.number}${tag}`,
      isCorrect: slot.kind === "pg" ? index === 1 : index < 2,
    }));
  } else if (slot.kind === "menjodohkan") {
    base.pairs = [1, 2, 3].map((n) => ({ left: `Istilah ${n} soal ${slot.number}`, right: `Makna ${n} soal ${slot.number}` }));
  } else {
    base.answerKey = `Jawaban yang diharapkan untuk soal ${slot.number}${tag}.`;
    base.rubric = [
      { criterion: "Ketepatan konsep", points: 5 },
      { criterion: "Kelengkapan alasan", points: 5 },
      { criterion: "Kejelasan bahasa", points: 5 },
    ];
  }
  return base;
}

export function aiBatchJson(slots, tag = "") {
  return JSON.stringify({ items: slots.map((slot) => makeAiItem(slot, tag)) });
}

export function rows(spec) {
  return spec.map(([chapter, indicator, counts], index) => ({
    id: "row-" + index,
    chapter,
    indicator,
    counts: { pg: 0, pg_kompleks: 0, menjodohkan: 0, esai: 0, ...counts },
  }));
}
