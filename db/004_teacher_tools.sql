-- Ustozning o'quvchi haqidagi shaxsiy qaydi (ota-onaga ko'rinmaydi) va oxirgi qo'lda eslatilgan vaqt
alter table students add column if not exists note text not null default '';
alter table students add column if not exists nudged_at timestamptz;
