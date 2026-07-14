// NEIS 새벽 수집기
// 매일 새벽, NEIS에서 시간표 + 급식을 받아 Supabase(neis_cache)에 저장합니다.
// 아침 등교 시간에 키오스크가 NEIS를 직접 호출하지 않게 하여 과부하/접속불가를 방지합니다.

import { createClient } from '@supabase/supabase-js';

const NEIS_KEY             = process.env.NEIS_KEY;
const SUPABASE_URL         = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY; // service_role 키 (RLS 우회)
const SCHOOL_NAME          = process.env.SCHOOL_NAME || '동강중학교';
const LCTN_SC_NM           = process.env.LCTN_SC_NM  || '충청남도'; // 동명 학교 구분용 (선택)

if (!NEIS_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('필수 환경변수 누락: NEIS_KEY / SUPABASE_URL / SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// NEIS 응답에서 row 배열만 안전하게 추출
function neisRows(json, suffix) {
  if (!json || json.RESULT) return [];
  const k = Object.keys(json).find(x => x.endsWith(suffix));
  if (!k || !Array.isArray(json[k])) return [];
  const block = json[k].find(b => b && Array.isArray(b.row));
  return block ? block.row : [];
}

// KST 기준 날짜(YYYYMMDD). offsetDays=1 이면 내일.
function kstYmd(offsetDays = 0) {
  const t = new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400000);
  return t.toISOString().slice(0, 10).replace(/-/g, '');
}

// 학교명으로 NEIS 학교 코드 자동 조회
async function resolveSchool() {
  const url = `https://open.neis.go.kr/hub/schoolInfo?KEY=${NEIS_KEY}&Type=json&pIndex=1&pSize=100&SCHUL_NM=${encodeURIComponent(SCHOOL_NAME)}`;
  const json = await fetch(url).then(r => r.json());
  const list = neisRows(json, 'schoolInfo');
  if (!list.length) throw new Error(`학교를 찾을 수 없습니다: ${SCHOOL_NAME}`);
  const pick = (LCTN_SC_NM ? list.find(s => s.LCTN_SC_NM === LCTN_SC_NM) : null) || list[0];
  console.log(`학교 확인: ${pick.SCHUL_NM} (${pick.LCTN_SC_NM}) / ${pick.SCHUL_KND_SC_NM}`);
  return pick;
}

async function collectFor(school, dateVal) {
  let api = 'misTimetable';
  if (school.SCHUL_KND_SC_NM.includes('초등')) api = 'elsTimetable';
  if (school.SCHUL_KND_SC_NM.includes('고등')) api = 'hisTimetable';

  const ttUrl = `https://open.neis.go.kr/hub/${api}?KEY=${NEIS_KEY}&Type=json&pIndex=1&pSize=1000&ATPT_OFCDC_SC_CODE=${school.ATPT_OFCDC_SC_CODE}&SD_SCHUL_CODE=${school.SD_SCHUL_CODE}&ALL_TI_YMD=${dateVal}`;
  const mealUrl = `https://open.neis.go.kr/hub/mealServiceDietInfo?KEY=${NEIS_KEY}&Type=json&pIndex=1&pSize=100&ATPT_OFCDC_SC_CODE=${school.ATPT_OFCDC_SC_CODE}&SD_SCHUL_CODE=${school.SD_SCHUL_CODE}&MLSV_YMD=${dateVal}`;

  const [tt, meal] = await Promise.all([
    fetch(ttUrl).then(r => r.json()).catch(() => ({})),
    fetch(mealUrl).then(r => r.json()).catch(() => ({})),
  ]);

  const timetable = neisRows(tt, 'Timetable');
  const mealList  = neisRows(meal, 'mealServiceDietInfo');

  const { error } = await supabase.from('neis_cache').upsert({
    cache_date: dateVal,
    timetable,
    meal: mealList,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    console.error(`${dateVal} 저장 실패:`, error.message);
    process.exitCode = 1;
  } else {
    console.log(`${dateVal}: 시간표 ${timetable.length}건, 급식 ${mealList.length}건 저장 완료`);
  }
}

(async () => {
  try {
    const school = await resolveSchool();
    // 오늘 + 내일치를 미리 수집(주말/연휴/조기수집 대비 여유)
    await collectFor(school, kstYmd(0));
    await collectFor(school, kstYmd(1));
    console.log('수집 작업 종료');
  } catch (e) {
    console.error('수집 실패:', e.message);
    process.exit(1);
  }
})();
