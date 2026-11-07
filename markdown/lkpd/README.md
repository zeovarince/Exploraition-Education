# Dokumentasi Fitur LKPD

Folder ini berisi dokumen **implementasi** fitur LKPD. Dokumen di sini **tidak** di-index oleh RAG karena `loadKnowledgeBase()` hanya membaca file `*.md` di root `markdown/` (non-rekursif).

## Daftar Dokumen

| Dokumen | Isi | Untuk siapa |
|---|---|---|
| `PRD_LKPD.md` | Masalah, tujuan, scope, functional requirements, metrik | Product & reviewer |
| `USERFLOW_LKPD.md` | Alur wizard, state, edge case, copy error | Frontend & desain |
| `SCHEMA_LKPD.md` | Tipe TypeScript, migrasi DB, kontrak API, `localStorage` | Backend & data |
| `PLAN_LKPD.md` | TODO per fase, langkah implementasi, DoD, QA matrix | Agent implementasi |

## Dokumen Acuan (di root `markdown/`)

| Dokumen | Isi | Status RAG |
|---|---|---|
| `../LKPD.md` | Format resmi LKPD bagian A–H (dari `LKPD.docx`) | Di-index, kategori `lkpd` |
| `../AGENT_LKPD.md` | Kontrak input/output AI, guardrail, validasi | Di-index, kategori `lkpd` |

## Urutan Baca

1. `PRD_LKPD.md` — pahami kenapa fitur ini ada.
2. `../LKPD.md` — pahami bentuk dokumen yang dihasilkan.
3. `../AGENT_LKPD.md` — pahami kontrak AI.
4. `SCHEMA_LKPD.md` — pahami data dan API.
5. `USERFLOW_LKPD.md` — pahami pengalaman guru.
6. `PLAN_LKPD.md` — kerjakan fasenya.

## Aturan Penempatan

- Dokumen **yang dipakai AI** → root `markdown/` + tambahkan entri `CATEGORY_MAP` di `src/lib/rag/knowledge-store.ts`.
- Dokumen **implementasi** → folder ini, agar tidak mencemari prompt Modul Ajar.
- Jangan memindahkan `LKPD.md` atau `AGENT_LKPD.md` ke folder ini tanpa memperbarui `getMarkdownDirectory()`.
