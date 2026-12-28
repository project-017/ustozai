// Baholash, bo'shliqlar va jadval bo'yicha ishlar.
import { sql, getSettings, cachedSettings, setSetting } from './db.js';
import { send, sendEach, esc, appButton, teacherButton, tg } from './telegram.js';
import { gradeOf, pctOf, findGaps } from './grading.js';
import { gradeOpen } from './ai.js';
import { teacherChats } from './auth.js';
import { tkDate, tkTime, tkAt, addDays } from './time.js';

export async function tellTeachers(text, kb) {
  await Promise.all((await teacherChats()).map((id) => send(id, text, kb, 'teacher')));
}

// Barcha savollar baholangan bo'lsa, yakuniy bahoni qo'yadi va bo'shliqlarni yozadi.
export async function finalize(id, { regrade = false } = {}) {
  const [s] = await sql`
    select s.*, a.subject, a.topic, st.parent_id, st.name from submissions s
    join assignments a on a.id = s.assignment_id join students st on st.id = s.student_id where s.id = ${id}`;
  const items = await sql`select an.score, q.skill from answers an join questions q on q.id = an.question_id where an.submission_id = ${id}`;
  if (!s || items.some((i) => i.score === null)) return false;
  const pct = pctOf(items.map((i) => i.score));
  const bad = findGaps(items, s.topic);
  await sql.begin(async (t) => {
    await t`update submissions set status = 'done', pct = ${pct}, grade = ${gradeOf(pct)} where id = ${id}`;
    for (const topic of bad) {
      await t`insert into gaps (student_id, subject, topic, notified) values (${s.student_id}, ${s.subject}, ${topic}, true)
        on conflict (student_id, subject, topic) do update
        set level = 0, closed = false, next_at = now(), notified = true, updated_at = now()`;
    }
    if (regrade) {
      const good = [...new Set(items.map((i) => (i.skill || s.topic).trim()))].filter((k) => !bad.includes(k));
      if (good.length) {
        await t`delete from gaps g where student_id = ${s.student_id} and subject = ${s.subject} and level = 0
          and topic in ${t(good)} and not exists (select 1 from practices p where p.gap_id = g.id and p.done_at is not null)`;
      }
    }
  });
  return { ...s, pct, grade: gradeOf(pct), bad };
}

export async function notifyResult(r) {
  await send(r.parent_id, `✅ <b>${esc(r.name)}</b>: ${esc(r.subject)}, «${esc(r.topic)}» tekshirildi.\nBaho: <b>${r.teacher_grade || r.grade}</b> (${r.pct}%)${
    r.bad.length ? `\n\nTakrorlash kerak: ${esc(r.bad.join(', '))}` : ''}`,
  appButton("Natijani ko'rish", `?a=${r.assignment_id}&c=${r.student_id}`));
}

// AI tekshiruvi. Qulf (ai_after) bitta ishni ikki marta tekshirmaslik uchun.
export async function runAI(id, { notify = false } = {}) {
  const { gemini_key: key } = await cachedSettings();
  const [lock] = await sql`update submissions set ai_tries = ai_tries + 1, ai_after = now() + interval '3 minutes'
    where id = ${id} and status = 'ai' and ai_after <= now() returning ai_tries, created_at < now() - interval '3 hours' old`;
  if (!lock) return;
  const rows = await sql`
    select an.id, an.text as given, q.text, q.answer, a.subject, a.topic, p.mime, p.data
    from answers an join questions q on q.id = an.question_id join assignments a on a.id = q.assignment_id
    left join photos p on p.answer_id = an.id where an.submission_id = ${id} and an.score is null`;
  let failed = !key, unsure = false, busy = false;
  if (key) {
    await Promise.all(rows.map(async (r) => {
      try {
        const g = await gradeOpen(key, {
          subject: r.subject, topic: r.topic, question: r.text, answer: r.answer, text: r.given,
          photo: r.data && { mime: r.mime, data: r.data },
        });
        if (!g.readable) unsure = true;
        await sql`update answers set score = ${g.readable ? g.score : null}, comment = ${g.comment}, by_ai = true where id = ${r.id}`;
      } catch (e) {
        console.error('AI grading failed', e.status, e.message);
        failed = true;
        if (e.status === 429) busy = true;
      }
    }));
  }
  // Google limiti to'lgan bo'lsa, bu urinish hisobga olinmaydi: ish navbatda kutadi (3 soatdan keyin ustozga o'tadi)
  if (busy && !unsure && !lock.old) {
    await sql`update submissions set ai_tries = ai_tries - 1, ai_after = now() + interval '1 minute' where id = ${id} and status = 'ai'`;
    return;
  }
  if (unsure || (failed && (!key || lock.old || lock.ai_tries >= 4))) {
    await sql`update submissions set status = 'teacher' where id = ${id}`;
    await askTeacher(id);
  } else if (!failed) {
    const r = await finalize(id);
    if (r && notify) await notifyResult(r);
  }
}

export async function askTeacher(id) {
  const [s] = await sql`select st.name, a.subject, a.topic from submissions s join students st on st.id = s.student_id
    join assignments a on a.id = s.assignment_id where s.id = ${id}`;
  await tellTeachers(`📝 <b>${esc(s.name)}</b> yozma ish topshirdi: ${esc(s.subject)}, «${esc(s.topic)}». Tekshirishingizni kutyapti.`,
    teacherButton('Tekshirish', `?s=${id}`));
}

export async function publishDue() {
  const rows = await sql`update assignments set status = 'published' where status = 'scheduled' and publish_at <= now()
    returning id, subject, topic, due_at`;
  if (!rows.length) return 0;
  const { group_id } = await getSettings();
  const when = (d) => `${tkDate(d).slice(8)}.${tkDate(d).slice(5, 7)}, soat ${tkTime(d)} gacha`;
  const same = rows.every((r) => +r.due_at === +rows[0].due_at);
  const list = rows.sort((a, b) => a.id - b.id)
    .map((a) => `• <b>${esc(a.subject)}</b>: ${esc(a.topic)}${same ? '' : ` (${when(a.due_at)})`}`).join('\n');
  const text = `📚 <b>Yangi topshiriq</b>\n\n${list}${same ? `\n\n⏰ Muddat: ${when(rows[0].due_at)}` : ''}`;
  const ok = group_id && await send(group_id, text, {
    inline_keyboard: [[{ text: '✏️ Bajarish', url: `https://t.me/${process.env.BOT_USERNAME}?start=uy` }]],
  });
  if (!ok) await tellTeachers(`⚠️ Topshiriq ilovada ochildi, lekin sinf guruhiga yuborib bo'lmadi. @${process.env.BOT_USERNAME} ni guruhga qo'shing va guruhda /guruh deb yozing.`);
  return rows.length;
}

export async function cron(now = new Date()) {
  await publishDue();
  const s = await getSettings();
  const time = tkTime(now), today = tkDate(now);

  // Muddatga 2 soat qolganda topshirmaganlarga eslatma
  const soon = await sql`update assignments set reminded = true where status = 'published' and not reminded
    and due_at > ${now} and due_at <= ${new Date(+now + 2 * 3600e3)} returning id`;
  if (soon.length) {
    const miss = await sql`select st.parent_id, st.name, count(*)::int n from students st cross join assignments a
      where st.status = 'active' and a.id in ${sql(soon.map((x) => x.id))}
      and not exists (select 1 from submissions s where s.assignment_id = a.id and s.student_id = st.id)
      group by st.id`;
    await sendEach(miss, (m) => send(m.parent_id, `⏰ <b>${esc(m.name)}</b> hali ${m.n} ta topshiriqni topshirmadi. Muddat yaqin.`, appButton('Bajarish')));
  }

  // Takrorlash vaqti kelgan mavzular
  if (time >= '10:00' && time < '19:00') {
    const gaps = await sql`update gaps g set notified = true from students st where st.id = g.student_id and st.status = 'active'
      and not g.closed and not g.notified and g.next_at <= ${now} returning st.id, st.parent_id, st.name, g.topic`;
    const by = Map.groupBy(gaps, (g) => g.id);
    await sendEach([...by.values()], (l) => send(l[0].parent_id,
      `🔁 <b>${esc(l[0].name)}</b> uchun takrorlash vaqti: ${esc(l.map((g) => g.topic).join(', '))}`, appButton('Mashq qilish', `?c=${l[0].id}`)));
  }

  // Navbatda qolgan AI tekshiruvlari
  const wait = await sql`select id from submissions where status = 'ai' and ai_after <= now() order by id limit 8`;
  await Promise.all(wait.map((w) => runAI(w.id, { notify: true })));

  // Kunlik hisobot
  if (now >= tkAt(today, s.due_time) && s.report_date !== today) {
    const due = await sql`select id from assignments where status = 'published' and due_at >= ${tkAt(today, '00:00')} and due_at <= ${now}`;
    if (due.length) {
      await setSetting('report_date', today);
      await tellTeachers(await reportText(due.map((d) => d.id)), teacherButton("Batafsil ko'rish"));
    }
  }
  // Haftalik hisobot: yakshanba kuni kechqurun
  if (new Date(`${today}T12:00:00Z`).getUTCDay() === 0 && time >= '18:00' && s.week_report !== today) {
    await setSetting('week_report', today);
    const w = await stats(7, now);
    if (w.kpi.expected) await tellTeachers(weekText(w), teacherButton("Tahlilni ochish", '?v=stats'));
  }
  await sql`delete from sessions where expires_at < now()`;
  await sql`delete from login_attempts where created_at < now() - interval '1 day'`;
  await sql`delete from photos where created_at < now() - interval '14 days'`;
  // Baza hajmi cheklangan: rasmlar 200 MB dan oshsa, tekshirilgan ishlarning eng eskilari o'chiriladi
  await sql`delete from photos where answer_id in (select x.answer_id from (
      select p.answer_id, sum(length(p.data)) over (order by p.created_at desc, p.answer_id desc) total from photos p) x
    join answers an on an.id = x.answer_id join submissions s on s.id = an.submission_id where x.total > 200000000 and s.status = 'done')`;
}

// Ustoz bosgan eslatma. Bitta o'quvchiga 3 soatda bir martadan ko'p yuborilmaydi.
export async function remindMissing(ids, student = null) {
  if (!ids.length) return { sent: 0, wait: 0, failed: 0 };
  const miss = await sql`select st.id, st.parent_id, st.name, json_agg(json_build_object('s', a.subject, 't', a.topic) order by a.due_at, a.id) works
    from students st join assignments a on a.id in ${sql(ids)} and a.status = 'published'
    where st.status = 'active' ${student ? sql`and st.id = ${student}` : sql``}
      and not exists (select 1 from submissions s where s.assignment_id = a.id and s.student_id = st.id) group by st.id`;
  if (!miss.length) return { sent: 0, wait: 0, failed: 0 };
  const ok = new Set((await sql`update students set nudged_at = now() where id in ${sql(miss.map((m) => m.id))}
    and (nudged_at is null or nudged_at < now() - interval '3 hours') returning id`).map((r) => r.id));
  const list = miss.filter((m) => ok.has(m.id));
  const res = await sendEach(list, (m) => send(m.parent_id, `⏰ Ustozdan eslatma: <b>${esc(m.name)}</b> hali topshirmagan ishlar\n\n${
    m.works.slice(0, 10).map((w) => `• ${esc(w.s)}: ${esc(w.t)}`).join('\n')}`, appButton('Bajarish', `?c=${m.id}`)));
  const failed = list.filter((_, i) => !res[i]).map((m) => m.id);
  if (failed.length) await sql`update students set nudged_at = null where id in ${sql(failed)}`;
  return { sent: list.length - failed.length, wait: miss.length - list.length, failed: failed.length };
}

export async function reportText(ids) {
  const [{ n: total }] = await sql`select count(*)::int n from students where status = 'active'`;
  const per = await sql`select a.subject, a.topic, count(s.id)::int n, round(avg(s.pct))::int pct from assignments a
    left join submissions s on s.assignment_id = a.id where a.id in ${sql(ids)} group by a.id order by a.id`;
  const miss = await sql`select st.name, count(*)::int n from students st cross join assignments a where st.status = 'active'
    and a.id in ${sql(ids)} and not exists (select 1 from submissions s where s.assignment_id = a.id and s.student_id = st.id)
    group by st.id order by st.name`;
  const hard = await hardTopics(ids);
  return `📊 <b>Kunlik hisobot</b>\n\n${per.map((p) => `• ${esc(p.subject)}: ${p.n}/${total} topshirdi${p.pct === null ? '' : `, o'rtacha ${p.pct}%`}`).join('\n')}${
    miss.length ? `\n\n<b>Topshirmaganlar:</b> ${esc(miss.map((m) => m.name).join(', '))}` : '\n\nHamma topshirdi 👏'}${
    hard.length ? `\n\n<b>Sinf qiynalgan mavzular:</b>\n${hard.map((h) => `• ${esc(h.subject)}: ${esc(h.skill)} (${h.pct}%)`).join('\n')}` : ''}`;
}

export const hardTopics = (ids) => ids.length ? sql`
  select a.subject, coalesce(nullif(q.skill, ''), a.topic) skill, round(avg(an.score) * 100)::int pct
  from answers an join questions q on q.id = an.question_id join assignments a on a.id = q.assignment_id
  where a.id in ${sql(ids)} and an.score is not null group by 1, 2 having avg(an.score) < 0.7 order by 3 limit 5` : [];

export async function sendJournal(chat) {
  const st = await sql`select id, name from students where status = 'active' order by name`;
  const as = await sql`select id, subject, topic, due_at from assignments where status = 'published' order by due_at, id`;
  const subs = await sql`select assignment_id a, student_id s, coalesce(teacher_grade, grade) g from submissions`;
  const m = new Map(subs.map((x) => [`${x.a}:${x.s}`, x.g ?? 'tekshirilmoqda']));
  const cell = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
  const lines = [["O'quvchi", ...as.map((a) => `${tkDate(a.due_at)} ${a.subject}: ${a.topic}`), "O'rtacha"]];
  for (const x of st) {
    const g = as.map((a) => m.get(`${a.id}:${x.id}`) ?? '');
    const nums = g.filter((v) => typeof v === 'number');
    lines.push([x.name, ...g, nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1).replace('.', ',') : '']);
  }
  const f = new FormData();
  f.append('chat_id', String(chat));
  f.append('caption', 'Baholar jurnali. Excel yoki Google Jadvalda ochiladi.');
  f.append('document', new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv' }), `jurnal-${tkDate()}.csv`);
  await tg('sendDocument', f, 'teacher');
}

// Davr bo'yicha tahlil: shu kunlarda chiqqan topshiriqlar. Muddati kelmagani "kutilmoqda", qarz hisoblanmaydi. O'quvchi sinfga qo'shilishidan oldingi topshiriqlar unga hisoblanmaydi.
export async function stats(days, now = new Date()) {
  const from = tkAt(tkDate(addDays(now, 1 - days)), '00:00');
  const cells = await sql`select a.id aid, a.subject, coalesce(a.publish_at, a.created_at) at, a.due_at > ${now} open, st.id sid, st.name, s.id sub, s.pct, s.late, coalesce(s.teacher_grade, s.grade) grade
    from assignments a join students st on st.status = 'active' and st.created_at < a.due_at
    left join submissions s on s.assignment_id = a.id and s.student_id = st.id
    where a.status = 'published' and coalesce(a.publish_at, a.created_at) between ${from} and ${now}`;
  const avg = (l) => { const v = l.filter((x) => x.pct !== null); return v.length ? Math.round(v.reduce((a, x) => a + x.pct, 0) / v.length) : null; };
  const sum = (l) => { const d = l.filter((x) => x.sub); return { expected: l.length, done: d.length, waiting: l.filter((x) => !x.sub && x.open).length, rate: l.length ? Math.round(100 * d.length / l.length) : null, avg: avg(d) }; };
  const group = (f) => [...Map.groupBy(cells, f)];
  const byDay = new Map(group((c) => tkDate(c.at)));
  const [p] = await sql`select count(*)::int n, count(*) filter (where p.pct >= 80)::int ok from practices p where p.done_at >= ${from} and p.done_at <= ${now}`;
  const [g] = await sql`select count(*) filter (where not closed)::int open, count(*) filter (where closed and g.updated_at >= ${from})::int closed
    from gaps g join students st on st.id = g.student_id where st.status = 'active'`;
  // Oldingi xuddi shuncha kun bilan taqqoslash uchun
  const [prev] = await sql`select round(avg(s.pct))::int avg, round(100.0 * count(s.id) / nullif(count(*), 0))::int rate
    from assignments a join students st on st.status = 'active' and st.created_at < a.due_at
    left join submissions s on s.assignment_id = a.id and s.student_id = st.id
    where a.status = 'published' and coalesce(a.publish_at, a.created_at) >= ${addDays(from, -days)} and coalesce(a.publish_at, a.created_at) < ${from}`;
  const students = group((c) => c.sid).map(([id, l]) => ({
    id, name: l[0].name, ...sum(l), missed: l.filter((x) => !x.sub && !x.open).length,
    subjects: Object.fromEntries([...Map.groupBy(l, (c) => c.subject)].map(([k, v]) => [k, avg(v)])),
  })).sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  return {
    kpi: { ...sum(cells), late: cells.filter((c) => c.late).length, practice: p.n, practice_ok: p.ok, gaps_open: g.open, gaps_closed: g.closed },
    prev,
    days: Array.from({ length: days }, (_, i) => { const d = tkDate(addDays(from, i)); return { date: d, ...sum(byDay.get(d) || []) }; }),
    subjects: group((c) => c.subject).map(([subject, l]) => ({ subject, ...sum(l) })).sort((a, b) => a.subject.localeCompare(b.subject, 'uz')),
    grades: [5, 4, 3, 2].map((x) => ({ grade: x, n: cells.filter((c) => c.grade === x).length })),
    students,
    attention: students.filter((s) => s.missed >= 2 || (s.avg !== null && s.avg < 56)).sort((a, b) => b.missed - a.missed || (a.avg ?? 0) - (b.avg ?? 0)),
    hard: await hardTopics([...new Set(cells.map((c) => c.aid))]),
  };
}

const weekText = (w) => `🗓 <b>Haftalik hisobot</b>\n\nTopshirilgan ishlar: ${w.kpi.done}/${w.kpi.expected} (${w.kpi.rate}%)${w.kpi.waiting ? `, ${w.kpi.waiting} tasining muddati hali kelmagan` : ''}\nO'rtacha natija: ${w.kpi.avg ?? '–'}%\nTakrorlash mashqlari: ${w.kpi.practice}${
  w.attention.length ? `\n\n<b>E'tibor kerak:</b>\n${w.attention.slice(0, 8).map((s) => `• ${esc(s.name)}: ${s.missed} ta ish topshirilmagan${s.avg === null ? '' : `, o'rtacha ${s.avg}%`}`).join('\n')}` : ''}${
  w.hard.length ? `\n\n<b>Qiyin mavzular:</b>\n${w.hard.map((h) => `• ${esc(h.subject)}: ${esc(h.skill)} (${h.pct}%)`).join('\n')}` : ''}`;

// Bitta o'quvchining 7 kunlik natijasini ota-onasiga yuboradi
export async function sendStudentReport(id) {
  const [st] = await sql`select id, name, parent_id from students where id = ${id} and status = 'active'`;
  if (!st) return false;
  const s = (await stats(7)).students.find((x) => x.id === st.id);
  const gaps = await sql`select subject, topic from gaps where student_id = ${st.id} and not closed order by updated_at desc limit 5`;
  return !!(await send(st.parent_id, `📒 <b>${esc(st.name)}</b>: 7 kunlik natija\n\n${s ? `Topshirgan ishlari: ${s.done}/${s.expected}${s.waiting ? ` (${s.waiting} tasining muddati hali kelmagan)` : ''}${s.avg === null ? '' : `\nO'rtacha natija: ${s.avg}%`}\n${Object.entries(s.subjects).filter(([, v]) => v !== null).map(([k, v]) => `• ${esc(k)}: ${v}%`).join('\n')}` : "Bu hafta topshiriq bo'lmadi."}${
    gaps.length ? `\n\n<b>Takrorlash kerak:</b>\n${gaps.map((g) => `• ${esc(g.subject)}: ${esc(g.topic)}`).join('\n')}` : ''}`, appButton('Ilovani ochish', `?c=${st.id}`)));
}
