import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./helpers/load-ts.mjs";

const {
  normalizeValidUuid,
  resolveRequestedModuleId,
  decideModuleSaveAction,
  withCanonicalModuleId,
} = await importTs("src/lib/modul/module-identity.ts");

const {
  moduleRecordFromCloud,
  mergeModuleRecords,
  rebindModuleRecordId,
  saveModuleRecord,
  loadModuleRecords,
} = await importTs("src/lib/storage/history.ts");

const UUID_LOCAL = "18e42694-1111-4111-8111-111111111111";
const UUID_CLOUD = "f84191bd-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function sampleStructured(id) {
  return {
    ...(id ? { id } : {}),
    informasiUmum: {
      namaPenyusun: "Guru Uji",
      namaInstitusi: "SMP Uji",
      mataPelajaran: "IPA",
      tahunPenyusunan: "2026",
      jenjangSekolah: "SMP",
      fase: "D",
      kelas: "7",
      alokasiWaktu: "2 x 40 menit",
    },
    tujuanPembelajaran: {
      faseCP: "D",
      elemenCP: ["Pemahaman IPA"],
      tujuan: ["Menjelaskan ekosistem."],
      pertanyaanPemantik: ["Apa itu ekosistem?"],
      lingkunganBelajar: "Kelas",
    },
    profilPelajarPancasila: ["Bernalar Kritis"],
    materiAlatBahan: { materiUtama: "Ekosistem", sumberBelajar: [], fasilitas: [] },
    modelPembelajaran: { namaModel: "Problem-Based Learning", kodeModel: "PBL", fokus: "", metode: [] },
    kegiatanPembelajaran: { pendahuluan: [], inti: [], penutup: [] },
    asesmen: { targetPenilaian: "", jenisAsesmen: [], kriteriaKetercapaian: "", caraPenilaian: "", rubrik: [] },
    refleksi: { refleksiGuru: [], refleksiSiswa: [] },
    daftarPustaka: [],
    pengayaanRemedial: { pengayaan: "", remedial: "" },
    lembarPengesahan: {
      kepalaSekolah: { nama: "", nip: "" },
      guruPengajar: { nama: "", nip: "" },
    },
  };
}

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

test("R-07: normalizeValidUuid menerima UUID valid (case-insensitive) dan menolak string acak", () => {
  assert.equal(normalizeValidUuid(UUID_LOCAL.toUpperCase()), UUID_LOCAL);
  assert.equal(normalizeValidUuid(`  ${UUID_CLOUD}  `), UUID_CLOUD);
  assert.equal(normalizeValidUuid("bukan-uuid"), null);
  assert.equal(normalizeValidUuid(""), null);
  assert.equal(normalizeValidUuid(null), null);
});

test("R-07: resolveRequestedModuleId memprioritaskan body.id lalu structuredData.id", () => {
  assert.equal(
    resolveRequestedModuleId({ id: UUID_CLOUD, structuredData: { id: UUID_LOCAL } }),
    UUID_CLOUD
  );
  assert.equal(
    resolveRequestedModuleId({ structuredData: { id: UUID_LOCAL } }),
    UUID_LOCAL
  );
  assert.equal(
    resolveRequestedModuleId({ id: "invalid", structuredData: { id: UUID_LOCAL } }),
    UUID_LOCAL
  );
  assert.equal(resolveRequestedModuleId({ structuredData: {} }), null);
});

test("R-07: decideModuleSaveAction insert pakai UUID klien jika belum ada di DB", () => {
  assert.deepEqual(
    decideModuleSaveAction({
      requestedId: UUID_LOCAL,
      existingRow: null,
      currentUserId: USER_A,
    }),
    { mode: "insert", id: UUID_LOCAL }
  );
});

test("R-07: decideModuleSaveAction melakukan update idempoten jika baris sudah milik user yang sama", () => {
  assert.deepEqual(
    decideModuleSaveAction({
      requestedId: UUID_LOCAL,
      existingRow: { id: UUID_LOCAL, user_id: USER_A, deleted_at: null },
      currentUserId: USER_A,
    }),
    { mode: "update", id: UUID_LOCAL }
  );
});

test("R-07: decideModuleSaveAction mencegah IDOR bila UUID sudah dipakai user lain atau sudah dihapus", () => {
  assert.deepEqual(
    decideModuleSaveAction({
      requestedId: UUID_LOCAL,
      existingRow: { id: UUID_LOCAL, user_id: USER_B, deleted_at: null },
      currentUserId: USER_A,
    }),
    { mode: "insert" }
  );
  assert.deepEqual(
    decideModuleSaveAction({
      requestedId: UUID_LOCAL,
      existingRow: { id: UUID_LOCAL, user_id: USER_A, deleted_at: "2026-12-10T00:00:00Z" },
      currentUserId: USER_A,
    }),
    { mode: "insert" }
  );
});

test("R-07: withCanonicalModuleId menyelaraskan structuredData.id dengan ID kanonik cloud", () => {
  const synced = withCanonicalModuleId(sampleStructured(UUID_LOCAL), UUID_CLOUD);
  assert.equal(synced.id, UUID_CLOUD);
});

test("R-07: moduleRecordFromCloud selalu memakai row.id sebagai ID kanonik dan menyamakan data.id", () => {
  const cloudRecord = moduleRecordFromCloud({
    id: UUID_CLOUD,
    updated_at: "2026-12-10T10:00:00.000Z",
    structured_data: sampleStructured(UUID_LOCAL),
  });
  assert.ok(cloudRecord);
  assert.equal(cloudRecord.id, UUID_CLOUD);
  assert.equal(cloudRecord.data.id, UUID_CLOUD);
  assert.equal(cloudRecord.legacyLocalId, UUID_LOCAL);
});

test("R-07: mergeModuleRecords menggabungkan entri lokal lawas (L) dan cloud (C) tanpa duplikat", () => {
  const localRecord = {
    id: UUID_LOCAL,
    jenis: "modul_ajar",
    title: "Modul Ajar IPA Kelas 7",
    mapel: "IPA",
    kelas: "7",
    fase: "D",
    materi: "Ekosistem",
    updatedAt: "2026-12-10T09:00:00.000Z",
    data: sampleStructured(UUID_LOCAL),
  };
  const remoteRecord = moduleRecordFromCloud({
    id: UUID_CLOUD,
    updated_at: "2026-12-10T10:00:00.000Z",
    structured_data: sampleStructured(UUID_LOCAL),
  });

  const merged = mergeModuleRecords([localRecord], [remoteRecord]);
  assert.equal(merged.length, 1, "Riwayat tidak boleh menampilkan dua kartu untuk modul yang sama");
  assert.equal(merged[0].id, UUID_CLOUD);
  assert.equal(merged[0].data.id, UUID_CLOUD);
});

test("R-07: rebindModuleRecordId mengganti ID lokal di modulin_history_v2 menjadi ID cloud tanpa duplikasi", () => {
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: createMemoryStorage() };
  try {
    const saved = saveModuleRecord(sampleStructured(UUID_LOCAL));
    assert.equal(saved.id, UUID_LOCAL);

    const updated = rebindModuleRecordId(UUID_LOCAL, UUID_CLOUD);
    assert.equal(updated.length, 1);
    assert.equal(updated[0].id, UUID_CLOUD);
    assert.equal(updated[0].data.id, UUID_CLOUD);

    const reloaded = loadModuleRecords();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, UUID_CLOUD);
    assert.equal(reloaded[0].data.id, UUID_CLOUD);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
