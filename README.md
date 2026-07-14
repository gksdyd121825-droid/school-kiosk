# 스마트 알리미 키오스크 — Supabase 버전 설치 가이드

아침 등교 시간 NEIS 과부하로 인한 접속 불가를 없애는 구조입니다.

- **새벽 3시(KST)** GitHub Actions가 NEIS에서 시간표·급식을 받아 **Supabase에 저장**합니다.
- 낮 시간엔 키오스크가 **NEIS가 아니라 Supabase에서** 읽습니다. → 기기가 몇 대든 안정적.
- **즉석 수정** 기능은 Supabase 실시간(Realtime)으로 모든 기기에 즉시 반영됩니다.

전체 구성: 화면(GitHub Pages) + 데이터(Supabase) + 새벽 수집(GitHub Actions). 서버도, 카드 등록도 필요 없습니다.

---

## 준비물

- NEIS 인증키 (open.neis.go.kr 에서 발급, 무료)
- GitHub 계정
- Supabase 계정 (무료)

---

## 1단계 — Supabase 프로젝트 만들기

1. https://supabase.com 에서 New Project 생성 (Region은 Northeast Asia(Seoul) 권장).
2. 좌측 메뉴 **SQL Editor** → New query → `supabase_setup.sql` 내용을 통째로 붙여넣고 **RUN**.
   - 테이블 3개(`neis_cache`, `daily_edits`, `basic_timetable`)와 보안·실시간 설정이 한 번에 만들어집니다.
3. 좌측 **Project Settings → API** 에서 아래 3개 값을 복사해 둡니다.
   - **Project URL** (예: `https://abcd1234.supabase.co`)
   - **anon public** 키 (공개되어도 안전 — 화면에 들어갑니다)
   - **service_role** 키 (절대 공개 금지 — GitHub 비밀에만 넣습니다)

---

## 2단계 — 화면(index.html)에 Supabase 주소 넣기

`index.html` 상단의 두 줄을 1단계에서 복사한 값으로 바꿉니다.

```js
const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";  // ← Project URL
const SUPABASE_ANON_KEY = "YOUR-ANON-KEY";                // ← anon public 키
```

> anon 키는 공개 사이트에 들어가도 안전합니다(읽기/제한된 쓰기만 가능). service_role 키는 여기에 넣지 마세요.

---

## 3단계 — GitHub 저장소에 올리기

폴더 구조 그대로 새 저장소에 올립니다.

```
index.html
supabase_setup.sql
collector/
  collect.js
  package.json
.github/
  workflows/
    collect.yml
```

저장소 → **Settings → Secrets and variables → Actions → New repository secret** 에서 3개 등록:

| 이름 | 값 |
|------|----|
| `NEIS_KEY` | NEIS 인증키 |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_KEY` | Supabase **service_role** 키 |

> 학교명(동강중학교)·지역(충청남도)은 `collect.yml`에 이미 적혀 있어 코드가 학교 코드를 자동으로 찾습니다. 다른 학교면 그 두 줄만 바꾸면 됩니다.

---

## 4단계 — 수집기 첫 실행(테스트)

새벽까지 기다리지 말고 바로 확인하세요.

1. 저장소 → **Actions** 탭 → "NEIS 새벽 수집" → **Run workflow** 클릭.
2. 로그에 `시간표 NN건, 급식 NN건 저장 완료` 가 보이면 성공.
3. Supabase → **Table Editor → neis_cache** 에 오늘 날짜 행이 생겼는지 확인.

이후로는 매일 새벽 3시에 자동 실행됩니다.

---

## 5단계 — 화면 배포 (GitHub Pages)

1. 저장소 → **Settings → Pages** → Source를 `Deploy from a branch`, 브랜치 `main` / 폴더 `/ (root)` 로 지정 → Save.
2. 잠시 후 `https://<아이디>.github.io/<저장소명>/` 주소가 나옵니다.
3. 키오스크 PC 브라우저를 그 주소로 띄우고, ⚙️ 설정에서 **NEIS 키 입력 + 학교 검색(동강중학교) → 설정 저장 및 시작**.

> NEIS 키는 "캐시에 데이터가 없을 때의 예비 호출"에만 쓰입니다. 평소엔 Supabase에서 읽으므로 NEIS를 거의 부르지 않습니다.

(GitHub Pages 대신 Cloudflare Pages를 써도 됩니다 — 저장소 연결만 하면 자동 배포됩니다.)

---

## 동작 요약

| 시점 | 동작 |
|------|------|
| 매일 새벽 3시 | GitHub Actions → NEIS 호출 1회 → Supabase 저장 |
| 등교 시간(접속 몰림) | 모든 키오스크가 Supabase에서 읽음 (NEIS 호출 없음) |
| 관리자 즉석 수정 | Supabase 저장 → 실시간으로 모든 화면 즉시 갱신 |
| 캐시가 비었을 때(예외) | 그 기기만 NEIS 예비 호출 |

---

## 보안 메모

화면의 관리자 비밀번호는 UI 보호용입니다. 데이터 쓰기 권한은 Supabase 정책(RLS)이 결정합니다. 지금 설정은 단일 교내 키오스크 기준으로 anon 쓰기를 허용해 둔 상태입니다. 더 엄격히 막고 싶으면 `daily_edits`·`basic_timetable` 쓰기 정책을 Supabase Auth 로그인 기반으로 바꾸면 됩니다. service_role 키는 GitHub Secret 외 어디에도 넣지 마세요.
