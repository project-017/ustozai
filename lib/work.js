// Baholash, bo'shliqlar va jadval bo'yicha ishlar.
import { sql, getSettings, setSetting } from './db.js';
import { send, esc, appButton, tg } from './telegram.js';
import { gradeOf, pctOf, findGaps } from './grading.js';
import { gradeOpen } from './ai.js';
import { tkDate, tkTime, tkAt } from './time.js';

export const teachers = async () => (await sql`select tg_id from users where role = 'teacher'`).map((r) => r.tg_id);
export async function tellTeachers(text, kb) {
  await Promise.all((await teachers()).map((id) => send(id, text, kb)));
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
  const { gemini_key: key } = await getSettings();
  const [lock] = await sql`update submissions set ai_tries = ai_tries + 1, ai_after = now() + interval '10 minutes'
    where id = ${id} and status = 'ai' and ai_after <= now() returning ai_tries`;
  if (!lock) return;
  const rows = await sql`
    select an.id, an.text as given, q.text, q.answer, a.subject, a.topic, p.mime, p.data
    from answers an join questions q on q.id = an.question_id join assignments a on a.id = q.assignment_id
    left join photos p on p.answer_id = an.id where an.submission_id = ${id} and an.score is null`;
  let failed = !key, unsure = false;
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
      }
    }));
  }
  if (unsure || (failed && (!key || lock.ai_tries >= 4))) {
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
    appButton('Tekshirish', `?s=${id}`));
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
  if (!ok) await tellTeachers("⚠️ Topshiriq ilovada ochildi, lekin sinf guruhiga yuborib bo'lmadi. Botni guruhga qo'shing va guruhda /guruh deb yozing.");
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
    await Promise.all(miss.map((m) => send(m.parent_id, `⏰ <b>${esc(m.name)}</b> hali ${m.n} ta topshiriqni topshirmadi. Muddat yaqin.`, appButton('Bajarish'))));
  }

  // Takrorlash vaqti kelgan mavzular
  if (time >= '10:00' && time < '19:00') {
    const gaps = await sql`update gaps g set notified = true from students st where st.id = g.student_id and st.status = 'active'
      and not g.closed and not g.notified and g.next_at <= ${now} returning st.id, st.parent_id, st.name, g.topic`;
    const by = Map.groupBy(gaps, (g) => g.id);
    await Promise.all([...by.values()].map((l) => send(l[0].parent_id,
      `🔁 <b>${esc(l[0].name)}</b> uchun takrorlash vaqti: ${esc(l.map((g) => g.topic).join(', '))}`, appButton('Mashq qilish', `?c=${l[0].id}`))));
  }

  // Navbatda qolgan AI tekshiruvlari
  const wait = await sql`select id from submissions where status = 'ai' and ai_after <= now() order by id limit 3`;
  await Promise.all(wait.map((w) => runAI(w.id, { notify: true })));

  // Kunlik hisobot
  if (now >= tkAt(today, s.due_time) && s.report_date !== today) {
    const due = await sql`select id from assignments where status = 'published' and due_at >= ${tkAt(today, '00:00')} and due_at <= ${now}`;
    if (due.length) {
      await setSetting('report_date', today);
      await tellTeachers(await reportText(due.map((d) => d.id)), appButton("Batafsil ko'rish"));
    }
  }
  await sql`delete from photos where created_at < now() - interval '14 days'`;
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
  await tg('sendDocument', f);
}
