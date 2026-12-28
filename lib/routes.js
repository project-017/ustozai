import crypto from 'node:crypto';
import { background } from './background.js';
import { sql, bot, getSettings, cachedSettings, setSetting } from './db.js';
import { send, sendEach, sendImage, appButton, esc } from './telegram.js';
import { checkAnswer, isAuto, nextGapState, pctOf } from './grading.js';
import { parseQuestions, cleanQuestion } from './parse.js';
import { makeQuestions, makePractice, testKey } from './ai.js';
import { finalize, runAI, askTeacher, publishDue, notifyResult, sendJournal, tellTeachers, reportText, stats, sendStudentReport, remindMissing } from './work.js';
import { approve, confirmGroup } from './hook.js';
import { login, hashPass, checkPass, makePass } from './auth.js';
import { config } from './bots.js';
import { claimPayment, ownerContact } from './billing.js';
import { tkDate, tkAt, addDays, isDate, isTime } from './time.js';

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export const bad = (m, s = 400) => { throw new HttpError(s, m); };
export const txt = (v, n) => String(v ?? '').trim().slice(0, n);
export const int = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : bad("Noto'g'ri so'rov"); };

export function image(dataUrl) {
  if (!dataUrl) return null;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const data = m && Buffer.from(m[1], 'base64');
  if (!data || data.length > 900_000 || data[0] !== 0xff || data[1] !== 0xd8) bad("Rasm yaroqsiz yoki juda katta");
  return { mime: 'image/jpeg', data };
}
const aiFail = (e) => {
  console.error('AI', e.status, e.message);
  if (e.status === 429) bad("AI limiti tugadi. Bir necha daqiqadan keyin qayta urinib ko'ring.", 503);
  if ([400, 401, 403].includes(e.status)) bad("AI kaliti ishlamadi. Sozlamalardan kalitni tekshiring.", 503);
  bad("AI hozir javob bermadi. Qayta urinib ko'ring.", 503);
};
// Kalit ishlashini tekshiradi. Limit tugagan bo'lsa ham kalit to'g'ri hisoblanadi
export async function checkKey(key) {
  try { await testKey(key); } catch (e) {
    console.error('key test', e.status, e.message);
    if (e.status !== 429) bad([400, 401, 403].includes(e.status) ? "Gemini bu kalitni qabul qilmadi. Kalitni to'liq nusxalaganingizni tekshiring." : "Gemini javob bermadi. Birozdan keyin qayta urinib ko'ring.");
  }
}
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function child(user, id, active = true) {
  const [s] = await sql`select * from students where id = ${int(id)} and parent_id = ${user.tg_id} and status <> 'removed'`;
  if (!s) bad('Topilmadi', 404);
  if (active && s.status !== 'active') bad('Ustoz hali tasdiqlamagan', 403);
  return s;
}

const GAMES = new Set(['tez', 'juft', 'qator', 'soz', 'sudoku', 'chiroq']);

const parent = {
  async 'GET me'(u) {
    const s = await cachedSettings();
    const base = { role: u.role, name: u.name, class_name: s.class_name, ai: !!s.gemini_key };
    return {
      ...base, ai_ok: u.ai_ok, consent: !!u.consent_at,
      children: await sql`select id, name, status from students where parent_id = ${u.tg_id} and status <> 'removed' order by id`,
    };
  },
  async 'POST register'(u, b) {
    const name = txt(b.name, 60).replace(/\s+/g, ' ');
    if (!u.consent_at && !(b.adult === true && b.consent === true)) bad("Davom etish uchun rozilik kerak");
    if (name.length < 3) bad("Farzandingizning ism-familiyasini yozing");
    const [{ n }] = await sql`select count(*)::int n from students where parent_id = ${u.tg_id} and status <> 'removed'`;
    if (n >= 5) bad("Ko'pi bilan 5 ta farzand qo'shish mumkin");
    await sql`update users set role = 'parent', consent_at = coalesce(consent_at, now()),
      ai_ok = ${u.consent_at ? u.ai_ok : b.ai_ok === true} where tg_id = ${u.tg_id}`;
    const [s] = await sql`insert into students (parent_id, name) values (${u.tg_id}, ${name}) returning id`;
    background(tellTeachers(`👤 Yangi so'rov: <b>${esc(name)}</b>\nOta-ona: ${esc(u.name)}`, { inline_keyboard: [[{ text: '✅ Qabul qilish', callback_data: `ok:${s.id}` }]] }));
    return { ok: true };
  },
  async 'POST ai-consent'(u, b) {
    await sql`update users set ai_ok = ${b.ai_ok === true} where tg_id = ${u.tg_id}`;
    return { ok: true };
  },
  async 'GET child/:id'(u, b, id) {
    const s = await child(u, id);
    const [assignments, gaps, [st], bySubject] = await Promise.all([
      sql`select a.id, a.subject, a.topic, a.due_at, coalesce(a.publish_at, a.created_at) published, sb.status, sb.late, sb.created_at done_at,
        coalesce(sb.teacher_grade, sb.grade) grade, sb.pct,
        (select count(*)::int from questions q where q.assignment_id = a.id) n
      from assignments a left join submissions sb on sb.assignment_id = a.id and sb.student_id = ${s.id}
      where a.status = 'published' order by a.due_at desc, a.id limit 150`,
      sql`select id, subject, topic, level, closed, next_at, next_at <= now() due from gaps where student_id = ${s.id} order by closed, next_at`,
      sql`select
      (select coalesce(sum(coalesce(teacher_grade, grade)), 0)::int from submissions where student_id = ${s.id} and status = 'done') +
      (select 2 * count(*)::int from practices p join gaps g on g.id = p.gap_id where g.student_id = ${s.id} and p.pct >= 80) stars,
      (select coalesce(json_agg(distinct d), '[]') from (
        select (created_at + interval '5 hours')::date d from submissions where student_id = ${s.id}
        union select (p.done_at + interval '5 hours')::date from practices p join gaps g on g.id = p.gap_id where g.student_id = ${s.id} and p.done_at is not null) x) days`,
      sql`select a.subject, round(avg(s.pct))::int pct, count(*)::int n from submissions s join assignments a on a.id = s.assignment_id
      where s.student_id = ${s.id} and s.status = 'done' group by 1 order by 1`,
    ]);
    return { student: { id: s.id, name: s.name, since: tkDate(s.created_at) }, assignments, gaps, stars: st.stars, days: st.days, bySubject };
  },
  // Sinf o'rtachasi: faqat shu bola ham topshirgan ishlar bo'yicha, kamida 5 ta boshqa o'quvchi bo'lsa, ismlarsiz
  async 'GET child/:id/class'(u, b, id) {
    const s = await child(u, id);
    const [r] = await sql`with mine as (select assignment_id, pct from submissions where student_id = ${s.id} and pct is not null)
      select (select round(avg(pct))::int from mine) mine, round(avg(x.pct))::int class, count(distinct x.student_id)::int n
      from submissions x join mine on mine.assignment_id = x.assignment_id join students st on st.id = x.student_id and st.status = 'active'
      where x.student_id <> ${s.id} and x.pct is not null`;
    return r.n >= 5 ? { mine: r.mine, class: r.class } : { mine: r.mine, class: null };
  },
  // Faqat yuborilgan sertifikatlar: ustozning o'zi uchun tayyorlagani ko'rinmaydi
  async 'GET child/:id/certs'(u, b, id) {
    const s = await child(u, id);
    return sql`select id, template, doc, award, body, place, school, class_name, signer, day, ${s.name} as name from certificates
      where student_id = ${s.id} and (to_parent or to_group) order by id desc limit 50`;
  },
  async 'GET child/:id/games'(u, b, id) {
    const s = await child(u, id);
    return sql`select g.game, max(g.best)::int class, max(g.best) filter (where g.student_id = ${s.id})::int best
      from game_scores g join students st on st.id = g.student_id and st.status = 'active' group by g.game`;
  },
  async 'POST child/:id/game'(u, b, id) {
    const s = await child(u, id);
    const score = Number(b.score);
    if (!GAMES.has(b.game) || !Number.isInteger(score) || score < 0 || score > 999) bad("Noto'g'ri so'rov");
    const [old] = await sql`select best from game_scores where student_id = ${s.id} and game = ${b.game}`;
    const [r] = await sql`insert into game_scores (student_id, game, best) values (${s.id}, ${b.game}, ${score})
      on conflict (student_id, game) do update set best = greatest(game_scores.best, excluded.best), plays = game_scores.plays + 1, updated_at = now() returning best`;
    return { best: r.best, record: score > (old?.best ?? 0) };
  },
  async 'GET child/:id/a/:id'(u, b, id, aid) {
    const s = await child(u, id);
    const [a] = await sql`select id, subject, topic, note, due_at from assignments where id = ${int(aid)} and status = 'published'`;
    if (!a) bad('Topshiriq topilmadi', 404);
    const [sub] = await sql`select id, status, pct, coalesce(teacher_grade, grade) grade, teacher_comment, late from submissions
      where assignment_id = ${a.id} and student_id = ${s.id}`;
    const questions = sub
      ? await sql`select q.id, q.type, q.text, q.options, q.answer, q.explanation, an.text given, an.score, an.comment, an.by_ai
          from questions q left join answers an on an.question_id = q.id and an.submission_id = ${sub.id} where q.assignment_id = ${a.id} order by q.pos`
      : await sql`select id, type, text, options from questions where assignment_id = ${a.id} order by pos`;
    return { assignment: a, submission: sub || null, questions };
  },
  async 'POST child/:id/a/:id'(u, b, id, aid) {
    const s = await child(u, id);
    const [a] = await sql`select * from assignments where id = ${int(aid)} and status = 'published'`;
    if (!a) bad('Topshiriq topilmadi', 404);
    const qs = await sql`select * from questions where assignment_id = ${a.id} order by pos`;
    const rows = qs.map((q) => {
      const g = b.answers?.[q.id] || {};
      const text = txt(g.text, 4000), photo = q.type === 'open' ? image(g.photo) : null;
      return { q, text, photo, score: isAuto(q) ? checkAnswer(q, text) : text || photo ? null : 0 };
    });
    const open = rows.some((r) => r.score === null);
    const { gemini_key } = await cachedSettings();
    const status = !open ? 'done' : gemini_key && u.ai_ok ? 'ai' : 'teacher';
    let sid;
    try {
      sid = await sql.begin(async (t) => {
        const [x] = await t`insert into submissions (assignment_id, student_id, status, late)
          values (${a.id}, ${s.id}, ${status}, ${new Date() > a.due_at}) returning id`;
        if (!rows.length) return x.id;
        const ans = await t`insert into answers ${t(rows.map((r) => ({ submission_id: x.id, question_id: r.q.id, text: r.text, score: r.score })))} returning id, question_id`;
        for (const r of rows.filter((v) => v.photo)) {
          await t`insert into photos (answer_id, mime, data) values (${ans.find((v) => v.question_id === r.q.id).id}, ${r.photo.mime}, ${r.photo.data})`;
        }
        return x.id;
      });
    } catch (e) {
      if (e.code === '23505') bad('Bu topshiriq allaqachon topshirilgan', 409);
      throw e;
    }
    if (status === 'done') await finalize(sid);
    else background(status === 'ai' ? runAI(sid, { notify: true }) : askTeacher(sid));
    return parent['GET child/:id/a/:id'](u, b, id, aid);
  },
  // Bo'shliq ustida ishlash: tugallanmagan mashq bo'lsa o'shani, bo'lmasa yangisini beradi
  async 'POST gap/:id'(u, b, id) {
    const [g] = await sql`select g.*, st.id sid from gaps g join students st on st.id = g.student_id
      where g.id = ${int(id)} and st.parent_id = ${u.tg_id} and st.status = 'active'`;
    if (!g) bad('Topilmadi', 404);
    let [p] = await sql`select * from practices where gap_id = ${g.id} and done_at is null order by id desc limit 1`;
    if (!p) {
      const mistakes = await sql`select q.type, q.text, q.options, q.answer, q.explanation, q.skill, an.text given from answers an
        join submissions s on s.id = an.submission_id join questions q on q.id = an.question_id join assignments a on a.id = q.assignment_id
        where s.student_id = ${g.sid} and a.subject = ${g.subject} and coalesce(nullif(q.skill, ''), a.topic) = ${g.topic} and an.score < 0.7
        order by an.id desc limit 6`;
      const { gemini_key } = await cachedSettings();
      const [{ n }] = await sql`select count(*)::int n from practices p join gaps x on x.id = p.gap_id
        where x.student_id = ${g.sid} and p.by_ai and p.created_at > now() - interval '1 day'`;
      let made = null;
      if (gemini_key && u.ai_ok && n < 8) {
        try { made = { ...(await makePractice(gemini_key, { subject: g.subject, topic: g.topic, mistakes })), ai: true }; } catch (e) { console.error('practice', e.status, e.message); }
      }
      if (!made) {
        // AI'siz: xato qilingan savollar va shu mavzudagi boshqa savollar qayta beriladi
        const pool = await sql`select q.type, q.text, q.options, q.answer, q.explanation, q.skill from questions q join assignments a on a.id = q.assignment_id
          where a.status = 'published' and a.subject = ${g.subject} and coalesce(nullif(q.skill, ''), a.topic) = ${g.topic} and q.type <> 'open'
          and (a.due_at < now() or exists (select 1 from submissions s where s.assignment_id = a.id and s.student_id = ${g.sid}))`;
        const seen = new Set(mistakes.map((m) => m.text));
        const own = pool.filter((q) => seen.has(q.text)), rest = shuffle(pool.filter((q) => !seen.has(q.text)));
        const questions = shuffle([...own, ...rest].slice(0, 5));
        if (!questions.length) bad("Bu mavzu bo'yicha hozircha mashq yo'q. Ustoz bilan birga takrorlang.", 404);
        made = { questions, explanation: [...new Set(own.map((q) => q.explanation).filter(Boolean))].join('\n\n'), ai: false };
      }
      const questions = made.questions.map((q) => ({ ...q, options: shuffle(q.options) }));
      [p] = await sql`insert into practices (gap_id, explanation, questions, by_ai) values (${g.id}, ${made.explanation}, ${sql.json(questions)}, ${made.ai}) returning *`;
    }
    return { id: p.id, subject: g.subject, topic: g.topic, by_ai: p.by_ai, explanation: p.explanation, questions: p.questions.map(({ type, text, options }) => ({ type, text, options })) };
  },
  async 'POST practice/:id'(u, b, id) {
    const [p] = await sql`select p.*, g.level, g.next_at from practices p join gaps g on g.id = p.gap_id join students st on st.id = g.student_id
      where p.id = ${int(id)} and st.parent_id = ${u.tg_id}`;
    if (!p) bad('Topilmadi', 404);
    const answers = p.questions.map((q, i) => txt(b.answers?.[i], 300));
    const scores = p.questions.map((q, i) => checkAnswer(q, answers[i]));
    const pct = pctOf(scores);
    const n = nextGapState(p.level, pct);
    await sql.begin(async (t) => {
      const done = await t`update practices set answers = ${t.json(answers)}, pct = ${pct}, done_at = now() where id = ${p.id} and done_at is null returning id`;
      if (!done.length) bad('Bu mashq allaqachon yakunlangan', 409);
      // Vaqtidan oldin ishlangan mashq darajani oshirmaydi
      if (pct < 80 || p.next_at <= new Date()) {
        await t`update gaps set level = ${n.level}, closed = ${n.closed}, next_at = ${addDays(new Date(), n.days)}, notified = false, updated_at = now() where id = ${p.gap_id}`;
      }
    });
    return { pct, passed: pct >= 80, closed: n.closed && p.next_at <= new Date(), questions: p.questions.map((q, i) => ({ ...q, given: answers[i], score: scores[i] })) };
  },
  async 'GET photo/:id'(u, b, id) {
    const [p] = await sql`select ph.mime, ph.data from photos ph join answers an on an.id = ph.answer_id join submissions s on s.id = an.submission_id
      join students st on st.id = s.student_id where ph.answer_id = ${int(id)} and st.parent_id = ${u.tg_id}`;
    return photo(p);
  },
};

function photo(p) {
  if (!p) bad('Rasm topilmadi', 404);
  return new Response(p.data, { headers: { 'content-type': p.mime, 'cache-control': 'private, no-store' } });
}

const admin = (u) => { if (!u.is_admin) bad('Bu ishni faqat bosh ustoz qila oladi', 403); };
export const loginName = (v) => { const l = txt(v, 30).toLowerCase(); return /^[a-z0-9._-]{3,30}$/.test(l) ? l : bad("Login 3-30 ta lotin harfi yoki raqamdan iborat bo'lsin"); };

const TPL = new Set(['klassik', 'milliy', 'qish', 'qalam', 'kosmos', 'lola']);
// Sertifikatni tanlangan joylarga yuboradi. Qaytaradi: { group, parent, me } dan qaysi biri yetgani
async function sendCert(u, c, b) {
  const to = ['group', 'parent', 'me'].filter((k) => b.to?.includes?.(k)), img = image(b.image);
  if (!to.length) bad('Qayerga yuborishni belgilang');
  if (!img) bad('Rasm kelmadi');
  const { group_id } = await getSettings();
  if (to.includes('group') && !group_id) bad("Guruh ulanmagan. Botni guruhga qo'shing.");
  const what = [c.place && `${c.place}-o'rin`, esc(c.award)].filter(Boolean).join(', ');
  const text = `🏆 <b>${esc(c.name)}</b>\n${esc(c.doc)}${what ? `: ${what}` : ''}`, file = `sertifikat-${c.id || tkDate()}.jpg`;
  const run = {
    group: () => sendImage('sendPhoto', group_id, img, file, `${text}\n\nTabriklaymiz! 👏`),
    parent: () => sendImage('sendPhoto', c.parent_id, img, file, `${text}\n\nFarzandingiz bilan tabriklaymiz! 👏`, 'parent', appButton('Ilovada ochish', `?c=${c.student_id}&v=results`)),
    me: () => sendImage('sendDocument', u.tg_id, img, file, `${text}\n\nChop etish uchun asl sifatda.`, 'teacher'),
  };
  return Object.fromEntries(await Promise.all(to.map(async (k) => [k, await run[k]()])));
}

const teacher = {
  async 'GET t/me'(u) {
    const s = await getSettings();
    return {
      name: u.name, login: u.login, is_admin: u.is_admin, must_change: u.must_change, class_name: s.class_name, ai: !!s.gemini_key,
      subjects: s.subjects, publish_time: s.publish_time, due_time: s.due_time, group: s.group_title || null, parent_bot: bot().parent_username,
      school: bot().school, lock: bot().lock, sub: u.is_admin && bot().paid_until ? { until: bot().paid_until, left: bot().left } : null,
    };
  },
  async 'POST t/password'(u, b) {
    const next = String(b.next ?? '');
    if (next.length < 8 || next.length > 100) bad("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
    const [t] = await sql`select pass from teachers where id = ${u.id}`;
    if (!(await checkPass(String(b.old ?? '').slice(0, 100), t.pass))) bad("Hozirgi parol noto'g'ri", 403);
    if (next === b.old) bad('Yangi parol eskisidan farq qilsin');
    await sql`update teachers set pass = ${await hashPass(next)}, must_change = false where id = ${u.id}`;
    await sql`delete from sessions where teacher_id = ${u.id} and hash <> ${u.hash}`;
    return { ok: true };
  },
  async 'POST t/logout'(u) { await sql`delete from sessions where hash = ${u.hash}`; return { ok: true }; },
  async 'GET t/teachers'(u) {
    admin(u);
    return sql`select id, name, login, is_admin, active, must_change, (id = ${u.id}) me from teachers order by is_admin desc, name`;
  },
  async 'POST t/teachers'(u, b) {
    admin(u);
    const name = txt(b.name, 60), l = loginName(b.login), pass = makePass();
    if (name.length < 3) bad('Ism-familiyani yozing');
    const r = await sql`insert into teachers (login, name, pass) values (${l}, ${name}, ${await hashPass(pass)}) on conflict (bot_id, login) do nothing returning id`;
    if (!r.length) bad('Bu login band. Boshqasini tanlang.', 409);
    return { login: l, password: pass, bot: bot().teacher_username };
  },
  async 'POST t/teachers/:id'(u, b, id) {
    admin(u);
    const [t] = await sql`select id, login from teachers where id = ${int(id)}`;
    if (!t) bad('Topilmadi', 404);
    if (t.id === u.id) bad("O'zingizni bu yerda o'zgartira olmaysiz");
    if (b.action === 'reset') {
      const pass = makePass();
      await sql`update teachers set pass = ${await hashPass(pass)}, must_change = true where id = ${t.id}`;
      await sql`delete from sessions where teacher_id = ${t.id}`;
      return { login: t.login, password: pass, bot: bot().teacher_username };
    }
    if (b.action === 'block') {
      await sql`update teachers set active = false where id = ${t.id}`;
      await sql`delete from sessions where teacher_id = ${t.id}`;
    } else if (b.action === 'unblock') await sql`update teachers set active = true where id = ${t.id}`;
    else if (b.action === 'delete') await sql`delete from teachers where id = ${t.id}`;
    else bad("Noto'g'ri so'rov");
    return { ok: true };
  },
  async 'POST t/group'(u, b) {
    if (!(await confirmGroup(Number(b.id)))) bad("So'rov eskirgan. Guruhda /guruh deb qayta yozing.", 409);
    return { ok: true };
  },
  'GET t/stats/:id': (u, b, id) => stats([7, 14, 30].includes(Number(id)) ? Number(id) : 7),
  async 'GET t/photo/:id'(u, b, id) {
    const [p] = await sql`select mime, data from photos where answer_id = ${int(id)}`;
    return photo(p);
  },
  async 'POST t/student/:id/report'(u, b, id) {
    if (!(await sendStudentReport(int(id)))) bad("Ota-onaga yuborib bo'lmadi. U botni to'xtatgan bo'lishi mumkin.", 502);
    return { ok: true };
  },
  async 'GET t/home'() {
    const s = await getSettings();
    const today = tkDate();
    const [{ n: students }] = await sql`select count(*)::int n from students where status = 'active'`;
    const pending = await sql`select st.id, st.name, u.name parent from students st join users u on u.tg_id = st.parent_id where st.status = 'pending' order by st.id`;
    const review = await sql`select s.id, st.name, a.subject, a.topic, s.created_at from submissions s join students st on st.id = s.student_id
      join assignments a on a.id = s.assignment_id where s.status = 'teacher' order by s.id`;
    const next = tkDate(addDays(new Date(), 1));
    const [{ n: tomorrow }] = await sql`select count(*)::int n from assignments where status = 'scheduled' and publish_at >= ${tkAt(next, '00:00')} and publish_at < ${tkAt(tkDate(addDays(new Date(), 2)), '00:00')}`;
    const todayList = await sql`select a.id, a.subject, a.topic, a.due_at, count(s.id)::int n, count(s.pct)::int graded, round(avg(s.pct))::int pct from assignments a
      left join submissions s on s.assignment_id = a.id where a.status = 'published' and a.due_at >= ${tkAt(today, '00:00')} group by a.id order by a.due_at, a.id`;
    const ids = todayList.map((a) => a.id);
    const journal = ids.length ? await sql`select st.id, st.name, st.nudged_at, coalesce((select json_object_agg(s.assignment_id, json_build_object('sid', s.id, 'status', s.status, 'grade', coalesce(s.teacher_grade, s.grade)))
      from submissions s where s.student_id = st.id and s.assignment_id in ${sql(ids)}), '{}') marks from students st where st.status = 'active' order by st.name` : [];
    return { students, pending, review, group: s.group_title || null, pending_group: s.pending_group ? JSON.parse(s.pending_group) : null, today: todayList, journal, tomorrow };
  },
  // Topshirmaganlarga qo'lda eslatma: bitta o'quvchi, bitta topshiriq yoki bugungi hammasi
  async 'POST t/remind'(u, b) {
    const ids = b.assignment ? [int(b.assignment)] : (await sql`select id from assignments where status = 'published' and due_at >= ${tkAt(tkDate(), '00:00')}`).map((r) => r.id);
    return remindMissing(ids, b.student ? int(b.student) : null);
  },
  'GET t/assignments': () => sql`select a.id, a.subject, a.topic, a.status, a.publish_at, a.due_at, count(s.id)::int n from assignments a
    left join submissions s on s.assignment_id = a.id group by a.id order by coalesce(a.publish_at, a.created_at) desc, a.id desc limit 200`,
  async 'GET t/a/:id'(u, b, id) {
    const [a] = await sql`select * from assignments where id = ${int(id)}`;
    if (!a) bad('Topilmadi', 404);
    return {
      ...a, questions: await sql`select id, type, text, options, answer, explanation, skill,
        (select round(avg(score) * 100)::int from answers an where an.question_id = q.id) pct from questions q where assignment_id = ${a.id} order by pos`,
      students: await sql`select st.id, st.name, s.id sid, s.status, s.pct, coalesce(s.teacher_grade, s.grade) grade, s.late from students st
        left join submissions s on s.student_id = st.id and s.assignment_id = ${a.id} where st.status = 'active' order by st.name`,
    };
  },
  async 'POST t/generate'(u, b) {
    const { gemini_key } = await getSettings();
    if (!gemini_key) bad("AI kaliti kiritilmagan. Sozlamalardan qo'shing yoki savollarni matndan joylang.");
    const kinds = ['choice', 'short', 'open'].filter((k) => b.kinds?.includes(k));
    const subject = txt(b.subject, 60), topic = txt(b.topic, 150);
    if (!subject || !topic) bad('Fan va mavzuni yozing');
    if (!kinds.length) bad('Kamida bitta savol turini tanlang');
    try {
      const qs = await makeQuestions(gemini_key, {
        subject, topic, kinds, count: Math.min(15, Math.max(3, Number(b.count) || 8)),
        level: ['oson', "o'rta", 'qiyin'].includes(b.level) ? b.level : "o'rta", note: txt(b.note, 500), image: image(b.photo),
      });
      return { questions: qs.map((q) => ({ ...q, options: shuffle(q.options) })) };
    } catch (e) { if (e instanceof HttpError) throw e; return aiFail(e); }
  },
  async 'POST t/parse'(u, b) {
    const questions = parseQuestions(txt(b.text, 30000)).slice(0, 40);
    if (!questions.length) bad('Savol topilmadi. Har bir savol "1." kabi raqam bilan boshlansin.');
    return { questions };
  },
  async 'POST t/a'(u, b) {
    const subject = txt(b.subject, 60), topic = txt(b.topic, 150), note = txt(b.note, 1000);
    if (!subject || !topic) bad('Fan va mavzuni yozing');
    const draft = b.mode === 'draft', now = b.mode === 'now';
    const qs = (b.questions || []).slice(0, 40).map((q, i) => {
      const r = cleanQuestion(q);
      if (r.error) bad(`${i + 1}-savol: ${r.error}`);
      return r.q;
    });
    if (!qs.length && !draft) bad("Kamida bitta savol qo'shing");
    const pub = now ? new Date() : isDate(b.publish_date) && isTime(b.publish_time) ? tkAt(b.publish_date, b.publish_time) : null;
    const due = isDate(b.due_date) && isTime(b.due_time) ? tkAt(b.due_date, b.due_time) : null;
    if (!draft) {
      if (!pub || !due) bad('Sana va vaqtni tanlang');
      if (due <= pub || due <= new Date()) bad("Muddat chiqish vaqtidan va hozirdan keyin bo'lsin");
    }
    const id = await sql.begin(async (t) => {
      let aid = b.id && int(b.id);
      const v = { subject, topic, note, status: draft ? 'draft' : 'scheduled', publish_at: pub, due_at: due };
      if (aid) {
        const r = await t`update assignments set ${t(v)} where id = ${aid} and status <> 'published' returning id`;
        if (!r.length) bad("Chiqib bo'lgan topshiriqni o'zgartirib bo'lmaydi", 409);
        await t`delete from questions where assignment_id = ${aid}`;
      } else [{ id: aid }] = await t`insert into assignments ${t(v)} returning id`;
      for (const [pos, q] of qs.entries()) await t`insert into questions ${t({ assignment_id: aid, pos, ...q, options: t.json(q.options) })}`;
      return aid;
    });
    if (!draft && pub <= new Date()) await publishDue();
    return { id };
  },
  async 'POST t/a/:id/due'(u, b, id) {
    const due = isDate(b.due_date) && isTime(b.due_time) ? tkAt(b.due_date, b.due_time) : null;
    if (!due || due <= new Date()) bad("Yangi muddat hozirdan keyin bo'lsin");
    await sql`update assignments set due_at = ${due}, reminded = false where id = ${int(id)}`;
    return { ok: true };
  },
  async 'POST t/a/:id/delete'(u, b, id) {
    await sql`delete from assignments where id = ${int(id)}`;
    return { ok: true };
  },
  'GET t/students': () => sql`select st.id, st.name, st.status, u.name parent, count(s.id)::int n, round(avg(coalesce(s.teacher_grade, s.grade)), 1)::float avg,
      (select count(*)::int from gaps g where g.student_id = st.id and not g.closed) gaps
    from students st join users u on u.tg_id = st.parent_id left join submissions s on s.student_id = st.id
    where st.status <> 'removed' group by st.id, u.name order by st.name`,
  async 'GET t/student/:id'(u, b, id) {
    const [st] = await sql`select st.id, st.name, st.status, st.note, st.created_at, u.name parent from students st join users u on u.tg_id = st.parent_id where st.id = ${int(id)}`;
    if (!st) bad('Topilmadi', 404);
    return {
      ...st,
      gaps: await sql`select g.subject, g.topic, g.level, g.closed, (select count(*)::int from practices p where p.gap_id = g.id and p.done_at is not null) n
        from gaps g where student_id = ${st.id} order by closed, updated_at desc`,
      works: await sql`select a.id, a.subject, a.topic, a.due_at, s.id sid, s.status, s.pct, s.late, coalesce(s.teacher_grade, s.grade) grade from assignments a
        left join submissions s on s.assignment_id = a.id and s.student_id = ${st.id} where a.status = 'published' order by a.due_at desc, a.id limit 150`,
    };
  },
  async 'POST t/student/:id'(u, b, id) {
    if (b.action === 'approve') await approve(int(id));
    else if (b.action === 'remove') await sql`update students set status = 'removed' where id = ${int(id)}`;
    else if (b.action === 'rename' && txt(b.name, 60).length >= 3) await sql`update students set name = ${txt(b.name, 60)} where id = ${int(id)}`;
    else if (b.action === 'note') await sql`update students set note = ${txt(b.note, 2000)} where id = ${int(id)}`;
    else bad("Noto'g'ri so'rov");
    return { ok: true };
  },
  async 'POST t/student/:id/message'(u, b, id) {
    const text = txt(b.text, 2000);
    if (!text) bad('Matn yozing');
    const [st] = await sql`select name, parent_id from students where id = ${int(id)} and status = 'active'`;
    if (!st) bad('Topilmadi', 404);
    if (!(await send(st.parent_id, `✉️ <b>Ustozdan xabar</b> (${esc(st.name)})\n\n${esc(text)}`))) bad("Ota-onaga yuborib bo'lmadi. U botni to'xtatgan bo'lishi mumkin.", 502);
    return { ok: true };
  },
  async 'GET t/s/:id'(u, b, id) {
    const [s] = await sql`select s.*, st.name, a.subject, a.topic from submissions s join students st on st.id = s.student_id
      join assignments a on a.id = s.assignment_id where s.id = ${int(id)}`;
    if (!s) bad('Topilmadi', 404);
    const [w] = await sql`select count(*)::int n, min(id) filter (where id > ${s.id}) after, min(id) first from submissions where status = 'teacher' and id <> ${s.id}
      and student_id in (select id from students where status <> 'removed')`;
    return {
      ...s, waiting: w.n, next: w.after ?? w.first, answers: await sql`select an.id, an.text given, an.score, an.comment, an.by_ai, q.type, q.text, q.answer,
        exists (select 1 from photos p where p.answer_id = an.id) photo from answers an join questions q on q.id = an.question_id where an.submission_id = ${s.id} order by q.pos`,
    };
  },
  async 'POST t/s/:id'(u, b, id) {
    const sid = int(id);
    const [s] = await sql`select id from submissions where id = ${sid}`;
    if (!s) bad('Topilmadi', 404);
    const g = b.teacher_grade ? Number(b.teacher_grade) : null;
    if (g !== null && ![2, 3, 4, 5].includes(g)) bad("Baho 2 dan 5 gacha bo'ladi");
    for (const a of b.answers || []) {
      const score = Number(a.score);
      if (a.score === null || !(score >= 0 && score <= 1)) bad('Hamma savolni baholang');
      await sql`update answers set score = ${score}, comment = ${txt(a.comment, 1000)}, by_ai = by_ai and score is not distinct from ${score}::real and comment = ${txt(a.comment, 1000)}
        where id = ${int(a.id)} and submission_id = ${sid}`;
    }
    await sql`update submissions set teacher_grade = ${g}, teacher_comment = ${txt(b.teacher_comment, 1000)} where id = ${sid}`;
    const r = await finalize(sid, { regrade: true });
    if (!r) bad('Hamma savolni baholang');
    await notifyResult(r);
    return { ok: true };
  },
  async 'POST t/announce'(u, b) {
    const text = txt(b.text, 3000);
    if (!text) bad('Matn yozing');
    const { group_id } = await getSettings();
    if (b.to === 'group') {
      if (!group_id) bad("Guruh ulanmagan. Botni guruhga qo'shing.");
      if (!(await send(group_id, `📢 ${esc(text)}`))) bad("Guruhga yuborib bo'lmadi", 502);
      return { sent: 1 };
    }
    const ps = await sql`select distinct parent_id from students where status = 'active'`;
    const r = await sendEach(ps, (p) => send(p.parent_id, `📢 <b>Ustozdan xabar</b>\n\n${esc(text)}`));
    return { sent: r.filter(Boolean).length };
  },
  'GET t/certs': () => sql`select c.*, st.name from certificates c join students st on st.id = c.student_id order by c.id desc limit 300`,
  async 'POST t/certs'(u, b) {
    const [st] = await sql`select id, name, parent_id from students where id = ${int(b.student)} and status = 'active'`;
    if (!st) bad("O'quvchi topilmadi", 404);
    const v = {
      student_id: st.id, template: TPL.has(b.template) ? b.template : bad("Shablonni tanlang"), doc: txt(b.doc, 40) || bad('Hujjat nomini tanlang'), award: txt(b.award, 60), body: txt(b.text, 260) || bad("Taqdirlash so'zini yozing"),
      place: b.place ? ([1, 2, 3].includes(Number(b.place)) ? Number(b.place) : bad("O'rin 1 dan 3 gacha bo'ladi")) : null,
      school: txt(b.school, 80), class_name: txt(b.cls, 40), signer: txt(b.signer, 60), day: isDate(b.date) ? b.date : bad('Sanani tanlang'),
    };
    const sent = await sendCert(u, { ...v, name: st.name, parent_id: st.parent_id }, b);
    if (!Object.values(sent).some(Boolean)) bad("Yuborib bo'lmadi. Bot guruhda bormi, ota-ona botni to'xtatmaganmi, tekshiring.", 502);
    const [r] = await sql`insert into certificates ${sql({ ...v, to_group: !!sent.group, to_parent: !!sent.parent })} returning id`;
    return { id: r.id, sent };
  },
  async 'POST t/certs/:id/send'(u, b, id) {
    const [c] = await sql`select c.*, st.name, st.parent_id from certificates c join students st on st.id = c.student_id where c.id = ${int(id)} and st.status = 'active'`;
    if (!c) bad('Topilmadi', 404);
    const sent = await sendCert(u, c, b);
    await sql`update certificates set to_group = to_group or ${!!sent.group}, to_parent = to_parent or ${!!sent.parent} where id = ${c.id}`;
    return { sent };
  },
  async 'POST t/certs/:id/delete'(u, b, id) { await sql`delete from certificates where id = ${int(id)}`; return { ok: true }; },
  // Obuna: holati, karta raqami va to'lov cheki
  async 'GET t/sub'(u) {
    admin(u);
    const c = await config(), b = bot();
    return {
      price: b.price, until: b.paid_until, left: b.left, lock: b.lock, grace: Number(c.grace_days), card: c.card || '', holder: c.holder || '', ...(await ownerContact()),
      payments: await sql`select id, months, amount, status, until::text, created_at from payments order by id desc limit 24`,
    };
  },
  async 'POST t/pay'(u, b) {
    admin(u);
    const img = image(b.image), months = int(b.months);
    if (![1, 3, 6, 12].includes(months)) bad('Necha oy uchunligini tanlang');
    if (!bot().price || !bot().paid_until) bad("Sizning botingiz uchun to'lov kerak emas");
    if (!img) bad("To'lov cheki rasmini qo'shing");
    if (!(await claimPayment(months, img, txt(b.note, 200)))) bad("Oldingi to'lovingiz hali tekshirilmoqda", 409);
    return { ok: true };
  },
  async 'POST t/export'(u) { await sendJournal(u.tg_id); return { ok: true }; },
  async 'POST t/report'(u) {
    const ids = (await sql`select id from assignments where status = 'published' and due_at >= ${tkAt(tkDate(), '00:00')}`).map((r) => r.id);
    if (!ids.length) bad("Bugun faol topshiriq yo'q");
    await send(u.tg_id, await reportText(ids), undefined, 'teacher');
    return { ok: true };
  },
  async 'GET t/settings'() {
    const s = await getSettings();
    return { class_name: s.class_name, publish_time: s.publish_time, due_time: s.due_time, subjects: s.subjects, group: s.group_title || null, ai: !!s.gemini_key, ai_own: s.ai_own };
  },
  async 'POST t/settings'(u, b) {
    admin(u);
    if (!isTime(b.publish_time) || !isTime(b.due_time) || b.due_time <= b.publish_time) bad("Vaqtlarni to'g'ri tanlang");
    const subjects = [...new Set((b.subjects || []).map((x) => txt(x, 60)).filter(Boolean))].slice(0, 30);
    if (!subjects.length) bad('Kamida bitta fan kerak');
    await setSetting('class_name', txt(b.class_name, 40) || '4-sinf');
    await setSetting('publish_time', b.publish_time);
    await setSetting('due_time', b.due_time);
    await setSetting('subjects', JSON.stringify(subjects));
    return { ok: true };
  },
  async 'POST t/ai-key'(u, b) {
    admin(u);
    const key = txt(b.key, 300);
    if (!key) { await sql`delete from settings where key = 'gemini_key'`; return { ok: true }; }
    await checkKey(key);
    await setSetting('gemini_key', key);
    return { ok: true };
  },
};

const keyOf = (method, path) => {
  const ids = [];
  return [`${method} ${path.split('/').map((p) => (/^\d+$/.test(p) ? (ids.push(p), ':id') : p)).join('/')}`, ids];
};

export async function parentRoute(user, method, path, body) {
  const [key, ids] = keyOf(method, path);
  if (bot().lock) bad("Bot vaqtincha to'xtatilgan. Sinf rahbaringizga murojaat qiling.", 402);
  return Object.hasOwn(parent, key) ? parent[key](user, body, ...ids) : bad('Topilmadi', 404);
}

export async function doLogin(tg_id, b) {
  const r = await login(tg_id, txt(b.login, 30).toLowerCase(), String(b.password ?? '').slice(0, 100));
  return r.error ? bad(r.error, r.status) : r;
}

export async function teacherRoute(user, method, path, body) {
  const [key, ids] = keyOf(method, path);
  if (!Object.hasOwn(teacher, key)) bad('Topilmadi', 404);
  if (user.must_change && !['GET t/me', 'POST t/password', 'POST t/logout'].includes(key)) bad("Avval parolni o'zgartiring", 403);
  if (bot().lock && !['GET t/me', 'POST t/password', 'POST t/logout', 'GET t/sub', 'POST t/pay'].includes(key)) bad("Bot to'xtatilgan. Ilovani yopib qayta oching.", 402);
  return teacher[key](user, body, ...ids);
}
