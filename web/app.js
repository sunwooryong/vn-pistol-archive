'use strict';
// =====================================================================
//  검색 UI — 탭: 선수 / 대회별 / 입상실적 / 랭킹
// =====================================================================
const DISC = {
  air: t('10m 공기권총'), rapid_fire: t('25m 속사권총'), sport: t('25m 스포츠권총'),
  standard: t('25m 스탠다드 권총'), centre_fire: t('25m 센터파이어'), pistol_50: t('50m 권총'),
  air_rifle: t('10m 공기소총'), air_rifle_std: t('10m 공기소총 보급'),
  rifle_3p: t('50m 소총 3자세'), rifle_prone: t('50m 소총 복사'),
  rt: t('10m 이동표적'), rt_mix: t('10m 이동표적 혼합'), rt_std: t('10m 이동표적 표준'),
  shotgun: t('클레이사격'),
};
// 무기별 그룹 (종목 드롭다운 optgroup)
const WEAPON_GROUP = [
  ['권총', ['air', 'rapid_fire', 'sport', 'standard', 'centre_fire', 'pistol_50']],
  ['소총', ['air_rifle', 'air_rifle_std', 'rifle_3p', 'rifle_prone']],
  ['이동표적', ['rt', 'rt_mix', 'rt_std']],
];
const DISC_WEAPON = {}; WEAPON_GROUP.forEach(([w, ds]) => ds.forEach(d => DISC_WEAPON[d] = w));
const WEAPON_ORDER = ['권총', '소총', '이동표적', '기타'];
const weaponOf = d => DISC_WEAPON[d] || '기타';
// 결선 점수 단위: 25m 권총·이동표적=히트(정수), 그 외 10m/50m=점(소수)
const FINAL_HITS = { rapid_fire: 1, sport: 1, standard: 1, centre_fire: 1, rt: 1, rt_std: 1, rt_mix: 1 };
const finalUnit = k => FINAL_HITS[k] ? t('히트') : t('점');
const finalFmt = (v, k) => FINAL_HITS[k] ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : v.toFixed(1);
function discOptions(allLabel) {
  return (allLabel != null ? `<option value="">${allLabel}</option>` : '') +
    WEAPON_GROUP.map(([w, ds]) => `<optgroup label="${esc(t(w))}">` + ds.filter(x => DISC[x]).map(x => `<option value="${x}">${esc(DISC[x])}</option>`).join('') + `</optgroup>`).join('');
}
const AGE = { senior: '', junior: t('주니어'), youth: t('유소년'), u16: 'U16', u18: 'U18' };
// 대회 유형 배지: 전체연령(개방) vs 연령부
const ageChip = e => {
  const open = !e || !e.age_category || e.age_category === 'senior';
  return `<span class="age-chip ${open ? 'open' : 'grp'}">${open ? t('전체연령') : t('연령부')}</span>`;
};
const MEDAL = { gold: t('금'), silver: t('은'), bronze: t('동') };
const SCOPE = { domestic: t('국내'), international: t('국제') };
const GENDER = { M: t('남'), W: t('여') };
const NOW_YEAR = new Date().getFullYear();

const $ = (s, r = document) => r.querySelector(s);
const el = (t, cls, html) => { const e = document.createElement(t); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const medalBadge = m => m ? `<span class="medal ${m}">${MEDAL[m]}</span>` : '';
const num = v => (v == null || v === '') ? '–' : v;
const ageText = by => by ? `${by}${t('년생')} (${NOW_YEAR - by}${t('세')})` : t('생년 미상');

// 세부 종목 라벨: 거리·종목 + 남자부/여자부/혼성단체부 + 단체 + 연령부
function eventLabel(e) {
  const base = DISC[e.discipline] || e.raw_name || '';
  const p = [];
  if (e.team_type === 'mixed_team') p.push(t('혼성단체부'));
  else {
    if (e.gender === 'M') p.push(t('남자부'));
    else if (e.gender === 'W') p.push(t('여자부'));
    if (e.team_type === 'team') p.push(t('단체'));
  }
  if (e.age_category && e.age_category !== 'senior') p.push(AGE[e.age_category] || e.age_category);
  return base + (p.length ? ' ' + p.join(' ') : '');
}
const placementCell = r => {
  if (r.is_dnf || r.placement == null) return `<span class="dnf">${t('기록없음')}</span>`;
  return `${medalBadge(r.medal)}<b>${r.placement}</b><span class="wi">${t('위')}</span>`;
};
function periodText(c) {
  const f = d => d ? d.slice(2).replace(/-/g, '.') : '';
  if (c.date_start && c.date_end && c.date_start !== c.date_end)
    return `${f(c.date_start)}–${c.date_end.slice(5).replace('-', '.')}`;
  return f(c.date_start || c.date_end);
}
const mdText = r => r.match_date ? r.match_date.slice(5).replace('-', '.') + (r.match_time ? ' ' + r.match_time : '') : '';

// ---------- 탭 전환 ----------
const views = {};
function show(tab, _pop) {
  if (!_pop) {   // 사용자/프로그램 이동 → 히스토리 반영(뒤로가기로 이전 탭 복귀)
    try {
      if (!history.state || !history.state.tab) history.replaceState({ tab }, '', '#' + tab);
      else if (history.state.tab !== tab) history.pushState({ tab }, '', '#' + tab);
    } catch (e) { }
  }
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'view-' + tab);
  if (tab === 'fav') { Fav.renderTab($('#view-fav')); return; }   // 매번 새로 그림
  if (tab === 'admin') { window.coachApprovals($('#view-admin')); return; }
  if (tab === 'me') { renderMe(); return; }
  if (!views[tab]) { views[tab] = true; init[tab](); }
}
// ---- 뒤로가기/히스토리: 오버레이(보고서·모달)와 탭 이동을 브라우저 history에 연결 ----
function closeOverlays() {   // 열린 오버레이를 닫음(닫았으면 true)
  const rv = document.getElementById('report-view');
  if (rv) { rv.remove(); return true; }
  const md = document.getElementById('modal');
  if (md && !md.hidden) { md.hidden = true; document.body.style.overflow = ''; return true; }
  return false;
}
function pushOverlay() { try { history.pushState(Object.assign({}, history.state || {}, { ov: 1 }), ''); } catch (e) { } }
function closeTop() {   // 닫기 버튼/ESC → history 경유로 닫아 뒤로가기와 동작 일치
  if (history.state && history.state.ov) history.back();
  else closeOverlays();
}
window.addEventListener('popstate', () => {
  if (closeOverlays()) return;   // 오버레이가 떠 있으면 먼저 닫기(뒤로가기 소비)
  const tab = (history.state && history.state.tab) || (location.hash ? location.hash.slice(1) : '') || 'home';
  if (document.getElementById('view-' + tab)) show(tab, true);
});
window.closeTop = closeTop; window.pushOverlay = pushOverlay; window.closeOverlays = closeOverlays;
const init = {};

// 홈: 올해 대회 일정
init.home = () => renderHome();
async function renderHome() {
  const box = $('#view-home'), year = new Date().getFullYear();
  const coach = !!(window.APP_ROLE && window.APP_ROLE.role === 'coach');
  const now = new Date();
  const wd = (window.I18N.lang === 'vi')
    ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][now.getDay()]
    : ['일', '월', '화', '수', '목', '금', '토'][now.getDay()];
  const dateStr = window.I18N.lang === 'vi'
    ? `${now.getDate()}/${now.getMonth() + 1}/${year} · ${wd}`
    : `${year}. ${now.getMonth() + 1}. ${now.getDate()} · ${wd}`;
  box.innerHTML =
    `<div class="bc-hero">
       <div class="bc-hero-rings">${window.ringsSVG || ''}</div>
       <div class="bc-hero-txt">
         <div class="bc-kicker">${t('사격 · 베트남 사격연맹')}</div>
         <h2 class="bc-hero-title"><span class="bc-live"></span>${year} ${t('대회 일정')}</h2>
         <div class="bc-hero-date">${dateStr}</div>
         <div class="bc-fresh" id="bc-fresh"></div>
       </div>
     </div>` +
    (coach ? `<a class="home-report" href="youth-report.html" style="display:flex;align-items:center;gap:12px;margin:12px 0;padding:14px 16px;border-radius:14px;text-decoration:none;color:#fff;background:linear-gradient(135deg,#0c2d4e,#17446f);box-shadow:0 4px 14px rgba(8,30,55,.28)">
       <span style="font-size:22px;line-height:1">📊</span>
       <span style="flex:1;min-width:0;line-height:1.3"><b style="font-size:15px;font-weight:800">${I18N.lang === 'vi' ? 'Đánh giá VĐV súng ngắn trẻ' : '청소년 권총 평가 리포트'}</b><br><span style="font-size:11.5px;opacity:.85">${I18N.lang === 'vi' ? 'Thành tích · tập luyện · dự báo 2027 · in được' : '성적 · 훈련 · 2027 예측 · 인쇄 · 한/베'}</span></span>
       <span style="font-size:20px;opacity:.9">›</span></a>` : '') +
    `<div id="home-news"></div>` +
    (coach ? `<div id="home-myath" class="block"></div>` : '') +
    `<div id="home-sched"><div class="muted">${t('불러오는 중…')}</div></div>`;
  showFreshness();
  renderNews($('#home-news'));
  await buildSchedule($('#home-sched'), year);
  if (coach) renderMyAthletesComps($('#home-myath'), year);
}
// 클라이언트 번역(→한국어) · localStorage 캐시 · 실패 시 원문 유지
window.trKO = async function (text, src) {
  text = String(text || '').trim(); if (!text) return text; src = src || 'vi';
  const key = 'trko:' + src + ':' + text;
  try { const c = localStorage.getItem(key); if (c != null) return c; } catch (e) { }
  try {
    const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + src + '%7Cko');
    const j = await r.json();
    let out = (j.responseData && j.responseData.translatedText) || '';
    if (!out || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(out)) out = text;
    try { localStorage.setItem(key, out); } catch (e) { }
    return out;
  } catch (e) { return text; }
};
// 한국어 모드일 때 .js-tr[data-text] 요소를 번역해 교체(원문은 tooltip)
async function translateTitles(box, src) {
  if (!box || !window.I18N || I18N.lang !== 'ko') return;
  for (const el of [...box.querySelectorAll('.js-tr[data-text]')]) {
    const orig = el.getAttribute('data-text'); if (!orig) continue;
    try { const ko = await window.trKO(orig, src); if (ko && ko !== orig) { el.textContent = ko; el.title = orig; } } catch (e) { }
  }
}
// 베트남 사격연맹 공지/뉴스
async function renderNews(box) {
  if (!box) return;
  let items = [];
  try { items = await DB.news(); } catch (e) { }
  if (!items || !items.length) { box.innerHTML = ''; return; }
  const src = window.APP_CONFIG && window.APP_CONFIG.newsUrl;
  const top = items.slice(0, 5);
  box.innerHTML =
    `<div class="news-card">
       <div class="news-head"><span class="news-t">📢 ${t('연맹 공지')}</span>
         ${src ? `<a class="news-more" href="${esc(src)}" target="_blank" rel="noopener noreferrer">${t('전체보기')} ›</a>` : ''}</div>
       ${top.map(n => `<a class="news-item" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">
         <span class="news-date">${esc(n.date || '')}</span>
         <span class="news-title js-tr" data-text="${esc(n.title)}">${esc(n.title)}</span></a>`).join('')}
     </div>`;
  translateTitles(box, 'vi');
}
// ISSF 국제사격연맹 — 공지(한국어 번역) + 세계기록
const ISSF_RTYPE = { WR: '세계기록', QWR: '본선 세계기록', OR: '올림픽기록', QOR: '본선 올림픽기록', WRJ: '주니어 세계기록', QWRJ: '주니어 본선 세계기록', ORJ: '주니어 올림픽기록', QORJ: '주니어 본선 올림픽기록' };
const issfWeaponGroup = ev => /Pistol/i.test(ev) ? '권총' : /Rifle|Running Target/i.test(ev) ? '소총' : /Shotgun|Trap|Skeet/i.test(ev) ? '산탄' : '기타';
async function renderISSF() {
  const box = $('#view-issf'); if (!box) return;
  box.innerHTML = `<div class="muted" style="padding:20px">${t('불러오는 중…')}</div>`;
  let rec = { records: [] }, news = { items: [] };
  try { rec = await DB.issfRecords(); } catch (e) { }
  try { news = await DB.issfNews(); } catch (e) { }
  if (!['권총', '소총', '산탄'].includes(box._w)) box._w = '권총';
  const recsAll = (rec.records || []).filter(r => !r.team);
  const shown = recsAll.filter(r => issfWeaponGroup(r.event) === box._w && (box._jr ? r.junior : !r.junior));
  let h = `<div class="issf-head"><h3>🌍 ${t('ISSF 국제사격연맹')}</h3> <span class="sub2">${t('공지 · 세계기록')}</span></div>`;
  // 공지
  h += `<div class="news-card"><div class="news-head"><span class="news-t">📢 ${t('ISSF 공지')}</span>
      <a class="news-more" href="https://www.issf-sports.org/news" target="_blank" rel="noopener noreferrer">${t('전체보기')} ›</a></div>` +
    ((news.items || []).slice(0, 6).map(n => `<a class="news-item" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">
        <span class="news-date">${esc(n.date || '')}</span>
        <span class="news-title js-tr" data-text="${esc(n.title)}">${esc(n.title)}</span></a>`).join('') || `<div class="muted" style="padding:8px">${t('공지를 불러올 수 없습니다.')}</div>`) + `</div>`;
  // 세계기록
  h += `<div class="issf-recwrap"><div class="issf-rbar"><span class="news-t">🏆 ${t('세계기록')}</span>${rec.version ? `<span class="sub2">v ${esc(rec.version)}</span>` : ''}
      <span class="issf-filters">${['권총', '소총', '산탄'].map(w => `<button class="issf-fb${box._w === w ? ' on' : ''}" data-w="${w}">${t(w)}</button>`).join('')}<button class="issf-fb jr${box._jr ? ' on' : ''}" data-jr="1">${t('주니어')}</button></span></div>
    <table class="dos-tab issf-tab"><thead><tr><th>${t('종목')}</th><th>${t('구분')}</th><th>${t('기록')}</th><th>${t('선수')}</th><th>${t('국가')}</th><th>${t('날짜')}</th></tr></thead><tbody>` +
    (shown.map(r => `<tr><td class="dos-nm">${esc(r.event)}</td><td>${t(ISSF_RTYPE[r.type] || r.type)}</td><td class="dos-b">${esc(r.result)}</td><td class="dos-nm">${esc(r.name || '')}</td><td>${esc(r.nation || '')}</td><td>${esc((r.date || '').replace(/-/g, '.'))}</td></tr>`).join('') || `<tr><td colspan="6" class="muted" style="padding:14px">${t('기록이 없습니다.')}</td></tr>`) +
    `</tbody></table><div class="dos-cap">${t('출처: ISSF 공식(issf-sports.org) · WR=세계기록, QWR=본선 세계기록, OR=올림픽기록')}</div></div>`;
  box.innerHTML = h;
  translateTitles(box, 'en');
  box.querySelectorAll('.issf-fb[data-w]').forEach(b => b.onclick = () => { box._w = b.dataset.w; renderISSF(); });
  const jrb = box.querySelector('.issf-fb[data-jr]'); if (jrb) jrb.onclick = () => { box._jr = !box._jr; renderISSF(); };
}
init.issf = () => renderISSF();
window.renderISSF = renderISSF;
// 데이터 신선도(자동 갱신 기준 시각) — 베트남 시간(UTC+7)로 표시
async function showFreshness() {
  const box = $('#bc-fresh'); if (!box) return;
  try {
    const meta = await DB.meta();
    const iso = meta.generated_at_full || (meta.generated_at ? meta.generated_at + 'T00:00:00Z' : null);
    let when = meta.generated_at || '';
    if (iso) {
      const d = new Date(iso); const vn = new Date(d.getTime() + 7 * 3600000);
      const p = n => String(n).padStart(2, '0');
      when = `${vn.getUTCFullYear()}.${p(vn.getUTCMonth() + 1)}.${p(vn.getUTCDate())} ${p(vn.getUTCHours())}:${p(vn.getUTCMinutes())}`;
    }
    const src = window.APP_CONFIG && window.APP_CONFIG.sourceUrl;
    box.innerHTML = `<span class="bc-fresh-chip"><span class="bc-dot"></span>${t('자동 갱신')} · ${t('기준')} ${when}</span>` +
      (src ? `<a class="bc-sheet" href="${esc(src)}" target="_blank" rel="noopener noreferrer">🔗 ${t('연맹 원본 페이지')}</a>` : '');
  } catch (e) { box.remove(); }
}
async function renderMyAthletesComps(box, year) {
  box.innerHTML = `<h3>${t('관리 선수 일정·기록')}</h3><div class="muted">${t('불러오는 중…')}</div>`;
  const favs = Fav.list();
  if (!favs.length) {
    box.innerHTML = `<h3>${t('관리 선수 일정·기록')}
        <button class="report-btn" id="coach-report-btn">🖨️ ${t('지도 실적 증명')}</button></h3>
      <div class="muted">${t('관리 선수를 즐겨찾기(☆)로 등록하세요.')}</div>`;
    const rb0 = $('#coach-report-btn'); if (rb0) rb0.onclick = () => openCoachReport(year);
    return;
  }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const p2 = n => String(n).padStart(2, '0');
  const iso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  const daysTo = d => Math.round((new Date(d + 'T00:00:00') - today) / 86400000);
  const cards = [];
  for (const it of favs) {
    const a = await DB.athleteByKey(it.key); if (!a) continue;
    const rows = (await DB.athleteCareer(a.id));
    const scored = r => !r.is_dnf && r.qual_total != null;
    // 다가오는·진행 중: 점수 미입력 & 대회 종료일이 오늘 이후 (또는 오늘 진행)
    const upcoming = rows.filter(r => !scored(r) && ((r.competition.date_end || r.competition.date_start || '') >= iso))
      .sort((x, y) => (x.match_date || x.competition.date_start || '').localeCompare(y.match_date || y.competition.date_start || ''));
    // 최근 기록: 올해 점수 있는 결과(개인+단체), 최신순
    const recent = rows.filter(r => scored(r) && r.competition.year === year)
      .sort((x, y) => (y.match_date || y.competition.date_start || '').localeCompare(x.match_date || x.competition.date_start || ''))
      .slice(0, 5);
    // 시즌 메달 집계 (개인 medal + 단체 team_medal)
    const M = { ig: 0, is: 0, ib: 0, tg: 0, ts: 0, tb: 0 };
    rows.filter(r => r.competition.year === year).forEach(r => {
      if (r.medal === 'gold') M.ig++; else if (r.medal === 'silver') M.is++; else if (r.medal === 'bronze') M.ib++;
      if (r.team_medal === 'gold') M.tg++; else if (r.team_medal === 'silver') M.ts++; else if (r.team_medal === 'bronze') M.tb++;
    });
    cards.push({ a, key: it.key, group: it.group, upcoming, recent, medals: M });
  }
  // 다가오는 경기가 있는 선수를 위로
  cards.sort((x, y) => (y.upcoming.length ? 1 : 0) - (x.upcoming.length ? 1 : 0));
  const dateS = d => (d || '').slice(5).replace('-', '.');
  const upItem = r => {
    const d = r.match_date || r.competition.date_start;
    const nd = d ? daysTo(d) : null;
    const dd = (d && d >= iso && nd >= 0) ? (nd === 0 ? 'D-0' : `D-${nd}`) : '';
    const status = (r.competition.date_start && r.competition.date_start <= iso) ? t('결과 대기') : t('출전 예정');
    const meta = slotMeta(r);
    const time = r.match_time ? ` <span class="ma-time">${esc(r.match_time)}</span>` : '';
    const loc = r.competition.location ? `<span class="ma-loc">📍 ${esc(r.competition.location)}</span>` : '';
    return `<div class="ma-ev up"><span class="ma-when">${dateS(d)}${time}${dd ? ` <b>${dd}</b>` : ''}</span>
      <span class="ma-evn">${esc(eventLabel(r.event))}</span>
      <span class="ma-cmp">${esc(r.competition.name)}${loc ? ` · ${loc}` : ''}${meta ? ` <span class="ma-slot">${meta}</span>` : ''}</span>
      <span class="ma-st">${status}</span></div>`;
  };
  const recItem = r => {
    const ind = r.medal ? medalBadge(r.medal) : '';
    const team = r.team_medal ? `${medalBadge(r.team_medal)}<span class="ma-tm">${t('단체')}</span>` : '';
    const pl = r.placement ? `${r.placement}${t('위')}` : '';
    return `<div class="ma-ev rec"><span class="ma-when">${dateS(r.match_date || r.competition.date_start)}</span>
      <span class="ma-evn">${esc(eventLabel(r.event))}</span>
      <span class="ma-sc">${ind}${team}<b>${num(r.qual_total)}</b>${r.final_score != null ? ` · ${t('결선')} ${r.final_score}` : ''} ${pl}</span></div>`;
  };
  // 시즌 메달 집계 칩 (개인 · 단체)
  const tallyChips = M => {
    const grp = (g, s, b) => [['gold', g], ['silver', s], ['bronze', b]]
      .filter(([, n]) => n > 0).map(([m, n]) => `${medalBadge(m)}${n}`).join(' ');
    const ind = grp(M.ig, M.is, M.ib), team = grp(M.tg, M.ts, M.tb);
    if (!ind && !team) return '';
    return `<span class="ma-medals">` +
      (ind ? `<span class="ma-mg"><i>${t('개인')}</i>${ind}</span>` : '') +
      (team ? `<span class="ma-mg team"><i>${t('단체')}</i>${team}</span>` : '') +
      `</span>`;
  };
  box.innerHTML = `<h3>${t('관리 선수 일정·기록')} <span class="sub2">${cards.length}</span>
      <button class="report-btn ghost" id="team-ov-btn">📊 ${t('팀 종합')}</button>
      <button class="report-btn ghost" id="team-train-btn">🏋️ ${t('팀 훈련')}</button>
      <button class="report-btn ghost" id="team-eval-btn">📄 ${t('평가 보고서')}</button>
      <button class="report-btn" id="coach-report-btn">🖨️ ${t('지도 실적 증명')}</button></h3>
    <div id="team-overview" class="team-ov" hidden></div>
    <div id="team-training" class="team-ov" hidden></div>` +
    cards.map(c => `
      <div class="ma-card">
        <div class="ma-top">
          <button class="lnk ma-name" data-akey="${esc(c.key || '')}">${esc(c.a.full_name)}</button>
          ${c.a.gender ? `<span class="g g-${c.a.gender}">${GENDER[c.a.gender]}</span>` : ''}
          ${c.group ? `<span class="ma-grp">${esc(t(c.group))}</span>` : ''}
        </div>
        ${tallyChips(c.medals)}
        <div class="ma-sec-l">📅 ${t('다가오는 경기')}</div>
        ${c.upcoming.length ? c.upcoming.map(upItem).join('') : `<div class="ma-none">${t('예정된 경기 없음')}</div>`}
        <div class="ma-sec-l">🎯 ${t('최근 기록')}</div>
        ${c.recent.length ? c.recent.map(recItem).join('') : `<div class="ma-none">${t('올해 기록 없음')}</div>`}
      </div>`).join('');
  // 선수명 클릭 → 선수 상세로 이동
  box.querySelectorAll('.ma-name[data-akey]').forEach(btn => {
    btn.onclick = async () => {
      const a = await DB.athleteByKey(btn.dataset.akey); if (!a) return;
      show('athlete');
      const detail = $('#ath-detail'), list = $('#ath-list');
      renderCareer({ id: a.id, ...a }, detail, list);
    };
  });
  const rb = $('#coach-report-btn'); if (rb) rb.onclick = () => openCoachReport(year);
  const eb = $('#team-eval-btn'); if (eb) eb.onclick = () => openReport(cards.map(c => ({ ...c.a, _group: c.group })), 'all');
  const tb = $('#team-ov-btn'); const tov = $('#team-overview');
  if (tb && tov) tb.onclick = async () => {
    if (!tov.hidden) { tov.hidden = true; tb.classList.remove('on'); return; }
    tov.hidden = false; tb.classList.add('on');
    if (!tov.dataset.done) { tov.dataset.done = '1'; await renderTeamOverview(tov, year); }
  };
  const ttb = $('#team-train-btn'); const ttv = $('#team-training');
  if (ttb && ttv) ttb.onclick = async () => {
    if (!ttv.hidden) { ttv.hidden = true; ttb.classList.remove('on'); return; }
    ttv.hidden = false; ttb.classList.add('on');
    if (!ttv.dataset.done) { ttv.dataset.done = '1'; await renderTeamTraining(ttv, cards.map(c => c.a)); }
  };
}

// 코치용 팀 훈련 대시보드: 담당 선수별 최근 훈련 요약
async function renderTeamTraining(box, athletes) {
  box.innerHTML = `<div class="muted" style="padding:8px">${t('계산 중…')}</div>`;
  const today = new Date(); const d14 = new Date(today.getTime() - 14 * 86400000);
  const p2 = n => String(n).padStart(2, '0'); const iso14 = `${d14.getFullYear()}-${p2(d14.getMonth() + 1)}-${p2(d14.getDate())}`;
  const per10 = s => (s.series && s.series.length) ? s.series.reduce((a, b) => a + b, 0) / s.series.length : (s.avg != null ? s.avg : null);
  const rowsD = [];
  for (const a of athletes) {
    let TR = null; try { TR = await DB.trainingOf(a.full_name); } catch (e) { }
    if (!TR || !TR.sessions.length) continue;
    const S = TR.sessions;
    const last = S[S.length - 1];
    const recent2w = S.filter(s => s.date >= iso14);
    // 주력 종목(세션 최다)의 최근 10세션 평균
    const byDk = new Map(); S.forEach(s => { const k = s.dk || s.disc; (byDk.get(k) || byDk.set(k, []).get(k)).push(s); });
    const main = [...byDk.entries()].sort((x, y) => y[1].length - x[1].length)[0];
    const recentVals = main[1].map(per10).filter(v => v != null).slice(-10);
    const recentAvg = recentVals.length ? recentVals.reduce((s, v) => s + v, 0) / recentVals.length : null;
    // 이전 10세션 대비 변화
    const prevVals = main[1].map(per10).filter(v => v != null).slice(-20, -10);
    const prevAvg = prevVals.length ? prevVals.reduce((s, v) => s + v, 0) / prevVals.length : null;
    const trend = (recentAvg != null && prevAvg != null) ? recentAvg - prevAvg : null;
    rowsD.push({ a, key: a.identity_key, last: last.date, recent2w: recent2w.length, total: S.length, mainDk: main[0], recentAvg, trend });
  }
  if (!rowsD.length) { box.innerHTML = `<div class="muted" style="padding:8px">${t('훈련 데이터가 있는 선수가 없습니다.')}</div>`; return; }
  rowsD.sort((x, y) => (y.recent2w - x.recent2w) || (y.last.localeCompare(x.last)));
  const fmtd = d => d.slice(2).replace(/-/g, '.');
  const arrow = tr => tr == null ? '' : tr > 0.15 ? `<span class="form-up up">▲${tr.toFixed(1)}</span>` : tr < -0.15 ? `<span class="form-up dn">▼${Math.abs(tr).toFixed(1)}</span>` : `<span class="form-up flat">▬</span>`;
  const dkLabel = k => DISC[k] || (k === 'std25' ? t('25m 정밀') : k);
  box.innerHTML = `<div class="table-wrap"><table class="team-tab"><thead><tr>
      <th>${t('선수')}</th><th>${t('주 종목')}</th><th>${t('최근 훈련')}</th><th>${t('추세')}</th><th>${t('주간 훈련량')}</th><th>${t('마지막 훈련')}</th><th>${t('세션')}</th></tr></thead><tbody>` +
    rowsD.map(r => `<tr>
      <td class="tt-nm"><button class="lnk" data-akey="${esc(r.key || '')}">${esc(r.a.full_name)}</button></td>
      <td>${esc(dkLabel(r.mainDk))}</td>
      <td><b>${r.recentAvg != null ? r.recentAvg.toFixed(1) : '–'}</b></td>
      <td>${arrow(r.trend)}</td>
      <td>${r.recent2w}<span class="tt-sub">/2주</span></td>
      <td>${fmtd(r.last)}</td>
      <td>${r.total}</td></tr>`).join('') + `</tbody></table></div>`;
  box.querySelectorAll('.lnk[data-akey]').forEach(b => b.onclick = async () => {
    const a = await DB.athleteByKey(b.dataset.akey); if (!a) return;
    show('athlete'); renderCareer({ id: a.id, ...a }, $('#ath-detail'), $('#ath-list'));
  });
}

// 팀 종합 대시보드 (코치): 관리 선수 전원 한눈 — 주 종목·최고·전국순위·폼·메달
async function renderTeamOverview(box, year) {
  box.innerHTML = `<div class="muted">${t('계산 중…')}</div>`;
  const favs = (window.Fav && Fav.list()) || [];
  if (!favs.length) { box.innerHTML = `<div class="muted">${t('관리 선수를 즐겨찾기(☆)로 등록하세요.')}</div>`; return; }
  const dt = r => r.match_date || r.competition.date_start || '';
  const scored = r => !r.is_dnf && r.qual_total != null;
  const data = [];
  for (const it of favs) {
    const a = await DB.athleteByKey(it.key); if (!a) continue;
    const car = await DB.athleteCareer(a.id);
    const cnt = new Map();
    car.forEach(r => { if (r.event.team_type === 'individual' && scored(r)) cnt.set(r.event.discipline, (cnt.get(r.event.discipline) || 0) + 1); });
    let mainDisc = null, mx = 0; for (const [d, c] of cnt) if (c > mx) { mx = c; mainDisc = d; }
    let best = null, form = '▬', formCls = 'flat';
    if (mainDisc) {
      const ml = car.filter(r => r.event.discipline === mainDisc && r.event.team_type === 'individual' && scored(r)).sort((x, y) => (dt(x)).localeCompare(dt(y)));
      best = Math.max(...ml.map(r => r.qual_total));
      if (ml.length >= 4) { const vals = ml.map(r => r.qual_total), n = vals.length, xm = (n - 1) / 2, ym = vals.reduce((s, v) => s + v, 0) / n; let num = 0, den = 0; vals.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) ** 2; }); const sl = den ? num / den : 0; if (sl > 0.15) { form = '▲'; formCls = 'up'; } else if (sl < -0.15) { form = '▼'; formCls = 'dn'; } }
    }
    let nat = null; try { const R = await DB.regionalAnalysis(a.id, year); if (R) { const dz = R.disciplines.find(d => d.disc === mainDisc) || R.disciplines[0]; if (dz) nat = `${dz.natRank}/${dz.natN}`; } } catch (e) { }
    const m = { g: 0, s: 0, b: 0 }, tmv = { g: 0, s: 0, b: 0 };
    car.filter(r => r.competition.year === year).forEach(r => { if (r.medal === 'gold') m.g++; else if (r.medal === 'silver') m.s++; else if (r.medal === 'bronze') m.b++; if (r.team_medal === 'gold') tmv.g++; else if (r.team_medal === 'silver') tmv.s++; else if (r.team_medal === 'bronze') tmv.b++; });
    data.push({ name: a.full_name, gender: a.gender, group: it.group, key: it.key, mainDisc, best, nat, form, formCls, m, tmv });
  }
  data.sort((x, y) => (y.best || 0) - (x.best || 0));
  const medStr = (g, s, b) => [g && `${medalBadge('gold')}${g}`, s && `${medalBadge('silver')}${s}`, b && `${medalBadge('bronze')}${b}`].filter(Boolean).join(' ') || '–';
  box.innerHTML = `<div class="table-wrap"><table class="team-tab">
    <thead><tr><th>${t('선수')}</th><th>${t('주 종목')}</th><th>${t('최고')}</th><th>${t('전국')}</th><th>${t('폼')}</th><th>${t('메달')}</th></tr></thead><tbody>` +
    data.map(x => `<tr><td class="tt-nm"><button class="lnk" data-akey="${esc(x.key || '')}">${esc(x.name)}</button>${x.gender ? ` <span class="g g-${x.gender}">${GENDER[x.gender]}</span>` : ''}${x.group ? `<i>${esc(t(x.group))}</i>` : ''}</td>
      <td>${x.mainDisc ? esc(DISC[x.mainDisc] || x.mainDisc) : '–'}</td>
      <td class="c"><b>${x.best != null ? x.best : '–'}</b></td>
      <td class="c">${x.nat || '–'}</td>
      <td class="c form-${x.formCls}">${x.form}</td>
      <td class="tt-md">${medStr(x.m.g, x.m.s, x.m.b)}${(x.tmv.g || x.tmv.s || x.tmv.b) ? ` <span class="tt-t">${medStr(x.tmv.g, x.tmv.s, x.tmv.b)}</span>` : ''}</td></tr>`).join('') +
    `</tbody></table></div>`;
  box.querySelectorAll('.lnk[data-akey]').forEach(btn => btn.onclick = async () => {
    const a = await DB.athleteByKey(btn.dataset.akey); if (!a) return;
    show('athlete'); renderCareer({ id: a.id, ...a }, $('#ath-detail'), $('#ath-list'));
  });
}

// 2026 지도 실적 증명서 (인쇄 가능) — 개인전 기본, 단체전 포함은 선택
async function openCoachReport(year) {
  const favs = (window.Fav && Fav.list()) || [];
  const coach = (window.CURRENT && (CURRENT.profile?.display_name || CURRENT.user?.email)) || t('지도자');
  let view = document.getElementById('report-view');
  if (view) view.remove();
  view = el('div', 'report-view'); view.id = 'report-view';
  view.innerHTML = `<div class="rv-bar no-print">
      <div class="rv-mode"><button class="rv-m on" data-mode="ind">${t('개인전만')}</button><button class="rv-m" data-mode="all">${t('개인+단체')}</button></div>
      <button class="rv-print" id="rv-print">🖨️ ${t('인쇄')}</button>
      <button class="rv-close" id="rv-close">${t('닫기')}</button></div>
    <div class="rv-doc" id="rv-doc"><div class="muted" style="padding:40px;text-align:center">${t('불러오는 중…')}</div></div>`;
  document.body.appendChild(view); pushOverlay();
  document.getElementById('rv-close').onclick = () => closeTop();
  document.getElementById('rv-print').onclick = () => window.print();

  // 선수별 집계 (종목별로 나눔)
  const DORDER = ['air', 'rapid_fire', 'sport', 'standard', 'centre_fire', 'pistol_50', 'air_rifle', 'air_rifle_std', 'rifle_3p', 'rifle_prone', 'rt', 'rt_mix', 'rt_std'];
  const comps = new Set();
  const athletes = [];
  for (const it of favs) {
    const a = await DB.athleteByKey(it.key); if (!a) continue;
    const car = (await DB.athleteCareer(a.id)).filter(r => r.competition.year === year);
    const ind = new Map();    // disc → {best,g,s,b,comps:Set,fin}
    const teamMed = new Map();// disc → {tg,ts,tb,comps:Set}
    const medalRows = [];     // 대회별 메달 수집
    car.forEach(r => {
      comps.add(r.competition.name);
      const d = r.event.discipline;
      if (r.event.team_type === 'individual' && !r.is_dnf && r.qual_total != null) {
        const o = ind.get(d) || { best: 0, g: 0, s: 0, b: 0, comps: new Set(), fin: 0 };
        o.best = Math.max(o.best, r.qual_total); o.comps.add(r.competition.name);
        if (r.medal === 'gold') o.g++; else if (r.medal === 'silver') o.s++; else if (r.medal === 'bronze') o.b++;
        if (r.final_score != null) o.fin++;
        ind.set(d, o);
      }
      if (r.team_medal) {
        const o = teamMed.get(d) || { tg: 0, ts: 0, tb: 0, comps: new Set() };
        if (r.team_medal === 'gold') o.tg++; else if (r.team_medal === 'silver') o.ts++; else o.tb++;
        o.comps.add(r.competition.name); teamMed.set(d, o);
      }
      if (r.medal || r.team_medal) medalRows.push({ comp: r.competition.name, date: r.competition.date_start || '', scope: r.competition.scope, ev: eventLabel(r.event), medal: r.medal, team_medal: r.team_medal });
    });
    const rankMap = {};
    try { const R = await DB.regionalAnalysis(a.id, year); if (R) R.disciplines.forEach(dz => rankMap[dz.disc] = { nat: dz.natRank, natN: dz.natN, reg: dz.regRank, regN: dz.regN }); } catch (e) { }
    const im = { g: 0, s: 0, b: 0 }, tmv = { g: 0, s: 0, b: 0 };
    ind.forEach(o => { im.g += o.g; im.s += o.s; im.b += o.b; });
    teamMed.forEach(o => { tmv.g += o.tg; tmv.s += o.ts; tmv.b += o.tb; });
    athletes.push({ key: it.key, name: a.full_name, gender: a.gender, group: it.group || t('기타'), ind, teamMed, rankMap, im, tmv, medals: medalRows, has: ind.size > 0 || teamMed.size > 0 });
  }
  const now = new Date();
  const dstr = `${now.getFullYear()}. ${now.getMonth() + 1}. ${now.getDate()}`;
  const medStr = (g, s, b) => [g && `${medalBadge('gold')}${g}`, s && `${medalBadge('silver')}${s}`, b && `${medalBadge('bronze')}${b}`].filter(Boolean).join(' ') || '–';
  const gbadge = x => x.gender ? ` <span class="g g-${x.gender}">${GENDER[x.gender]}</span>` : '';
  const nmCell = x => `${esc(x.name)}${gbadge(x)}${x.group ? `<i>${esc(t(x.group))}</i>` : ''}`;

  // 그룹 선택 필터 (기본 전체 선택) — 관심 선수 포함/제외를 코치가 직접 선택
  const allGroups = [...new Set(athletes.map(x => x.group))];
  const activeGroups = new Set(allGroups);
  let curMode = 'ind';
  if (allGroups.length) {
    const gc = el('div', 'rv-groups no-print');
    gc.innerHTML = `<span class="rv-glab">${t('그룹')}:</span>` + allGroups.map(g => `<button class="rv-g on" data-g="${esc(g)}">${esc(t(g))}</button>`).join('');
    view.querySelector('.rv-bar').insertBefore(gc, view.querySelector('.rv-print'));
    gc.querySelectorAll('.rv-g').forEach(b => b.onclick = () => {
      const g = b.dataset.g;
      if (activeGroups.has(g)) { activeGroups.delete(g); b.classList.remove('on'); } else { activeGroups.add(g); b.classList.add('on'); }
      renderDoc(curMode);
    });
  }

  function renderDoc(mode) {
    curMode = mode;
    const team = mode === 'all';
    const list = athletes.filter(x => activeGroups.has(x.group));
    const compSet = new Set();
    list.forEach(x => { x.ind.forEach(o => o.comps.forEach(c => compSet.add(c))); x.teamMed.forEach(o => o.comps.forEach(c => compSet.add(c))); });
    // 합계
    const tot = { g: 0, s: 0, b: 0, tg: 0, ts: 0, tb: 0, fin: 0 };
    list.forEach(x => { x.ind.forEach(o => { tot.g += o.g; tot.s += o.s; tot.b += o.b; tot.fin += o.fin; }); x.teamMed.forEach(o => { tot.tg += o.tg; tot.ts += o.ts; tot.tb += o.tb; }); });
    // 관리 선수 명단 (모든 선수 반드시 표시 — 그룹별)
    let roster = '';
    const byG = new Map(); list.forEach(x => { (byG.get(x.group) || byG.set(x.group, []).get(x.group)).push(x); });
    for (const g of allGroups) {
      const arr = byG.get(g); if (!arr) continue;
      const rows = arr.map(x => `<tr><td class="rc-nm">${esc(x.name)}${gbadge(x)}</td><td class="rc-md">${medStr(x.im.g, x.im.s, x.im.b)}</td>${team ? `<td class="rc-md">${medStr(x.tmv.g, x.tmv.s, x.tmv.b)}</td>` : ''}<td>${x.has ? '✓' : `<span class="rc-nod">${t('기록 없음')}</span>`}</td><td class="no-print rc-certcell">${x.key ? `<button class="rc-cert" data-k="${esc(x.key)}">📜 ${t('실적증명')}</button>` : ''}</td></tr>`).join('');
      roster += `<div class="rc-disc"><div class="rc-disc-h">${esc(t(g))} <span class="rc-gn">(${arr.length})</span></div>
        <table class="rc-tab"><thead><tr><th>${t('선수')}</th><th>${t('개인 메달')}</th>${team ? `<th>${t('단체 메달')}</th>` : ''}<th>${year} ${t('기록')}</th><th class="no-print"></th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    // 개인전 — 종목별 섹션
    let indSecs = '';
    DORDER.forEach(d => {
      const rows = list.filter(x => x.ind.has(d)).map(x => { const o = x.ind.get(d), rk = x.rankMap[d];
        return `<tr><td class="rc-nm">${nmCell(x)}</td><td><b>${o.best}</b></td><td>${rk ? `${rk.nat}/${rk.natN}` : '–'}</td><td class="rc-md">${medStr(o.g, o.s, o.b)}</td><td>${o.comps.size}</td></tr>`;
      }).join('');
      if (rows) indSecs += `<div class="rc-disc"><div class="rc-disc-h">🎯 ${esc(DISC[d] || d)}</div>
        <table class="rc-tab"><thead><tr><th>${t('선수')}</th><th>${t('최고점')}</th><th>${t('전국')}</th><th>${t('개인 메달')}</th><th>${t('참가 대회')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    });
    // 단체전 — 종목별 섹션 (선택)
    let teamSecs = '';
    if (team) {
      const td = new Set(); list.forEach(x => x.teamMed.forEach((_, d) => td.add(d)));
      DORDER.filter(d => td.has(d)).forEach(d => {
        const rows = list.filter(x => x.teamMed.has(d)).map(x => { const o = x.teamMed.get(d);
          return `<tr><td class="rc-nm">${nmCell(x)}</td><td class="rc-md">${medStr(o.tg, o.ts, o.tb)}</td><td>${o.comps.size}</td></tr>`;
        }).join('');
        if (rows) teamSecs += `<div class="rc-disc"><div class="rc-disc-h">👥 ${esc(DISC[d] || d)} ${t('단체')}</div>
          <table class="rc-tab"><thead><tr><th>${t('선수')}</th><th>${t('단체 메달')}</th><th>${t('참가 대회')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      });
      if (teamSecs) teamSecs = `<div class="rc-sech">👥 ${t('단체전')}</div>` + teamSecs;
    }
    // 대회별 획득 메달
    const compMap = new Map();
    list.forEach(x => x.medals.forEach(m => {
      const hasInd = !!m.medal, hasTeam = team && !!m.team_medal;
      if (!hasInd && !hasTeam) return;
      const o = compMap.get(m.comp) || { date: m.date, scope: m.scope, items: [], g: 0, s: 0, b: 0 };
      o.items.push({ name: x.name, gender: x.gender, ev: m.ev, medal: m.medal, team_medal: hasTeam ? m.team_medal : null });
      const bump = c => { if (c === 'gold') o.g++; else if (c === 'silver') o.s++; else if (c === 'bronze') o.b++; };
      if (hasInd) bump(m.medal); if (hasTeam) bump(m.team_medal);
      compMap.set(m.comp, o);
    }));
    let compMed = '';
    const compList = [...compMap.entries()].sort((a, b) => (b[1].date || '').localeCompare(a[1].date || ''));
    if (compList.length) {
      compMed = `<div class="rc-sech">🏅 ${t('대회별 획득 메달')}</div>`;
      compList.forEach(([name, o]) => {
        const rows = o.items.map(it => `<tr><td class="rc-nm">${esc(it.name)}${it.gender ? ` <span class="g g-${it.gender}">${GENDER[it.gender]}</span>` : ''}</td><td>${esc(it.ev)}</td><td class="rc-md">${it.medal ? medalBadge(it.medal) : ''}${it.team_medal ? ` ${medalBadge(it.team_medal)}<span class="tmlbl">${t('단체')}</span>` : ''}</td></tr>`).join('');
        compMed += `<div class="rc-disc"><div class="rc-disc-h">${(o.date || '').replace(/-/g, '.')} ${esc(name)} <span class="rc-gn">${medStr(o.g, o.s, o.b)}</span></div>
          <table class="rc-tab"><thead><tr><th>${t('선수')}</th><th>${t('종목')}</th><th>${t('메달')}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      });
    }
    const empty = !list.length;
    document.getElementById('rv-doc').innerHTML = `
      <div class="rc-head">
        <div class="rc-rings">${window.ringsSVG || ''}</div>
        <div class="rc-kick">${t('사격 · 베트남 사격연맹')}</div>
        <h1 class="rc-title">${year} ${t('지도 실적 증명서')}</h1>
        <div class="rc-coach">${t('지도자')}: <b>${esc(coach)}</b> · <span class="rc-scope">${team ? t('개인+단체') : t('개인전만')}</span></div>
      </div>
      <div class="rc-sum">
        <div><i>${t('지도 선수')}</i><b>${list.length}${t('명')}</b></div>
        <div><i>${t('참가 대회')}</i><b>${compSet.size}</b></div>
        <div class="hl"><i>${t('개인 메달')}</i><b>${tot.g + tot.s + tot.b}</b><span>${medStr(tot.g, tot.s, tot.b)}</span></div>
        ${team ? `<div><i>${t('단체 메달')}</i><b>${tot.tg + tot.ts + tot.tb}</b><span>${medStr(tot.tg, tot.ts, tot.tb)}</span></div>` : ''}
        <div><i>${t('결선 진출')}</i><b>${tot.fin}${t('회')}</b></div>
      </div>
      ${empty ? `<div class="muted" style="padding:24px;text-align:center">${t('관리 선수를 즐겨찾기(☆)로 등록하세요.')}</div>`
        : `<div class="rc-sech">📋 ${t('관리 선수 명단')}</div>${roster}${compMed}${indSecs ? `<div class="rc-sech">🎯 ${t('개인전')}</div>${indSecs}` : ''}${teamSecs}`}
      <div class="rc-foot">
        <div class="rc-note">${t('본 증명서는 베트남 사격연맹 공개 기록을 기준으로 자동 집계되었습니다.')} · ${t('발급일')} ${dstr}</div>
        ${reportSignature()}
      </div>`;
    view.querySelectorAll('.rc-cert').forEach(b => b.onclick = () => openAthleteCertificate([{ key: b.dataset.k }], year));
  }
  view.querySelectorAll('.rv-m').forEach(btn => btn.onclick = () => {
    view.querySelectorAll('.rv-m').forEach(b => b.classList.toggle('on', b === btn));
    renderDoc(btn.dataset.mode);
  });
  renderDoc('ind');   // 기본: 개인전 위주
}
window.openCoachReport = openCoachReport;

// 선수 실적 증명서 (개별 선수 · 공식 증명 톤) — 지도 실적에서 선수별 발급
async function buildCertificate(a, allRows, year) {
  const scored = r => !r.is_dnf && r.qual_total != null;
  const fmt = n => n == null ? '–' : (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const dsort = r => (r.match_date || r.competition.date_start || '');
  const rows = year === 'all' ? allRows : allRows.filter(r => r.competition.year === year);
  const allYears = [...new Set(allRows.map(r => r.competition.year))].sort();
  const by = a.birth_year, g = a.gender;
  const dstr = (() => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`; })();
  const periodLab = year === 'all' ? `${t('전체 기간')}${allYears.length ? ` · ${allYears[0]}–${allYears[allYears.length - 1]}` : ''}` : `${year}`;
  const curUnit = (() => { const wU = allRows.filter(r => r.unit_code); const dom = wU.filter(r => r.competition.scope !== 'international'); const p = (dom.length ? dom : wU).slice().sort((x, y) => dsort(y).localeCompare(dsort(x)))[0]; return (p && p.unit_code) || a.unit || ''; })();
  const medStr = m => [m.gold && `<span class="medal gold">${MEDAL.gold}</span>${m.gold}`, m.silver && `<span class="medal silver">${MEDAL.silver}</span>${m.silver}`, m.bronze && `<span class="medal bronze">${MEDAL.bronze}</span>${m.bronze}`].filter(Boolean).join(' ') || '–';
  const tile = (lab, val, sub) => `<div class="dos-tile"><i>${lab}</i><b>${val}</b>${sub ? `<s>${sub}</s>` : ''}</div>`;
  const im = { gold: 0, silver: 0, bronze: 0 }, tm = { gold: 0, silver: 0, bronze: 0 }; let fin = 0; const comps = new Set();
  rows.forEach(r => { if (r.medal) im[r.medal]++; if (r.team_medal) tm[r.team_medal]++; if (r.final_score != null) fin++; comps.add(r.competition.name + r.competition.year); });
  const gamesInd = rows.filter(r => r.event.team_type === 'individual' && scored(r)).length;
  const byD = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; (byD.get(r.event.discipline) || byD.set(r.event.discipline, []).get(r.event.discipline)).push(r); });
  let R = null; try { R = await DB.regionalAnalysis(a.id, year === 'all' ? RANK_YEAR : year); } catch (e) { }

  let h = `<div class="eval-doc cert-doc"><div class="dos-head cert-head">
    <div class="dos-rings">${window.ringsSVG || ''}</div>
    <div class="dos-htxt"><div class="dos-kick">${t('사격 · 베트남 사격연맹')}</div>
      <h1 class="cert-title">${t('선수 실적 증명서')}</h1><div class="cert-ten">Certificate of Athletic Achievement</div></div>
    <div class="dos-asof"><i>${t('기간')}</i><b>${periodLab}</b><s>${t('발급일')} ${dstr}</s></div></div>
    <div class="cert-sub"><b class="cert-name">${esc(a.full_name)}</b>${g ? ` <span class="g g-${g}">${GENDER[g]}</span>` : ''} · ${by ? `${by}${t('년생')}` : ''} · <b>${t('소속')} ${curUnit ? regionLabel(curUnit) : t('미상')}</b> · ${a.is_foreign ? esc(a.nationality || '') : t('베트남')}</div>`;

  if (!rows.length) return h + `<div class="muted" style="padding:20px;text-align:center">${t('해당 기간 기록이 없습니다.')}</div><div class="dos-foot"><div class="dos-note">${t('본 증명서는 베트남 사격연맹 공개 기록을 기준으로 자동 작성되었습니다.')} · ${t('발급일')} ${dstr}</div>${reportSignature()}</div></div>`;

  h += `<div class="dos-kpis">${tile(t('출전 대회'), comps.size, `${gamesInd} ${t('경기')}`)}${tile(t('개인 메달'), im.gold + im.silver + im.bronze, medStr(im))}${tile(t('단체 메달'), tm.gold + tm.silver + tm.bronze, medStr(tm))}${tile(t('결선 진출'), fin + t('회'), '')}${tile(t('종목'), byD.size, '')}</div>`;

  const medalRows = rows.filter(r => r.medal || r.team_medal).sort((x, y) => dsort(y).localeCompare(dsort(x)));
  if (medalRows.length) {
    h += `<div class="dos-sec">🏅 ${t('메달 획득 내역')} <span>${medalRows.length}${t('건')}</span></div>
      <table class="dos-tab"><thead><tr><th>${t('날짜')}</th><th>${t('대회')}</th><th>${t('종목')}</th><th>${t('메달')}</th><th>${t('순위')}</th></tr></thead><tbody>` +
      medalRows.map(r => `<tr><td>${(dsort(r) || '').slice(2, 10).replace(/-/g, '.')}</td><td class="dos-nm">${esc(r.competition.name)} <span class="scope ${r.competition.scope}">${SCOPE[r.competition.scope] || ''}</span></td><td>${esc(eventLabel(r.event))}</td><td class="dos-md">${r.medal ? medalBadge(r.medal) : ''}${r.team_medal ? medalBadge(r.team_medal) + `<s>${t('단체')}</s>` : ''}</td><td>${r.placement ? r.placement + t('위') : ''}</td></tr>`).join('') + `</tbody></table>`;
  }

  const discRows = [...byD.entries()].map(([k, arr]) => { const vs = arr.map(r => r.qual_total); const fins = arr.filter(r => r.final_score != null).map(r => r.final_score); const dz = R && R.disciplines ? R.disciplines.find(x => x.disc === k) : null; return { k, n: vs.length, best: Math.max(...vs), fin: fins.length ? Math.max(...fins) : null, dz }; }).sort((x, y) => (WEAPON_ORDER.indexOf(weaponOf(x.k)) - WEAPON_ORDER.indexOf(weaponOf(y.k))));
  if (discRows.length) {
    h += `<div class="dos-sec">🎯 ${t('종목별 최고 기록')}</div>
      <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('경기')}</th><th>${t('최고 본선')}</th><th>${t('결선 최고')}</th><th>${t('전국')}</th></tr></thead><tbody>` +
      discRows.map(d => `<tr><td class="dos-nm">${esc(DISC[d.k] || d.k)}</td><td>${d.n}</td><td class="dos-b">${fmt(d.best)}</td><td class="dos-pb">${d.fin != null ? finalFmt(d.fin, d.k) : '–'}</td><td>${d.dz ? `${d.dz.natRank}/${d.dz.natN} <s class="dos-unit">${t('상위')} ${d.dz.pct}%</s>` : '–'}</td></tr>`).join('') + `</tbody></table>`;
  }

  h += `<div class="cert-stmt">${t('위 선수는 상기 기록을 달성하였음을 증명합니다.')}</div>`;
  h += `<div class="dos-foot"><div class="dos-note">${t('본 증명서는 베트남 사격연맹 공개 기록을 기준으로 자동 작성되었습니다.')} · ${t('발급일')} ${dstr}</div>${reportSignature()}</div></div>`;
  return h;
}
async function openAthleteCertificate(items, year) {
  let view = document.getElementById('report-view'); if (view) view.remove();
  view = el('div', 'report-view'); view.id = 'report-view';
  view.innerHTML = `<div class="rv-bar no-print"><span class="rv-ttl">📜 ${t('선수 실적 증명서')}</span><button class="rv-print" id="rv-print">🖨️ ${t('인쇄')}</button><button class="rv-close" id="rv-close">${t('닫기')}</button></div>
    <div class="rv-doc dos-doc" id="rv-doc"><div class="muted" style="padding:40px;text-align:center">${t('불러오는 중…')}</div></div>`;
  document.body.appendChild(view); pushOverlay();
  $('#rv-close').onclick = () => closeTop();
  const parts = [], names = [];
  for (const it of (items || [])) {
    const a = it.id ? it : await DB.athleteByKey(it.key || it.identity_key); if (!a) continue;
    let rows = []; try { rows = await DB.athleteCareer(a.id); } catch (e) { }
    parts.push(await buildCertificate({ id: a.id, ...a }, rows, year)); names.push(a.full_name);
  }
  $('#rv-doc').innerHTML = parts.join('') || `<div class="muted" style="padding:40px;text-align:center">${t('기록이 없습니다.')}</div>`;
  $('#rv-print').onclick = () => {
    const fsafe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    const d = new Date(), pp = n => String(n).padStart(2, '0'); const ds = `${d.getFullYear()}${pp(d.getMonth() + 1)}${pp(d.getDate())}`;
    const nm = names.length === 1 ? fsafe(names[0]) : names.length + t('명');
    const prev = document.title; document.title = [nm, t('실적증명'), ds].filter(Boolean).join('_'); window.print(); setTimeout(() => { document.title = prev; }, 800);
  };
}
window.openAthleteCertificate = openAthleteCertificate;

// 선수 평가 보고서 (연말 총결산) — 연도 선택 · 단일/다중 선수 · 인쇄
async function openEvalReport(athletes, year) {
  athletes = (athletes || []).filter(Boolean);
  if (!athletes.length) return;
  let view = document.getElementById('report-view'); if (view) view.remove();
  view = el('div', 'report-view'); view.id = 'report-view';
  view.innerHTML = `<div class="rv-bar no-print">
      <label class="rv-yr">${t('연도')} <select id="ev-year"></select></label>
      <div class="rv-athsel no-print" id="ev-athsel"></div>
      <button class="rv-print" id="rv-print">🖨️ ${t('인쇄')}</button>
      <button class="rv-close" id="rv-close">${t('닫기')}</button></div>
    <div class="rv-doc" id="rv-doc"><div class="muted" style="padding:40px;text-align:center">${t('불러오는 중…')}</div></div>`;
  document.body.appendChild(view); pushOverlay();
  view.querySelector('#rv-close').onclick = () => closeTop();
  view.querySelector('#rv-print').onclick = () => window.print();

  const careers = new Map(); const yearsSet = new Set();
  for (const a of athletes) { const rows = await DB.athleteCareer(a.id); careers.set(a.id, rows); rows.forEach(r => yearsSet.add(r.competition.year)); }
  const years = [...yearsSet].sort((x, y) => y - x);
  let curYear = years.includes(year) ? year : (years[0] || year);
  const ysel = view.querySelector('#ev-year');
  ysel.innerHTML = years.map(y => `<option ${y === curYear ? 'selected' : ''}>${y}</option>`).join('');
  ysel.onchange = () => { curYear = +ysel.value; render(); };

  const selIds = new Set(athletes.map(a => a.id));
  if (athletes.length > 1) {
    const box = view.querySelector('#ev-athsel');
    box.innerHTML = `<span class="rv-glab">${t('선수')}:</span>` + athletes.map(a => `<label class="ev-chk"><input type="checkbox" checked data-id="${a.id}"> ${esc(a.full_name)}</label>`).join('');
    box.querySelectorAll('input').forEach(c => c.onchange = () => { if (c.checked) selIds.add(+c.dataset.id); else selIds.delete(+c.dataset.id); render(); });
  }

  async function render() {
    const doc = view.querySelector('#rv-doc');
    doc.innerHTML = `<div class="muted" style="padding:30px;text-align:center">${t('계산 중…')}</div>`;
    const parts = [];
    for (const a of athletes) { if (!selIds.has(a.id)) continue; parts.push(await renderAthleteEval(a, careers.get(a.id) || [], curYear)); }
    doc.innerHTML = parts.join('') || `<div class="muted" style="padding:30px;text-align:center">${t('선수를 선택하세요.')}</div>`;
  }
  render();
}
window.openEvalReport = openEvalReport;

// 선수 종합 프로파일(도시에) — 고밀도 전문 리포트 · 인쇄 가능
async function openDossier(a, rows) {
  rows = rows || [];
  let view = document.getElementById('report-view'); if (view) view.remove();
  view = el('div', 'report-view'); view.id = 'report-view';
  view.innerHTML = `<div class="rv-bar no-print">
      <span class="rv-ttl">📊 ${t('종합 프로파일')}</span>
      <button class="rv-print" id="rv-print">🖨️ ${t('인쇄')}</button>
      <button class="rv-close" id="rv-close">${t('닫기')}</button></div>
    <div class="rv-doc dos-doc" id="rv-doc"><div class="muted" style="padding:40px;text-align:center">${t('계산 중…')}</div></div>`;
  document.body.appendChild(view); pushOverlay();
  view.querySelector('#rv-close').onclick = () => closeTop();
  view.querySelector('#rv-print').onclick = () => window.print();

  const doc = view.querySelector('#rv-doc');
  const scored = r => !r.is_dnf && r.qual_total != null;
  const fmt = n => n == null ? '–' : (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const dstr = (() => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`; })();
  const dsort = r => (r.match_date || r.competition.date_start || '');
  const spark = (vals, w = 120, h = 26) => {
    const v = vals.filter(x => x != null); if (v.length < 2) return '';
    const mn = Math.min(...v), mx = Math.max(...v), rng = mx - mn || 1;
    const pts = v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - (x - mn) / rng * (h - 4) - 2).toFixed(1)}`).join(' ');
    const n = v.length, xm = (n - 1) / 2, ym = v.reduce((s, x) => s + x, 0) / n; let nu = 0, de = 0; v.forEach((y, x) => { nu += (x - xm) * (y - ym); de += (x - xm) ** 2; });
    const sl = de ? nu / de : 0, c = sl > 0.02 ? '#2f9e44' : sl < -0.02 ? '#e03131' : '#868e96';
    return `<svg class="dos-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.6"/></svg>`;
  };

  // 커리어 집계
  const im = { gold: 0, silver: 0, bronze: 0 }, tm = { gold: 0, silver: 0, bronze: 0 };
  let fin = 0, dom = 0, intl = 0; const comps = new Set(); const yset = new Set();
  rows.forEach(r => { if (r.medal) im[r.medal]++; if (r.team_medal) tm[r.team_medal]++; if (r.final_score != null) fin++; comps.add(r.competition.name + r.competition.year); yset.add(r.competition.year); if (r.competition.scope === 'international') intl++; else dom++; });
  const gamesInd = rows.filter(r => r.event.team_type === 'individual' && scored(r)).length;
  const years = [...yset].sort();
  const g = a.gender, by = a.birth_year;

  // 종목별(개인) 집계
  const byD = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; const k = r.event.discipline; (byD.get(k) || byD.set(k, []).get(k)).push(r); });
  const discRows = [...byD.entries()].map(([k, arr]) => {
    const srt = arr.slice().sort((x, y) => dsort(x).localeCompare(dsort(y)));
    const vs = srt.map(r => r.qual_total); const n = vs.length;
    const avg = vs.reduce((s, v) => s + v, 0) / n, best = Math.max(...vs), worst = Math.min(...vs);
    const sd = n > 1 ? Math.sqrt(vs.reduce((s, v) => s + (v - avg) ** 2, 0) / n) : null;
    const pbRow = srt.find(r => r.qual_total === best);
    return { k, n, avg, best, worst, sd, spark: spark(vs.slice(-16)), pbDate: pbRow ? dsort(pbRow).slice(0, 10) : '' };
  }).sort((x, y) => (CAL_ORDER.indexOf(x.k)) - (CAL_ORDER.indexOf(y.k)));

  // 비동기 데이터
  let R = null, stages = [], TR = null;
  try { R = await DB.regionalAnalysis(a.id, RANK_YEAR); } catch (e) { }
  try { stages = await DB.stageAnalysis(a.id, RANK_YEAR); } catch (e) { }
  try { TR = await DB.trainingOf(a.full_name); } catch (e) { }

  const tile = (lab, val, sub) => `<div class="dos-tile"><i>${lab}</i><b>${val}</b>${sub ? `<s>${sub}</s>` : ''}</div>`;
  const medStr = m => [m.gold && `<span class="medal gold">${MEDAL.gold}</span>${m.gold}`, m.silver && `<span class="medal silver">${MEDAL.silver}</span>${m.silver}`, m.bronze && `<span class="medal bronze">${MEDAL.bronze}</span>${m.bronze}`].filter(Boolean).join(' ') || '–';

  // 헤더
  let h = `<div class="dos-head">
    <div class="dos-rings">${window.ringsSVG || ''}</div>
    <div class="dos-htxt">
      <div class="dos-kick">${t('사격 · 베트남 사격연맹')} · ${t('종합 프로파일')}</div>
      <h1 class="dos-name">${esc(a.full_name)}${g ? ` <span class="g g-${g}">${GENDER[g]}</span>` : ''}</h1>
      <div class="dos-meta">${by ? `${by}${t('년생')} · ${t('만')} ${NOW_YEAR - by}${t('세')}` : ''}${a.unit ? ` · ${esc(a.unit)}` : ''} · ${a.is_foreign ? esc(a.nationality || '') : t('베트남')}${a.identity_key ? ` · <span class="dos-id">${esc((a.identity_key || '').split('|').slice(0, 2).join(' · '))}</span>` : ''}</div>
    </div>
    <div class="dos-asof"><i>${t('발급일')}</i><b>${dstr}</b><s>${years.length ? years[0] + '–' + years[years.length - 1] : ''}</s></div>
  </div>`;

  // KPI 타일
  h += `<div class="dos-kpis">
    ${tile(t('총 경기'), gamesInd, `${comps.size} ${t('개 대회')}`)}
    ${tile(t('개인 메달'), im.gold + im.silver + im.bronze, medStr(im))}
    ${tile(t('단체 메달'), tm.gold + tm.silver + tm.bronze, medStr(tm))}
    ${tile(t('결선 진출'), fin + t('회'), '')}
    ${tile(t('종목'), byD.size, '')}
    ${tile(t('국내') + '/' + t('국제'), dom + '/' + intl, '')}
    ${tile(t('활동'), (years.length ? (years[years.length - 1] - years[0] + 1) : 0) + t('년'), years.length + t('시즌'))}
    ${TR ? tile(t('훈련 세션'), TR.sessions.length, '') : ''}
  </div>`;

  // 종목별 성적
  h += `<div class="dos-sec">🎯 ${t('종목별 성적')} <span>${t('개인전 · 전 기간')}</span></div>
    <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>PB</th><th>${t('최저')}</th><th>σ</th><th>${t('추이')}</th><th>${t('전국')}</th></tr></thead><tbody>`;
  discRows.forEach(d => {
    const dz = R && R.disciplines ? R.disciplines.find(x => x.disc === d.k) : null;
    h += `<tr><td class="dos-nm">${esc(DISC[d.k] || d.k)}</td><td>${d.n}</td><td class="dos-b">${fmt(d.avg)}</td>
      <td class="dos-pb">${fmt(d.best)}<s>${d.pbDate ? d.pbDate.replace(/-/g, '.').slice(2) : ''}</s></td>
      <td>${fmt(d.worst)}</td><td>${d.sd != null ? '±' + d.sd.toFixed(1) : '–'}</td>
      <td class="dos-sp">${d.spark}</td>
      <td>${dz ? `<b>${dz.natRank}</b>/${dz.natN} <s>${dz.pct}%</s>` : '–'}</td></tr>`;
  });
  h += `</tbody></table>`;

  // 전국/지역 위상
  if (R && R.disciplines && R.disciplines.length) {
    const m = R.disciplines[0];
    h += `<div class="dos-sec">📍 ${RANK_YEAR} ${t('전국 위상')} <span>${esc(DISC[m.disc] || m.disc)}${R.region ? ' · ' + esc(R.region) : ''}</span></div>
      <div class="dos-kpis sm">
        ${tile(t('전국 순위'), `${m.natRank}<s2>/${m.natN}</s2>`, `${t('상위')} ${m.pct}%`)}
        ${m.regN ? tile(t('지역 순위'), `${m.regRank}<s2>/${m.regN}</s2>`, esc(m.regionTop || '')) : ''}
        ${tile(t('내 평균'), fmt(m.my), '')}
      </div>`;
    if (m.rivals && m.rivals.length) {
      h += `<table class="dos-tab compact"><thead><tr><th>${t('주요 경쟁자')}</th><th>${t('소속')}</th><th>${t('최고')}</th></tr></thead><tbody>` +
        m.rivals.slice(0, 5).map(rv => `<tr><td class="dos-nm">${esc(rv.name)}</td><td>${esc(rv.region || rv.unit || '')}</td><td class="dos-b">${fmt(rv.q != null ? rv.q : rv.best_qual)}</td></tr>`).join('') + `</tbody></table>`;
    }
  }

  // 단계 분석
  const stg = (stages || []).filter(s => s.stages && s.stages.length >= 2);
  if (stg.length) {
    h += `<div class="dos-sec">📊 ${t('단계 분석')} <span>${RANK_YEAR}</span></div><table class="dos-tab"><thead><tr><th>${t('종목')}</th>` +
      `<th>${t('단계')}</th><th>${t('평균')}</th><th>${t('최고')}</th><th>${t('전국')}</th></tr></thead><tbody>`;
    stg.forEach(dz => dz.stages.forEach((s, i) => {
      const weak = dz.stages.reduce((mn, x) => x.avg < mn.avg ? x : mn);
      h += `<tr><td class="dos-nm">${i === 0 ? esc(DISC[dz.disc] || dz.disc) : ''}</td>
        <td class="${s === weak ? 'dos-weak' : ''}">${esc(t(s.key))}${s === weak ? ' ▼' : ''}</td>
        <td class="dos-b">${fmt(s.avg)}</td><td>${fmt(s.best)}</td><td>${s.natN ? `${s.natRank}/${s.natN}` : '–'}</td></tr>`;
    }));
    h += `</tbody></table>`;
  }

  // 훈련 분석
  if (TR && TR.sessions && TR.sessions.length) {
    const S = TR.sessions;
    const per10 = s => (s.series && s.series.length) ? s.series.reduce((a, b) => a + b, 0) / s.series.length : (s.avg != null ? s.avg : null);
    const byDk = new Map(); S.forEach(s => { const k = s.dk || s.disc; (byDk.get(k) || byDk.set(k, []).get(k)).push(s); });
    const compP10 = new Map(); const cAg = new Map();
    rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; const ns = r.event.n_series || 6; const o = cAg.get(r.event.discipline) || { s: 0, n: 0 }; o.s += r.qual_total / ns; o.n++; cAg.set(r.event.discipline, o); });
    cAg.forEach((o, d) => compP10.set(d, o.s / o.n));
    const mt = S.filter(s => s.is_match).length;
    h += `<div class="dos-sec">🏋️ ${t('훈련 분석')} <span>${S.length}${t('세션')} · ${t('훈련')} ${S.length - mt}·${t('실전')} ${mt}</span></div>
      <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('세션')}</th><th>${t('세션 평균')}</th><th>${t('최고')}</th><th>σ</th><th>${t('대회 평균')}</th><th>${t('대회 대비')}</th><th>${t('추이')}</th></tr></thead><tbody>`;
    [...byDk.entries()].sort((x, y) => y[1].length - x[1].length).forEach(([k, arr]) => {
      const vs = arr.map(per10).filter(v => v != null); if (!vs.length) return;
      const avg = vs.reduce((s, v) => s + v, 0) / vs.length, best = Math.max(...vs);
      const sd = vs.length > 1 ? Math.sqrt(vs.reduce((s, v) => s + (v - avg) ** 2, 0) / vs.length) : null;
      const cA = compP10.get(k), delta = cA != null ? avg - cA : null;
      const lbl = DISC[k] || (k === 'std25' ? t('25m 정밀') : k);
      h += `<tr><td class="dos-nm">${esc(lbl)}</td><td>${arr.length}</td><td class="dos-b">${fmt(avg)}</td><td>${fmt(best)}</td><td>${sd != null ? '±' + sd.toFixed(1) : '–'}</td>
        <td>${cA != null ? fmt(cA) : '–'}</td><td class="${delta >= 0 ? 'up' : 'dn'}">${delta != null ? (delta >= 0 ? '+' : '') + delta.toFixed(1) : '–'}</td>
        <td class="dos-sp">${spark(vs.slice(-16))}</td></tr>`;
    });
    h += `</tbody></table>`;
  }

  // 연도별 성적
  h += `<div class="dos-sec">📅 ${t('연도별 성적')}</div><table class="dos-tab"><thead><tr><th>${t('연도')}</th><th>${t('경기')}</th><th>${t('개인 메달')}</th><th>${t('단체 메달')}</th><th>${t('결선 진출')}</th></tr></thead><tbody>`;
  years.slice().reverse().forEach(y => {
    const yr = rows.filter(r => r.competition.year === y);
    const yi = { gold: 0, silver: 0, bronze: 0 }, yt = { gold: 0, silver: 0, bronze: 0 }; let yf = 0;
    yr.forEach(r => { if (r.medal) yi[r.medal]++; if (r.team_medal) yt[r.team_medal]++; if (r.final_score != null) yf++; });
    h += `<tr><td class="dos-b">${y}</td><td>${yr.filter(r => r.event.team_type === 'individual' && scored(r)).length}</td><td>${medStr(yi)}</td><td>${medStr(yt)}</td><td>${yf}${t('회')}</td></tr>`;
  });
  h += `</tbody></table>`;

  // 대회 기록 전체
  h += `<div class="dos-sec">🗂️ ${t('대회 기록')} <span>${rows.length}${t('건')}</span></div>
    <table class="dos-tab log"><thead><tr><th>${t('날짜')}</th><th>${t('대회')}</th><th>${t('종목')}</th><th>${t('본선')}</th><th>${t('결선')}</th><th>${t('메달')}</th><th>${t('순위')}</th></tr></thead><tbody>`;
  rows.slice().sort((x, y) => dsort(y).localeCompare(dsort(x))).forEach(r => {
    h += `<tr><td>${(dsort(r) || '').slice(2, 10).replace(/-/g, '.')}</td>
      <td class="dos-nm">${esc(r.competition.name)} <span class="scope ${r.competition.scope}">${SCOPE[r.competition.scope] || ''}</span></td>
      <td>${esc(eventLabel(r.event))}</td>
      <td class="dos-b">${r.qual_total != null ? fmt(r.qual_total) : (r.is_dnf ? 'DNF' : '–')}</td>
      <td>${r.final_score != null ? r.final_score : ''}</td>
      <td class="dos-md">${r.medal ? medalBadge(r.medal) : ''}${r.team_medal ? medalBadge(r.team_medal) + `<s>${t('단체')}</s>` : ''}</td>
      <td>${r.placement ? r.placement + t('위') : ''}</td></tr>`;
  });
  h += `</tbody></table>`;

  h += `<div class="dos-foot"><div class="dos-note">${t('본 보고서는 베트남 사격연맹 공개 기록을 기준으로 자동 작성되었습니다.')} · ${t('발급일')} ${dstr}</div>${reportSignature()}</div>`;
  doc.innerHTML = h;
}
window.openDossier = openDossier;

// ── 통합 평가 리포트 (종합 프로파일 + 평가 + 시리즈/월별/연도별 심층분석) ──
const REPORT_SPARK = (vals, w = 120, h = 26) => {
  const v = vals.filter(x => x != null); if (v.length < 2) return '';
  const mn = Math.min(...v), mx = Math.max(...v), rng = mx - mn || 1;
  const pts = v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - (x - mn) / rng * (h - 4) - 2).toFixed(1)}`).join(' ');
  const n = v.length, xm = (n - 1) / 2, ym = v.reduce((s, x) => s + x, 0) / n; let nu = 0, de = 0; v.forEach((y, x) => { nu += (x - xm) * (y - ym); de += (x - xm) ** 2; });
  const sl = de ? nu / de : 0, c = sl > 0.02 ? '#2f9e44' : sl < -0.02 ? '#e03131' : '#868e96';
  return `<svg class="dos-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.6"/></svg>`;
};
// 값 라벨 달린 스파크라인 셀 (표 추이 칸): 미니 선 + 끝값 + 추세화살표, title=시작→끝(범위)
function REPORT_SPARKCELL(vals) {
  const v = (vals || []).filter(x => x != null);
  if (v.length < 2) return v.length ? `<b class="sp2-e">${v[0].toFixed(1)}</b>` : '–';
  const first = v[0], last = v[v.length - 1], d = last - first, mn = Math.min(...v), mx = Math.max(...v);
  const arr = d > 0.05 ? '▲' : d < -0.05 ? '▼' : '▬', cls = d > 0.05 ? 'up' : d < -0.05 ? 'dn' : 'flat';
  return `<span class="sp2" title="${first.toFixed(1)} → ${last.toFixed(1)} (${t('최저')} ${mn.toFixed(1)} · ${t('최고')} ${mx.toFixed(1)})">${REPORT_SPARK(v, 84, 22)}<span class="sp2-e ${cls}">${last.toFixed(1)} ${arr}</span></span>`;
}
// 큰 라인 차트 (대회 본선 추이): 점마다 점수(위)·날짜(아래) 라벨, 메달 색 점, min/mid/max 눈금
function REPORT_LINE(pts, w = 700, h = 188) {
  if (!pts || pts.length < 2) return '';
  const vals = pts.map(p => p.val), mn = Math.min(...vals), mx = Math.max(...vals), rng = mx - mn || 1;
  const L = 30, Rp = 12, T = 24, B = 40;
  const X = i => L + i / (pts.length - 1) * (w - L - Rp), Y = v => T + (1 - (v - mn) / rng) * (h - T - B);
  const mc = { gold: '#b8860b', silver: '#8a8f98', bronze: '#a9622f' };
  const dd = d => (d || '').slice(2).replace(/-/g, '.');
  const step = pts.length > 13 ? 2 : 1;
  let g = '';
  [mx, (mn + mx) / 2, mn].forEach(gv => { const y = Y(gv); g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${w - Rp}" y2="${y.toFixed(1)}" stroke="#eef1f6"/><text x="${L - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#c2c9d4">${gv.toFixed(0)}</text>`; });
  g += `<polyline points="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.val).toFixed(1)}`).join(' ')}" fill="none" stroke="#0b5cab" stroke-width="2.6" stroke-linejoin="round"/>`;
  pts.forEach((p, i) => {
    const x = X(i), y = Y(p.val), c = p.medal ? mc[p.medal] : '#0b5cab';
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.medal ? 4.4 : 3}" fill="${c}"${p.medal ? ' stroke="#fff" stroke-width="1.1"' : ''}/>`;
    g += `<text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${p.medal ? c : '#0c1a30'}">${p.val}</text>`;
    if (p.place) g += `<text x="${x.toFixed(1)}" y="${(y + 13).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${p.medal ? c : '#8a94a6'}">${p.place}${t('위')}</text>`;
    if (i % step === 0 || i === pts.length - 1) g += `<text x="${x.toFixed(1)}" y="${h - 15}" text-anchor="middle" font-size="8.5" fill="#8a94a6">${dd(p.date)}</text>`;
  });
  return `<svg class="dos-line" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}
// 다중 라인 차트 (월별 대회/훈련): x=월 라벨, 각 시리즈 점마다 값 라벨
function REPORT_MLINE(labels, series, w = 720, h = 220) {
  const all = series.flatMap(s => s.vals.filter(v => v != null));
  if (all.length < 2) return '';
  const dmn = Math.min(...all), dmx = Math.max(...all), pad = (dmx - dmn || 1) * 0.22;
  const ymin = dmn - pad, ymax = dmx + pad, rng = ymax - ymin;
  const L = 32, Rp = 16, T = 20, B = 40;
  const X = i => L + (labels.length === 1 ? (w - L - Rp) / 2 : i / (labels.length - 1) * (w - L - Rp)), Y = v => T + (1 - (v - ymin) / rng) * (h - T - B);
  let g = '';
  [dmx, (dmn + dmx) / 2, dmn].forEach(gv => { const y = Y(gv); g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${w - Rp}" y2="${y.toFixed(1)}" stroke="#eef1f6"/><text x="${L - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#aab3c0">${gv.toFixed(1)}</text>`; });
  labels.forEach((lb, i) => { g += `<text x="${X(i).toFixed(1)}" y="${h - 12}" text-anchor="middle" font-size="9" fill="#8a94a6">${lb}</text>`; });
  // 라벨 겹침 완화: 같은 x에서 두 시리즈 값이 가까우면 하나는 위, 하나는 아래로 벌림
  series.forEach((s, si) => {
    const pts = s.vals.map((v, i) => v == null ? null : [X(i), Y(v), v, i]).filter(Boolean);
    if (pts.length < 1) return;
    if (pts.length >= 2) g += `<polyline points="${pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round"/>`;
    pts.forEach(p => {
      g += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="${s.color}" stroke="#fff" stroke-width="1"/>`;
      // 다른 시리즈의 같은 x 값과 비교해 위/아래 결정
      let above = si === 0;
      const other = series[si === 0 ? 1 : 0];
      if (other && other.vals[p[3]] != null) above = p[2] >= other.vals[p[3]]; // 값이 큰 쪽이 위
      const dy = above ? -9 : 16;
      g += `<text x="${p[0].toFixed(1)}" y="${(p[1] + dy).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="${s.color}" paint-order="stroke" stroke="#fff" stroke-width="3" stroke-linejoin="round">${p[2].toFixed(1)}</text>`;
    });
  });
  return `<svg class="dos-line" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}
function REPORT_RADAR(axes, size = 200) {
  const n = axes.length; if (n < 3) return '';
  const cx = size / 2, cy = size / 2 + 4, R = size / 2 - 34;
  const pt = (i, r) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; };
  let g = '';
  [0.34, 0.67, 1].forEach(f => { const p = axes.map((_, i) => pt(i, R * f).map(x => x.toFixed(1)).join(',')).join(' '); g += `<polygon points="${p}" fill="none" stroke="#e2e7ef" stroke-width="1"/>`; });
  axes.forEach((a, i) => { const [x, y] = pt(i, R); g += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e8edf3"/>`; const [lx, ly] = pt(i, R + 15); g += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="8.5" fill="#55617a" text-anchor="middle" dominant-baseline="middle">${esc(a.label)}</text>`; });
  const dp = axes.map((a, i) => pt(i, R * Math.max(0.04, Math.min(1, a.val))).map(x => x.toFixed(1)).join(',')).join(' ');
  g += `<polygon points="${dp}" fill="rgba(11,92,171,.18)" stroke="#0b5cab" stroke-width="1.8"/>`;
  axes.forEach((a, i) => { const [x, y] = pt(i, R * Math.max(0.04, Math.min(1, a.val))); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="#0b5cab"/>`; });
  return `<svg class="dos-radar" viewBox="0 0 ${size} ${size}">${g}</svg>`;
}
// 보고서/증명서 공통 서명 블록 (명함 기반) — 인쇄 시 함께 출력
function reportSignature() {
  return `<div class="dos-sign">
    <div class="dos-sign-name">RYONG&nbsp;SUNWOO</div>
    <div class="dos-sign-role">${t('권총 사격 전문가')} · ISSF ${t('국제심판')}</div>
    <div class="dos-sign-contact">✉ sunwooryong@gmail.com</div>
    <div class="dos-sign-contact">☎ +82 10-7155-7575 · +84 36 970 0253</div>
    <div class="dos-sign-org">National Youth Athletes Training Center · Da Nang, Vietnam</div>
  </div>`;
}
// 평가보고서 섹션 재배치: 현황→강약점→세부→추세→전망→부록 서사 순서 (섹션 머리 이모지로 식별, 언어 무관)
// 예측사격 8방향 분석 — 예측 GAS(?api=dir8) 라이브 집계 (선수별 방향분포·자기인식)
let _DIR8 = null, _DIR8p = null;
const DIR8_URL = 'https://script.google.com/macros/s/AKfycbz5_L2mocoXlEYEATQEr4a1QOAHQmW_lwPt2REKJH0p20fOVLGDoONNDcpEDO40fKzw/exec?api=dir8';
function loadDir8() {
  if (_DIR8) return Promise.resolve(_DIR8);
  if (_DIR8p) return _DIR8p;
  _DIR8p = fetch(DIR8_URL, { cache: 'no-store' }).then(r => r.json()).then(j => { _DIR8 = j; return j; }).catch(() => ({ athletes: [] }));
  return _DIR8p;
}
window.loadDir8 = loadDir8;

function reorderReportSections(html) {
  const footIdx = html.indexOf('<div class="dos-foot">');
  const foot = footIdx >= 0 ? html.slice(footIdx) : '';
  const body = footIdx >= 0 ? html.slice(0, footIdx) : html;
  const first = body.indexOf('<div class="dos-sec">');
  if (first < 0) return html;
  const pre = body.slice(0, first);
  const chunks = body.slice(first).split('<div class="dos-sec">').filter(c => c.trim()).map(c => '<div class="dos-sec">' + c);
  const ORDER = ['📝', '📊', '🎯', '🎖️', '🔬', '🔢', '🧩', '📈', '🏆', '📅', '🌤️', '🏋️', '🧭', '🎮', '👥', '🔮', '🗂️'];
  const re = /📝|📊|🎯|🎖️|🔬|🔢|🧩|📈|🏆|📅|🌤️|🏋️|🎮|👥|🔮|🗂️/;
  const keyOf = c => { const m = c.slice(0, 180).match(re); const i = m ? ORDER.indexOf(m[0]) : -1; return i < 0 ? 99 : i; };
  return pre + chunks.map((c, i) => [keyOf(c), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]).join('') + foot;
}
async function buildReportSection(a, allRows, year) {
  const scored = r => !r.is_dnf && r.qual_total != null;
  const fmt = n => n == null ? '–' : (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const dsort = r => (r.match_date || r.competition.date_start || '');
  const sd = vs => vs.length > 1 ? Math.sqrt(vs.reduce((s, v) => s + (v - vs.reduce((p, q) => p + q, 0) / vs.length) ** 2, 0) / vs.length) : null;
  const allYears = [...new Set(allRows.map(r => r.competition.year))].sort();
  const rows = year === 'all' ? allRows : allRows.filter(r => r.competition.year === year);
  const anYear = year === 'all' ? RANK_YEAR : year;
  const g = a.gender, by = a.birth_year;
  const dstr = (() => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`; })();
  const periodLab = year === 'all' ? `${t('전체 기간')}${allYears.length ? ` · ${allYears[0]}–${allYears[allYears.length - 1]}` : ''}` : `${year}`;
  const tile = (lab, val, sub) => `<div class="dos-tile"><i>${lab}</i><b>${val}</b>${sub ? `<s>${sub}</s>` : ''}</div>`;
  const medStr = m => [m.gold && `<span class="medal gold">${MEDAL.gold}</span>${m.gold}`, m.silver && `<span class="medal silver">${MEDAL.silver}</span>${m.silver}`, m.bronze && `<span class="medal bronze">${MEDAL.bronze}</span>${m.bronze}`].filter(Boolean).join(' ') || '–';

  // 커리어 집계
  const im = { gold: 0, silver: 0, bronze: 0 }, tm = { gold: 0, silver: 0, bronze: 0 };
  let fin = 0, dom = 0, intl = 0; const comps = new Set();
  rows.forEach(r => { if (r.medal) im[r.medal]++; if (r.team_medal) tm[r.team_medal]++; if (r.final_score != null) fin++; comps.add(r.competition.name + r.competition.year); if (r.competition.scope === 'international') intl++; else dom++; });
  const gamesInd = rows.filter(r => r.event.team_type === 'individual' && scored(r)).length;

  // 종목별
  const byD = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; (byD.get(r.event.discipline) || byD.set(r.event.discipline, []).get(r.event.discipline)).push(r); });
  const discRows = [...byD.entries()].map(([k, arr]) => {
    const srt = arr.slice().sort((x, y) => dsort(x).localeCompare(dsort(y)));
    const vs = srt.map(r => r.qual_total), n = vs.length, avg = vs.reduce((s, v) => s + v, 0) / n;
    const pbRow = srt.find(r => r.qual_total === Math.max(...vs));
    const its = srt.filter(r => r.inner_tens != null).map(r => r.inner_tens);
    const itAvg = its.length ? its.reduce((s, v) => s + v, 0) / its.length : null;
    return { k, n, avg, best: Math.max(...vs), worst: Math.min(...vs), sd: sd(vs), itAvg, itBest: its.length ? Math.max(...its) : null, sparkVals: vs.slice(-16), pbDate: pbRow ? dsort(pbRow).slice(0, 10) : '', pbComp: pbRow ? pbRow.competition.name : '', arr: srt };
  }).sort((x, y) => y.n - x.n);
  const mainK = discRows[0] ? discRows[0].k : null;

  // 비동기
  let R = null, stages = [], TR = null;
  try { R = await DB.regionalAnalysis(a.id, anYear); } catch (e) { }
  try { stages = await DB.stageAnalysis(a.id, anYear); } catch (e) { }
  try { TR = await DB.trainingOf(a.full_name); } catch (e) { }
  let P = null, Pall = []; // 예측 (총평+예측섹션 공용) · Pall=전 종목
  try {
    if (window.Predict) {
      const trs = (TR && TR.sessions) || [];
      const dc = {};
      trs.forEach(s => { const d = s.dk || s.disc; if (d) dc[d] = (dc[d] || 0) + 1; });
      (allRows || []).forEach(r => { const d = (r.event && r.event.discipline) || r.discipline; const indiv = r.event ? r.event.team_type === 'individual' : true; if (d && indiv) dc[d] = (dc[d] || 0) + 1; });
      const dList = Object.keys(dc).sort((x, y) => dc[y] - dc[x]);
      let _dk = (mainK && dc[mainK]) ? mainK : (window.Predict.mainDisc(trs) || dList[0] || mainK);
      if (_dk && (trs.length || (allRows && allRows.length))) {
        P = window.Predict.forecast(_dk, trs, allRows, {});
        Pall = dList.map(d => { let Rr; try { Rr = window.Predict.forecast(d, trs, allRows, {}); } catch (e) { Rr = { low: true }; } return { d, R: Rr }; });
      }
    }
  } catch (e) { }
  const per10t = s => (s.series && s.series.length) ? s.series.reduce((a, b) => a + b, 0) / s.series.length : (s.avg != null ? s.avg : null);
  // 소속: 최근 국내대회 unit 우선(없으면 전체 최근, 그래도 없으면 전달값) → 항상 표시
  const curUnit = (() => {
    const withU = allRows.filter(r => r.unit_code);
    const dom = withU.filter(r => r.competition.scope !== 'international');
    const pick = (dom.length ? dom : withU).slice().sort((x, y) => dsort(y).localeCompare(dsort(x)))[0];
    return (pick && pick.unit_code) || a.unit || a.units || '';
  })();

  let h = `<div class="eval-doc"><div class="dos-head">
    <div class="dos-rings">${window.ringsSVG || ''}</div>
    <div class="dos-htxt"><div class="dos-kick">${t('사격 · 베트남 사격연맹')} · ${t('평가 보고서')}</div>
      <h1 class="dos-name">${esc(a.full_name)}${g ? ` <span class="g g-${g}">${GENDER[g]}</span>` : ''}</h1>
      <div class="dos-meta">${by ? `${by}${t('년생')} · ${t('만')} ${NOW_YEAR - by}${t('세')}` : ''} · <b class="dos-unit-b">${t('소속')} ${curUnit ? regionLabel(curUnit) : t('미상')}</b> · ${a.is_foreign ? esc(a.nationality || '') : t('베트남')}</div></div>
    <div class="dos-asof"><i>${t('기간')}</i><b>${periodLab}</b><s>${t('발급일')} ${dstr}</s></div></div>`;

  if (!rows.length) return h + `<div class="muted" style="padding:20px;text-align:center">${year} ${t('기록이 없습니다.')}</div></div>`;

  // KPI
  h += `<div class="dos-kpis">
    ${tile(t('총 경기'), gamesInd, `${comps.size} ${t('개 대회')}`)}
    ${tile(t('개인 메달'), im.gold + im.silver + im.bronze, medStr(im))}
    ${tile(t('단체 메달'), tm.gold + tm.silver + tm.bronze, medStr(tm))}
    ${tile(t('결선 진출'), fin + t('회'), '')}
    ${tile(t('종목'), byD.size, '')}
    ${tile(t('국내') + '/' + t('국제'), dom + '/' + intl, '')}
    ${TR ? tile(t('훈련 세션'), TR.sessions.length, '') : ''}</div>`;

  // 종목별 성적
  h += `<div class="dos-sec">🎯 ${t('종목별 성적')} <span class="dos-help">${t('평균·PB·일관성·전국순위')}</span> <span>${periodLab}</span></div>
    <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>PB</th><th>${t('최저')}</th><th>σ</th><th>10x</th><th>${t('추이')}</th><th>${t('전국')}</th></tr></thead><tbody>`;
  const discSorted = discRows.slice().sort((x, y) => (WEAPON_ORDER.indexOf(weaponOf(x.k)) - WEAPON_ORDER.indexOf(weaponOf(y.k))) || (y.n - x.n));
  let curW = null;
  discSorted.forEach(d => {
    const w = weaponOf(d.k);
    if (w !== curW) { curW = w; h += `<tr class="dos-grp"><td colspan="9">${t(w)}</td></tr>`; }
    const dz = R && R.disciplines ? R.disciplines.find(x => x.disc === d.k) : null;
    h += `<tr><td class="dos-nm">${esc(DISC[d.k] || d.k)}</td><td>${d.n}</td><td class="dos-b">${fmt(d.avg)}</td><td class="dos-pb">${fmt(d.best)}<s>${d.pbDate ? d.pbDate.replace(/-/g, '.').slice(2) : ''}</s></td><td>${fmt(d.worst)}</td><td>${d.sd != null ? '±' + d.sd.toFixed(1) : '–'}</td><td class="dos-x">${d.itAvg != null ? d.itAvg.toFixed(1) : '–'}</td><td class="dos-sp">${REPORT_SPARKCELL(d.sparkVals)}</td><td>${dz ? `<b>${dz.natRank}</b>/${dz.natN} <s>${dz.pct}%</s>` : '–'}</td></tr>`;
  });
  h += `</tbody></table><div class="dos-cap">${t('σ=일관성(작을수록 안정) · 10x=이너텐 평균 · 추이=최근 16경기 본선 흐름(끝 숫자=최근값) · 전국=현재 순위/인원')}</div>`;

  // 단체·혼성 (개인전과 분리)
  const teamRows = new Map();
  rows.forEach(r => { if (r.event.team_type === 'individual' || r.is_dnf || r.qual_total == null) return; const key = r.event.discipline + '|' + r.event.team_type; const o = teamRows.get(key) || { disc: r.event.discipline, tt: r.event.team_type, vals: [], med: 0 }; o.vals.push(r.qual_total); if (r.medal || r.team_medal) o.med++; teamRows.set(key, o); });
  if (teamRows.size) {
    h += `<div class="dos-sec">👥 ${t('단체·혼성')} <span class="dos-help">${t('개인전과 분리 집계')}</span></div>
      <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('구분')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>${t('최고')}</th><th>${t('메달')}</th></tr></thead><tbody>` +
      [...teamRows.values()].sort((x, y) => (WEAPON_ORDER.indexOf(weaponOf(x.disc)) - WEAPON_ORDER.indexOf(weaponOf(y.disc)))).map(o => {
        const avg = o.vals.reduce((s, v) => s + v, 0) / o.vals.length;
        return `<tr><td class="dos-nm">${esc(DISC[o.disc] || o.disc)}</td><td>${o.tt === 'mixed_team' ? t('혼성단체') : t('단체')}</td><td>${o.vals.length}</td><td class="dos-b">${fmt(avg)}</td><td>${fmt(Math.max(...o.vals))}</td><td>${o.med ? o.med + t('개') : '–'}</td></tr>`;
      }).join('') + `</tbody></table>`;
  }

  // 결선 분석 (결선 점수 보유 종목)
  const finByD = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || r.final_score == null) return; const o = finByD.get(r.event.discipline) || { vals: [], med: 0, dates: [] }; o.vals.push(r.final_score); if (r.medal) o.med++; o.dates.push({ date: (dsort(r) || '').slice(0, 10), val: r.final_score, medal: r.medal }); finByD.set(r.event.discipline, o); });
  if (finByD.size) {
    const totFin = [...finByD.values()].reduce((s, o) => s + o.vals.length, 0);
    const totMed = [...finByD.values()].reduce((s, o) => s + o.med, 0);
    h += `<div class="dos-sec">🎖️ ${t('결선 분석')} <span class="dos-help">${t('결선 진출 성적·전환율')}</span></div>
      <div class="dos-cap">${t('결선=본선 통과 후 최종 순위 결정전 (별도 점수 체계)')}</div>
      <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('결선 진출')}</th><th>${t('전환율')}</th><th>${t('결선 평균')}</th><th>${t('최고')}</th><th>${t('단위')}</th><th>${t('메달')}</th><th>${t('메달 가능성')}</th></tr></thead><tbody>`;
    [...finByD.entries()].sort((x, y) => (WEAPON_ORDER.indexOf(weaponOf(x[0])) - WEAPON_ORDER.indexOf(weaponOf(y[0])))).forEach(([k, o]) => {
      const dr = discRows.find(d => d.k === k); const qn = dr ? dr.n : o.vals.length;
      const conv = qn ? Math.round(o.vals.length / qn * 100) : null;
      const avg = o.vals.reduce((s, v) => s + v, 0) / o.vals.length;
      const convCls = conv == null ? '' : conv >= 50 ? 'up' : conv < 25 ? 'dn' : '';
      // 결선 메달 획득 가능성: 과거 (메달/결선진출)을 결선 기본 메달률(~37%=3/8)로 소표본 보정(사전가중 W=2)
      const W = 2, base = 0.37;
      const medProb = Math.round((o.med + base * W) / (o.vals.length + W) * 100);
      const low = o.vals.length < 3;
      const medCls = medProb >= 50 ? 'up' : medProb < 20 ? 'dn' : '';
      h += `<tr><td class="dos-nm">${esc(DISC[k] || k)}</td><td>${o.vals.length}${t('회')}</td><td class="${convCls}">${conv != null ? conv + '%' : '–'}</td><td class="dos-b">${finalFmt(avg, k)}</td><td class="dos-pb">${finalFmt(Math.max(...o.vals), k)}</td><td class="dos-unit">${finalUnit(k)}</td><td>${o.med ? o.med + t('개') : '–'}</td><td class="${medCls}">~${medProb}%${low ? `<s class="dos-brk">${t('정보부족')}</s>` : ''}</td></tr>`;
    });
    h += `</tbody></table><div class="dos-cap">${t('전환율=본선 경기 대비 결선 진출 비율')} · ${t('메달 가능성=결선 진출 시 메달 확률(과거 성과·소표본 보정)')} · ${t('총')} ${totFin}${t('회')} · ${t('메달')} ${totMed}${t('개')}</div>`;
  }

  // 강·약점 막대 그래프 (종목별 전국 백분위, 무기군 소계)
  const barCol = p => p >= 66 ? '#2f9e44' : p >= 33 ? '#f59f00' : '#e03131';
  const pctBars = discRows.map(d => { const dz = R && R.disciplines ? R.disciplines.find(x => x.disc === d.k) : null; return dz ? { k: d.k, label: DISC[d.k] || d.k, pct: dz.pct, rank: dz.natRank, n: dz.natN } : null; }).filter(Boolean);
  if (pctBars.length) {
    const barRow = b => `<div class="dos-bar"><span class="dos-bl">${esc(b.label)}</span><span class="dos-btrack"><s style="width:${Math.max(3, b.pct)}%;background:${barCol(b.pct)}"></s></span><b class="dos-bv">${t('상위')} ${b.pct}%</b><s class="dos-brk">${b.rank}/${b.n}</s></div>`;
    const byW = new Map(); pctBars.forEach(b => { const w = weaponOf(b.k); (byW.get(w) || byW.set(w, []).get(w)).push(b); });
    const multi = byW.size > 1;
    let body = '';
    [...byW.keys()].sort((x, y) => WEAPON_ORDER.indexOf(x) - WEAPON_ORDER.indexOf(y)).forEach(w => {
      const arr = byW.get(w).sort((x, y) => y.pct - x.pct);
      const gAvg = Math.round(arr.reduce((s, b) => s + b.pct, 0) / arr.length);
      if (multi) body += `<div class="dos-bargrp">${t(w)} <b>${t('평균')} ${t('상위')} ${gAvg}%</b></div>`;
      body += arr.map(barRow).join('');
    });
    h += `<div class="dos-sec">📊 ${t('강·약점')} <span class="dos-help">${t('전국 백분위 · 길수록 강점')}</span></div><div class="dos-bars">${body}</div>`;
  }

  // 시리즈별 분석 (개인, series 보유)
  const serByDisc = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r) || !r.series || !r.series.length) return; const m = serByDisc.get(r.event.discipline) || {}; r.series.forEach(s => { (m[s.series_no] = m[s.series_no] || []).push(s.score); }); serByDisc.set(r.event.discipline, m); });
  if (serByDisc.size) {
    h += `<div class="dos-sec">🔬 ${t('시리즈별 분석')} <span class="dos-help">${t('구간(S1~)별 평균·초반/후반·격차')}</span></div><table class="dos-tab ser-tab"><thead><tr><th class="ser-nmcol">${t('종목')}</th><th class="ser-th">${t('시리즈 평균')} (S1→)</th><th>${t('초반')}</th><th>${t('후반')}</th><th>${t('격차')}</th><th>${t('경향')}</th></tr></thead><tbody>`;
    [...serByDisc.entries()].sort((x, y) => CAL_ORDER.indexOf(x[0]) - CAL_ORDER.indexOf(y[0])).forEach(([k, m]) => {
      const pos = Object.keys(m).map(Number).sort((x, y) => x - y);
      const avgs = pos.map(p => m[p].reduce((s, v) => s + v, 0) / m[p].length);
      const mx = Math.max(...avgs), mn = Math.min(...avgs);
      const gap = mx - mn; const bestP = pos[avgs.indexOf(mx)], worstP = pos[avgs.indexOf(mn)];
      const gapCls = gap >= 3 ? 'dn' : gap <= 1.2 ? 'up' : '';
      const bars = avgs.map((v, i) => `<span class="ser-bar ${avgs[i] === mx ? 'hi' : avgs[i] === mn ? 'lo' : ''}" title="S${pos[i]}: ${v.toFixed(1)}"><em class="ser-v">${v.toFixed(1)}</em><s style="height:${Math.max(12, (v - mn) / (mx - mn || 1) * 46 + 14).toFixed(0)}px"></s><i class="ser-p">S${pos[i]}</i></span>`).join('');
      const half = Math.ceil(avgs.length / 2);
      const fa = avgs.slice(0, half).reduce((s, v) => s + v, 0) / half, sa = avgs.slice(half).reduce((s, v) => s + v, 0) / (avgs.length - half);
      const diff = sa - fa; const tr = diff > 0.3 ? `<span class="up">▲ ${t('후반 강세')}</span>` : diff < -0.3 ? `<span class="dn">▼ ${t('후반 약세')}</span>` : `<span class="flat">▬ ${t('안정')}</span>`;
      h += `<tr><td class="dos-nm ser-nmcol">${esc(DISC[k] || k)}</td><td class="ser-cell">${bars}</td><td class="dos-b">${fa.toFixed(1)}</td><td class="dos-b">${sa.toFixed(1)}</td><td class="${gapCls}">${gap.toFixed(1)}<s class="ser-gap">S${bestP}↔S${worstP}</s></td><td>${tr}</td></tr>`;
    });
    h += `</tbody></table>`;
  }

  // 월별 추이 (종목별: 대회 per10 + 훈련 per10) — 선수가 가진 모든 종목을 각각 표시
  (discRows.length ? discRows.map(d => d.k) : (mainK ? [mainK] : [])).forEach(dk => {
    const monthly = new Map();
    rows.forEach(r => { if (r.event.discipline !== dk || r.event.team_type !== 'individual' || !scored(r)) return; const mo = dsort(r).slice(0, 7); const ns = r.event.n_series || 6; (monthly.get(mo) || monthly.set(mo, { c: [], t: [] }).get(mo)).c.push(r.qual_total / ns); });
    if (TR) TR.sessions.forEach(s => { if ((s.dk || s.disc) !== dk) return; const mo = s.date.slice(0, 7); if (year !== 'all' && +mo.slice(0, 4) !== year) return; const v = per10t(s); if (v != null) (monthly.get(mo) || monthly.set(mo, { c: [], t: [] }).get(mo)).t.push(v); });
    const mos = [...monthly.keys()].sort();
    if (mos.length >= 2) {
      const cSeries = mos.map(mo => { const a2 = monthly.get(mo).c; return a2.length ? a2.reduce((s, v) => s + v, 0) / a2.length : null; });
      const tSeries = mos.map(mo => { const a2 = monthly.get(mo).t; return a2.length ? a2.reduce((s, v) => s + v, 0) / a2.length : null; });
      const hasT = tSeries.some(v => v != null);
      h += `<div class="dos-sec">📈 ${t('월별 추이')} <span class="dos-help">${t('월별 평균 점수 흐름')}</span> <span>${esc(DISC[dk] || dk)}</span></div>
        <div class="dos-cap">${t('월별 시리즈 평균 점수 (높을수록 좋음) · 대회 vs 훈련')} · <span class="lg-dot" style="background:#0b5cab"></span>${t('대회')}${hasT ? ` <span class="lg-dot" style="background:#e8590c"></span>${t('훈련')}` : ''}</div>
        <div class="dos-linewrap">${REPORT_MLINE(mos.map(m => m.slice(2).replace('-', '.')), [{ name: t('대회'), color: '#0b5cab', vals: cSeries }, { name: t('훈련'), color: '#e8590c', vals: tSeries }])}</div>
        <table class="dos-tab month"><thead><tr><th>${t('월')}</th>${mos.map(m => `<th>${m.slice(2).replace('-', '.')}</th>`).join('')}</tr></thead><tbody>
        <tr><td class="dos-nm">🎯 ${t('대회')}</td>${cSeries.map(v => `<td class="dos-b">${v != null ? v.toFixed(1) : '–'}</td>`).join('')}</tr>
        ${hasT ? `<tr><td class="dos-nm">🏋️ ${t('훈련')}</td>${tSeries.map(v => `<td>${v != null ? v.toFixed(1) : '–'}</td>`).join('')}</tr>` : ''}
        </tbody></table>`;
    }
  });

  // PB 경신 타임라인 (경신 횟수가 가장 많은 종목)
  {
    let bestPbs = [], bestK = null;
    discRows.forEach(d => { let run = -Infinity; const pbs = []; d.arr.forEach(r => { if (r.qual_total > run) { pbs.push({ date: (dsort(r) || '').slice(0, 10), val: r.qual_total, delta: run === -Infinity ? null : r.qual_total - run, comp: r.competition.name }); run = r.qual_total; } }); if (pbs.length > bestPbs.length) { bestPbs = pbs; bestK = d.k; } });
    if (bestPbs.length >= 2) {
      h += `<div class="dos-sec">🏆 ${t('PB 경신 타임라인')} <span class="dos-help">${t('개인 최고기록 이력')}</span> <span>${esc(DISC[bestK] || bestK)} · ${bestPbs.length}${t('회')}</span></div>
        <table class="dos-tab"><thead><tr><th>${t('날짜')}</th><th>${t('대회')}</th><th>PB</th><th>${t('경신폭')}</th></tr></thead><tbody>` +
        bestPbs.map((p, i) => `<tr><td>${(p.date || '').replace(/-/g, '.').slice(2)}</td><td class="dos-nm">${esc(p.comp)}</td><td class="dos-pb">${fmt(p.val)}${i === bestPbs.length - 1 ? ` <span class="pb-cur">${t('현재')}</span>` : ''}</td><td class="up">${p.delta != null ? '+' + fmt(p.delta) : '—'}</td></tr>`).join('') + `</tbody></table>`;
    } else if (discRows.length) {
      h += `<div class="dos-sec">🏆 ${t('개인 최고기록')} <span class="dos-help">${t('개인 최고기록 이력')}</span></div>
        <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>PB</th><th>${t('날짜')}</th><th>${t('대회')}</th></tr></thead><tbody>` +
        discRows.map(d => `<tr><td class="dos-nm">${esc(DISC[d.k] || d.k)}</td><td class="dos-pb">${fmt(d.best)}</td><td>${d.pbDate ? d.pbDate.replace(/-/g, '.').slice(2) : '–'}</td><td class="dos-nm">${esc(d.pbComp || '')}</td></tr>`).join('') + `</tbody></table>`;
    }
  }

  // 🔢 점수대 분포 & 집중력 (훈련 시트 dist/long10)
  if (TR && TR.sessions) {
    const mn1 = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
    const dS = TR.sessions.filter(s => (year === 'all' || +s.date.slice(0, 4) === year) && Array.isArray(s.dist) && s.dist.length >= 11 && s.dist.some(v => v));
    if (dS.length >= 1) {
      const sum = new Array(11).fill(0); dS.forEach(s => s.dist.forEach((v, i) => sum[i] += (v || 0)));
      const shots = sum.reduce((a, b) => a + b, 0);
      const pct = i => shots ? Math.round(sum[i] / shots * 1000) / 10 : 0;
      const ge9 = shots ? Math.round((sum[0] + sum[1]) / shots * 1000) / 10 : 0;
      const le7 = shots ? Math.round(sum.slice(3).reduce((a, b) => a + b, 0) / shots * 1000) / 10 : 0;
      const longs = dS.filter(s => s.long10 != null).map(s => s.long10);
      const lo = longs.length ? { max: Math.max(...longs), avg: Math.round(mn1(longs) * 10) / 10 } : null;
      const labels = ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'];
      const maxc = Math.max(...sum, 1);
      const col = i => i === 0 ? '#0a805a' : i === 1 ? '#2f9e44' : i <= 3 ? '#f59f00' : '#e03131';
      h += `<div class="dos-sec">🔢 ${t('점수대 분포 & 집중력')} <span class="dos-help">${t('10점~0점 비율 · 10점 최고 연속')}</span> <span>${dS.length}${t('세션')} · ${shots}${t('발')}${dS.length < 5 ? ' · ' + t('정보부족') : ''}</span></div>
        <div class="dos-kpis sm">${tile(t('10점 비율'), pct(0) + '%', '')}${tile(t('9점↑ 비율'), ge9 + '%', '')}${tile(t('8점'), pct(2) + '%', '')}${tile(t('7점↓'), le7 + '%', '')}${lo ? tile(t('10점 최고 연속'), lo.max + t('발'), t('평균') + ' ' + lo.avg + t('발')) : ''}</div>
        <div class="dos-bars">` + sum.map((c, i) => c ? `<div class="dos-bar"><span class="dos-bl">${labels[i]}${t('점')}</span><span class="dos-btrack"><s style="width:${Math.max(2, c / maxc * 100)}%;background:${col(i)}"></s></span><b class="dos-bv">${c}</b><s class="dos-brk">${pct(i)}%</s></div>` : '').join('') + `</div>
        <div class="dos-cap">${t('높은 점수대 비율·연속 10점이 길수록 집중력과 정밀도가 좋음')}</div>`;
    }
  }

  // 🌤️ 환경별 성적 (훈련 시트 날씨·온도·습도·시간대)
  if (TR && TR.sessions && mainK) {
    const mn1 = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
    const ws = TR.sessions.filter(s => (year === 'all' || +s.date.slice(0, 4) === year) && s.wx && s.psa != null && (s.dk || s.disc) === mainK);
    if (ws.length >= 5) {
      const grp = fn => { const g = {}; ws.forEach(s => { const k = fn(s); if (k == null) return; (g[k] = g[k] || []).push(s.psa); }); return Object.entries(g).map(([k, vs]) => ({ k, avg: Math.round(mn1(vs) * 100) / 100, n: vs.length })).sort((a, b) => b.avg - a.avg); };
      const tempG = grp(s => s.wx.temp == null ? null : (s.wx.temp <= 30 ? '≤30℃' : s.wx.temp <= 33 ? '31–33℃' : '≥34℃'));
      const humG = grp(s => s.wx.hum == null ? null : (s.wx.hum < 60 ? '<60%' : s.wx.hum < 70 ? '60–69%' : '≥70%'));
      const wxv = w => { const p = String(w || '').split('/').map(x => x.trim()); return (window.I18N && I18N.lang === 'vi' && p[1]) ? p[1] : p[0]; };
      const dayG = grp(s => s.wx.daypart === 'AM' ? t('오전') : s.wx.daypart === 'PM' ? t('오후') : null);
      const weaG = grp(s => s.wx.weather ? wxv(s.wx.weather) : null).slice(0, 5);
      const coord = ws.find(s => s.wx.lat != null);
      const overall = mn1(ws.map(s => s.psa));
      const allG = [...tempG, ...humG, ...dayG, ...weaG];
      const maxAbs = Math.max(0.03, ...allG.map(x => Math.abs(x.avg - overall)));
      const barRow = x => {
        const d = x.avg - overall, up = d >= 0, w = Math.min(47, Math.abs(d) / maxAbs * 46);
        const c = x.n < 5 ? '#b9c2d0' : (up ? '#2f9e44' : '#e8803a');
        return `<div class="env-row"><span class="env-nm">${esc(x.k)}</span><span class="env-track"><span class="env-mid"></span><span class="env-fill" style="${up ? 'left:50%' : 'right:50%'};width:${w}%;background:${c}"></span></span><span class="env-val"><b>${x.avg}</b> <s class="env-d ${up ? 'up' : 'dn'}">${up ? '+' : ''}${d.toFixed(2)}</s> <s class="env-n">n${x.n}${x.n < 5 ? '!' : ''}</s></span></div>`;
      };
      const cat = (lab, arr) => arr.length ? `<div class="env-cat-h">${lab}</div>` + arr.map(barRow).join('') : '';
      // 핵심 인사이트(최고/최저, 편차 작으면 안정)
      const strong = allG.filter(x => x.n >= 5);
      const bestX = strong.length ? strong.reduce((a, b) => b.avg > a.avg ? b : a) : null;
      const worstX = strong.length ? strong.reduce((a, b) => b.avg < a.avg ? b : a) : null;
      const spread = bestX && worstX ? bestX.avg - worstX.avg : 0;
      const insight = spread < 0.08 ? t('환경에 따른 편차가 작아 어디서든 안정적입니다.') : (bestX && worstX ? `${t('가장 좋은 환경')} <b>${esc(bestX.k)}</b>(${bestX.avg}) · ${t('주의 환경')} <b>${esc(worstX.k)}</b>(${worstX.avg})` : '');
      h += `<div class="dos-sec">🌤️ ${t('환경별 성적')} <span class="dos-help">${t('이 선수 평균 대비 · 오른쪽 초록=잘 쏨')}</span> <span>${esc(DISC[mainK] || mainK)} · ${ws.length}${t('세션')} · ${t('평균')} ${Math.round(overall * 100) / 100}</span></div>
        ${insight ? `<div class="eval-comment env-ins">${insight}</div>` : ''}
        <div class="env-wrap">${cat(t('온도'), tempG)}${cat(t('습도'), humG)}${cat(t('시간대'), dayG)}${cat(t('날씨'), weaG)}</div>
        <div class="dos-cap">${t('가운데 선=이 선수 평균 · 오른쪽(초록)=평소보다 잘 쏨, 왼쪽(주황)=저조 · n=세션수, !는 5미만(참고용)')}${coord ? ` · 📍 ${coord.wx.lat}, ${coord.wx.lon}` : ''}</div>`;
    }
  }

  // 단계 분석
  const stg = (stages || []).filter(s => s.stages && s.stages.length >= 2);
  if (stg.length) {
    h += `<div class="dos-sec">🧩 ${t('단계 분석')} <span class="dos-help">${t('자세·시간 단계별(최약 ▼)')}</span> <span>${anYear}</span></div><table class="dos-tab stg-tab"><thead><tr><th class="stg-nmcol">${t('종목')}</th><th class="stg-col">${t('단계')}</th><th>${t('평균')}</th><th>${t('최고')}</th><th>${t('전국')}</th></tr></thead><tbody>`;
    stg.forEach(dz => { const weak = dz.stages.reduce((mn, x) => x.avg < mn.avg ? x : mn); dz.stages.forEach((s, i) => { h += `<tr><td class="dos-nm stg-nmcol">${i === 0 ? esc(DISC[dz.disc] || dz.disc) : ''}</td><td class="stg-col ${s === weak ? 'dos-weak' : ''}">${esc(t(s.key))}${s === weak ? ' ▼' : ''}</td><td class="dos-b">${fmt(s.avg)}</td><td>${fmt(s.best)}</td><td>${s.natN ? `${s.natRank}/${s.natN}` : '–'}</td></tr>`; }); });
    h += `</tbody></table>`;
  }

  // 훈련 분석
  if (TR && TR.sessions.length) {
    const S = year === 'all' ? TR.sessions : TR.sessions.filter(s => +s.date.slice(0, 4) === year);
    if (S.length) {
      const byDk = new Map(); S.forEach(s => { (byDk.get(s.dk || s.disc) || byDk.set(s.dk || s.disc, []).get(s.dk || s.disc)).push(s); });
      const compP10 = new Map(), cAg = new Map();
      rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; const ns = r.event.n_series || 6; const o = cAg.get(r.event.discipline) || { s: 0, n: 0 }; o.s += r.qual_total / ns; o.n++; cAg.set(r.event.discipline, o); });
      cAg.forEach((o, d) => compP10.set(d, o.s / o.n));
      const mt = S.filter(s => s.is_match).length;
      // 유형별(주력 dk)
      const mainDk = [...byDk.entries()].sort((x, y) => y[1].length - x[1].length)[0];
      const typeCat = s => { if (s.is_match) return 'match'; const x = s.type || ''; if (/dự đoán|예언/i.test(x)) return 'predict'; if (/chính thức trong|공식기록/i.test(x)) return 'official'; if (/luyện tập|연습/i.test(x)) return 'practice'; if (/nghiên cứu|연구/i.test(x)) return 'research'; return 'train'; };
      const CATL = { predict: t('예언사격'), official: t('공식기록'), practice: t('연습사격'), research: t('연구사격'), match: t('실전'), train: t('훈련') };
      h += `<div class="dos-sec">🏋️ ${t('훈련 분석')} <span class="dos-help">${t('훈련 vs 실전 · 유형·요일')}</span> <span>${S.length}${t('세션')} · ${t('훈련')} ${S.length - mt}·${t('실전')} ${mt}</span></div>
        <table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('세션')}</th><th>${t('세션 평균')}</th><th>${t('최고')}</th><th>σ</th><th>${t('대회 평균')}</th><th>${t('대회 대비')}</th><th>${t('추이')}</th></tr></thead><tbody>`;
      [...byDk.entries()].sort((x, y) => y[1].length - x[1].length).forEach(([k, arr]) => {
        const vs = arr.map(per10t).filter(v => v != null); if (!vs.length) return;
        const avg = vs.reduce((s, v) => s + v, 0) / vs.length, cA = compP10.get(k), delta = cA != null ? avg - cA : null;
        const lbl = DISC[k] || (k === 'std25' ? t('25m 정밀') : k);
        h += `<tr><td class="dos-nm">${esc(lbl)}</td><td>${arr.length}</td><td class="dos-b">${fmt(avg)}</td><td>${fmt(Math.max(...vs))}</td><td>${sd(vs) != null ? '±' + sd(vs).toFixed(1) : '–'}</td><td>${cA != null ? fmt(cA) : '–'}</td><td class="${delta >= 0 ? 'up' : 'dn'}">${delta != null ? (delta >= 0 ? '+' : '') + delta.toFixed(1) : '–'}</td><td class="dos-sp">${REPORT_SPARKCELL(vs.slice(-16))}</td></tr>`;
      });
      h += `</tbody></table>`;
      // 유형별
      const catAgg = new Map(); mainDk[1].forEach(s => { const v = per10t(s); if (v == null) return; const c = typeCat(s); const o = catAgg.get(c) || { n: 0, s: 0 }; o.n++; o.s += v; catAgg.set(c, o); });
      const cats = ['official', 'practice', 'predict', 'research', 'train', 'match'].filter(c => catAgg.has(c));
      if (cats.length) h += `<div class="dos-types">${t('유형별')}(${esc(DISC[mainDk[0]] || mainDk[0])}): ` + cats.map(c => { const o = catAgg.get(c); return `<span class="dos-tchip">${esc(CATL[c])} <b>${(o.s / o.n).toFixed(1)}</b><s>${o.n}</s></span>`; }).join('') + `</div>`;
      // 요일별 훈련 패턴
      const wd = window.I18N.lang === 'vi' ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] : ['일', '월', '화', '수', '목', '금', '토'];
      const wdAgg = Array.from({ length: 7 }, () => ({ n: 0, s: 0 }));
      S.forEach(s => { const d = new Date(s.date + 'T00:00:00'); if (isNaN(d)) return; const v = per10t(s); const o = wdAgg[d.getDay()]; o.n++; if (v != null) o.s += v; });
      const maxN = Math.max(...wdAgg.map(o => o.n), 1);
      h += `<div class="dos-wd">${wdAgg.map((o, i) => `<div class="dos-wdc${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}"><b>${wd[i]}</b><span class="dos-wdbar"><s style="height:${(o.n / maxN * 34 + 3).toFixed(0)}px"></s></span><i>${o.n}</i><em>${o.n ? (o.s / o.n).toFixed(1) : '–'}</em></div>`).join('')}</div>`;
    }
  }

  // 게임 사격 기록 (챔피언 결정전 등 · 게임 연습)
  let GM = []; try { GM = await DB.gameOf({ identity_key: a.identity_key, full_name: a.full_name }); } catch (e) { }
  if (year !== 'all') GM = GM.filter(x => (x.date || '').slice(0, 4) === String(year));
  if (GM.length) {
    const wins = GM.filter(x => x.status === '우승').length;
    const scoredG = GM.filter(x => x.total != null);
    const totals = scoredG.map(x => x.total);
    const avg = totals.length ? totals.reduce((s, v) => s + v, 0) / totals.length : null, best = totals.length ? Math.max(...totals) : null;
    // 게임 유형 분류 + 발수 파싱 → 발당(발당 점수)로 대회와 직접 비교
    const GT = { elimination: { lab: '챔피언 결정전', shot: false }, tenstreak: { lab: '10점 연결', shot: true }, analysis: { lab: '분석 사격', shot: true }, target: { lab: '목표 사격', shot: true }, knockdown: { lab: '녹다운', shot: false } };
    GM.forEach(x => {
      const m = /(\d+)\s*발/.exec(x.result || ''); x._shots = m ? +m[1] : null; x._gt = x.game_type || 'other';
      const p = (x._shots && x.total != null && GT[x._gt] && GT[x._gt].shot) ? x.total / x._shots : null;
      x._psa = (p != null && p > 3 && p < 11) ? p : null;
    });
    // 본선 발당 기준선: 개인전 본선점수 ÷ 60발
    const refArr = rows.filter(r => r.event.team_type === 'individual' && r.qual_total != null).map(r => r.qual_total / 60).filter(v => v > 3 && v < 11);
    const refPsa = refArr.length ? refArr.reduce((a, b) => a + b, 0) / refArr.length : null;
    const gpsaArr = GM.map(x => x._psa).filter(v => v != null);
    const gPsa = gpsaArr.length ? gpsaArr.reduce((a, b) => a + b, 0) / gpsaArr.length : null;
    const dPsa = (gPsa != null && refPsa != null) ? gPsa - refPsa : null;

    h += `<div class="dos-sec">🎮 ${t('게임 연습 기록')} <span class="dos-help">${t('챔피언 결정전 등 · 게임')}</span></div>`;
    h += `<div class="dos-kpis sm">${tile(t('경기'), GM.length, '')}${tile(t('우승'), wins + t('회'), '')}`
      + (gPsa != null ? tile(t('게임 발당'), gPsa.toFixed(2), gpsaArr.length + t('경기')) : tile(t('평균'), avg != null ? fmt(Math.round(avg * 10) / 10) : '–', ''))
      + (dPsa != null ? tile(t('본선 대비'), (dPsa >= 0 ? '+' : '') + dPsa.toFixed(2), t('발당')) : tile(t('최고'), best != null ? fmt(best) : '–', ''))
      + `</div>`;

    // 발당 비교 바 (게임 vs 본선) — 스케일 다른 점수를 발당으로 통일해 직접 비교
    if (gPsa != null && refPsa != null) {
      const lo = Math.min(gPsa, refPsa), hi = Math.max(gPsa, refPsa);
      const smin = Math.floor((lo - 0.25) * 10) / 10, smax = Math.ceil((hi + 0.25) * 10) / 10, rng = (smax - smin) || 1;
      const pos = v => ((v - smin) / rng * 100).toFixed(1);
      h += `<div class="dos-cap">🎯 ${t('발당 점수 비교')} · ${t('게임')} vs ${t('본선')} <span class="dos-help">${t('점수 스케일을 발당으로 통일')}</span></div>
        <div class="gm-cmp"><div class="gm-cmp-track"><i class="gm-cmp-mk ref" style="left:${pos(refPsa)}%"></i><i class="gm-cmp-mk g" style="left:${pos(gPsa)}%"></i></div>
        <div class="gm-cmp-lg"><span><i class="lg-dot" style="background:#0b5cab"></i>${t('본선')} <b>${refPsa.toFixed(2)}</b></span><span><i class="lg-dot" style="background:#e8590c"></i>${t('게임')} <b>${gPsa.toFixed(2)}</b></span><b class="${dPsa >= 0 ? 'up' : 'dn'}">${dPsa >= 0 ? '+' : ''}${dPsa.toFixed(2)} ${t('발당')}</b></div></div>`;
    }

    // 게임 유형별 추이 (같은 종류끼리만 비교 — 스케일 혼동 제거)
    const byGt = new Map();
    GM.forEach(x => { if (x.total == null) return; const o = byGt.get(x._gt) || byGt.set(x._gt, { n: 0, tot: [], psa: [], win: 0 }).get(x._gt); o.n++; o.tot.push(x.total); if (x._psa != null) o.psa.push(x._psa); if (x.status === '우승') o.win++; });
    if (byGt.size) {
      h += `<div class="dos-cap">📊 ${t('게임 유형별 추이')} <span class="dos-help">${t('같은 종류끼리 비교')}</span></div>`;
      h += `<table class="dos-tab gm-gt"><thead><tr><th>${t('유형')}</th><th>${t('경기')}</th><th>${t('발당')}</th><th>${t('점수 추이')}</th></tr></thead><tbody>`;
      [...byGt.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([gt, o]) => {
        const lab = (GT[gt] && GT[gt].lab) || gt;
        const psaTxt = o.psa.length ? (o.psa.reduce((a, b) => a + b, 0) / o.psa.length).toFixed(2) : '–';
        h += `<tr><td class="dos-nm">${esc(t(lab))}${o.win ? ` <b class="up">🏆${o.win}</b>` : ''}</td><td>${o.n}</td><td class="dos-b">${psaTxt}</td><td>${REPORT_SPARKCELL(o.tot)}</td></tr>`;
      });
      h += `</tbody></table>`;
    }

    h += `<table class="dos-tab"><thead><tr><th>${t('날짜')}</th><th>${t('경기')}</th><th>${t('합계')}</th><th>${t('발당')}</th><th>${t('순위')}</th><th>${t('결과')}</th></tr></thead><tbody>` +
      GM.slice().reverse().map(x => `<tr><td>${(x.date || '').replace(/-/g, '.').slice(2)}</td><td class="dos-nm">${esc(t(x.match))}</td><td class="dos-b">${x.total != null ? fmt(x.total) : (x.result ? esc(x.result) : '–')}${x.shootoff ? ` <s class="dos-unit">SO ${x.shootoff}</s>` : ''}</td><td class="dos-x">${x._psa != null ? x._psa.toFixed(2) : '–'}</td><td>${x.rank}${x.n ? '/' + x.n : ''}</td><td>${x.status === '우승' ? `<b class="up">🏆 ${t('우승')}</b>` : (x.status === '탈락' ? t('탈락') : esc(x.status || ''))}</td></tr>`).join('') + `</tbody></table>`;
  }

  // 연도별 (전체 기간일 때만)
  if (year === 'all' && allYears.length > 1) {
    h += `<div class="dos-sec">📅 ${t('연도별 성적')} <span class="dos-help">${t('연도별 경기·평균·메달')}</span></div><table class="dos-tab"><thead><tr><th>${t('연도')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>${t('개인 메달')}</th><th>${t('단체 메달')}</th><th>${t('결선 진출')}</th></tr></thead><tbody>`;
    allYears.slice().reverse().forEach(y => {
      const yr = allRows.filter(r => r.competition.year === y);
      const yi = { gold: 0, silver: 0, bronze: 0 }, yt = { gold: 0, silver: 0, bronze: 0 }; let yf = 0;
      const yv = []; yr.forEach(r => { if (r.medal) yi[r.medal]++; if (r.team_medal) yt[r.team_medal]++; if (r.final_score != null) yf++; if (r.event.team_type === 'individual' && scored(r) && r.event.discipline === mainK) yv.push(r.qual_total); });
      h += `<tr><td class="dos-b">${y}</td><td>${yr.filter(r => r.event.team_type === 'individual' && scored(r)).length}</td><td>${yv.length ? fmt(yv.reduce((s, v) => s + v, 0) / yv.length) : '–'}</td><td>${medStr(yi)}</td><td>${medStr(yt)}</td><td>${yf}${t('회')}</td></tr>`;
    });
    h += `</tbody></table>`;
  }

  // 대회 기록
  h += `<div class="dos-sec">🗂️ ${t('대회 기록')} <span class="dos-help">${t('전 대회 성적 상세')}</span> <span>${rows.length}${t('건')}</span></div>`;
  // 대회 본선 추이 라인차트 (주력 종목)
  if (mainK && discRows[0] && discRows[0].arr.length >= 2) {
    const pts = discRows[0].arr.map(r => ({ date: (dsort(r) || '').slice(0, 10), val: r.qual_total, medal: r.medal, place: r.placement })).filter(p => p.date);
    const vv = pts.map(p => p.val);
    if (pts.length >= 2) h += `<div class="dos-cap">📈 ${esc(DISC[mainK] || mainK)} ${t('본선 점수 추이')} · ${pts.length}${t('경기')} · ${t('최저')} ${Math.min(...vv)} ~ ${t('최고')} ${Math.max(...vv)} · <span class="dos-medaldot g"></span>${t('메달')}</div><div class="dos-linewrap">${REPORT_LINE(pts)}</div>`;
  }
  h += `<table class="dos-tab log"><thead><tr><th>${t('날짜')}</th><th>${t('대회')}</th><th>${t('종목')}</th><th>${t('본선')}</th><th>${t('결선')}</th><th>${t('메달')}</th><th>${t('순위')}</th></tr></thead><tbody>`;
  rows.slice().sort((x, y) => dsort(y).localeCompare(dsort(x))).forEach(r => { h += `<tr><td>${(dsort(r) || '').slice(2, 10).replace(/-/g, '.')}</td><td class="dos-nm">${esc(r.competition.name)} <span class="scope ${r.competition.scope}">${SCOPE[r.competition.scope] || ''}</span></td><td>${esc(eventLabel(r.event))}</td><td class="dos-b">${r.qual_total != null ? fmt(r.qual_total) : (r.is_dnf ? 'DNF' : '–')}</td><td>${r.final_score != null ? r.final_score : ''}</td><td class="dos-md">${r.medal ? medalBadge(r.medal) : ''}${r.team_medal ? medalBadge(r.team_medal) + `<s>${t('단체')}</s>` : ''}</td><td>${r.placement ? r.placement + t('위') : ''}</td></tr>`; });
  h += `</tbody></table>`;

  // 🔮 미래 예측 (훈련 추세 + 대회 기반 · 통계 추정)
  if (window.Predict && P && P.enough) {
    const trDk = P.dk;
    {
      h += `<div class="dos-sec">🔮 ${t('미래 예측')} <span class="dos-help">${t('훈련 추세+대회 기반 · 통계 추정')}</span> <span>${esc(DISC[trDk] || trDk)}</span></div>
        <div class="dos-cap">${t('발당 평균(÷발수)으로 단위 통일 · 선형추세+변동성 구간 · 표본 5회 미만 정보부족 · 실제와 다를 수 있음')}</div>`;
      // 전 종목 예측 요약 (선수가 하는 모든 종목)
      if (Pall.length > 1) {
        h += `<div class="dos-cap">📊 ${t('전 종목 예측 요약')} <span class="dos-help">${t('종목별 현재·다음달·예상등위·결선확률')}</span></div>`;
        h += `<table class="dos-tab"><thead><tr><th>${t('종목')}</th><th>${t('기반')}</th><th>${t('현재 본선')}</th><th>${t('다음 달')}</th><th>${t('예상 등위')}</th><th>${t('결선')}</th></tr></thead><tbody>`;
        Pall.forEach(({ d, R }) => {
          const nm = esc(DISC[d] || d) + (d === trDk ? ` <s class="dos-unit">${t('주력')}</s>` : '');
          if (R.low || !R.enough) { h += `<tr><td class="dos-nm">${nm}</td><td colspan="5" style="color:#9aa3af">${t('정보 부족')}</td></tr>`; return; }
          const plc = (R.placement && !R.placement.low) ? `${R.placement.expLo}–${R.placement.expHi}${t('위')}` : '–';
          h += `<tr><td class="dos-nm">${nm}</td><td>${t(R.compBased ? '대회' : '훈련')}</td><td class="dos-b">${R.cur.qual}</td><td>${R.nextMonth ? R.nextMonth.qual : '–'}</td><td>${plc}</td><td>${R.finals ? '~' + R.finals.prob + '%' : '–'}</td></tr>`;
        });
        h += `</tbody></table>`;
      }
      h += `<div class="dos-kpis sm">`
        + tile(t('다음 대회 예상'), P.nextComp.qual, `${P.nextComp.lo}~${P.nextComp.hi} ${t('점')}`)
        + tile(t('다음 달 발당'), P.nextMonth.psa, `${t('현재')} ${P.cur.psa} (${P.nextMonth.delta >= 0 ? '+' : ''}${P.nextMonth.delta})`)
        + (P.estJr && P.estSr ? tile(t('예상 등위') + ' · ' + t('추정'), `${t('주니어')} ${P.estJr.placement.expLo}–${P.estJr.placement.expHi}${t('위')}`, `${t('시니어')} ${P.estSr.placement.expLo}–${P.estSr.placement.expHi}${t('위')}`)
          : (P.placement && !P.placement.low ? tile(t('예상 등위'), `${P.placement.expLo}–${P.placement.expHi}${t('위')}`, P.placement.improving ? t('상승세') + ' · ' + t('최근') + ' ' + P.placement.recentAvg : t('최근') + ' ' + P.placement.recentAvg) : tile(t('예상 등위'), '–', t('대회 기록 부족'))))
        + (P.estJr && P.estSr ? tile(t('결선 진출 확률') + ' · ' + t('추정'), `${t('주니어')} ~${P.estJr.finals.prob}%`, `${t('시니어')} ~${P.estSr.finals.prob}%`)
          : (P.finals && P.finals.n >= 2 ? tile(t('결선 진출 확률'), `~${P.finals.prob}%`, (P.finals.expScore ? t('예상') + ' ' + P.finals.expScore : '') + (P.finals.low ? ' ·' + t('정보부족') : '')) : tile(t('결선 진출 확률'), '–', t('결선 기록 부족'))))
        + `</div>`;
      if (P.monthly && P.monthly.length >= 12) {
        h += `<div class="dos-cap">📈 ${P.year}${t('년')} ${t('월별 예상 본선점수')} · ${t('연초')} <b>${P.monthly[0].qual}</b> → ${t('연말')} <b>${P.monthly[11].qual}</b> · ${t('다음 시즌 대회 목표')} <b>${P.nextSeason.qualMid}</b> (${P.nextSeason.lo}~${P.nextSeason.hi})</div>
          <div class="dos-linewrap">${REPORT_MLINE(P.monthly.map(m => m.mo + t('월')), [{ name: t('예상'), color: '#0b5cab', vals: P.monthly.map(m => m.qual) }])}</div>`;
      }
      const bits = [`${t('PB 경신 확률')} <b>${P.pbProb}%</b> <s class="dos-unit">(PB ${P.pb.qual})</s>`];
      if (P.eta && P.eta.months) bits.push(`${t('목표')} ${P.eta.goalQual}${t('점')} ${t('도달 예상')} <b>~${P.eta.months}${t('개월')}</b>`);
      if (P.weakSeries) bits.push(`${t('약점 시리즈')} <b>S${P.weakSeries.s}</b>(${P.weakSeries.avg.toFixed(1)})`);
      if (P.slump) bits.push(`${t('슬럼프')} ${P.slump.warn ? '<b class="dn">⚠ ' + t('주의') + '</b>' : '<b class="up">' + t('안정') + '</b>'}`);
      if (P.env && P.env.temp && P.env.temp.length && !P.env.temp[0].low) bits.push(`${t('최적 온도')} <b>${P.env.temp[0].k}</b>(${P.env.temp[0].psa})`);
      if (P.env && P.env.daypart && P.env.daypart.length && !P.env.daypart[0].low) bits.push(`${t('강한 시간대')} <b>${P.env.daypart[0].k === 'AM' ? t('오전') : t('오후')}</b>(${P.env.daypart[0].psa})`);
      h += `<div class="eval-comment">${bits.join(' · ')}</div>`;
    }
  }

  // 🧭 방향 분석 (예측사격 8방향 자기인식 · 예측 GAS 라이브)
  try {
    const D8 = await loadDir8();
    const d8 = D8 && D8.athletes && D8.athletes.find(x => (x.name || '').trim() === (a.full_name || '').trim());
    if (d8 && d8.total >= 10) {
      const CL = ['12시', '1시', '3시', '4시', '6시', '7시', '9시', '10시'];
      const maxc = Math.max(1, ...CL.map(c => d8.actualCounts[c] || 0));
      const bars = CL.map(c => { const n = d8.actualCounts[c] || 0; const pct = Math.round(n / maxc * 100); return `<div style="display:grid;grid-template-columns:52px 1fr 40px;gap:8px;align-items:center;font-size:12px;padding:1px 0"><span style="font-weight:800;color:#0a63a8">${esc(t(c))}</span><span style="height:12px;background:#eef2f8;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:${c === d8.topMiss ? '#c62828' : '#0b5cab'}"></i></span><span style="text-align:right;font-variant-numeric:tabular-nums;font-weight:700">${n}</span></div>`; }).join('');
      const selfLab = d8.dirMatchRate >= 45 ? t('양호') : d8.dirMatchRate >= 35 ? t('보통') : t('개선 필요');
      h += `<div class="dos-sec">🧭 ${t('방향 분석')} <span class="dos-help">${t('예측사격 8방향 · 방향 자기인식')}</span> <span>${d8.total}${t('발')}</span></div>
        <div class="dos-cap">${t('탄착 방향을 예측↔실제로 비교 · 8방향(1·2→1시, 4·5→4시, 7·8→7시, 10·11→10시)')}</div>
        <div class="dos-kpis sm">`
        + tile(t('방향 일치율'), d8.dirMatchRate + '%', t('방향 자기인식') + ' · ' + selfLab)
        + tile(t('완전 일치율'), d8.perfectRate + '%', t('방향+점수'))
        + tile(t('최다 오차 방향'), t(d8.topMiss) || '–', d8.topMiss ? d8.topMissN + t('발') : '')
        + tile(t('중앙 적중'), (d8.actualCounts['Center'] || 0), t('발'))
        + `</div><div style="margin:8px 0;display:flex;flex-direction:column;gap:2px">${bars}</div>
        <div class="eval-comment">${t('가장 자주 벗어나는 방향')} <b>${t(d8.topMiss) || '–'}</b> · ${t('방향 자기인식')} <b>${d8.dirMatchRate}%</b>(${selfLab}).</div>`;
    }
  } catch (e) { }

  // 총평 (자동)
  const main = discRows.slice().sort((x, y) => { const rx = R && R.disciplines && R.disciplines.find(z => z.disc === x.k); const ry = R && R.disciplines && R.disciplines.find(z => z.disc === y.k); return (rx ? rx.natRank : 999) - (ry ? ry.natRank : 999); })[0];
  const mz = main && R && R.disciplines ? R.disciplines.find(z => z.disc === main.k) : null;
  let cm = `${periodLab} ${comps.size}${t('개 대회')} ${gamesInd} ${t('경기')} ${t('출전')}. `;
  if (main) cm += `${t('주력')} ${esc(DISC[main.k] || main.k)} ${t('평균')} ${fmt(main.avg)}${mz ? ` · ${t('전국')} ${mz.natRank}${t('위')}(${t('상위')} ${mz.pct}%)` : ''}${main.sd != null ? ` · ${t('일관성')} ±${main.sd.toFixed(1)}` : ''}. `;
  if (im.gold + im.silver + im.bronze) cm += `${t('개인 메달')} ${im.gold + im.silver + im.bronze}${t('개')}. `;
  if (fin) cm += `${t('결선')} ${fin}${t('회 진출')}. `;
  if (main && main.arr && main.arr.length >= 4) { const v = main.arr.map(r => r.qual_total); const hf = Math.floor(v.length / 2); const d = v.slice(hf).reduce((s, x) => s + x, 0) / (v.length - hf) - v.slice(0, hf).reduce((s, x) => s + x, 0) / hf; cm += d > 1 ? `${t('본선 상승 추세')}(+${d.toFixed(1)}). ` : d < -1 ? `${t('본선 하락 추세')}(${d.toFixed(1)}). ` : `${t('기복 적고 안정적')}. `; }
  const weakStage = stg.length ? stg[0].stages.reduce((mn, x) => x.avg < mn.avg ? x : mn) : null;
  // 전망 (예측 요약)
  if (P && P.enough) {
    cm += `${t('전망')}(${esc(DISC[P.dk] || P.dk)}): ${t('다음 대회')} ${P.nextComp.qual}${t('점')}(${P.nextComp.lo}~${P.nextComp.hi})`;
    if (P.placement && !P.placement.low) cm += ` · ${t('예상 등위')} ${P.placement.expLo}–${P.placement.expHi}${t('위')}`;
    cm += '. ';
  }
  // 보완점 (한눈에)
  const fixes = [];
  if (weakStage) fixes.push(`${esc(DISC[stg[0].disc] || stg[0].disc)} ${t(weakStage.key)}(${fmt(weakStage.avg)})`);
  if (P && P.weakSeries) fixes.push(`${t('시리즈')} S${P.weakSeries.s}(${P.weakSeries.avg.toFixed(1)})`);
  if (P && P.slump && P.slump.warn) fixes.push(t('최근 하락세 관리'));
  if (P && P.env && P.env.temp && P.env.temp.length && !P.env.temp[P.env.temp.length - 1].low) { const w = P.env.temp[P.env.temp.length - 1]; fixes.push(`${t('약한 환경')} ${w.k}(${w.psa})`); }
  if (fixes.length) cm += `<b>${t('보완 필요')}</b>: ${fixes.join(', ')}.`;
  h += `<div class="dos-sec">📝 ${t('종합 평가')} <span class="dos-help">${t('현황·강약점·전망·보완 요약')}</span></div><div class="eval-comment">${cm.trim()}</div>`;

  h += `<div class="dos-foot"><div class="dos-note">${t('본 보고서는 베트남 사격연맹 공개 기록을 기준으로 자동 작성되었습니다.')} · ${t('발급일')} ${dstr}</div>${reportSignature()}</div></div>`;
  return reorderReportSections(h);
}

async function openReport(athletes, year) {
  athletes = (athletes || []).filter(Boolean); if (!athletes.length) return;
  let view = document.getElementById('report-view'); if (view) view.remove();
  view = el('div', 'report-view'); view.id = 'report-view';
  view.innerHTML = `<div class="rv-bar no-print">
      <span class="rv-ttl">📊 ${t('평가 보고서')}</span>
      <label class="rv-yr">${t('기간')} <select id="ev-year"></select></label>
      <div class="rv-athsel no-print" id="ev-athsel"></div>
      <button class="rv-print" id="rv-print">🖨️ ${t('인쇄')}</button>
      <button class="rv-close" id="rv-close">${t('닫기')}</button></div>
    <div class="rv-doc dos-doc" id="rv-doc"><div class="muted" style="padding:40px;text-align:center">${t('불러오는 중…')}</div></div>`;
  document.body.appendChild(view); pushOverlay();
  view.querySelector('#rv-close').onclick = () => closeTop();
  view.querySelector('#rv-print').onclick = () => {
    const fsafe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    const d = new Date(), pp = n => String(n).padStart(2, '0');
    const ds = `${d.getFullYear()}${pp(d.getMonth() + 1)}${pp(d.getDate())}`;
    const sel = athletes.filter(a => selIds.has(a.id));
    let name = '';
    if (sel.length === 1) {
      const a = sel[0], crows = (careers.get(a.id) || []).filter(r => cur === 'all' || r.competition.year === cur);
      const cnt = new Map();
      crows.forEach(r => { if (r.event.team_type === 'individual' && !r.is_dnf && r.qual_total != null) cnt.set(r.event.discipline, (cnt.get(r.event.discipline) || 0) + 1); });
      const mainD = [...cnt.entries()].sort((x, y) => y[1] - x[1])[0];
      const disc = mainD ? fsafe(DISC[mainD[0]] || mainD[0]) : '';
      name = [fsafe(a.full_name), ds, disc].filter(Boolean).join('_');
    } else {
      name = [t('평가 보고서'), (cur === 'all' ? t('전체 기간') : cur), ds, sel.length + t('명')].map(fsafe).filter(Boolean).join('_');
    }
    const prev = document.title;
    document.title = name || prev;
    window.print();
    setTimeout(() => { document.title = prev; }, 800);
  };

  const careers = new Map(); const yset = new Set();
  for (const a of athletes) { const rows = await DB.athleteCareer(a.id); careers.set(a.id, rows); rows.forEach(r => yset.add(r.competition.year)); }
  const years = [...yset].sort((x, y) => y - x);
  let cur = (year && year !== 'all' && years.includes(year)) ? year : 'all';
  const ysel = view.querySelector('#ev-year');
  ysel.innerHTML = `<option value="all">${t('전체 기간')}</option>` + years.map(y => `<option value="${y}" ${y === cur ? 'selected' : ''}>${y}</option>`).join('');
  ysel.value = String(cur);
  ysel.onchange = () => { cur = ysel.value === 'all' ? 'all' : +ysel.value; render(); };

  const selIds = new Set(athletes.map(a => a.id));
  if (athletes.length > 1) {
    const box = view.querySelector('#ev-athsel');
    const gp = 'font:inherit;font-size:12px;border:1px solid #c9d2df;background:#fff;color:#1f4e79;border-radius:999px;padding:3px 11px;cursor:pointer;margin-right:5px';
    const groupsPresent = [...new Set(athletes.map(a => a._group).filter(Boolean))];
    const grpHtml = groupsPresent.length
      ? `<span class="rv-glab">${t('그룹')}:</span><button class="ev-grp" data-grp="__all" style="${gp}">${t('전체')}</button>`
        + groupsPresent.map(g => `<button class="ev-grp" data-grp="${esc(g)}" style="${gp}">${esc(t(g))}</button>`).join('')
        + `<span style="display:inline-block;width:1px;height:16px;background:#d6deea;margin:0 8px;vertical-align:middle"></span>`
      : '';
    box.innerHTML = grpHtml + `<span class="rv-glab">${t('선수')}:</span>` + athletes.map(a => `<label class="ev-chk"><input type="checkbox" checked data-id="${a.id}"> ${esc(a.full_name)}</label>`).join('');
    const applySel = () => box.querySelectorAll('input[data-id]').forEach(c => { c.checked = selIds.has(+c.dataset.id); });
    box.querySelectorAll('input[data-id]').forEach(c => c.onchange = () => { if (c.checked) selIds.add(+c.dataset.id); else selIds.delete(+c.dataset.id); render(); });
    box.querySelectorAll('.ev-grp').forEach(b => b.onclick = () => {
      const g = b.dataset.grp;
      selIds.clear();
      athletes.forEach(a => { if (g === '__all' || a._group === g) selIds.add(a.id); });
      applySel(); render();
    });
  }
  async function render() {
    const doc = view.querySelector('#rv-doc'); doc.innerHTML = `<div class="muted" style="padding:30px;text-align:center">${t('계산 중…')}</div>`;
    const parts = [];
    for (const a of athletes) { if (!selIds.has(a.id)) continue; parts.push(await buildReportSection(a, careers.get(a.id) || [], cur)); }
    doc.innerHTML = parts.join('') || `<div class="muted" style="padding:30px;text-align:center">${t('선수를 선택하세요.')}</div>`;
  }
  render();
}
window.openReport = openReport;

async function renderAthleteEval(a, rows, year) {
  const scored = r => !r.is_dnf && r.qual_total != null;
  const a0 = rows[0] ? rows[0].athlete : {};
  const g = a.gender || a0.gender, by = a.birth_year || a0.birth_year;
  const foreign = a.is_foreign != null ? a.is_foreign : a0.is_foreign, nat = a.nationality || a0.nationality;
  const now = new Date(); const dstr = `${now.getFullYear()}. ${now.getMonth() + 1}. ${now.getDate()}`;
  const medStr = x => [x.g && `${medalBadge('gold')}${x.g}`, x.s && `${medalBadge('silver')}${x.s}`, x.b && `${medalBadge('bronze')}${x.b}`].filter(Boolean).join(' ') || '–';
  const head = `<div class="rc-head"><div class="rc-rings">${window.ringsSVG || ''}</div>
      <div class="rc-kick">${t('사격 · 베트남 사격연맹')}</div>
      <h1 class="rc-title">${year} ${t('선수 평가 보고서')}</h1>
      <div class="rc-coach">${esc(a.full_name)}${g ? ` <span class="g g-${g}">${GENDER[g]}</span>` : ''} · ${by ? `${t('만')} ${NOW_YEAR - by}${t('세')} · ` : ''}${foreign ? esc(nat || '') : t('베트남')}</div></div>`;
  const yr = rows.filter(r => r.competition.year === year);
  if (!yr.length) return `<div class="eval-doc">${head}<div class="muted" style="padding:24px;text-align:center">${year} ${t('기록이 없습니다.')}</div></div>`;

  const comps = new Set(); const im = { g: 0, s: 0, b: 0 }, tm = { g: 0, s: 0, b: 0 }; let fin = 0;
  yr.forEach(r => { comps.add(r.competition.name); if (r.medal === 'gold') im.g++; else if (r.medal === 'silver') im.s++; else if (r.medal === 'bronze') im.b++; if (r.team_medal === 'gold') tm.g++; else if (r.team_medal === 'silver') tm.s++; else if (r.team_medal === 'bronze') tm.b++; if (r.final_score != null) fin++; });
  const byEv = new Map();
  yr.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; const k = evKey(r.event); (byEv.get(k) || byEv.set(k, { e: r.event, list: [] }).get(k)).list.push(r); });
  let R = null; try { R = await DB.regionalAnalysis(a.id, year); } catch (e) { }
  const natOf = disc => { if (!R) return null; const dz = R.disciplines.find(d => d.disc === disc); return dz ? `${dz.natRank}/${dz.natN}` : null; };
  const discRows = [...byEv.values()].map(({ e, list }) => { const v = list.map(r => r.qual_total); const avg = v.reduce((s, x) => s + x, 0) / v.length; return { e, n: list.length, avg, best: Math.max(...v), worst: Math.min(...v), nat: natOf(e.discipline) }; }).sort((x, y) => x.e.discipline.localeCompare(y.e.discipline));
  let stages = []; try { stages = await DB.stageAnalysis(a.id, year); } catch (e) { }
  const stageTxt = stages.map(dz => { if (dz.stages.length < 2) return null; const w = dz.stages.reduce((m, s) => s.avg < m.avg ? s : m); return `${esc(DISC[dz.disc] || dz.disc)} · <b>${t(w.key)}</b> ${w.avg.toFixed(1)}`; }).filter(Boolean);
  const byComp = new Map(); yr.forEach(r => { (byComp.get(r.competition.name) || byComp.set(r.competition.name, { c: r.competition, items: [] }).get(r.competition.name)).items.push(r); });
  const compList = [...byComp.values()].sort((x, y) => (y.c.date_start || '').localeCompare(x.c.date_start || ''));
  const main = discRows.slice().sort((x, y) => (x.nat ? +x.nat.split('/')[0] : 999) - (y.nat ? +y.nat.split('/')[0] : 999))[0];
  let comment = `${year}${t('년')} ${comps.size}${t('개 대회')} ${yr.filter(scored).length} ${t('경기')} ${t('출전')}. `;
  if (main) comment += `${t('주력')} ${esc(DISC[main.e.discipline] || main.e.discipline)}${main.nat ? ` ${t('전국')} ${main.nat.split('/')[0]}${t('위')}` : ''} (${t('평균')} ${main.avg.toFixed(1)}). `;
  if (im.g + im.s + im.b) comment += `${t('개인 메달')} ${im.g + im.s + im.b}${t('개')}. `;
  if (stageTxt.length) comment += `${t('보강')}: ${stageTxt[0].replace(/<\/?b>/g, '')}.`;

  return `<div class="eval-doc">${head}
    <div class="rc-sum">
      <div><i>${t('참가 대회')}</i><b>${comps.size}</b></div>
      <div><i>${t('경기')}</i><b>${yr.filter(scored).length}</b></div>
      <div class="hl"><i>${t('개인 메달')}</i><b>${im.g + im.s + im.b}</b><span>${medStr(im)}</span></div>
      <div><i>${t('단체 메달')}</i><b>${tm.g + tm.s + tm.b}</b><span>${medStr(tm)}</span></div>
      <div><i>${t('결선 진출')}</i><b>${fin}${t('회')}</b></div>
    </div>
    ${discRows.length ? `<div class="rc-sech">🎯 ${t('종목별 성적')}</div>
      <table class="rc-tab"><thead><tr><th>${t('종목')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>${t('최고')}</th><th>${t('최저')}</th><th>${t('전국')}</th></tr></thead><tbody>` +
      discRows.map(d => `<tr><td class="rc-nm">${esc(eventLabel(d.e))} ${ageChip(d.e)}</td><td>${d.n}</td><td><b>${d.avg.toFixed(1)}</b></td><td>${d.best}</td><td>${d.worst}</td><td>${d.nat || '–'}</td></tr>`).join('') + `</tbody></table>` : ''}
    ${stageTxt.length ? `<div class="rc-sech">📊 ${t('단계 약점')}</div><ul class="eval-stage">` + stageTxt.map(x => `<li>${x}</li>`).join('') + `</ul>` : ''}
    <div class="rc-sech">🏅 ${t('대회별 성적')}</div>` +
    compList.map(({ c, items }) => `<div class="rc-disc"><div class="rc-disc-h">${(c.date_start || '').replace(/-/g, '.')} ${esc(c.name)} <span class="scope ${c.scope}">${SCOPE[c.scope] || ''}</span></div>
      <table class="rc-tab"><tbody>` + items.map(r => `<tr><td class="rc-nm">${esc(eventLabel(r.event))}</td><td>${r.qual_total != null ? t('본선') + ' ' + num(r.qual_total) : ''}${r.final_score != null ? ' · ' + t('결선') + ' ' + r.final_score : ''}</td><td class="rc-md">${r.medal ? medalBadge(r.medal) : ''}${r.team_medal ? medalBadge(r.team_medal) + `<span class="tmlbl">${t('단체')}</span>` : ''}${r.placement ? ` ${r.placement}${t('위')}` : ''}</td></tr>`).join('') + `</tbody></table></div>`).join('') +
    `<div class="rc-sech">📝 ${t('총평')}</div><div class="eval-comment">${comment}</div>
    <div class="rc-foot"><div class="rc-note">${t('본 보고서는 베트남 사격연맹 공개 기록을 기준으로 자동 작성되었습니다.')} · ${t('발급일')} ${dstr}</div>
      ${reportSignature()}</div>
  </div>`;
}
const MON = { ko: m => `${m}월`, vi: m => `Th.${m}` };
async function buildSchedule(out, year) {
  let cs = []; try { cs = await DB.competitions(String(year)); } catch (e) { }
  // 예정 일정 오버레이 병합 (동명·동일 시작일 실대회 있으면 제외)
  try {
    const ov = await loadScheduleOverlay();
    (ov.competitions || []).forEach(c => {
      if (year && c.year !== +year) return;
      if (cs.some(x => x.name === c.name && x.date_start === c.date_start)) return;
      cs.push({ id: c.id, year: c.year, name: c.name, date_start: c.date_start, date_end: c.date_end, location: c.location, scope: c.scope, _overlay: true });
    });
  } catch (e) { }
  if (!cs.length) { out.innerHTML = `<div class="muted">${t('일정 정보가 없습니다.')}</div>`; return; }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const p2 = n => String(n).padStart(2, '0');
  const iso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  const monLabel = MON[window.I18N.lang] || MON.ko;
  const dchip = d => { const [Y, M, D] = d.split('-'); return `<span class="dc-m">${monLabel(+M)}</span><span class="dc-d">${+D}</span>`; };
  const daysTo = d => Math.round((new Date(d + 'T00:00:00') - today) / 86400000);
  const clickable = !!window.APP_ROLE;   // 앱(로그인) 상태에서만 상세 이동
  const card = (c, emph) => {
    const s = c.date_start, e = c.date_end || c.date_start;
    const status = (e && e < iso) ? 'past' : (s && s <= iso ? 'now' : 'up');
    const st = status === 'now' ? t('진행중') : status === 'up' ? t('예정') : t('종료');
    const range = s && e && s !== e ? `${s.slice(5).replace('-', '.')}–${e.slice(5).replace('-', '.')}` : (s || '').slice(5).replace('-', '.');
    const dd = status === 'up' && s ? `<span class="dday">D-${daysTo(s)}</span>` : '';
    const clk = clickable && !c._overlay;
    return `<div class="sched-item ${status}${emph ? ' emph' : ''}${clk ? ' clickable' : ''}"${c._overlay ? '' : ` data-cid="${c.id}"`}>
      <div class="sched-cal ${status}">${dchip(s || e)}</div>
      <div class="sched-body">
        <div class="sched-top"><span class="sd-badge ${status}">${st}</span>${dd}<span class="sd-range">${range}</span>${c._overlay ? `<span class="cd-plan">📋 ${t('예정 일정')}</span>` : ''}</div>
        <div class="sched-name">${esc(c.name)}</div>
        <div class="sched-meta">${esc(c.location || '')} <span class="scope ${c.scope}">${SCOPE[c.scope] || ''}</span>${clk ? '<span class="sched-go">›</span>' : ''}</div>
      </div></div>`;
  };
  const i4 = new Date(today.getTime() + 28 * 86400000);
  const in4w = `${i4.getFullYear()}-${p2(i4.getMonth() + 1)}-${p2(i4.getDate())}`;   // 4주 이내
  const up = cs.filter(c => (c.date_end || c.date_start || '') >= iso && (c.date_start || c.date_end || '') <= in4w)
    .sort((a, b) => (a.date_start || '').localeCompare(b.date_start || ''));
  const past = cs.filter(c => (c.date_end || c.date_start || '') < iso).sort((a, b) => (b.date_start || '').localeCompare(a.date_start || ''));
  let h = '';
  h += `<div class="sched-sec">${t('다가오는 대회')} <span class="sched-n">${up.length}</span><span class="sched-hint">${t('4주 이내')}</span></div>`;
  h += up.length ? `<div class="sched-grid up">${up.map(c => card(c, true)).join('')}</div>` : `<div class="muted" style="text-align:left">${t('4주 이내 예정 대회가 없습니다.')}</div>`;
  if (past.length) h += `<div class="sched-sec past">${t('지난 대회')} <span class="sched-n">${past.length}</span></div><div class="sched-grid">${past.map(c => card(c, false)).join('')}</div>`;
  out.innerHTML = h;
  if (clickable) out.onclick = ev => { const it = ev.target.closest('.sched-item[data-cid]'); if (it && window.openCompetition) window.openCompetition(+it.dataset.cid); };
}
window.buildSchedule = buildSchedule;

// 홈 일정 카드 클릭 → 대회별 탭에서 해당 대회 펼치기
window.openCompetition = function (cid) {
  show('comp');
  const tryOpen = (n = 0) => {
    const it = document.querySelector(`#comp-list .comp-item[data-cid="${cid}"]`);
    if (it) { if (!it.classList.contains('on')) it.click(); it.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    else if (n < 25) setTimeout(() => tryOpen(n + 1), 140);
  };
  tryOpen();
};

// =====================================================================
//  대회 달력 (다이어리형): 종목별 색상 + 즐겨찾기 선수 색상·숏네임
// =====================================================================
const DISC_COLOR = {
  air: '#2563EB', pistol_50: '#1E40AF', rapid_fire: '#0EA5C4', sport: '#7C5CFC',
  standard: '#9B8AFB', centre_fire: '#0E7C86',
  air_rifle: '#2F9E44', air_rifle_std: '#74B816', rifle_3p: '#0B8457', rifle_prone: '#37946E',
  rt: '#E8590C', rt_mix: '#D9480F', rt_std: '#F59F00', shotgun: '#B5179E',
};
const DISC_SHORT = {
  air: '10m공기권', pistol_50: '50m권총', rapid_fire: '25m속사', sport: '25m스포츠',
  standard: '25m표준', centre_fire: '25m센터', air_rifle: '10m공기소', air_rifle_std: '10m보급소',
  rifle_3p: '50m3자세', rifle_prone: '50m복사', rt: '10m이동', rt_mix: '10m이동혼', rt_std: '10m이동표', shotgun: '클레이',
};
const DISC_SHORT_VI = {
  air: '10m SN', pistol_50: '50m SN', rapid_fire: '25m BN', sport: '25m TT',
  standard: '25m TC', centre_fire: '25m OQ', air_rifle: '10m ST', air_rifle_std: '10m PT',
  rifle_3p: '50m 3TT', rifle_prone: '50m Nằm', rt: '10m DĐ', rt_mix: '10m DĐH', rt_std: '10m DĐC', shotgun: 'Đĩa bay',
};
const discShort = k => (window.I18N.lang === 'vi' ? DISC_SHORT_VI[k] : DISC_SHORT[k]) || DISC[k] || k;
const CAL_ORDER = ['air', 'rapid_fire', 'sport', 'standard', 'centre_fire', 'pistol_50', 'air_rifle', 'air_rifle_std', 'rifle_3p', 'rifle_prone', 'rt', 'rt_mix', 'rt_std', 'shotgun'];
// 예정 일정 오버레이 (web/schedule.json) — ETL(build/*) 이 건드리지 않는 수동 등록 대회
let SCHED_OVERLAY = null;
async function loadScheduleOverlay() {
  if (SCHED_OVERLAY) return SCHED_OVERLAY;
  try { SCHED_OVERLAY = await fetch('schedule.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : { competitions: [] }); }
  catch (e) { SCHED_OVERLAY = { competitions: [] }; }
  return SCHED_OVERLAY;
}
// 오버레이 대회를 달력 데이터(D)에 병합. 시트에 동명·동일 시작일 실대회가 생기면 건너뜀.
function mergeOverlayIntoCalendar(D, ov, year) {
  const dayItems = {};   // date -> {items|prep, comp} (상세용) — 항상 재구성(멱등)
  (ov.competitions || []).forEach(c => {
    if (year && c.year !== +year) return;
    const real = D.comps.some(x => x.name === c.name && x.date_start === c.date_start && !x._overlay);
    if (real) return;   // 시트에 실대회 생기면 오버레이 숨김
    const already = D.comps.some(x => x.name === c.name && x.date_start === c.date_start && x._overlay);
    if (!already) {
      D.comps.push({ id: c.id, name: c.name, name_ko: c.name_ko, date_start: c.date_start, date_end: c.date_end, scope: c.scope, location: c.location, _overlay: true, note_ko: c.note_ko });
      for (const date in (c.days || {})) {
        const v = c.days[date]; if (!Array.isArray(v)) continue;
        const dd = D.dayDiscs[date] || (D.dayDiscs[date] = {});
        v.forEach(it => { dd[it.disc] = (dd[it.disc] || 0) + 1; });
      }
    }
    for (const date in (c.days || {})) {   // dayItems 는 dedup 여부와 무관하게 항상 채움
      const v = c.days[date];
      dayItems[date] = Array.isArray(v) ? { items: v, comp: c } : { prep: v.prep, comp: c };
    }
  });
  D.comps.sort((a, b) => (a.date_start || '').localeCompare(b.date_start || ''));
  return dayItems;
}
const FAV_PAL = ['#E8590C', '#1971C2', '#2F9E44', '#9C36B5', '#C2255C', '#0C8599', '#F08C00', '#5F3DC4', '#495057', '#A61E4D', '#087F5B', '#1864AB', '#862E9C', '#D9480F', '#2B8A3E', '#5C7CFA'];
function shortNameOf(full) { const p = (full || '').trim().split(/\s+/); return p[p.length - 1] || full || '?'; }

let CAL = { data: null, sig: '', y: 0, m: 0, sel: null };
async function renderCalendar() {
  const box = $('#view-cal');
  const favs = ((window.Fav && Fav.list()) || []).slice().sort((a, b) => (a.added || 0) - (b.added || 0));
  const sig = favs.map(f => f.key).join(',');
  if (!CAL.data || CAL.sig !== sig) {
    box.innerHTML = `<div class="muted" style="padding:24px">${t('불러오는 중…')}</div>`;
    try { CAL.data = await DB.calendarData(null, favs.map(f => f.key)); } catch (e) { CAL.data = { comps: [], dayDiscs: {}, favByDate: {}, favMeta: {} }; }
    const ov = await loadScheduleOverlay();
    CAL.overlayDays = mergeOverlayIntoCalendar(CAL.data, ov, null);
    CAL.sig = sig;
  }
  if (!CAL.issf) {
    let auto = [];
    try { auto = ((await DB.issfCalendar()) || {}).events || []; } catch (e) { auto = []; }
    // 수동 국제일정(연맹 공식일정 나오면 교체) 병합 — 자동 피드에 같은 시작일·약어가 있으면 생략
    const manual = ((await loadScheduleOverlay()).international || []).filter(m =>
      !auto.some(a => a.from === m.from && (a.acr || '') === (m.acr || '')));
    CAL.issf = auto.concat(manual.map(m => ({ ...m, _manual: true })));
  }
  const issfName = e => (window.I18N.lang === 'ko' && e.name_ko ? e.name_ko : e.name);
  const compName = c => (window.I18N.lang === 'ko' && c.name_ko ? c.name_ko : c.name);
  // 날짜 → ISSF 국제대회 목록 (기간 포함)
  const issfOn = date => (CAL.issf || []).filter(e => (e.from || '') <= date && date <= (e.to || e.from || ''));
  const D = CAL.data;
  // 즐겨찾기 색상·숏네임 (aid 기준) — 숏네임 충돌 시 앞 토큰 이니셜 추가
  const favByKey = new Map(favs.map((f, i) => [f.key, { color: FAV_PAL[i % FAV_PAL.length], name: f.name, short: shortNameOf(f.name) }]));
  const shortCount = {}; favByKey.forEach(v => shortCount[v.short] = (shortCount[v.short] || 0) + 1);
  favByKey.forEach(v => { if (shortCount[v.short] > 1) { const p = (v.name || '').trim().split(/\s+/); if (p.length > 1) v.short = p[0][0] + '.' + v.short; } });
  const favInfo = new Map();  // aid -> {color, short, name}
  for (const aid in D.favMeta) { const meta = D.favMeta[aid], fi = favByKey.get(meta.key); if (fi) favInfo.set(+aid, fi); }

  // 기본 월: 오늘이 속한 달 (데이터 유무와 무관) — 최초 1회
  const today = new Date(); const p2 = n => String(n).padStart(2, '0');
  const todayIso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  if (!CAL.y) { CAL.y = today.getFullYear(); CAL.m = today.getMonth(); }

  // 활성 종목·월 집합 (범례/네비 힌트)
  const monthsWithData = new Set(Object.keys(D.dayDiscs).map(d => d.slice(0, 7)));
  const discsPresent = new Set(); Object.values(D.dayDiscs).forEach(o => Object.keys(o).forEach(k => discsPresent.add(k)));

  function render() {
    const y = CAL.y, m = CAL.m;
    const monLabel = MON[window.I18N.lang] || MON.ko;
    const wd = window.I18N.lang === 'vi' ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] : ['일', '월', '화', '수', '목', '금', '토'];
    const first = new Date(y, m, 1); const startDow = first.getDay();
    const dim = new Date(y, m + 1, 0).getDate();
    const prevDim = new Date(y, m, 0).getDate();
    const iso = (yy, mm, dd) => `${yy}-${p2(mm + 1)}-${p2(dd)}`;
    const compsOn = date => D.comps.filter(c => (c.date_start || '') <= date && date <= (c.date_end || c.date_start || ''));

    let cells = '';
    for (let i = 0; i < 42; i++) {
      const dow = i % 7;
      let dy = y, dm = m, dd = i - startDow + 1, out = false;
      if (dd < 1) { dm = m - 1; dy = m === 0 ? y - 1 : y; if (dm < 0) dm = 11; dd = prevDim + dd; out = true; }
      else if (dd > dim) { dm = m + 1; dy = m === 11 ? y + 1 : y; if (dm > 11) dm = 0; dd = dd - dim; out = true; }
      const date = iso(dy, dm, dd);
      const isToday = date === todayIso;
      const dObj = D.dayDiscs[date]; const acomps = compsOn(date);
      // 종목 칩
      let chips = '';
      if (dObj) {
        const order = Object.keys(dObj).sort((a, b) => (CAL_ORDER.indexOf(a)) - (CAL_ORDER.indexOf(b)));
        chips = order.map(k => `<span class="cal-dc" style="background:${DISC_COLOR[k] || '#888'}" title="${esc(DISC[k] || k)}">${esc(discShort(k))}</span>`).join('');
      }
      // 즐겨찾기 선수 칩 (메달·결선 진출 강조)
      let favc = '', favHot = false;
      const fl = D.favByDate[date];
      if (fl && favInfo.size) {
        const byA = new Map();
        fl.forEach(x => { const fi = favInfo.get(x.aid); if (!fi) return; const o = byA.get(x.aid) || { fi, medal: null, fin: false }; const mrank = { gold: 3, silver: 2, bronze: 1 }; if ((mrank[x.medal] || 0) > (mrank[o.medal] || 0)) o.medal = x.medal; if ((mrank[x.team_medal] || 0) > (mrank[o.medal] || 0)) o.medal = x.team_medal; if (x.final) o.fin = true; byA.set(x.aid, o); });
        favc = [...byA.values()].map(o => {
          if (o.medal || o.fin) favHot = true;
          const cls = o.medal ? ` m-${o.medal}` : (o.fin ? ' fin' : '');
          const bg = o.medal ? '' : ` style="border-color:${o.fi.color}"`;
          const mark = o.medal ? `<span class="cal-fav-m ${o.medal}"></span>` : (o.fin ? '<span class="cal-fav-f">●</span>' : '');
          return `<span class="cal-fav${cls}"${bg}><span class="cal-fav-dot" style="background:${o.fi.color}"></span>${esc(o.fi.short)}${mark}</span>`;
        }).join('');
      }
      // 대회 표시(연속 바)
      let compBar = '';
      if (acomps.length) {
        compBar = acomps.slice(0, 2).map(c => {
          const isStart = (c.date_start || c.date_end) === date || dow === 0;
          return `<span class="cal-comp ${c.scope}" title="${esc(compName(c))}">${isStart ? esc(compName(c)) : '›'}</span>`;
        }).join('') + (acomps.length > 2 ? `<span class="cal-comp more">+${acomps.length - 2}</span>` : '');
      }
      // ISSF 국제대회 바 (🌍)
      const aissf = issfOn(date);
      let issfBar = '';
      if (aissf.length) {
        issfBar = aissf.slice(0, 2).map(e => {
          const isStart = (e.from || '') === date || dow === 0;
          return `<span class="cal-issf${e._manual ? ' manual' : ''}" title="${esc(issfName(e))} · ${esc(e.city || '')} ${esc(e.natName || e.nat || '')}">${isStart ? '🌍 ' + esc(e.acr || issfName(e)) : '›'}</span>`;
        }).join('') + (aissf.length > 2 ? `<span class="cal-comp more">+${aissf.length - 2}</span>` : '');
      }
      const has = dObj || acomps.length || aissf.length;
      cells += `<div class="cal-cell${out ? ' out' : ''}${isToday ? ' today' : ''}${dow === 0 ? ' sun' : dow === 6 ? ' sat' : ''}${has ? ' has' : ''}${favHot ? ' fav-hot' : ''}${CAL.sel === date ? ' sel' : ''}" data-date="${date}">
        <div class="cal-dnum">${dd}${favHot ? '<span class="cal-hot">★</span>' : ''}</div>
        ${compBar ? `<div class="cal-comps">${compBar}</div>` : ''}
        ${issfBar ? `<div class="cal-issfs">${issfBar}</div>` : ''}
        ${chips ? `<div class="cal-chips">${chips}</div>` : ''}
        ${favc ? `<div class="cal-favs">${favc}</div>` : ''}
      </div>`;
    }

    // 범례
    const discLeg = CAL_ORDER.filter(k => discsPresent.has(k)).map(k =>
      `<span class="lg-item"><span class="lg-sw" style="background:${DISC_COLOR[k]}"></span>${esc(DISC[k] || k)}</span>`).join('');
    const favLeg = [...favInfo.values()].map(fi =>
      `<span class="lg-item"><span class="lg-dot" style="background:${fi.color}"></span><b>${esc(fi.short)}</b> ${esc(fi.name)}</span>`).join('');
    const ym = `${y}-${p2(m + 1)}`;
    const monthHasIssf = (CAL.issf || []).some(e => (e.from || '').slice(0, 7) <= ym && ym <= (e.to || e.from || '').slice(0, 7));
    const issfLeg = monthHasIssf ? `<span class="lg-item"><span class="lg-sw lg-issf">🌍</span>${t('ISSF 국제대회')}</span>` : '';

    const noData = !monthsWithData.has(ym) && !monthHasIssf;
    box.innerHTML = `
      <div class="cal-bar">
        <button class="cal-nav" id="cal-prev">‹</button>
        <div class="cal-title">${y}. ${monLabel(m + 1)}</div>
        <button class="cal-nav" id="cal-next">›</button>
        <button class="cal-today" id="cal-today">${t('오늘')}</button>
      </div>
      ${noData ? `<div class="cal-empty">${t('이번 달 대회가 없습니다.')}</div>` : ''}
      <div class="cal-grid">
        ${wd.map((w, i) => `<div class="cal-wd${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('')}
        ${cells}
      </div>
      <div class="cal-detail" id="cal-detail"></div>
      <div class="cal-legend">
        ${discLeg || issfLeg ? `<div class="lg-row"><span class="lg-h">${t('종목')}</span>${discLeg}${issfLeg}</div>` : ''}
        ${favLeg ? `<div class="lg-row"><span class="lg-h">${t('즐겨찾기 선수')}</span>${favLeg}</div>` : `<div class="lg-row muted">${t('즐겨찾기(★)한 선수가 여기에 색상·숏네임으로 표시됩니다.')}</div>`}
      </div>`;

    $('#cal-prev').onclick = () => { CAL.m--; if (CAL.m < 0) { CAL.m = 11; CAL.y--; } CAL.sel = null; render(); };
    $('#cal-next').onclick = () => { CAL.m++; if (CAL.m > 11) { CAL.m = 0; CAL.y++; } CAL.sel = null; render(); };
    $('#cal-today').onclick = () => { CAL.y = today.getFullYear(); CAL.m = today.getMonth(); CAL.sel = todayIso; render(); showDetail(todayIso); };
    box.querySelectorAll('.cal-cell.has').forEach(c => c.onclick = () => { CAL.sel = c.dataset.date; box.querySelectorAll('.cal-cell').forEach(x => x.classList.toggle('sel', x === c)); showDetail(c.dataset.date); });
    if (CAL.sel) showDetail(CAL.sel);
  }

  function showDetail(date) {
    const panel = $('#cal-detail'); if (!panel) return;
    const dObj = CAL.data.dayDiscs[date]; const acomps = CAL.data.comps.filter(c => (c.date_start || '') <= date && date <= (c.date_end || c.date_start || ''));
    const aissf = issfOn(date);
    if (!dObj && !acomps.length && !aissf.length) { panel.innerHTML = ''; return; }
    const [Y, M, Dd] = date.split('-');
    const monLabel = MON[window.I18N.lang] || MON.ko;
    const clickable = !!window.APP_ROLE;
    let h = `<div class="cd-h">${Y}. ${monLabel(+M)} ${+Dd}</div>`;
    // 대회 (오버레이=예정일정은 클릭 불가·배지)
    if (acomps.length) h += acomps.map(c => {
      const ovc = c._overlay;
      const clk = clickable && !ovc;
      return `<div class="cd-comp ${clk ? 'clickable' : ''}"${ovc ? '' : ` data-cid="${c.id}"`}>
        <span class="scope ${c.scope}">${SCOPE[c.scope] || ''}</span> <b>${esc(compName(c))}</b>
        ${ovc ? `<span class="cd-plan">📋 ${t('예정 일정')}</span>` : ''}
        <span class="cd-loc">${esc(c.location || '')}</span>${clk ? '<span class="sched-go">›</span>' : ''}</div>`;
    }).join('');
    // ISSF 국제대회
    if (aissf.length) h += aissf.map(e => {
      const span = e.from && e.to && e.from !== e.to ? `${e.from.slice(5).replace('-', '.')}–${e.to.slice(5).replace('-', '.')}` : (e.from || '').slice(5).replace('-', '.');
      const place = [e.city, e.natName || e.nat].filter(Boolean).join(', ');
      const url = e._manual ? 'https://www.issf-sports.org/calendar' : ('https://www.issf-sports.org/competitions/' + e.id);
      return `<a class="cd-comp cd-issf clickable" href="${esc(url)}" target="_blank" rel="noopener"><span class="scope issf">🌍 ${esc(e.acr || 'ISSF')}</span> <b>${esc(issfName(e))}</b>
        ${e._manual ? `<span class="cd-plan">📋 ${t('예정 일정')}</span>` : ''}
        <span class="cd-loc">${esc(place)}${span ? ' · ' + span : ''}</span><span class="sched-go">↗</span></a>`;
    }).join('');
    // 오버레이 당일 상세(준비일/세부 종목·성별·결선)
    const od = CAL.overlayDays && CAL.overlayDays[date];
    if (od && od.prep) h += `<div class="cd-prep">${esc(od.prep)}</div>`;
    // 종목
    if (dObj) {
      const order = Object.keys(dObj).sort((a, b) => CAL_ORDER.indexOf(a) - CAL_ORDER.indexOf(b));
      h += `<div class="cd-discs">${order.map(k => `<span class="cd-disc" style="background:${DISC_COLOR[k] || '#888'}">${esc(DISC[k] || k)} <i>${dObj[k]}</i></span>`).join('')}</div>`;
    }
    // 오버레이 세부 경기 목록 (종목 · 성별 · 결선시간)
    if (od && od.items) {
      const gl = { M: t('남'), W: t('여'), X: t('혼성') };
      h += `<div class="cd-plan-list">${od.items.map(it => {
        const sub = it.name ? ` <span class="cd-sub">${esc(it.name)}</span>` : '';
        const gtxt = it.team === 'mixed' ? t('혼성단체') : (gl[it.g] || '') + (it.team === 'team' ? ' ' + t('단체') : '');
        return `<div class="cd-pl-row"><span class="cd-pl-dot" style="background:${DISC_COLOR[it.disc] || '#888'}"></span><b>${esc(DISC[it.disc] || it.disc)}</b>${sub} <span class="cd-pl-g">${gtxt}</span>${it.final ? `<span class="cd-pl-f">🏅 ${it.final}</span>` : ''}</div>`;
      }).join('')}</div>`;
    }
    // 즐겨찾기 선수
    const fl = CAL.data.favByDate[date];
    if (fl) {
      const byA = new Map();
      fl.forEach(x => { const fi = favInfo.get(x.aid); if (!fi) return; const o = byA.get(x.aid) || { fi, discs: new Set(), medals: [], fin: false }; o.discs.add(x.disc); if (x.medal) o.medals.push(x.medal); if (x.team_medal) o.medals.push(x.team_medal); if (x.final) o.fin = true; byA.set(x.aid, o); });
      if (byA.size) h += `<div class="cd-favs">${[...byA.values()].map(o => `<div class="cd-fav${o.medals.length || o.fin ? ' hot' : ''}"><span class="cal-fav-dot" style="background:${o.fi.color}"></span><b>${esc(o.fi.name)}</b> <span class="cd-fdisc">${[...o.discs].map(d => esc(discShort(d))).join(', ')}</span> ${o.medals.map(m => `<span class="medal ${m}">${MEDAL[m]}</span>`).join('')}${o.fin && !o.medals.length ? `<span class="cd-fin">${t('결선 진출')}</span>` : ''}</div>`).join('')}</div>`;
    }
    panel.innerHTML = h;
    if (clickable) panel.querySelectorAll('.cd-comp[data-cid]').forEach(el2 => el2.onclick = () => window.openCompetition(+el2.dataset.cid));
  }

  render();
}
init.cal = () => renderCalendar();
window.renderCalendar = renderCalendar;

// 게임 사격 기록 탭 (챔피언 결정전 등)
async function renderGameTab() {
  const box = $('#view-game');
  box.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
  let matches = []; try { matches = await DB.gameMatches(); } catch (e) { }
  if (!matches.length) { box.innerHTML = `<h3>🎮 ${t('게임 기록')}</h3><div class="muted">${t('게임 기록이 없습니다.')}</div>`; return; }
  const clickable = !!window.APP_ROLE;
  const mc = { gold: 'gold' };
  let h = `<h3>🎮 ${t('게임 기록')} <span class="sub2">${matches.length}${t('경기')}</span></h3><div class="muted gm-help">${t('게임(챔피언 결정전 등) 연습 경기 결과 · 총점 순위')}</div>`;
  matches.forEach(mt => {
    h += `<div class="gm-card"><div class="gm-h"><b>${(mt.date || '').replace(/-/g, '.')}</b> <span>${esc(t(mt.name))}</span></div>
      <table class="gm-tab"><tbody>` +
      (mt.athletes || []).slice().sort((a, b) => a.rank - b.rank).map(a => `<tr class="${a.status === '우승' ? 'win' : ''}">
        <td class="gm-rk">${a.status === '우승' ? '🏆' : a.rank}</td>
        <td class="gm-nm">${a.key && clickable ? `<button class="lnk" data-akey="${esc(a.key)}">${esc(a.name)}</button>` : esc(a.name)}${a.region ? ` <span class="gm-rg">${esc(a.region)}</span>` : ''}</td>
        <td class="gm-tt">${a.total != null ? a.total : (a.result ? esc(a.result) : '–')}${a.shootoff ? ` <span class="gm-so">SO ${a.shootoff}</span>` : ''}</td>
        <td class="gm-st">${a.status === '우승' ? t('우승') : (a.status === '탈락' ? t('탈락') : esc(a.status || ''))}</td></tr>`).join('') +
      `</tbody></table></div>`;
  });
  box.innerHTML = h;
  box.querySelectorAll('.lnk[data-akey]').forEach(b => b.onclick = async () => {
    const a = await DB.athleteByKey(b.dataset.akey); if (!a) return;
    show('athlete'); renderCareer({ id: a.id, ...a }, $('#ath-detail'), $('#ath-list'));
  });
}
init.game = () => renderGameTab();
window.renderGameTab = renderGameTab;

// ---------- 성적 예측 (코치 전용) ----------
function prStyle() {
  if (document.getElementById('pr-style')) return;
  const s = document.createElement('style'); s.id = 'pr-style';
  s.textContent = `
  #view-predict{--a:#0b5cab;--a2:#1f6fc2;--up:#0a805a;--dn:#c62828;--gd:#8a6d16;--wn:#b4690e;--mu:#51607a;--fa:#6b7687;--ln:#d2dae6;--pnl:#ffffff;--pnl2:#eef2f8;color:var(--tx)}
  .pr-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .pr-head h3{margin:0}
  .pr-lock{font-size:11px;font-weight:800;color:var(--wn);border:1px solid rgba(242,178,74,.4);border-radius:5px;padding:1px 8px}
  .pr-roster{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}
  .pr-rlab{font-size:12px;color:var(--mu);font-weight:700;margin-right:4px}
  .pr-gsel{border:1px solid var(--a);background:var(--pnl);color:var(--tx);border-radius:8px;padding:6px 10px;font-size:13px;font-weight:700;cursor:pointer;margin-right:6px}
  .pr-chip{border:1px solid var(--ln);background:var(--pnl2);color:var(--tx);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;cursor:pointer}
  .pr-chip.on{background:var(--a);border-color:var(--a);color:#fff}
  .pr-chip.add{border-style:dashed;color:var(--mu)}
  .pr-chip small{font-weight:600;opacity:.72;margin-left:4px;font-size:11px}
  .pr-chip.on small{opacity:.92}
  .pr-chip .pr-by{font-style:normal;font-weight:600;opacity:.6;margin-left:4px;font-size:10px}
  .pr-sort{font-weight:600;color:var(--mu)}
  .pr-discs{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:2px 0 12px}
  .pr-dchip{border:1px solid var(--ln);background:var(--pnl2);color:var(--tx);border-radius:8px;padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer}
  .pr-dchip.on{background:var(--a);border-color:var(--a);color:#fff}
  .pr-dchip i{font-style:normal;opacity:.6;margin-left:5px;font-size:10px;font-weight:600}
  .pr-sumwrap{border:1px solid var(--ln);border-radius:12px;padding:10px 12px;margin:2px 0 14px;background:var(--pnl)}
  .pr-sumh{font-size:13px;font-weight:800;color:var(--tx);margin-bottom:6px}
  .pr-sumhint{font-size:10px;font-weight:600;color:var(--mu);margin-left:4px}
  table.pr-sum{width:100%;border-collapse:collapse;font-size:12px}
  table.pr-sum th{text-align:right;color:var(--mu);font-weight:600;font-size:10px;padding:3px 6px;border-bottom:1px solid var(--ln)}
  table.pr-sum th:first-child{text-align:left}
  table.pr-sum td{text-align:right;padding:6px;border-bottom:1px solid var(--ln2,rgba(128,128,128,.12));cursor:pointer}
  table.pr-sum tr:last-child td{border-bottom:none}
  table.pr-sum tr.on td{background:var(--a);color:#fff}
  table.pr-sum tr:hover td{background:var(--pnl2)}
  table.pr-sum tr.on:hover td{background:var(--a)}
  .pr-sd{text-align:left!important;font-weight:700}
  .pr-sb{font-weight:800}
  .pr-slow{text-align:center!important;color:var(--mu)}
  .pr-empty{color:var(--mu);padding:18px;border:1px dashed var(--ln);border-radius:12px;text-align:center}
  .pr-addrow{display:flex;gap:8px;margin:8px 0;flex-wrap:wrap}
  .pr-addrow input{flex:1;min-width:180px;background:var(--pnl2);border:1px solid var(--ln);color:var(--tx);border-radius:8px;padding:8px 11px;font-size:13px}
  .pr-res{display:flex;flex-direction:column;gap:6px;max-height:230px;overflow:auto;margin-bottom:10px}
  .pr-res button{text-align:left;background:var(--pnl);border:1px solid var(--ln);color:var(--tx);border-radius:8px;padding:8px 11px;cursor:pointer;font-size:13px}
  .pr-res button:hover{border-color:var(--a)}
  .pr-sub{color:var(--mu);font-size:13px;margin:4px 0 14px}
  .pr-low{display:inline-block;background:rgba(242,178,74,.16);color:var(--wn);border:1px solid rgba(242,178,74,.45);border-radius:5px;padding:1px 7px;font-size:11px;font-weight:800;margin-left:6px}
  .pr-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:11px}
  @media(max-width:820px){.pr-tiles{grid-template-columns:repeat(2,1fr)}}
  @media(max-width:440px){.pr-tiles{grid-template-columns:1fr}}
  .pr-tile{background:var(--pnl);border:1px solid var(--ln);border-radius:13px;padding:13px;position:relative;overflow:hidden;box-shadow:0 1px 2px rgba(16,25,42,.06)}
  .pr-tile .rail{position:absolute;left:0;top:0;bottom:0;width:4px}
  .pr-k{font-size:11.5px;color:var(--mu);font-weight:700}
  .pr-v{font-weight:800;font-size:27px;letter-spacing:-.5px;margin:5px 0 2px;line-height:1;font-variant-numeric:tabular-nums}
  .pr-u{font-size:11.5px;color:var(--mu)}
  .pr-rng{font-size:12.5px;color:var(--a2);font-variant-numeric:tabular-nums;margin-top:3px}
  .pr-d{font-size:12px;font-weight:700;margin-top:6px}.pr-d.up{color:var(--up)}.pr-d.dn{color:var(--dn)}
  .pr-card{background:var(--pnl);border:1px solid var(--ln);border-radius:13px;padding:14px;margin-top:13px;box-shadow:0 1px 2px rgba(16,25,42,.06)}
  .pr-card h4{margin:0 0 4px;font-size:14.5px}
  .pr-card .cap{font-size:12px;color:var(--mu);margin-top:9px;line-height:1.55}
  .pr-g2{display:grid;grid-template-columns:1fr 1fr;gap:13px}@media(max-width:760px){.pr-g2{grid-template-columns:1fr}}
  #view-predict svg{display:block;width:100%;height:auto;overflow:visible}
  .pr-rows{display:flex;flex-direction:column;gap:7px;margin-top:6px}
  .pr-row{display:grid;grid-template-columns:96px 1fr auto;align-items:center;gap:9px;font-size:12.5px}
  .pr-row .n{color:var(--tx);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pr-bar{height:14px;border-radius:5px;background:var(--pnl2);position:relative;overflow:hidden}
  .pr-bar>i{position:absolute;left:0;top:0;bottom:0;border-radius:5px}
  .pr-row .vv{font-variant-numeric:tabular-nums;color:var(--mu);white-space:nowrap}
  .pr-flag{font-size:9.5px;color:var(--wn);border:1px solid rgba(242,178,74,.4);border-radius:4px;padding:0 4px;margin-left:5px}
  .pr-note{font-size:11.5px;color:var(--fa);line-height:1.7;margin-top:14px;border-top:1px solid var(--ln);padding-top:12px}`;
  document.head.appendChild(s);
}
const PRC = { a: '#0b5cab', a2: '#1f6fc2', up: '#0a805a', dn: '#c62828', gd: '#8a6d16', mu: '#51607a', fa: '#6b7687', ln: '#d2dae6', bg: '#ffffff', fg: '#101a2b' };
function prBars(items, maxv, fmt) {
  return `<div class="pr-rows">` + items.map(d => {
    const pct = Math.max(2, Math.min(100, (d.v / maxv) * 100));
    const col = d.low ? PRC.fa : (d.good ? PRC.up : (d.bad ? PRC.dn : PRC.a));
    return `<div class="pr-row"><div class="n">${esc(d.nm)}</div><div class="pr-bar"><i style="width:${pct}%;background:${col};opacity:${d.low ? .5 : .9}"></i></div><div class="vv">${d.t}${d.low ? ('<span class="pr-flag">' + t('정보부족') + '</span>') : ''}</div></div>`;
  }).join('') + `</div>`;
}
function prLineFC(R) { // 최근 psa 실측 + 다음달 추정 + 구간
  const real = R.recent || []; if (real.length < 2) return '';
  const sd = R.cur.sd || 0.3; const projN = 4;
  const slopePer = (R.nextMonth.psa - R.cur.psa) / 30;
  const proj = []; for (let k = 1; k <= projN; k++) proj.push(R.cur.psa + slopePer * (30 / projN) * k);
  const all = real.concat(proj); const W = 680, H = 210, L = 38, Rr = 14, T = 14, B = 26;
  const mn = Math.min(...all) - 0.3, mx = Math.max(...all) + 0.3;
  const X = i => L + (W - L - Rr) * (i / (all.length - 1));
  const Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let g = '';
  for (let k = 0; k <= 3; k++) { const gy = mn + (mx - mn) * k / 3; g += `<line x1="${L}" y1="${Y(gy)}" x2="${W - Rr}" y2="${Y(gy)}" stroke="${PRC.ln}"/><text x="${L - 5}" y="${Y(gy) + 4}" fill="${PRC.fa}" font-size="10" text-anchor="end">${gy.toFixed(1)}</text>`; }
  const n = real.length;
  let up = '', dn = ''; const bp = [{ i: n - 1, v: real[n - 1] }]; proj.forEach((v, k) => bp.push({ i: n + k, v }));
  bp.forEach((p, k) => up += `${k ? 'L' : 'M'}${X(p.i)} ${Y(p.v + sd)} `); for (let k = bp.length - 1; k >= 0; k--) dn += `L${X(bp[k].i)} ${Y(bp[k].v - sd)} `;
  g += `<path d="${up}${dn}Z" fill="${PRC.up}33"/>`;
  let d = ''; real.forEach((v, i) => d += `${i ? 'L' : 'M'}${X(i)} ${Y(v)} `); g += `<path d="${d}" fill="none" stroke="${PRC.a}" stroke-width="2.4" stroke-linejoin="round"/>`;
  let dp = `M${X(n - 1)} ${Y(real[n - 1])} `; proj.forEach((v, k) => dp += `L${X(n + k)} ${Y(v)} `); g += `<path d="${dp}" fill="none" stroke="${PRC.up}" stroke-width="2.4" stroke-dasharray="5 4"/>`;
  real.forEach((v, i) => g += `<circle cx="${X(i)}" cy="${Y(v)}" r="2.3" fill="${PRC.a}"/>`);
  g += `<circle cx="${X(all.length - 1)}" cy="${Y(proj[projN - 1])}" r="3.8" fill="${PRC.up}" stroke="${PRC.bg}" stroke-width="1.5"/>`;
  g += `<text x="${X(all.length - 1)}" y="${Y(proj[projN - 1]) - 9}" fill="${PRC.up}" font-size="11" font-weight="700" text-anchor="end">${R.nextMonth.psa.toFixed(2)}</text>`;
  g += `<text x="${X(0)}" y="${H - 10}" fill="${PRC.fa}" font-size="10">${t('최근')}</text><text x="${X(all.length - 1)}" y="${H - 10}" fill="${PRC.up}" font-size="10" text-anchor="end" font-weight="700">+1${t('달')}</text>`;
  // 시작값 + 구간 상·하한 숫자
  g += `<text x="${X(0) + 3}" y="${Y(real[0]) - 8}" fill="${PRC.a}" font-size="10" font-weight="700">${real[0].toFixed(2)}</text>`;
  const pe = proj[projN - 1];
  g += `<text x="${X(all.length - 1) - 3}" y="${Y(pe + sd) - 3}" fill="${PRC.fa}" font-size="9" text-anchor="end">${(pe + sd).toFixed(2)}</text>`;
  g += `<text x="${X(all.length - 1) - 3}" y="${Y(pe - sd) + 10}" fill="${PRC.fa}" font-size="9" text-anchor="end">${(pe - sd).toFixed(2)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function prYearSvg(R) {
  const m = R.monthly || []; if (!m.length) return '';
  const W = 680, H = 215, L = 44, Rr = 14, T = 16, B = 34;
  const qs = m.map(x => x.qual); const mn = Math.min(...qs) - 4, mx = Math.max(...qs) + 4;
  const X = i => L + (W - L - Rr) * (i / (m.length - 1));
  const Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let g = '';
  for (let k = 0; k <= 3; k++) { const gy = mn + (mx - mn) * k / 3; g += `<line x1="${L}" y1="${Y(gy)}" x2="${W - Rr}" y2="${Y(gy)}" stroke="${PRC.ln}"/><text x="${L - 5}" y="${Y(gy) + 4}" fill="${PRC.fa}" font-size="10" text-anchor="end">${Math.round(gy)}</text>`; }
  let up = '', dn = ''; m.forEach((x, i) => { const b = 4 + i * 0.7; up += `${i ? 'L' : 'M'}${X(i)} ${Y(x.qual + b)} `; }); for (let i = m.length - 1; i >= 0; i--) { const b = 4 + i * 0.7; dn += `L${X(i)} ${Y(m[i].qual - b)} `; }
  g += `<path d="${up}${dn}Z" fill="${PRC.a}22"/>`;
  let d = ''; m.forEach((x, i) => d += `${i ? 'L' : 'M'}${X(i)} ${Y(x.qual)} `); g += `<path d="${d}" fill="none" stroke="${PRC.a}" stroke-width="2.4" stroke-linejoin="round"/>`;
  m.forEach((x, i) => {
    const em = (i === 0 || i === m.length - 1);
    g += `<circle cx="${X(i)}" cy="${Y(x.qual)}" r="${x.low ? 1.8 : (em ? 3.2 : 2.6)}" fill="${x.low ? PRC.fa : (i === m.length - 1 ? PRC.up : PRC.a2)}"/>`;
    g += `<text x="${X(i)}" y="${Y(x.qual) - 7}" fill="${x.low ? PRC.fa : (em ? (i ? PRC.up : PRC.a) : PRC.mu)}" font-size="${em ? 11 : 9}" font-weight="${em ? 700 : 600}" text-anchor="middle">${x.qual}</text>`;
    g += `<text x="${X(i)}" y="${H - 16}" fill="${PRC.fa}" font-size="9.5" text-anchor="middle">${x.mo}</text>`;
  });
  g += `<text x="${L}" y="${T - 3}" fill="${PRC.mu}" font-size="10" font-weight="700">${R.year}${t('년')} ${t('월별 예상 본선점수')}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function prPlcSvg(R) {
  const seq = (R.placement && R.placement.seq) || []; if (seq.length < 2) return '';
  const fin = (R.placement.finIdx) || []; const W = 680, H = 200, L = 30, Rr = 16, T = 16, B = 26;
  const mx = Math.max(10, ...seq);
  const X = i => L + (W - L - Rr) * (i / (seq.length - 1));
  const Y = v => T + (H - T - B) * ((v - 1) / (mx - 1));
  let g = ''; [1, Math.round(mx / 2), mx].forEach(gv => { g += `<line x1="${L}" y1="${Y(gv)}" x2="${W - Rr}" y2="${Y(gv)}" stroke="${PRC.ln}"/><text x="${L - 5}" y="${Y(gv) + 4}" fill="${PRC.fa}" font-size="10" text-anchor="end">${gv}</text>`; });
  let d = ''; seq.forEach((v, i) => d += `${i ? 'L' : 'M'}${X(i)} ${Y(v)} `); g += `<path d="${d}" fill="none" stroke="${PRC.a}" stroke-width="2.1" stroke-linejoin="round"/>`;
  seq.forEach((v, i) => { const f = fin.includes(i); g += `<circle cx="${X(i)}" cy="${Y(v)}" r="${f ? 3.8 : 2.4}" fill="${f ? PRC.gd : PRC.a2}"/>`; g += `<text x="${X(i)}" y="${Y(v) - 6}" fill="${f ? PRC.gd : PRC.mu}" font-size="9" font-weight="${f ? 700 : 500}" text-anchor="middle">${v}</text>`; });
  if (R.placement.recentAvg) g += `<text x="${W - Rr}" y="${T + 2}" fill="${PRC.up}" font-size="10" text-anchor="end" font-weight="700">${t('최근평균')} ${R.placement.recentAvg}${t('위')}</text>`;
  g += `<text x="${L}" y="${H - 8}" fill="${PRC.mu}" font-size="10">↑ ${t('등위 상승(1위 근접)')} · <tspan fill="${PRC.gd}">●</tspan> ${t('결선')}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
async function renderPredictTab() {
  const box = $('#view-predict');
  if (!(window.APP_ROLE && APP_ROLE.role === 'coach')) { box.innerHTML = `<div class="muted">${t('코치 전용 기능입니다.')}</div>`; return; }
  if (!window.Predict) { box.innerHTML = `<div class="muted">${t('예측 모듈 로드 실패')}</div>`; return; }
  prStyle();
  const CG = (window.Fav && Fav.COACH_GROUP) || '내 지도';
  const favList = (window.Fav && Fav.list()) || [];
  const allGroups = (window.Fav && Fav.groups()) || [CG];
  const ALL = '__all__';
  const dedup = arr => { const m = new Map(); arr.forEach(it => { if (!m.has(it.key)) m.set(it.key, it); }); return [...m.values()]; };
  // 예측 대상: 저장된 선택 → 기본값 '전체'(즐겨찾기(★) 전체를 자동 동기화)
  let selGroup = localStorage.getItem('vpa_pr_group');
  if (!selGroup || (selGroup !== ALL && !allGroups.includes(selGroup))) selGroup = ALL;
  let roster = selGroup === ALL ? dedup(favList) : favList.filter(it => it.group === selGroup);
  // 로스터 정렬 (랭킹 대용으로 나이/이름 기준) — 식별키 '이름|연도|성별'에서 출생연도 파싱
  const birthOf = it => { const m = /\|(\d{4})\|/.exec(it.key || ''); return m ? +m[1] : null; };
  const nmOf = it => (it.full_name || it.name || it.key || '');
  const SORTS = { fav: '즐겨찾기순', name: '이름순', age_young: '나이 어린순', age_old: '나이 많은순' };
  let prSort = localStorage.getItem('vpa_pr_sort'); if (!SORTS[prSort]) prSort = 'fav';
  if (prSort === 'name') roster = roster.slice().sort((a, b) => nmOf(a).localeCompare(nmOf(b)));
  else if (prSort === 'age_young') roster = roster.slice().sort((a, b) => (birthOf(b) || 0) - (birthOf(a) || 0));
  else if (prSort === 'age_old') roster = roster.slice().sort((a, b) => (birthOf(a) || 9999) - (birthOf(b) || 9999));
  const curUnitOf = car => { const wU = (car || []).filter(r => r.unit_code); const dom = wU.filter(r => r.competition.scope !== 'international'); const p = (dom.length ? dom : wU).slice().sort((x, y) => ((y.match_date || y.competition.date_start || '')).localeCompare(x.match_date || x.competition.date_start || ''))[0]; return p ? p.unit_code : ''; };
  if (!box._sel && roster.length) box._sel = roster[0].key;
  let h = `<div class="pr-head"><h3>🔮 ${t('성적 예측')}</h3><span class="pr-lock">🔒 ${t('코치 전용 · 나만')}</span></div>`;
  h += `<div class="pr-roster"><span class="pr-rlab">${t('예측 대상')}</span>`;
  h += `<select id="pr-group" class="pr-gsel"><option value="${ALL}"${selGroup === ALL ? ' selected' : ''}>⭐ ${t('전체')} (${dedup(favList).length})</option>${allGroups.map(g => `<option value="${esc(g)}"${g === selGroup ? ' selected' : ''}>${esc(t(g))} (${favList.filter(it => it.group === g).length})</option>`).join('')}</select>`;
  h += `<select id="pr-sort" class="pr-gsel pr-sort" title="${t('정렬')}">${Object.entries(SORTS).map(([k, lab]) => `<option value="${k}"${k === prSort ? ' selected' : ''}>${t(lab)}</option>`).join('')}</select>`;
  roster.forEach(it => h += `<button class="pr-chip${it.key === box._sel ? ' on' : ''}" data-k="${esc(it.key)}">${esc(nmOf(it))}${birthOf(it) ? ` <i class="pr-by">'${String(birthOf(it)).slice(2)}</i>` : ''}</button>`);
  h += `<button class="pr-chip add" id="pr-add">＋ ${t('선수 추가')}</button></div><div id="pr-addbox"></div><div id="pr-body"></div>`;
  box.innerHTML = h;
  const gsel = $('#pr-group'); if (gsel) gsel.onchange = () => { localStorage.setItem('vpa_pr_group', gsel.value); box._sel = null; renderPredictTab(); };
  const ssel = $('#pr-sort'); if (ssel) ssel.onchange = () => { localStorage.setItem('vpa_pr_sort', ssel.value); renderPredictTab(); };
  box.querySelectorAll('.pr-chip[data-k]').forEach(b => b.onclick = () => { box._sel = b.dataset.k; renderPredictTab(); });
  // 칩에 소속 점진적 표시 (대회기록 기반 현재 소속)
  roster.forEach(async it => { try { const aa = await DB.athleteByKey(it.key); if (!aa) return; const u = curUnitOf(await DB.athleteCareer(aa.id)); if (!u) return; const chip = [...box.querySelectorAll('.pr-chip[data-k]')].find(c => c.dataset.k === it.key); if (chip && !chip.querySelector('small')) chip.insertAdjacentHTML('beforeend', ' <small>' + esc(regionShort(u)) + '</small>'); } catch (e) { } });
  $('#pr-add').onclick = () => {
    const ab = $('#pr-addbox');
    if (ab.innerHTML) { ab.innerHTML = ''; return; }
    ab.innerHTML = `<div class="pr-addrow"><input id="pr-q" type="search" placeholder="${t('선수명 검색')}" autocomplete="off"></div><div class="pr-res" id="pr-resbox"></div>`;
    const q = $('#pr-q'), rb = $('#pr-resbox'); q.focus();
    let tmr; q.oninput = () => { clearTimeout(tmr); tmr = setTimeout(async () => {
      const v = q.value.trim(); if (v.length < 2) { rb.innerHTML = ''; return; }
      let rows = []; try { rows = await DB.searchAthletes(v); } catch (e) { }
      rb.innerHTML = rows.slice(0, 20).map(r => `<button data-k="${esc(r.identity_key || r.key || '')}" data-nm="${esc(r.full_name)}">${esc(r.full_name)}${r.birth_year ? ` <span style="color:${PRC.fa}">${r.birth_year}</span>` : ''}</button>`).join('') || `<div class="muted">${t('검색 결과 없음')}</div>`;
      rb.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => { if (window.Fav) { Fav.add({ identity_key: b.dataset.k, full_name: b.dataset.nm, key: b.dataset.k }, selGroup === ALL ? CG : selGroup); box._sel = b.dataset.k; renderPredictTab(); } });
    }, 250); };
  };
  if (!roster.length) { $('#pr-body').innerHTML = `<div class="pr-empty">${t('이 그룹에 선수가 없습니다. 위에서 다른 그룹을 선택하거나 “＋ 선수 추가”로 등록하세요. (★ 즐겨찾기 그룹이 그대로 예측 대상이 됩니다)')}</div>`; return; }
  // 본문
  const body = $('#pr-body'); body.innerHTML = `<div class="muted">${t('분석 중…')}</div>`;
  const key = box._sel || roster[0].key;
  if (box._discFor !== key) { box._disc = null; box._discFor = key; }  // 선수 바뀌면 선택 종목 초기화
  const _d = { key: String(key).slice(0, 28), searchN: null, names: [] };
  let a = await DB.athleteByKey(key);
  _d.byKey = !!a;
  if (!a) {  // 저장된 key가 대회 테이블과 안 맞을 때 — 이름으로 DB에서 찾아 실제 id·대회기록 확보(없으면 이름만으로 훈련 기반)
    const it = roster.find(r => r.key === key) || roster[0];
    const nm = it && (it.full_name || it.name);
    if (nm) {
      try {
        const rows = await DB.searchAthletes(nm);
        _d.searchN = (rows || []).length; _d.names = (rows || []).slice(0, 3).map(r => r.full_name);
        if (rows && rows.length) {
          const low = s => (s || '').toLowerCase().trim();
          const hit = rows.find(r => low(r.full_name) === low(nm)) || rows[0];
          a = (hit.identity_key ? await DB.athleteByKey(hit.identity_key) : null) || { id: (hit.id != null ? hit.id : null), full_name: hit.full_name || nm, identity_key: hit.identity_key || key, birth_year: hit.birth_year || null, gender: hit.gender || null };
        }
      } catch (e) { _d.searchErr = String(e).slice(0, 40); }
      if (!a) a = { id: null, full_name: nm, identity_key: key, birth_year: it.birth_year || null, gender: it.gender || null };
    }
  }
  if (!a) { body.innerHTML = `<div class="pr-empty">${t('선수 정보를 찾을 수 없습니다.')}</div>`; return; }
  let TR = null; try { TR = await DB.trainingOf(a.full_name); } catch (e) { _d.trErr = String(e).slice(0, 40); }
  const sessions = (TR && TR.sessions) || [];
  let career = []; try { if (a.id != null) career = await DB.athleteCareer(a.id); } catch (e) { _d.carErr = String(e).slice(0, 40); }
  _d.aid = a.id; _d.car = career.length; _d.tr = sessions.length;
  if (!sessions.length && !career.length) {
    const diag = `byKey ${_d.byKey ? 'Y' : 'N'} · 검색 ${_d.searchN == null ? '-' : _d.searchN}명${_d.names.length ? '(' + _d.names.join(', ') + ')' : ''} · id ${_d.aid == null ? '없음' : _d.aid} · 대회 ${_d.car} · 훈련 ${_d.tr}${_d.searchErr ? ' · ⚠' + _d.searchErr : ''}${_d.carErr ? ' · ⚠car:' + _d.carErr : ''}`;
    body.innerHTML = `<div class="pr-empty">${esc(a.full_name)} — ${t('훈련·대회 기록이 없어 예측할 수 없습니다. (기록이 쌓이면 자동 분석됩니다)')}<div style="margin-top:8px;font-size:12px;color:#888">진단: ${esc(diag)}</div></div>`; return;
  }
  const myUnit = curUnitOf(career);
  const unitStr = myUnit ? ' · ' + t('소속') + ' ' + regionLabel(myUnit) : '';
  // 선수가 하는 모든 종목(훈련+대회 개인전) 수집 — 종목마다 각각 예측
  const discCnt = {};
  sessions.forEach(s => { const d = s.dk || s.disc; if (d) discCnt[d] = (discCnt[d] || 0) + 1; });
  career.forEach(r => { const d = (r.event && r.event.discipline) || r.discipline; const indiv = r.event ? r.event.team_type === 'individual' : true; if (d && indiv) discCnt[d] = (discCnt[d] || 0) + 1; });
  let discList = Object.keys(discCnt).sort((x, y) => discCnt[y] - discCnt[x]);
  if (!discList.length) { const md = window.Predict.mainDisc(sessions); discList = md ? [md] : (sessions[0] && sessions[0].dk ? [sessions[0].dk] : []); }
  // 선택 종목(없거나 유효하지 않으면 데이터 가장 많은 종목)
  let dk = (box._disc && discList.includes(box._disc)) ? box._disc : discList[0];
  box._disc = dk;
  // 등록된 다음 실제 대회(가장 가까운 미래, 국내 우선)
  let nextComp = null;
  try { const comps = await DB.competitions(); const today0 = new Date().toISOString().slice(0, 10);
    const up = (comps || []).filter(c => (c.date_start || '') >= today0).sort((x, y) => (x.date_start || '').localeCompare(y.date_start || ''));
    nextComp = up.find(c => c.scope === 'domestic') || up[0] || null;
  } catch (e) { }
  const DLAB = d => (typeof DISC !== 'undefined' && DISC[d]) || d;
  const nextOpt = nextComp ? { nextComp: { name: nextComp.name, date: nextComp.date_start } } : {};
  const discSel = discList.length > 1 ? `<div class="pr-discs"><span class="pr-rlab">${t('종목')}</span>${discList.map(d => `<button class="pr-dchip${d === dk ? ' on' : ''}" data-d="${esc(d)}">${esc(DLAB(d))}<i>${discCnt[d] || ''}</i></button>`).join('')}</div>` : '';
  const bindDiscs = () => box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { box._disc = b.dataset.d; renderPredictTab(); });
  // 전 종목 예측 요약표 — 종목마다 forecast 실행해 한눈에 비교(행 클릭=상세)
  const allR = discList.map(d => { let Rr; try { Rr = window.Predict.forecast(d, sessions, career, nextOpt); } catch (e) { Rr = { low: true }; } return { d, R: Rr }; });
  const sumRow = (d, Rr) => {
    const on = d === dk ? ' class="on"' : '';
    if (Rr.low || !Rr.enough) return `<tr data-d="${esc(d)}"${on}><td class="pr-sd">${esc(DLAB(d))}</td><td colspan="5" class="pr-slow">${t('정보 부족')}</td></tr>`;
    const base = Rr.compBased ? t('대회') : t('훈련');
    const plc = (Rr.placement && !Rr.placement.low) ? `${Rr.placement.expLo}–${Rr.placement.expHi}${t('위')}` : '–';
    const fin = Rr.finals ? `~${Rr.finals.prob}%` : '–';
    const nx = Rr.nextMonth ? Rr.nextMonth.qual : '–';
    return `<tr data-d="${esc(d)}"${on}><td class="pr-sd">${esc(DLAB(d))}</td><td>${base}</td><td class="pr-sb">${Rr.cur.qual}</td><td>${nx}</td><td>${plc}</td><td>${fin}</td></tr>`;
  };
  const discTable = allR.length > 1 ? `<div class="pr-sumwrap"><div class="pr-sumh">📊 ${t('전 종목 예측 요약')} <span class="pr-sumhint">${t('행을 누르면 상세')}</span></div><table class="pr-sum"><thead><tr><th>${t('종목')}</th><th>${t('기반')}</th><th>${t('현재 본선')}</th><th>${t('다음 달')}</th><th>${t('예상 등위')}</th><th>${t('결선')}</th></tr></thead><tbody>${allR.map(x => sumRow(x.d, x.R)).join('')}</tbody></table></div>` : '';
  const R = (allR.find(x => x.d === dk) || {}).R || window.Predict.forecast(dk, sessions, career, nextOpt);
  const dlab = DLAB(dk);
  if (R.low || !R.enough) {
    body.innerHTML = discSel + discTable + `<div class="pr-sub"><b>${esc(a.full_name)}</b> · ${esc(dlab)}${unitStr} · ${t(R.compBased ? '대회' : '훈련')} ${R.nSessions}${t('회')} <span class="pr-low">${t('정보 부족(5회 미만)')}</span></div><div class="pr-empty">${t('이 종목은 예측에 필요한 최소 기록(5회)이 모이지 않았습니다.')}${discList.length > 1 ? ' ' + t('위에서 다른 종목을 선택해 보세요.') : ''}</div>`; bindDiscs(); return;
  }
  const up = v => v >= 0 ? 'up' : 'dn', sgn = v => (v >= 0 ? '+' : '') + v;
  let H = `<div class="pr-sub"><b>${esc(a.full_name)}</b> · ${esc(dlab)}${unitStr} · ${t(R.compBased ? '대회' : '훈련')} ${R.nSessions}${t('회')}${R.compBased ? ' <span class="pr-flag">' + t('대회 기반') + '</span>' : ''} · ${t('현재 본선환산')} <b>${R.cur.qual}</b> (${t('발당')} ${R.cur.psa})</div>`;
  // PB 경신 확률 + 슬럼프/컨디션 신호
  if (R.pbProb != null || R.slump) H += `<div style="display:flex;gap:18px;flex-wrap:wrap;margin:6px 0 2px;font-size:14px">${R.pbProb != null ? `<span>🎯 ${t('PB 경신 확률')} <b>${R.pbProb}%</b> <s style="color:${PRC.mu}">(PB ${R.pb.qual})</s></span>` : ''}${R.slump ? `<span>${R.slump.warn ? '⚠ <b class="dn">' + t('슬럼프 주의') + '</b>' + (R.slump.volUp ? ' · ' + t('변동성 커짐') : '') : '✅ <b class="up">' + t('컨디션 안정') + '</b>'}</span>` : ''}</div>`;
  // 타일
  H += `<div class="pr-tiles">
    <div class="pr-tile"><span class="rail" style="background:${PRC.a}"></span><div class="pr-k">${t('다음 대회 예상 본선')}${R.nextCompEvent ? ` <span class="pr-flag">D-${R.nextCompEvent.daysOut}</span>` : ''}</div><div class="pr-v">${(R.nextCompEvent || R.nextComp).qual}</div><div class="pr-u">${R.nextCompEvent ? esc((R.nextCompEvent.name || '').slice(0, 20)) + ' · ' + R.nextCompEvent.date : t('점') + ' · ' + t('60발 환산')}</div><div class="pr-rng">${t('구간')} ${(R.nextCompEvent || R.nextComp).lo} – ${(R.nextCompEvent || R.nextComp).hi}</div></div>
    <div class="pr-tile"><span class="rail" style="background:${PRC.up}"></span><div class="pr-k">${t('다음 달 발당 평균')}</div><div class="pr-v">${R.nextMonth.psa}</div><div class="pr-u">${t('현재')} ${R.cur.psa}</div><div class="pr-d ${up(R.nextMonth.delta)}">${R.nextMonth.delta >= 0 ? '▲' : '▼'} ${sgn(R.nextMonth.delta)}</div></div>`;
  const divRow = (lab, val, c) => `<div class="pr-u" style="font-size:15px;margin-top:4px"><b style="color:${c}">${lab}</b> ${val}</div>`;
  if (R.estJr && R.estSr) H += `<div class="pr-tile"><span class="rail" style="background:${PRC.a2}"></span><div class="pr-k">${t('예상 등위')} <span class="pr-flag">${t('추정')}</span></div>${divRow(t('주니어부'), `${R.estJr.placement.expLo}–${R.estJr.placement.expHi}${t('위')}`, PRC.a)}${divRow(t('시니어부'), `${R.estSr.placement.expLo}–${R.estSr.placement.expHi}${t('위')}`, PRC.mu)}</div>`;
  else if (R.placement && !R.placement.low) H += `<div class="pr-tile"><span class="rail" style="background:${PRC.a2}"></span><div class="pr-k">${t('예상 등위')}</div><div class="pr-v">${R.placement.expLo}<span style="font-size:17px;color:${PRC.mu}">–${R.placement.expHi}${t('위')}</span></div><div class="pr-d ${R.placement.improving ? 'up' : ''}">${(R.placement.improving ? '▲ ' + t('상승세') : '') + ' ' + t('최근평균') + ' ' + R.placement.recentAvg}</div></div>`;
  else H += `<div class="pr-tile"><span class="rail" style="background:${PRC.fa}"></span><div class="pr-k">${t('예상 등위')}</div><div class="pr-v" style="font-size:17px;color:${PRC.mu}">—</div><div class="pr-u">${t('대회 기록 부족')}</div></div>`;
  if (R.estJr && R.estSr) H += `<div class="pr-tile"><span class="rail" style="background:${PRC.gd}"></span><div class="pr-k">${t('결선 진출 확률')} <span class="pr-flag">${t('추정')}</span></div>${divRow(t('주니어부'), `~${R.estJr.finals.prob}%`, PRC.a)}${divRow(t('시니어부'), `~${R.estSr.finals.prob}%`, PRC.mu)}<div class="pr-u" style="font-size:10px;color:${PRC.mu};margin-top:6px;line-height:1.45">${t('본선 상위 8명 결선 진출 커트를 넘을 확률 · 시니어부는 커트가 높아 같은 점수라도 확률이 낮습니다')}</div></div>`;
  else if (R.finals && R.finals.n >= 2) H += `<div class="pr-tile"><span class="rail" style="background:${PRC.gd}"></span><div class="pr-k">${t('결선 진출 확률')}${R.finals.low ? ' <span class="pr-flag">' + t('정보부족') + '</span>' : ''}</div><div class="pr-v">~${R.finals.prob}<span style="font-size:16px;color:${PRC.mu}">%</span></div><div class="pr-u">${R.finals.expScore ? t('예상 결선') + ' ≈ ' + R.finals.expScore : t('결선 진출 ') + R.finals.n + t('회')}</div></div>`;
  else H += `<div class="pr-tile"><span class="rail" style="background:${PRC.fa}"></span><div class="pr-k">${t('결선 진출 확률')}</div><div class="pr-v" style="font-size:17px;color:${PRC.mu}">—</div><div class="pr-u">${t('결선 기록 부족')}</div></div>`;
  H += `</div>`;
  // 단기 예측 차트
  H += `<div class="pr-card"><h4>${t('점수 추세 & 단기 예측')}</h4>${prLineFC(R)}<p class="cap">${t('최근 발당')} <b>${R.cur.psa}</b>, ${t('변동폭')} ±${R.cur.sd}. ${t('추세 유지 시 다음 달')} <b>${R.nextMonth.psa}</b>(${t('60발')} ${R.nextMonth.qual}).${R.eta && R.eta.months ? ` ${t('목표')} ${R.eta.goalQual}${t('점 도달 예상')} ~${R.eta.months}${t('개월')}.` : ''}</p></div>`;
  // 🔧 약점 시리즈 보완 기대치
  if (R.seriesFix && R.seriesFix.gain >= 0.3) H += `<div class="pr-card"><h4>🔧 ${t('약점 시리즈 보완 기대')}</h4><p class="cap">${t('가장 약한 구간')} <b>S${R.seriesFix.pos}</b> ${t('평균')} <b>${R.seriesFix.weakAvg}</b> <s style="color:${PRC.mu}">(${t('전체 평균')} ${R.seriesFix.avg})</s>. ${t('이 구간을 평균 수준으로 올리면')} <b class="up">+${R.seriesFix.gain}${t('점')}</b>${R.seriesFix.projQual ? ` → ${t('다음 대회')} ~<b>${R.seriesFix.projQual}</b>${t('점')}` : ''}.</p></div>`;
  // 장기(내년) 차트
  H += `<div class="pr-g2"><div class="pr-card"><h4>${t('내년 12개월 예측')} (${R.year})</h4>${prYearSvg(R)}<p class="cap">${t('연초')} ~${R.monthly[0].qual} → ${t('연말')} ~${R.monthly[11].qual}${t('점 전망. 다음 시즌 대회 목표')} <b>${R.nextSeason.qualMid}</b> (${R.nextSeason.lo}–${R.nextSeason.hi}).</p></div>`;
  // 대회 등위 추세
  if (R.placement && R.placement.seq && R.placement.seq.length >= 2) H += `<div class="pr-card"><h4>${t('대회 등위 추세')}</h4>${prPlcSvg(R)}<p class="cap">${t('최근 5경기 평균')} <b>${R.placement.recentAvg}${t('위')}</b> (${t('통산')} ${R.placement.allAvg}). ${R.finals && R.finals.n ? t('결선 진출') + ' ' + R.finals.n + t('회') : ''}</p></div>`;
  else H += `<div class="pr-card"><h4>${t('대회 등위 추세')}</h4><div class="muted" style="padding:14px 0">${t('대회 기록이 부족합니다(3경기 미만).')}</div></div>`;
  H += `</div>`;
  // 환경 적응
  if (R.env && R.env.n) {
    const mapT = v => (v - 8) / 2 * 100; // psa 8~10 → 0~100
    const tempB = R.env.temp.map(x => ({ nm: x.k, v: mapT(x.psa), t: x.psa + '·n' + x.n, low: x.low, good: x.k === '≤30℃', bad: x.k === '≥34℃' }));
    const dayB = R.env.daypart.map(x => ({ nm: x.k === 'AM' ? t('오전') : x.k === 'PM' ? t('오후') : x.k, v: mapT(x.psa), t: x.psa + '·n' + x.n, low: x.low, good: x.k === 'AM' }));
    const weaB = R.env.weather.slice(0, 5).map(x => ({ nm: x.k, v: mapT(x.psa), t: x.psa + '·n' + x.n, low: x.low }));
    H += `<div class="pr-g2"><div class="pr-card"><h4>🌡️ ${t('온도대별 발당 평균')}</h4>${prBars(tempB, 100)}<p class="cap">${t('날씨·온도·좌표는 훈련시트 기록')} (${R.env.n}${t('세션')}).${R.env.coord ? ' 📍 ' + R.env.coord.lat + ', ' + R.env.coord.lon : ''}</p></div>`;
    H += `<div class="pr-card"><h4>🕐 ${t('시간대 & 날씨별')}</h4>${prBars(dayB, 100)}${prBars(weaB, 100)}</div></div>`;
  }
  // 시리즈 약점 + 보조 타일
  H += `<div class="pr-g2">`;
  if (R.series && R.series.length) {
    const maxA = Math.max(...R.series.map(s => s.avg));
    const sb = R.series.map(s => ({ nm: 'S' + s.s, v: s.avg / maxA * 100, t: s.avg.toFixed(1), bad: R.weakSeries && s.s === R.weakSeries.s, good: false }));
    H += `<div class="pr-card"><h4>${t('시리즈별 약점')}</h4>${prBars(sb, 100)}${R.weakSeries ? `<p class="cap">${t('약점 구간')} <b style="color:${PRC.dn}">S${R.weakSeries.s}</b>(${R.weakSeries.avg.toFixed(1)}) — ${t('집중 보강 지점')}.</p>` : ''}</div>`;
  }
  // PB·ETA·슬럼프
  let aux = `<div class="pr-card"><h4>${t('추가 예측')}</h4><div class="pr-rows">`;
  aux += `<div class="pr-row"><div class="n">🎯 ${t('PB 경신 확률')}</div><div class="pr-bar"><i style="width:${R.pbProb}%;background:${PRC.a}"></i></div><div class="vv">${R.pbProb}% <span style="color:${PRC.fa}">PB ${R.pb.qual}</span></div></div>`;
  aux += `<div class="pr-row"><div class="n">📈 ${t('목표 도달')}</div><div class="pr-bar"><i style="width:${R.eta.months ? Math.max(6, 100 - R.eta.months * 8) : 4}%;background:${PRC.up}"></i></div><div class="vv">${R.eta.months ? '~' + R.eta.months + t('개월') + ' → ' + R.eta.goalQual : (R.eta.note ? t(R.eta.note) : '—')}</div></div>`;
  if (R.slump) aux += `<div class="pr-row"><div class="n">⚠️ ${t('슬럼프 경보')}</div><div class="pr-bar"><i style="width:${R.slump.warn ? 100 : 20}%;background:${R.slump.warn ? PRC.dn : PRC.up}"></i></div><div class="vv">${R.slump.warn ? t('주의') + (R.slump.volUp ? '·' + t('변동성↑') : '') : t('안정')}</div></div>`;
  aux += `</div></div>`;
  H += aux + `</div>`;
  H += `<p class="pr-note">※ ${t('예측은 훈련(발당평균 추세)·대회(등위/결선)·환경을 결합한 통계 추정치입니다. 표본이 적을수록 구간이 넓고 5회 미만은 표시하지 않습니다. 실제 결과와 다를 수 있습니다.')}</p>`;
  body.innerHTML = discSel + discTable + H; bindDiscs();
}
init.predict = () => renderPredictTab();
window.renderPredictTab = renderPredictTab;

// 훈련 기록 분석 (일일 훈련시트) — 대회기록과 함께 조회·분석
async function renderTraining(a, rows, box) {
  let TR = null; try { TR = await DB.trainingOf(a.full_name); } catch (e) { }
  if (!TR || !TR.sessions || !TR.sessions.length) { box.remove(); return; }
  const S = TR.sessions;
  const per10 = s => (s.series && s.series.length) ? s.series.reduce((a, b) => a + b, 0) / s.series.length : (s.avg != null ? s.avg : null);
  const sd = vs => { if (vs.length < 2) return null; const m = vs.reduce((s, v) => s + v, 0) / vs.length; return Math.sqrt(vs.reduce((s, v) => s + (v - m) ** 2, 0) / vs.length); };
  const typeCat = s => { if (s.is_match) return 'match'; const x = s.type || ''; if (/dự đoán|예언/i.test(x)) return 'predict'; if (/chính thức trong|공식기록/i.test(x)) return 'official'; if (/luyện tập|연습/i.test(x)) return 'practice'; if (/nghiên cứu|연구/i.test(x)) return 'research'; return 'train'; };
  const CAT = { predict: t('예언사격'), official: t('공식기록'), practice: t('연습사격'), research: t('연구사격'), match: t('실전'), train: t('훈련') };
  const CAT_ORDER = ['official', 'practice', 'predict', 'research', 'train', 'match'];
  const dkLabel = k => DISC[k] || (k === 'std25' ? t('25m 정밀') : k);
  // 종목별 그룹
  const byDk = new Map();
  S.forEach(s => { const k = s.dk || s.disc; (byDk.get(k) || byDk.set(k, []).get(k)).push(s); });
  // 대회 per-10 평균 (동일 종목 비교용)
  const compAvg = new Map();
  const cAgg = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || r.is_dnf || r.qual_total == null) return; const ns = r.event.n_series || 6; const o = cAgg.get(r.event.discipline) || { s: 0, n: 0 }; o.s += r.qual_total / ns; o.n++; cAgg.set(r.event.discipline, o); });
  cAgg.forEach((o, d) => compAvg.set(d, o.s / o.n));

  const mt = S.filter(s => s.is_match).length;
  const dates = S.map(s => s.date).sort();
  const fmtd = d => d.slice(2).replace(/-/g, '.');
  // 주력(세션 최다) 종목 추이
  const mainDk = [...byDk.entries()].sort((x, y) => y[1].length - x[1].length)[0];
  const trend = mainDk[1].filter(s => per10(s) != null).slice(-24).map(s => per10(s));
  const spark = (() => {
    if (trend.length < 2) return '';
    const w = 220, h = 44, mn = Math.min(...trend), mx = Math.max(...trend), rng = mx - mn || 1;
    const pts = trend.map((v, i) => `${(i / (trend.length - 1) * w).toFixed(1)},${(h - (v - mn) / rng * (h - 6) - 3).toFixed(1)}`).join(' ');
    // 추세선(선형회귀)
    const n = trend.length, xm = (n - 1) / 2, ym = trend.reduce((s, v) => s + v, 0) / n;
    let num = 0, den = 0; trend.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) ** 2; });
    const sl = den ? num / den : 0; const col = sl > 0.05 ? '#2f9e44' : sl < -0.05 ? '#e03131' : '#868e96';
    return `<svg class="tr-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  })();

  let cards = '';
  for (const [k, arr] of [...byDk.entries()].sort((x, y) => y[1].length - x[1].length)) {
    const vs = arr.map(per10).filter(v => v != null);
    if (!vs.length) continue;
    const avg = vs.reduce((s, v) => s + v, 0) / vs.length, best = Math.max(...vs);
    const cmpDisc = k; const cA = compAvg.get(cmpDisc);
    const delta = cA != null ? avg - cA : null;
    const sig = sd(vs);
    cards += `<div class="tr-card"><div class="tr-dk">${esc(dkLabel(k))}</div>
      <div class="tr-nums"><span><i>${t('세션')}</i><b>${arr.length}</b></span>
        <span><i>${t('세션 평균')}</i><b>${avg.toFixed(1)}</b></span>
        <span><i>${t('최고')}</i><b>${best.toFixed(1)}</b></span>
        ${sig != null ? `<span><i>${t('일관성')} σ</i><b>±${sig.toFixed(1)}</b></span>` : ''}
        ${cA != null ? `<span><i>${t('대회 평균')}</i><b>${cA.toFixed(1)}</b></span>
        <span class="tr-delta ${delta >= 0 ? 'up' : 'dn'}"><i>${t('대회 대비')}</i><b>${delta >= 0 ? '+' : ''}${delta.toFixed(1)}</b></span>` : ''}
      </div></div>`;
  }
  // 훈련유형별 평균 (주력 종목 기준)
  const mainSess = mainDk[1];
  const catAgg = new Map();
  mainSess.forEach(s => { const v = per10(s); if (v == null) return; const c = typeCat(s); const o = catAgg.get(c) || { n: 0, s: 0 }; o.n++; o.s += v; catAgg.set(c, o); });
  const typeRows = CAT_ORDER.filter(c => catAgg.has(c)).map(c => { const o = catAgg.get(c); return `<div class="tr-typerow"><span class="tr-tc ${c}">${esc(CAT[c])}</span><span class="tr-tcn">${o.n}${t('세션')}</span><b>${(o.s / o.n).toFixed(1)}</b></div>`; }).join('');
  const recent = S.slice(-8).reverse().map(s => `<tr><td>${fmtd(s.date)}</td><td>${esc(dkLabel(s.dk || s.disc))}</td>
    <td><span class="tr-type ${s.is_match ? 'm' : 't'}">${s.is_match ? t('실전') : t('훈련')}</span></td>
    <td>${s.total}</td><td><b>${per10(s) != null ? per10(s).toFixed(1) : '–'}</b></td></tr>`).join('');

  box.innerHTML = `<h3>🏋️ ${t('훈련 기록')} <span class="sub2">${S.length}${t('세션')} · ${fmtd(dates[0])}–${fmtd(dates[dates.length - 1])} · ${t('훈련')} ${S.length - mt}·${t('실전')} ${mt}</span></h3>
    <div class="tr-cards">${cards}</div>
    ${typeRows ? `<div class="tr-typewrap"><div class="tr-tl">🧩 ${t('훈련유형별 평균')} · ${esc(dkLabel(mainDk[0]))}</div><div class="tr-types">${typeRows}</div></div>` : ''}
    ${spark ? `<div class="tr-trendwrap"><div class="tr-tl">📈 ${t('훈련 추이')} · ${esc(dkLabel(mainDk[0]))} <span class="sub2">${t('최근')} ${trend.length}${t('세션')}</span></div>${spark}</div>` : ''}
    <div class="tr-tl">🎯 ${t('최근 세션')}</div>
    <div class="table-wrap"><table class="tr-tab"><thead><tr><th>${t('날짜')}</th><th>${t('종목')}</th><th>${t('유형')}</th><th>${t('총점')}</th><th>${t('세션 평균')}</th></tr></thead><tbody>${recent}</tbody></table></div>`;
}

// 로그인한 선수 본인 대시보드
async function renderMe() {
  const box = $('#view-me');
  const key = window.APP_ROLE && window.APP_ROLE.athleteKey;
  if (!key) { box.innerHTML = `<div class="muted">${t('연결된 선수 정보가 없습니다.')}</div>`; return; }
  box.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
  const a = await DB.athleteByKey(key);
  if (!a) { box.innerHTML = `<div class="muted">${t('본인 기록을 찾지 못했습니다. 코치에게 문의하세요.')}</div>`; return; }
  const rows = await DB.athleteCareer(a.id);
  buildCareer({ id: a.id, ...a }, rows, box);
}

// =====================================================================
//  선수 검색
// =====================================================================
init.athlete = () => {
  const box = $('#ath-q'), list = $('#ath-list'), detail = $('#ath-detail'), cnt = $('#ath-count');
  let timer;
  box.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = box.value.trim();
      detail.innerHTML = ''; cnt.textContent = '';
      if (q.length < 1) { list.innerHTML = ''; return; }
      list.innerHTML = `<div class="muted">${t('검색 중…')}</div>`;
      const rows = await DB.searchAthletes(q);
      cnt.textContent = `${rows.length}${t('명')}`;
      if (!rows.length) { list.innerHTML = `<div class="muted">${t('일치하는 선수가 없습니다.')}</div>`; return; }
      list.innerHTML = '';
      rows.forEach(a => {
        const wrap = el('div', 'ath-item-wrap');
        const item = el('button', 'ath-item');
        item.innerHTML = `<span class="nm">${esc(a.full_name)}${a.gender ? ` <span class="g g-${a.gender}">${GENDER[a.gender]}</span>` : ''}</span>
          <span class="sub">${ageText(a.birth_year)} · ${esc(a.units || (a.is_foreign ? a.nationality : '-'))}</span>
          <span class="cnt">${a.n_results}${t('전')} ${a.n_medals ? '· ' + t('메달') + ' ' + a.n_medals : ''}</span>`;
        item.onclick = () => { renderCareer(a, detail, list); cnt.textContent = ''; };
        wrap.appendChild(item);
        wrap.appendChild(Fav.starButton(a));
        list.appendChild(wrap);
      });
    }, 180);
  });
};

// 선수 요약 대시보드 (상단): 오늘의 훈련 포인트 · 개인 최고기록(PB) · 다음 대회
async function renderAthleteDashboard(a, rows, box) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const p2 = n => String(n).padStart(2, '0');
  const iso = `${today.getFullYear()}-${p2(today.getMonth() + 1)}-${p2(today.getDate())}`;
  const curY = today.getFullYear();
  const daysTo = d => Math.round((new Date(d + 'T00:00:00') - today) / 86400000);
  const scored = r => !r.is_dnf && r.qual_total != null;
  const dt = r => r.match_date || r.competition.date_start || '';

  // 개인 최고기록(PB) — 종목별
  const pbMap = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; const d = r.event.discipline; const o = pbMap.get(d); if (!o || r.qual_total > o.best) pbMap.set(d, { best: r.qual_total, date: dt(r), year: r.competition.year }); });
  const pbs = [...pbMap.entries()].sort((x, y) => y[1].best - x[1].best);

  // 다음 대회 (점수 미입력 & 대회 종료일 이후) — 중복 제거
  const seen = new Set();
  const upcoming = rows.filter(r => !scored(r) && ((r.competition.date_end || r.competition.date_start || '') >= iso))
    .sort((x, y) => (dt(x)).localeCompare(dt(y)))
    .filter(r => { const k = r.competition.name + '|' + eventLabel(r.event); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);

  // 오늘의 훈련 포인트 (약점 Top3)
  const tips = [];
  let stageData = []; try { stageData = await DB.stageAnalysis(a.id); } catch (e) { }
  stageData.forEach(dz => {
    if (dz.stages.length < 2) return;
    const worst = dz.stages.reduce((m, s) => s.avg < m.avg ? s : m), best = dz.stages.reduce((m, s) => s.avg > m.avg ? s : m);
    tips.push({ sev: (best.avg - worst.avg) * 3, ico: '🎯', txt: `${DISC[dz.disc] || dz.disc} · <b>${t(worst.key)}</b> ${t('보강')} (${worst.avg.toFixed(1)} · ${t('전국')} ${worst.natRank}${t('위')})` });
  });
  const byDisc = new Map();
  rows.forEach(r => { if (r.event.team_type !== 'individual' || !scored(r)) return; (byDisc.get(r.event.discipline) || byDisc.set(r.event.discipline, []).get(r.event.discipline)).push(r); });
  byDisc.forEach((list, disc) => {
    const sSum = new Array(6).fill(0), sCnt = new Array(6).fill(0);
    list.forEach(r => (r.series || []).forEach(s => { if (s.series_no >= 1 && s.series_no <= 6) { sSum[s.series_no - 1] += s.score; sCnt[s.series_no - 1]++; } }));
    const sAvg = sSum.map((v, i) => sCnt[i] ? v / sCnt[i] : null);
    if (['air', 'pistol_50'].includes(disc) && sAvg.every(v => v != null)) {
      const mean = sAvg.reduce((s, v) => s + v, 0) / 6, wi = sAvg.indexOf(Math.min(...sAvg)), gap = mean - sAvg[wi];
      if (gap > 0.5) tips.push({ sev: gap * 2, ico: '📉', txt: `${DISC[disc] || disc} · ${wi + 1}${t('번째 시리즈 집중')} (${sAvg[wi].toFixed(1)})` });
    }
    const sorted = list.slice().sort((x, y) => (dt(x)).localeCompare(dt(y)));
    if (sorted.length >= 4) {
      const vals = sorted.map(r => r.qual_total), n = vals.length, xm = (n - 1) / 2, ym = vals.reduce((s, v) => s + v, 0) / n;
      let num = 0, den = 0; vals.forEach((y, x) => { num += (x - xm) * (y - ym); den += (x - xm) ** 2; }); const slope = den ? num / den : 0;
      if (slope < -0.2) tips.push({ sev: -slope * 4, ico: '⚠️', txt: `${DISC[disc] || disc} · ${t('요즘 폼 하락 — 기본기 점검')}` });
    }
  });
  tips.sort((x, y) => y.sev - x.sev);
  const top = tips.slice(0, 3);

  let h = `<h3>${t('선수 요약')} <span class="sub2">${t('한눈에 보기')}</span></h3>`;
  if (top.length) h += `<div class="dash-card focus"><div class="dash-h">🎯 ${t('오늘의 훈련 포인트')}</div>` +
    top.map((tp, i) => `<div class="focus-item"><span class="focus-n">${i + 1}</span><span class="focus-ico">${tp.ico}</span><span class="focus-tx">${tp.txt}</span></div>`).join('') + `</div>`;
  if (pbs.length) h += `<div class="dash-card"><div class="dash-h">🏆 ${t('개인 최고기록')}</div><div class="pb2-grid">` +
    pbs.map(([d, o]) => `<div class="pb2${o.year === curY ? ' recent' : ''}"><div class="pb2-d">${esc(DISC[d] || d)}</div><div class="pb2-v"><b>${o.best}</b>${o.year === curY ? ` <span class="pb2-new">${t('올해')}</span>` : ''}</div><div class="pb2-y">${(o.date || '').slice(0, 4)}</div></div>`).join('') + `</div></div>`;
  if (upcoming.length) h += `<div class="dash-card"><div class="dash-h">📅 ${t('다가오는 경기')}</div>` +
    upcoming.map(r => { const d = dt(r), dd = d >= iso ? `D-${Math.max(0, daysTo(d))}` : ''; const meta = slotMeta(r);
      return `<div class="dash-up"><span class="du-d">${(d || '').slice(5).replace('-', '.')}${r.match_time ? ` <b>${esc(r.match_time)}</b>` : ''}${dd ? ` <span class="du-dd">${dd}</span>` : ''}</span>
        <span class="du-e">${esc(eventLabel(r.event))}</span>
        <span class="du-c">${esc(r.competition.name)}${r.competition.location ? ` · 📍${esc(r.competition.location)}` : ''}${meta ? ` <span class="ma-slot">${meta}</span>` : ''}</span></div>`; }).join('') + `</div>`;
  if (!top.length && !pbs.length && !upcoming.length) { box.innerHTML = ''; return; }
  box.innerHTML = h;
}

async function renderCareer(a, detail, list) {
  if (list) list.innerHTML = '';
  detail.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
  const rows = await DB.athleteCareer(a.id);
  buildCareer(a, rows, detail);
}

const RANK_YEAR = 2026;          // 랭킹 표시 연도
// 10m 공기권총 결선은 탈락식 — 최종 순위별 발수 (ISSF): 1·2위 24발 … 8위 12발
const AIR_FINAL_SHOTS = { 1: 24, 2: 24, 3: 22, 4: 20, 5: 18, 6: 16, 7: 14, 8: 12 };
const airShots = rk => AIR_FINAL_SHOTS[rk] || 24;
const evKey = e => e.discipline + '|' + e.gender + '|' + e.age_category;

async function buildCareer(a, rows, detail) {
  detail.innerHTML = '';
  const a0 = rows[0] ? rows[0].athlete : {};
  const g = a.gender || a0.gender, by = a.birth_year || a0.birth_year;
  const foreign = a.is_foreign != null ? a.is_foreign : a0.is_foreign, nat = a.nationality || a0.nationality;

  // 커리어 합계
  const im = { gold: 0, silver: 0, bronze: 0 }, tm = { gold: 0, silver: 0, bronze: 0 };
  let finalsTotal = 0;
  rows.forEach(r => { if (r.medal) im[r.medal]++; if (r.team_medal) tm[r.team_medal]++; if (r.final_score != null) finalsTotal++; });

  const head = el('div', 'ath-head');
  head.innerHTML = `<h2>${esc(a.full_name)}${g ? ` <span class="g g-${g}">${GENDER[g]}</span>` : ''}</h2>
    <div class="meta">${a.birth_date ? esc(a.birth_date) + ' · ' : ''}${by ? `${t('만')} ${NOW_YEAR - by}${t('세')} · ` : ''}${foreign ? esc(nat) : t('베트남')} · ${t('총')} ${rows.length}${t('경기')}</div>
    <div class="tally">
      <span class="tl">${t('개인')}</span><span class="medal gold">${t('금')}</span>${im.gold} <span class="medal silver">${t('은')}</span>${im.silver} <span class="medal bronze">${t('동')}</span>${im.bronze}
      <span class="tl">${t('단체')}</span><span class="medal gold">${t('금')}</span>${tm.gold} <span class="medal silver">${t('은')}</span>${tm.silver} <span class="medal bronze">${t('동')}</span>${tm.bronze}
      <span class="tl">${t('결선진출')}</span><b>${finalsTotal}</b>${t('회')}
    </div>`;
  // 즐겨찾기 별 (식별키가 있을 때)
  const starSrc = a.identity_key ? a : (a0.identity_key ? { ...a0 } : null);
  if (starSrc && window.Fav) { const st = Fav.starButton(starSrc); st.classList.add('head-star'); head.appendChild(st); }
  const repBtn = el('button', 'eval-btn dos-btn', `📊 ${t('평가 보고서')}`);
  repBtn.onclick = () => openReport([{ id: a.id, full_name: a.full_name, gender: g, birth_year: by, birth_date: a.birth_date || a0.birth_date, is_foreign: foreign, nationality: nat, identity_key: a.identity_key || a0.identity_key, unit: a.units || a.unit }], 'all');
  head.appendChild(repBtn);
  detail.appendChild(head);

  // 선수 요약 대시보드: PB · 다음 대회 · 오늘의 훈련 포인트
  const dashBox = el('div', 'block');
  detail.appendChild(dashBox);
  renderAthleteDashboard(a, rows, dashBox);

  // 해당 연도 랭킹 (비동기로 채움)
  const rankBox = el('div', 'block', `<h3>${RANK_YEAR} ${t('랭킹')} <span class="sub2">${t('국내 대회 · 종목별')}</span></h3><div class="muted">${t('계산 중…')}</div>`);
  detail.appendChild(rankBox);
  renderRankings(a, rows, rankBox);

  // 지역(소속) 분석: 지역 내/전국 등위 · 라이벌 · 지역 강도 · 백분위
  const regionBox = el('div', 'block');
  detail.appendChild(regionBox);
  renderRegional(a, regionBox);

  // 심화 분석 (추이·일관성·시리즈피로·결선전환·국제백분위)
  if (window.Analytics) Analytics.render(a, rows, detail);

  // 25m 단계 분석 (완사/속사·시간단계)
  const stageBox = el('div', 'block');
  detail.appendChild(stageBox);
  render25mStages(a, stageBox);

  // 훈련 기록 분석 (일일 훈련시트, 있을 때만)
  const trainBox = el('div', 'block');
  detail.appendChild(trainBox);
  renderTraining(a, rows, trainBox);

  // 연도별 성적
  detail.appendChild(yearlyStats(rows));

  // 대회별 상세 기록
  const byComp = new Map();
  rows.forEach(r => { const key = r.competition.name + '|' + r.competition.year; (byComp.get(key) || byComp.set(key, []).get(key)).push(r); });
  [...byComp.values()].reverse().forEach(group => {
    const c = group[0].competition;
    const sec = el('div', 'comp-sec');
    sec.appendChild(el('div', 'comp-h',
      `<span class="cy">${c.year}</span> ${esc(c.name)} <span class="scope ${c.scope}">${SCOPE[c.scope] || ''}</span>
       <div class="comp-sub">${periodText(c)}${c.location ? ' · ' + esc(c.location) : ''}</div>`));
    group.forEach(r => sec.appendChild(resultRow(r)));
    detail.appendChild(sec);
  });
}

// 연도별·종목별 성적 (평균/최고/최저/시리즈평균/결선/한발당)
function yearlyStats(rows) {
  const box = el('div', 'block', `<h3>${t('연도별 성적')} <span class="sub2">${t('국내·국제 전체 · 종목별')}</span></h3>`);
  const byYear = new Map();
  rows.forEach(r => (byYear.get(r.competition.year) || byYear.set(r.competition.year, []).get(r.competition.year)).push(r));
  [...byYear.keys()].sort((a, b) => b - a).forEach(year => {
    const yr = byYear.get(year), ysec = el('div', 'ysec');
    const im = { gold: 0, silver: 0, bronze: 0 }, tm = { gold: 0, silver: 0, bronze: 0 }; let fin = 0;
    yr.forEach(r => { if (r.medal) im[r.medal]++; if (r.team_medal) tm[r.team_medal]++; if (r.final_score != null) fin++; });
    ysec.appendChild(el('div', 'ysec-h',
      `<span class="yy">${year}</span> ${t('개인메달')} ${im.gold}·${im.silver}·${im.bronze} · ${t('단체메달')} ${tm.gold}·${tm.silver}·${tm.bronze} · ${t('결선')} ${fin}${t('회')}`));
    const byEv = new Map();
    yr.forEach(r => { if (r.event.team_type !== 'individual' || r.is_dnf || r.qual_total == null) return; (byEv.get(evKey(r.event)) || byEv.set(evKey(r.event), []).get(evKey(r.event))).push(r); });
    [...byEv.values()].forEach(list => {
      const e = list[0].event, totals = list.map(r => r.qual_total);
      const avg = totals.reduce((s, v) => s + v, 0) / totals.length;
      const best = Math.max(...totals), worst = Math.min(...totals);
      const nS = 6, sSum = new Array(nS).fill(0), sCnt = new Array(nS).fill(0);
      list.forEach(r => (r.series || []).forEach(s => { if (s.series_no >= 1 && s.series_no <= nS) { sSum[s.series_no - 1] += s.score; sCnt[s.series_no - 1]++; } }));
      const sAvg = sSum.map((v, i) => sCnt[i] ? (v / sCnt[i]).toFixed(1) : null).filter(x => x != null);
      const finRows = list.filter(r => r.final_score != null), finN = finRows.length;
      let perShot = '';
      if (e.discipline === 'air' && finN) {
        const ps = finRows.map(r => r.final_score / airShots(r.final_rank));
        perShot = ` · ${t('한발당')} ${(ps.reduce((s, v) => s + v, 0) / ps.length).toFixed(2)}`;
      }
      // 경기별 세부 기록 (최신순)
      const games = list.slice().sort((x, y) => ((y.match_date || y.competition.date_start || '') + '').localeCompare((x.match_date || x.competition.date_start || '') + ''));
      const gameLine = r => {
        const d = (r.match_date || r.competition.date_start || '').slice(5).replace('-', '.');
        const med = r.medal ? medalBadge(r.medal) : '';
        const plc = r.placement ? `<span class="eg-plc">${r.placement}${t('위')}</span>` : '';
        const x = r.inner_tens != null ? ` <span class="eg-x">X${r.inner_tens}</span>` : '';
        const fin = r.final_score != null ? ` · ${t('결선')} <b>${r.final_score}</b>` : '';
        const ser = (r.series && r.series.length) ? `<div class="eg-ser">${r.series.map(s => s.score).join(' · ')}</div>` : '';
        return `<div class="es-game"><span class="eg-d">${d}</span>
          <span class="eg-c">${esc(r.competition.name)}</span>
          <span class="eg-sc">${med}${t('본선')} <b>${num(r.qual_total)}</b>${x}${fin} ${plc}</span>${ser}</div>`;
      };
      const row = el('div', 'ev-stat');
      row.innerHTML = `<div class="es-h">${esc(eventLabel(e))} ${ageChip(e)} <span class="es-n">${list.length}${t('경기')}</span></div>
        <div class="es-line">${t('평균')} <b>${avg.toFixed(1)}</b> · ${t('최고')} ${best} · ${t('최저')} ${worst}${finN ? ` · ${t('결선')} ${finN}${t('회')}${perShot}` : ''}</div>
        <div class="es-series">${t('시리즈 평균')} ${sAvg.join(' / ')}</div>
        <div class="es-games">${games.map(gameLine).join('')}</div>`;
      ysec.appendChild(row);
    });
    box.appendChild(ysec);
  });
  return box;
}

// 해당 연도 랭킹(전체·연령별 × 평균·최고) — 국내 종목별
// 소속코드 → 지역 표기
const REGION = { HAP: '하이퐁', HCM: '호치민', HAN: '하노이', DAN: '다낭', QUD: '군', CAD: '경찰', CAN: '경찰', QNI: '꽝닌', DON: '동나이', DAL: '닥락', THH: '타인호아', PHU: '푸토', BAC: '박닌', VPH: '빈푹' };
const regionShort = u => (REGION[u] ? t(REGION[u]) : u);
const regionLabel = u => (REGION[u] ? `${t(REGION[u])} (${esc(u)})` : esc(u));
window.regionShort = regionShort; window.regionLabel = regionLabel; window.REGION = REGION;

// 지역(소속) 분석 렌더 — 초등학생도 한눈에 이해되게 쉬운 말·그림으로
async function renderRegional(a, box) {
  box.innerHTML = `<h3>${t('지역 분석')} <span class="sub2">${t('소속 기준 · 전국 대비')}</span></h3><div class="muted">${t('계산 중…')}</div>`;
  let R = null;
  try { R = await DB.regionalAnalysis(a.id, RANK_YEAR); } catch (e) { }
  if (!R || !R.disciplines.length) { box.innerHTML = ''; return; }
  // 등수 → 쉬운 말/이모지
  const grade = (rank, n) => { const p = rank / n; return p <= 0.1 ? [t('아주 잘해요'), '🔥', 'top'] : p <= 0.25 ? [t('잘하는 편'), '👍', 'good'] : p <= 0.5 ? [t('보통'), '🙂', 'mid'] : [t('더 힘내요'), '🌱', 'low']; };
  // 1등~꼴찌 눈금에 내 위치 표시
  const rankLine = (rank, n) => {
    const pos = n > 1 ? Math.round((rank - 1) / (n - 1) * 100) : 0;
    return `<div class="rankline">
      <span class="rl-end">🥇1${t('등')}<i>${t('제일 잘함')}</i></span>
      <div class="rl-track"><span class="rl-me" style="left:${pos}%">${t('나')} ${rank}${t('등')}</span></div>
      <span class="rl-end">${n}${t('등')}<i>${t('마지막')}</i></span></div>`;
  };
  const region = regionShort(R.region);
  let h = '';

  // 1) 종목별 순위 (지역 & 전국)
  h += `<div class="rgn-card newf"><div class="rgn-h">🏆 ${t('종목별 순위')} · <b>${regionLabel(R.region)}</b></div>
    <div class="rgn-help">${t('같은 지역 선수 중 몇 등, 전국에서 몇 등인지 쉽게 보여줘요.')}</div>`;
  R.disciplines.forEach(dz => {
    const [word, emoji, cls] = grade(dz.natRank, dz.natN);
    const topPct = Math.max(1, Math.round(dz.natRank / dz.natN * 100));
    h += `<div class="rk2">
      <div class="rk2-h"><span class="rk2-disc">${DISC[dz.disc] || dz.disc}${GENDER[dz.gender] ? ` <span class="gsm">${GENDER[dz.gender]}</span>` : ''}</span>
        <span class="rk2-best">${t('최고점')} <b>${dz.my}</b>${t('점')}</span></div>
      <div class="rk2-cards">
        <div class="rk2-stat reg"><span class="rk2-ic">🏅</span><span class="rk2-lab">${region}</span><span class="rk2-big"><b>${dz.regRank}</b>${t('등')}</span><span class="rk2-of">${dz.regN}${t('명 중')}</span></div>
        <div class="rk2-stat nat"><span class="rk2-ic">🇻🇳</span><span class="rk2-lab">${t('전국')}</span><span class="rk2-big"><b>${dz.natRank}</b>${t('등')}</span><span class="rk2-of">${dz.natN}${t('명 중')}</span></div>
      </div>
      ${rankLine(dz.regRank, dz.regN)}
      <div class="rk2-tag ${cls}">${emoji} ${word} · ${t('전국')} ${t('상위')} ${topPct}% <span class="rk2-plain">(${t('100명이면')} ${topPct}${t('등')})</span></div>
    </div>`;
  });
  h += `</div>`;

  // 2) 지역 라이벌 (주 종목)
  const main = R.disciplines[0];
  if (main.rivals.length > 1) {
    h += `<div class="rgn-card newf"><div class="rgn-h">🤝 ${t('우리 지역 잘하는 친구들')} <span class="sub2">${region} · ${DISC[main.disc] || main.disc}</span></div>
      <div class="rgn-help">${t('같은 지역·같은 종목 선수를 점수 순으로 줄 세웠어요.')}</div>`;
    main.rivals.forEach(rv => {
      const badge = rv.rank <= 3 ? ['🥇', '🥈', '🥉'][rv.rank - 1] : rv.rank;
      h += `<div class="rival${rv.isMe ? ' me' : ''}"><span class="pos">${badge}</span><span>${esc(rv.name)}${rv.isMe ? `<span class="tagme">${t('바로 나')}</span>` : ''}</span><span class="q">${rv.q}${t('점')}</span></div>`;
    });
    h += `</div>`;
  }

  // 3) 우리 지역은 얼마나 셀까 (지역 강도)
  if (R.strength && R.strength.regions.length > 1) {
    const rs = R.strength.regions;
    const myRank = rs.findIndex(x => x.isMine) + 1;
    h += `<div class="rgn-card newf"><div class="rgn-h">🏙️ ${t('우리 지역은 얼마나 셀까?')}</div>
      <div class="rgn-help">${t('지역마다 제일 잘하는 선수의 점수를 비교했어요.')} · ${DISC[R.strength.disc] || R.strength.disc}${myRank ? ` · <b class="hl">${region} ${t('전국')} ${myRank}${t('등')}</b>` : ''}</div>`;
    rs.forEach((x, i) => {
      const badge = i < 3 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}`;
      h += `<div class="str2${x.isMine ? ' me' : ''}"><span class="str2-rk">${badge}</span><span class="str2-nm">${regionShort(x.unit)}${x.isMine ? ` <span class="str2-me">${t('우리 지역')}</span>` : ''}</span><span class="str2-v">${x.best}${t('점')}</span></div>`;
    });
    h += `</div>`;
  }
  box.innerHTML = h;
}

// 25m 단계 분석 (완사·속사 / 150″·20″·10″ / 8″·6″·4″)
async function render25mStages(a, box) {
  box.innerHTML = `<h3>${t('단계 분석')} <span class="sub2">${t('자세·시간·완속 단계')} · ${t('전체 기간')}</span></h3><div class="muted">${t('계산 중…')}</div>`;
  let data = [];
  try { data = await DB.stageAnalysis(a.id); } catch (e) { }
  if (!data.length) { box.innerHTML = ''; return; }
  const spark = vals => {
    if (vals.length < 2) return '';
    const mn = Math.min(...vals), mx = Math.max(...vals), rng = mx - mn || 1, W = 88, H = 22;
    const pts = vals.map((v, i) => `${(i * W / (vals.length - 1)).toFixed(1)},${(2 + (1 - (v - mn) / rng) * (H - 4)).toFixed(1)}`).join(' ');
    return `<svg class="stg-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}"/><circle cx="${W}" cy="${(2 + (1 - (vals[vals.length - 1] - mn) / rng) * (H - 4)).toFixed(1)}" r="2"/></svg>`;
  };
  let h = '';
  data.forEach(dz => {
    const avgs = dz.stages.map(s => s.avg), worst = Math.min(...avgs), best = Math.max(...avgs), gap = best - worst;
    const lo = Math.min(...avgs) - 2, hi = Math.max(...avgs) + 2, span = (hi - lo) || 1;
    h += `<div class="stg-card"><div class="rgn-h">🎯 ${esc(DISC[dz.disc] || dz.disc)} <span class="sub2">${dz.games}${t('경기')}</span></div>`;
    dz.stages.forEach(s => {
      const weak = s.avg === worst && dz.stages.length > 1;
      const w = 30 + ((s.avg - lo) / span) * 70;
      h += `<div class="stg-row${weak ? ' weak' : ''}">
        <span class="stg-k">${t(s.key)}${weak ? ` <span class="stg-tag">${t('약함')}</span>` : ''}</span>
        <span class="stg-bar"><i style="width:${w.toFixed(0)}%"></i></span>
        <span class="stg-v">${s.avg.toFixed(1)}</span>
        <span class="stg-spk">${spark(s.vals)}</span>
        <span class="stg-nat">${t('전국')} ${s.natRank}/${s.natN}</span></div>`;
    });
    if (dz.stages.length > 1) {
      const ws = dz.stages.find(s => s.avg === worst);
      h += `<div class="stg-gap">${t('단계 격차')} <b>${gap.toFixed(1)}${t('점')}</b> · <span class="hl">${t(ws.key)} ${t('보강 필요')}</span></div>`;
    }
    h += `</div>`;
  });
  box.innerHTML = `<h3>${t('단계 분석')} <span class="sub2">${t('자세·시간·완속 단계')} · ${t('전체 기간')}</span></h3><div class="rgn-help">${t('한 종목 안에서 시간·방식이 다른 단계로 나눠 강약을 봐요. (10발 평균)')}</div>` + h;
}

async function renderRankings(a, rows, box) {
  const evs = new Map();
  rows.forEach(r => { if (r.competition.year !== RANK_YEAR || r.event.team_type !== 'individual' || r.is_dnf || r.qual_total == null) return; if (r.competition.scope !== 'domestic') return; evs.set(evKey(r.event), r.event); });
  if (!evs.size) { const m = box.querySelector('.muted'); if (m) m.textContent = `${RANK_YEAR}${t('년 국내 개인전 기록이 없습니다.')}`; return; }
  const rankOf = (arr, key) => { const s = [...arr].sort((x, y) => y[key] - x[key]); const i = s.findIndex(o => o.athlete_id === a.id); return i < 0 ? null : `${i + 1}/${s.length}`; };
  const parts = [];
  for (const [, e] of evs) {
    const [ageAgg, openAgg] = await Promise.all([
      DB.eventAvg({ year: RANK_YEAR, discipline: e.discipline, gender: e.gender, age_category: e.age_category }),
      DB.eventAvg({ year: RANK_YEAR, discipline: e.discipline, gender: e.gender }),
    ]);
    parts.push(`<div class="rk-ev"><div class="rk-evn">${esc(eventLabel(e))}</div>
      <table class="rk-tab"><tr><th></th><th>${t('평균순위')}</th><th>${t('최고순위')}</th></tr>
      <tr><td>${t('전체')}</td><td>${rankOf(openAgg, 'avg_qual') || '-'}</td><td>${rankOf(openAgg, 'best_qual') || '-'}</td></tr>
      <tr><td>${t('연령부')}</td><td>${rankOf(ageAgg, 'avg_qual') || '-'}</td><td>${rankOf(ageAgg, 'best_qual') || '-'}</td></tr></table></div>`);
  }
  box.innerHTML = `<h3>${RANK_YEAR} ${t('랭킹')} <span class="sub2">${t('국내 · 종목별 (순위/인원)')}</span></h3><div class="rk-grid">${parts.join('')}</div>`;
}

function resultRow(r) {
  const row = el('div', 'res');
  const md = mdText(r);
  const ser = r.series && r.series.length
    ? `<div class="series">${r.series.map(s => `<span>${s.score}</span>`).join('')}${r.inner_tens != null ? `<span class="x">X${r.inner_tens}</span>` : ''}</div>` : '';
  const tm = r.team_medal ? ` <span class="medal ${r.team_medal}" title="${t('단체')}">${MEDAL[r.team_medal]}</span><span class="tmlbl">${t('단체')}</span>` : '';
  row.innerHTML = `
    <div class="res-top">
      <div class="res-ev">${esc(eventLabel(r.event))} ${ageChip(r.event)}${md ? `<span class="md">${md}</span>` : ''}</div>
      <div class="res-place">${placementCell(r)}</div>
    </div>
    <div class="res-scores">
      <span>${t('본선')} <b>${num(r.qual_total)}</b></span>
      ${r.final_score != null ? `<span>${t('결선')} <b>${r.final_score}</b></span>` : ''}
      <span class="unit">${esc(r.unit_code || '')}</span>
      ${r.qual_rank ? `<span class="rk">${t('본선')} ${r.qual_rank}${t('위')}</span>` : ''}
      ${r.final_rank ? `<span class="rk">${t('결선')} ${r.final_rank}${t('위')}</span>` : ''}${tm}
    </div>${ser}`;
  return row;
}

// =====================================================================
//  대회별 (인라인 아코디언)
// =====================================================================
init.comp = async () => {
  const yearSel = $('#comp-year'), scopeSel = $('#comp-scope'), list = $('#comp-list'), cnt = $('#comp-count');
  const years = await DB.years();
  yearSel.innerHTML = `<option value="">${t('전체 연도')}</option>` + years.map(y => `<option>${y}</option>`).join('');
  scopeSel.innerHTML = `<option value="">${t('국내+국제')}</option><option value="domestic">${t('국내')}</option><option value="international">${t('국제')}</option>`;
  async function load() {
    list.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
    const cs = await DB.competitions(yearSel.value, scopeSel.value);
    cnt.textContent = `${t('대회')} ${cs.length}${t('개')}`;
    list.innerHTML = '';
    cs.forEach(c => {
      const wrap = el('div', 'comp-wrap');
      const b = el('button', 'comp-item');
      b.dataset.cid = c.id;
      b.innerHTML = `<span class="nm">${esc(c.name)}</span>
        <span class="sub">${periodText(c)} · ${esc(c.location || '')} <span class="scope ${c.scope}">${SCOPE[c.scope]}</span></span>`;
      const panel = el('div', 'comp-panel'); panel.hidden = true;
      let loaded = false;
      b.onclick = async () => {
        const open = panel.hidden;
        list.querySelectorAll('.comp-item').forEach(x => x.classList.remove('on'));
        list.querySelectorAll('.comp-panel').forEach(p => { if (p !== panel) p.hidden = true; });
        panel.hidden = !open;
        b.classList.toggle('on', open);
        if (open && !loaded) { loaded = true; await loadEvents(c, panel); }
      };
      wrap.appendChild(b); wrap.appendChild(panel); list.appendChild(wrap);
    });
  }
  async function loadEvents(c, panel) {
    panel.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
    const evs = await DB.eventsOf(c.id);
    panel.innerHTML = '';
    const bar = el('div', 'ev-tabs'), body = el('div', 'ev-panel');
    evs.forEach((e, i) => {
      const dstr = e.match_date ? e.match_date.slice(5).replace('-', '.') + ((e.match_dates && e.match_dates.length > 1) ? '+' : '') : '';
      const tabBtn = el('button', 'ev-tab');
      tabBtn.innerHTML = `<span class="et-name">${esc(eventLabel(e))}</span>${dstr ? `<span class="et-date">${dstr}</span>` : ''}`;
      tabBtn.onclick = async () => {
        bar.querySelectorAll('.ev-tab').forEach(x => x.classList.remove('on')); tabBtn.classList.add('on');
        body.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
        const rk = await DB.eventRanking(e.id);
        body.innerHTML = ''; body.appendChild(rankingBlock(rk, e));
      };
      bar.appendChild(tabBtn);
      if (i === 0) setTimeout(() => tabBtn.click(), 0);
    });
    panel.appendChild(bar); panel.appendChild(body);
  }
  yearSel.onchange = load; scopeSel.onchange = load;
  load();
};

// 연맹 원본 이벤트 페이지 딥링크 (event-all.html?name=..&date=..&competition=..)
function sourceEventUrl(rows, e) {
  const base = window.APP_CONFIG && window.APP_CONFIG.sourceEventBase;
  const r0 = rows && rows[0]; if (!base || !r0) return null;
  const rawName = r0.raw_event_name, comp = r0.competition && r0.competition.name;
  if (!rawName || !comp) return null;
  const d = r0.match_date || (e && e.match_date) || '';
  const date = d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '';
  const year = (r0.competition && r0.competition.year) || (d ? d.slice(0, 4) : '');
  const isTeam = e && e.team_type && e.team_type !== 'individual';
  // 공백을 %20으로 인코딩(연맹 사이트 파서 호환) — URLSearchParams의 '+' 대신 encodeURIComponent 사용
  const params = {
    name: rawName, date, time: r0.match_time || '', year: String(year || ''),
    competition: comp, hasFinal: (e && e.has_final) ? '1' : '0', pdfFinal: '',
    openTab: isTeam ? 'Đồng đội' : 'Cá nhân',
  };
  const qs = Object.keys(params).map(k => `${k}=${encodeURIComponent(params[k])}`).join('&');
  return `${base}?${qs}`;
}

// 종목 유형에 따라 결선(개인) 또는 단체 순위 + 개인 기록 표시
function rankingBlock(rows, e) {
  const wrap = el('div');
  // 종목 경기일시
  const dts = [...new Set(rows.filter(r => r.match_date).map(r => r.match_date))].sort();
  if (dts.length) {
    const f = rows.find(r => r.match_date === dts[0]);
    const label = dts.length > 1
      ? `${dts[0].replace(/-/g, '.')} ~ ${dts[dts.length - 1].replace(/-/g, '.')}`
      : dts[0].replace(/-/g, '.') + (f && f.match_time ? ' ' + f.match_time : '');
    wrap.appendChild(el('div', 'ev-when', `📅 ${t('경기일')} ${label}`));
  }
  // 연맹 원본 이벤트 페이지 딥링크
  const srcUrl = sourceEventUrl(rows, e);
  if (srcUrl) {
    const a = el('a', 'ev-src');
    a.href = srcUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.innerHTML = `🔗 ${t('연맹 원본에서 보기')}`;
    wrap.appendChild(a);
  }
  // 결과 미입력(진행 예정/진행 중) 종목 → 순위표 대신 '출전 명단(결과 대기 중)'
  const scored = rows.filter(r => !r.is_dnf && r.qual_total != null);
  if (rows.length && scored.length === 0) {
    wrap.appendChild(startList(rows));
    return wrap;
  }

  const isTeam = e && e.team_type && e.team_type !== 'individual';

  if (isTeam) {
    // 단체 순위 — 원본은 메달 수상 팀(금·은·동)만 기록됨.
    // (소속+메달색)으로 모은 뒤 팀원 번호순으로 팀 크기(혼성2·단체3)만큼 나눠 팀을 만든다.
    const teamSize = e.team_type === 'mixed_team' ? 2 : 3;
    const groups = new Map();
    rows.forEach(r => { if (!r.team_medal) return; const k = (r.unit_code || '') + '|' + r.team_medal; (groups.get(k) || groups.set(k, []).get(k)).push(r); });
    const teams = [];
    for (const mem of groups.values()) {
      mem.sort((a, b) => (a.team_medal_no || 0) - (b.team_medal_no || 0));
      for (let i = 0; i < mem.length; i += teamSize) teams.push(mem.slice(i, i + teamSize));
    }
    if (teams.length) {
      const order = { gold: 1, silver: 2, bronze: 3 };
      const sum = t => t.reduce((s, m) => s + (m.qual_total || 0), 0);
      teams.sort((a, b) => order[a[0].team_medal] - order[b[0].team_medal] || sum(b) - sum(a));
      const tb = el('div', 'finals');
      tb.appendChild(el('div', 'finals-h', t('단체 순위')));
      teams.forEach((mem, i) => {
        const names = mem.map(m => `<button class="lnk" data-aid="${m.athlete_id}">${esc(m.athlete.full_name)}</button>`).join(', ');
        const fr = el('div', 'team-row');
        fr.innerHTML = `<span class="fp">${medalBadge(mem[0].team_medal)}${i + 1}${t('위')}</span>
          <span class="tn"><b class="tu">${esc(mem[0].unit_code || '')}</b> ${names}</span>
          <span class="fs">${t('합계')} <b>${sum(mem).toFixed(1)}</b></span>`;
        tb.appendChild(fr);
      });
      wrap.appendChild(tb);
      wrap.appendChild(el('div', 'note', t('※ 원본 시트에는 메달 수상 팀만 기재되어 4위 이하 단체 순위는 제공되지 않습니다.')));
    }
    wrap.appendChild(el('div', 'sub-h', t('개인 기록 (구성원별)')));
    wrap.appendChild(rankingTable(rows));
    return wrap;
  }

  // 개인 종목: 상위 8위(종합등위 기준) + 본선 순위
  // 결선 점수가 일부만 기재된 종목도 등위 1~8위는 항상 표시된다.
  const top8 = rows.filter(r => r.placement && r.placement <= 8).sort((a, b) => a.placement - b.placement);
  const hasFinalData = rows.some(r => r.final_score != null);
  if (top8.length) {
    const fb = el('div', 'finals');
    fb.appendChild(el('div', 'finals-h', hasFinalData ? t('결선 결과 (상위 8위)') : t('상위 8위')));
    top8.forEach(r => {
      const fr = el('div', 'final-row');
      const score = r.final_score != null ? `${t('결선')} <b>${r.final_score}</b>` : `${t('본선')} ${num(r.qual_total)}`;
      fr.innerHTML = `<span class="fp">${medalBadge(r.medal)}${r.placement}${t('위')}</span>
        <span class="fn"><button class="lnk" data-aid="${r.athlete_id}">${esc(r.athlete.full_name)}</button></span>
        <span class="fu">${esc(r.unit_code || '')}</span>
        <span class="fs">${score}</span>`;
      fb.appendChild(fr);
    });
    wrap.appendChild(fb);
  }
  wrap.appendChild(el('div', 'sub-h', t('본선 순위')));
  wrap.appendChild(rankingTable(rows));
  return wrap;
}

// 경기구분 코드 해석: C=개인전, C1~=단체전, K=번외
function partInfo(code) {
  if (!code) return null;
  if (code === 'C') return { label: t('개인전'), cls: 'c' };
  if (/^C[1-9]/.test(code)) return { label: t('단체전'), cls: 'c1' };
  if (code === 'K') return { label: t('번외'), cls: 'k' };
  return { label: code, cls: 'x' };
}
// 조·사대·경기구분 칩
function slotMeta(r, opts = {}) {
  const out = [];
  if (r.relay) out.push(`<span class="slot-chip">${t('조')} ${esc(String(r.relay))}</span>`);
  if (!opts.skipFiring && r.firing_point) out.push(`<span class="slot-chip">${t('사대')} ${esc(String(r.firing_point))}</span>`);
  const pi = partInfo(r.part_code);
  if (pi) out.push(`<span class="part-badge ${pi.cls}">${pi.label}</span>`);
  return out.join('');
}

// 출전 명단(결과 대기 중) — 아직 점수가 입력되지 않은 종목
function startList(rows) {
  const box = el('div', 'startlist');
  box.appendChild(el('div', 'finals-h', `📋 ${t('출전 명단')} · ${t('결과 대기 중')} <span class="sl-n">${rows.length}${t('명 출전')}</span>`));
  box.appendChild(el('div', 'sl-head', `<span>${t('사대')}</span><span>${t('선수')}</span><span>${t('소속')}</span>`));
  // 사대번호(있으면) 순, 없으면 이름순
  const sorted = rows.slice().sort((a, b) => {
    const fa = +(a.firing_point || a.bib || 0), fb = +(b.firing_point || b.bib || 0);
    if (fa && fb && fa !== fb) return fa - fb;
    return (a.athlete.full_name || '').localeCompare(b.athlete.full_name || '');
  });
  sorted.forEach(r => {
    const pos = r.firing_point || r.bib || '';
    const meta = slotMeta(r, { skipFiring: true });
    const row = el('div', 'sl-row');
    row.innerHTML =
      `<span class="sl-pos">${pos ? esc(String(pos)) : '–'}</span>
       <span class="sl-nm"><span class="sl-nmline"><button class="lnk" data-aid="${r.athlete_id}">${esc(r.athlete.full_name)}</button>${r.athlete.gender ? ` <span class="g g-${r.athlete.gender}">${GENDER[r.athlete.gender]}</span>` : ''}</span>${meta ? `<span class="sl-meta">${meta}</span>` : ''}</span>
       <span class="sl-unit">${esc(r.unit_code || '')}</span>`;
    if (window.Fav && r.athlete && r.athlete.identity_key) row.querySelector('.sl-nmline').appendChild(Fav.starButton(r.athlete, { inline: true }));
    box.appendChild(row);
  });
  return box;
}

function rankingTable(rows) {
  const tbl = el('table', 'rank');
  tbl.innerHTML = `<thead><tr><th>${t('등위')}</th><th>${t('선수')}</th><th>${t('소속')}</th><th>${t('본선')}</th><th>X</th><th>${t('결선')}</th></tr></thead>`;
  const tb = el('tbody');
  rows.forEach(r => {
    const tr = el('tr');
    if (r.medal) tr.classList.add('m-' + r.medal);
    tr.innerHTML = `<td class="c">${placementCell(r)}</td>
      <td><button class="lnk" data-aid="${r.athlete_id}">${esc(r.athlete.full_name)}</button><span class="by">${r.athlete.birth_year || ''}</span></td>
      <td class="unit">${esc(r.unit_code || '')}</td>
      <td class="c"><b>${num(r.qual_total)}</b></td>
      <td class="c">${num(r.inner_tens)}</td>
      <td class="c">${r.final_score != null ? r.final_score : '–'}</td>`;
    if (window.Fav && r.athlete && r.athlete.identity_key) tr.children[1].appendChild(Fav.starButton(r.athlete, { inline: true }));
    tb.appendChild(tr);
  });
  tbl.appendChild(tb);
  const w = el('div', 'table-wrap'); w.appendChild(tbl); return w;
}

// =====================================================================
//  입상실적 (개인 + 단체 메달)
// =====================================================================
init.medals = async () => {
  const yearSel = $('#med-year'), discSel = $('#med-disc'), scopeSel = $('#med-scope'), out = $('#med-out'), cnt = $('#med-count');
  const years = await DB.years();
  yearSel.innerHTML = `<option value="">${t('전체 연도')}</option>` + years.map(y => `<option>${y}</option>`).join('');
  discSel.innerHTML = discOptions(t('전체 종목'));
  scopeSel.innerHTML = `<option value="">${t('국내+국제')}</option><option value="domestic">${t('국내')}</option><option value="international">${t('국제')}</option>`;
  async function run() {
    out.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
    const rows = await DB.medals({ year: yearSel.value, discipline: discSel.value, scope: scopeSel.value });
    if (!rows.length) { out.innerHTML = `<div class="muted">${t('해당 조건의 입상 기록이 없습니다.')}</div>`; cnt.textContent = ''; return; }
    out.innerHTML = '';
    const byComp = new Map();
    rows.forEach(r => { const k = r.competition.year + '|' + r.competition.name; (byComp.get(k) || byComp.set(k, []).get(k)).push(r); });
    let indivN = 0, teamN = 0;
    [...byComp.entries()].forEach(([, group]) => {
      const c = group[0].competition;
      const sec = el('div', 'comp-sec');
      sec.appendChild(el('div', 'comp-h', `<span class="cy">${c.year}</span> ${esc(c.name)} <span class="scope ${c.scope}">${SCOPE[c.scope]}</span>`));

      // 개인 메달
      group.filter(r => r.medal).sort((a, b) => a.event.event_code?.localeCompare(b.event.event_code) || (a.placement || 9) - (b.placement || 9))
        .forEach(r => {
          indivN++;
          const row = el('div', 'med-row');
          row.innerHTML = `${medalBadge(r.medal)}
            <span class="ev">${esc(eventLabel(r.event))}</span>
            <span class="who"><button class="lnk" data-aid="${r.athlete_id}">${esc(r.athlete.full_name)}</button>${r.athlete.is_foreign ? ' <i>' + esc(r.athlete.nationality) + '</i>' : ''}</span>
            <span class="sc">${t('본선')} ${num(r.qual_total)}${r.final_score != null ? ' · ' + t('결선') + ' ' + r.final_score : ''}</span>
            <span class="rk">${r.qual_rank ? t('본선') + ' ' + r.qual_rank + t('위') : ''}${r.final_rank ? ' · ' + t('결선') + ' ' + r.final_rank + t('위') : ''}</span>`;
          if (window.Fav && r.athlete && r.athlete.identity_key) row.querySelector('.who').appendChild(Fav.starButton(r.athlete, { inline: true }));
          sec.appendChild(row);
        });

      // 단체 메달 — (종목·소속·메달색)으로 팀 묶기
      const teams = new Map();
      group.filter(r => r.team_medal).forEach(r => {
        const k = r.event.raw_name + '|' + (r.unit_code || '') + '|' + r.team_medal;
        (teams.get(k) || teams.set(k, []).get(k)).push(r);
      });
      [...teams.values()].sort((a, b) => a[0].event.event_code?.localeCompare(b[0].event.event_code)).forEach(members => {
        teamN++;
        const r0 = members[0];
        const total = members.reduce((s, m) => s + (m.qual_total || 0), 0);
        const names = members.map(m => `<button class="lnk" data-aid="${m.athlete_id}">${esc(m.athlete.full_name)}</button>`).join(', ');
        const row = el('div', 'med-row team');
        row.innerHTML = `${medalBadge(r0.team_medal)}
          <span class="ev">${esc(eventLabel(r0.event))}</span>
          <span class="who"><b class="tu">${esc(r0.unit_code || '')}</b> ${names}</span>
          <span class="sc">${t('팀 합계')} ${total ? total.toFixed(1) : '–'}</span>
          <span class="rk">${t('단체')}</span>`;
        sec.appendChild(row);
      });
      out.appendChild(sec);
    });
    cnt.textContent = `${t('개인')} ${indivN} · ${t('단체')} ${teamN}${t('건')}`;
  }
  [yearSel, discSel, scopeSel].forEach(s => s.onchange = run);
  run();
};

// =====================================================================
//  랭킹 (종목·연령부 종합, 평균 본선점수)
// =====================================================================
init.rank = async () => {
  const discSel = $('#rk-disc'), gSel = $('#rk-gender'), ageSel = $('#rk-age'), out = $('#rk-out'), cnt = $('#rk-count');
  discSel.innerHTML = discOptions(null);
  gSel.innerHTML = `<option value="">${t('남/여')}</option><option value="M">${t('남자부')}</option><option value="W">${t('여자부')}</option>`;
  ageSel.innerHTML = `<option value="">${t('전체 연령')}</option>` +
    [['senior', t('일반')], ['junior', t('주니어')], ['youth', t('유소년')], ['u18', 'U18'], ['u16', 'U16']].map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  async function run() {
    out.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
    const rows = await DB.eventAvg({ discipline: discSel.value, gender: gSel.value, age_category: ageSel.value });
    cnt.textContent = `${rows.length}${t('명')} · ${t('국내 대회 평균 본선점수 순')}`;
    if (!rows.length) { out.innerHTML = `<div class="muted">${t('해당 조건의 기록이 없습니다.')}</div>`; return; }
    const tbl = el('table', 'rank rank-avg');
    tbl.innerHTML = `<thead><tr><th>${t('순위')}</th><th>${t('선수')}</th><th>${t('소속')}</th><th>${t('나이')}</th><th>${t('경기')}</th><th>${t('평균')}</th><th>${t('최고')}</th></tr></thead>`;
    const tb = el('tbody');
    rows.forEach((r, i) => {
      const tr = el('tr');
      tr.innerHTML = `<td class="c">${i + 1}</td>
        <td><button class="lnk" data-aid="${r.athlete_id}">${esc(r.full_name)}</button>${r.is_foreign ? ` <i>${esc(r.nationality)}</i>` : ''}</td>
        <td class="unit">${esc(r.unit || '')}</td>
        <td class="agec">${r.birth_year ? `${r.birth_year}<span class="ag">(${NOW_YEAR - r.birth_year})</span>` : '–'}</td>
        <td class="c">${r.n_games}</td>
        <td class="c"><b>${r.avg_qual}</b></td>
        <td class="c">${r.best_qual}</td>`;
      if (window.Fav && r.identity_key) tr.children[1].appendChild(Fav.starButton(r, { inline: true }));
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    out.innerHTML = ''; const w = el('div', 'table-wrap'); w.appendChild(tbl); out.appendChild(w);
  }
  [discSel, gSel, ageSel].forEach(s => s.onchange = run);
  run();
};

// =====================================================================
//  선수 상세 모달
// =====================================================================
async function openAthleteModal(id) {
  const modal = $('#modal'), body = $('#modal-body');
  modal.hidden = false; document.body.style.overflow = 'hidden'; pushOverlay();
  body.innerHTML = `<div class="muted">${t('불러오는 중…')}</div>`;
  const rows = await DB.athleteCareer(id);
  const a = rows[0] ? { id, ...rows[0].athlete } : { id, full_name: '' };
  buildCareer(a, rows, body);
}
function closeModal() { $('#modal').hidden = true; document.body.style.overflow = ''; }
document.addEventListener('click', e => {
  const lnk = e.target.closest('.lnk[data-aid]');
  if (lnk) { openAthleteModal(isNaN(+lnk.dataset.aid) ? lnk.dataset.aid : +lnk.dataset.aid); return; }
  if (e.target.id === 'modal' || e.target.closest('#modal-close')) closeTop();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeTop(); });

// =====================================================================
//  데이터 정보(정확도) — 우측 상단
// =====================================================================
async function initInfo() {
  const meta = await DB.meta();
  $('#info-date').textContent = meta.generated_at || '';
  const c = meta.counts || {};
  const pop = $('#info-pop');
  pop.innerHTML = `
    <div class="ip-row"><b>${t('데이터 기준')}</b> ${esc(meta.generated_at || '-')} · ${DB_MODE === 'local' ? t('로컬 미리보기') : 'Supabase'}</div>
    <div class="ip-row"><b>${t('자동 갱신')}</b> ${t('공개 시트를 주기적으로 자동 반영합니다(약 30분~1시간).')}</div>
    <div class="ip-row"><b>${t('출처')}</b> ${t('베트남 사격연맹 공개 기록시트')}</div>
    ${(window.APP_CONFIG && window.APP_CONFIG.sourceUrl) ? `<a class="ip-sheet" href="${esc(window.APP_CONFIG.sourceUrl)}" target="_blank" rel="noopener noreferrer">🔗 ${t('연맹 원본 페이지 열기')}</a>` : ''}
    ${c.results ? `<div class="ip-row"><b>${t('수록')}</b> ${t('대회')} ${c.competitions} · ${t('선수')} ${c.athletes} · ${t('성적')} ${c.results}</div>` : ''}
    <div class="ip-row"><b>${t('등위')}</b> ${t('원본에 등위 컬럼이 없어 국제 규정 6.15.1로 계산한 값입니다(이너텐→마지막 시리즈 카운트백). 메달은 연맹 확정.')}</div>
    <div class="ip-row"><b>${t('완전성')}</b> ${t('결선 점수·시리즈는 시트에 기재된 경우만 표시됩니다. 온전한 데이터는 2025년~.')}</div>`;
  $('#info-btn').onclick = () => { pop.hidden = !pop.hidden; };
  document.addEventListener('click', e => { if (!e.target.closest('#info-btn') && !e.target.closest('#info-pop')) pop.hidden = true; });
}

// ---------- 앱 시작 (auth.js 가 로그인 후 호출) ----------
window.startApp = function (opts) {
  window.APP_ROLE = opts || { role: 'coach' };
  const role = window.APP_ROLE.role;
  // 다국어: 헤더·탭 라벨
  const TABS = { home: '홈', me: '내 정보', athlete: '선수', comp: '대회별', cal: '달력', game: '게임', issf: '🌍 ISSF', training: '🎯 트레이닝', medals: '입상실적', rank: '랭킹', predict: '🔮 예측', admin: '관리' };
  document.querySelectorAll('.tab').forEach(tab => {
    const k = TABS[tab.dataset.tab]; if (k) tab.textContent = t(k);
    tab.onclick = () => tab.dataset.tab === 'training' ? (location.href = 'training-check/') : show(tab.dataset.tab);
  });
  const h1 = document.querySelector('header h1'); if (h1) h1.innerHTML = `<span class="brand-rings">${window.ringsSVG || ''}</span><span class="brand-tt"><span class="brand-title">${t('베트남 사격 기록·분석 시스템')}</span><span class="brand-en">Vietnam Shooting Records &amp; Analytics</span></span>`;
  const tag = document.querySelector('.tag'); if (tag) tag.textContent = t('사격 · 베트남 사격연맹');
  document.querySelector('#ath-q')?.setAttribute('placeholder', t('선수명 검색 (예: Phạm Quang Huy)'));
  // 역할별 탭 노출
  const showTab = (name, on) => { const el2 = document.querySelector(`.tab[data-tab="${name}"]`); if (el2) el2.hidden = !on; };
  showTab('fav', role === 'coach');
  if (role === 'coach') { try { loadDir8(); } catch (e) { } }   // 8방향 분석 미리 불러오기(보고서 지연 완화)
  showTab('training', role === 'coach');
  showTab('predict', role === 'coach');
  showTab('admin', role === 'coach');
  showTab('me', role === 'athlete');
  // 헤더 우측: 언어전환 + 로그아웃 + 크레딧
  const hb = document.querySelector('.hbtns');
  if (hb && !hb.querySelector('.lang-sel')) hb.insertBefore(window.langSelector(), hb.firstChild);
  const lo = $('#logout-btn'); if (lo) { lo.textContent = t('로그아웃'); lo.onclick = () => window.authLogout(); }
  const hwrap = document.querySelector('.hwrap');
  if (hwrap && !hwrap.querySelector('.credit')) hwrap.appendChild(window.creditEl());
  initInfo();
  show('home');
};

// PWA 서비스워커 등록 (오프라인·홈화면 설치)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
