-- Jalankan setelah backup database. Semua perubahan bersifat aditif dan aman diulang.
BEGIN;

ALTER TABLE modules
    ADD COLUMN IF NOT EXISTS jenis_perangkat text NOT NULL DEFAULT 'modul_ajar';
ALTER TABLE modules ADD COLUMN IF NOT EXISTS lkpd_jenis text;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS mode_pengerjaan text;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS source_module_id uuid;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS lkpd_client_updated_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'modules'::regclass AND conname = 'modules_jenis_perangkat_check') THEN
        ALTER TABLE modules ADD CONSTRAINT modules_jenis_perangkat_check
            CHECK (jenis_perangkat IN ('modul_ajar', 'lkpd'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'modules'::regclass AND conname = 'modules_lkpd_jenis_check') THEN
        ALTER TABLE modules ADD CONSTRAINT modules_lkpd_jenis_check
            CHECK (lkpd_jenis IS NULL OR lkpd_jenis IN ('latihan', 'praktikum', 'proyek', 'studi_kasus', 'asesmen_formatif'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'modules'::regclass AND conname = 'modules_mode_pengerjaan_check') THEN
        ALTER TABLE modules ADD CONSTRAINT modules_mode_pengerjaan_check
            CHECK (mode_pengerjaan IS NULL OR mode_pengerjaan IN ('individu', 'kelompok'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'modules'::regclass AND conname = 'modules_source_module_id_fkey') THEN
        ALTER TABLE modules ADD CONSTRAINT modules_source_module_id_fkey
            FOREIGN KEY (source_module_id) REFERENCES modules (id) ON DELETE SET NULL;
    END IF;
END $$;

UPDATE modules SET jenis_perangkat = 'modul_ajar' WHERE jenis_perangkat IS NULL;

CREATE INDEX IF NOT EXISTS idx_modules_user_jenis
    ON modules (user_id, jenis_perangkat, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_modules_source_module
    ON modules (source_module_id)
    WHERE source_module_id IS NOT NULL;

COMMENT ON COLUMN modules.jenis_perangkat
    IS 'Jenis perangkat ajar: modul_ajar (default) atau lkpd.';
COMMENT ON COLUMN modules.lkpd_jenis
    IS 'Sub-jenis LKPD; NULL untuk Modul Ajar.';
COMMENT ON COLUMN modules.mode_pengerjaan
    IS 'Mode kerja LKPD: individu atau kelompok.';
COMMENT ON COLUMN modules.source_module_id
    IS 'Modul Ajar sumber LKPD; di-null-kan bila modul sumber dihapus permanen.';
COMMENT ON COLUMN modules.lkpd_client_updated_at
    IS 'Waktu perubahan perangkat LKPD dari perangkat klien untuk strategi merge lintas perangkat.';

COMMIT;
