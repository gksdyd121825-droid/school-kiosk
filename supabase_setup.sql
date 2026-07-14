-- ============================================================
-- 스마트 알리미 키오스크 — Supabase 초기 설정
-- Supabase 대시보드 → SQL Editor 에 그대로 붙여넣고 RUN 하세요.
-- ============================================================

-- 1) 새벽 수집 캐시 (GitHub Actions 수집기가 매일 새벽 저장)
create table if not exists neis_cache (
  cache_date  text primary key,          -- YYYYMMDD
  timetable   jsonb default '[]'::jsonb,  -- NEIS 시간표 row 배열
  meal        jsonb default '[]'::jsonb,  -- NEIS 급식 row 배열
  updated_at  timestamptz default now()
);

-- 2) 일일 즉석 수정 (관리자가 화면에서 클릭 수정한 그날의 변경분)
create table if not exists daily_edits (
  edit_date  text not null,   -- YYYYMMDD
  cell_key   text not null,   -- 예: G1_C2_P3  (1학년 2반 3교시)
  subject    text,
  primary key (edit_date, cell_key)
);

-- 3) 기초 시간표 템플릿 (요일별 기본 시간표)
create table if not exists basic_timetable (
  cell_key  text primary key, -- 예: D1_G1_C2_P3  (월요일 1학년 2반 3교시)
  subject   text
);

-- ---------- RLS(행 수준 보안) 활성화 ----------
alter table neis_cache      enable row level security;
alter table daily_edits     enable row level security;
alter table basic_timetable enable row level security;

-- 읽기: 누구나(anon) 허용 (키오스크 표시용)
create policy "read neis_cache"      on neis_cache      for select using (true);
create policy "read daily_edits"     on daily_edits     for select using (true);
create policy "read basic_timetable" on basic_timetable for select using (true);

-- 쓰기: 키오스크 즉석수정용으로 anon 쓰기 허용
--   (※ 화면 비밀번호는 UI 보호일 뿐입니다. 더 엄격히 막으려면 아래 정책을
--      Supabase Auth 로그인 기반으로 바꾸세요. 단일 교내 키오스크면 이 정도로 충분합니다.)
create policy "write daily_edits"     on daily_edits     for all using (true) with check (true);
create policy "write basic_timetable" on basic_timetable for all using (true) with check (true);
--   neis_cache 쓰기는 수집기(service_role 키)가 RLS를 우회하므로 별도 정책이 필요 없습니다.

-- ---------- 실시간 구독 활성화 (즉석 수정이 모든 기기에 즉시 반영되도록) ----------
do $$
begin
  alter publication supabase_realtime add table daily_edits;
exception when others then
  raise notice 'daily_edits 가 이미 realtime 에 등록되어 있습니다 (무시해도 됩니다).';
end $$;
