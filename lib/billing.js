// Obuna: to'lovlar, eslatmalar va kunlik tekshiruv.
import { sql, bot, asBot, asPlatform } from './db.js';
import { allBots, config, forget, loadBot, log } from './bots.js';
import { tg, send, sendEach, sendImage, esc, teacherButton, adminButton } from './telegram.js';
import { tellTeachers, cron } from './work.js';
import { tkDate, tkTime } from './time.js';

export const som = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, ' ')} so'm`;
const dmy = (d) => d.split('-').reverse().join('.');
export const ownerContact = async () => ({ support: (await config()).support || '' });
export async function tellOwner(text, kb, img) {
  for (const id of JSON.parse((await config()).owners)) await (img ? sendImage('sendPhoto', id, img, 'chek.jpg', text, 'admin', kb) : send(id, text, kb, 'admin'));
}

// Ustoz chek yubordi. Bitta kutayotgan to'lov bo'lsa, yangisi qabul qilinmaydi
export async function claimPayment(months, img, note) {
  const b = bot(), amount = b.price * months;
  const [p] = await sql`insert into payments (bot_id, months, amount, note, receipt) values (${b.id}, ${months}, ${amount}, ${note}, ${img.data})
    on conflict (bot_id) where status = 'pending' do nothing returning id`;
  if (!p) return false;
  await tellOwner(`💳 <b>${esc(b.name)}</b> to'lov yubordi\n${months} oy, ${som(amount)}${note ? `\nIzoh: ${esc(note)}` : ''}\n\nPul kartaga tushganini tekshirib, tasdiqlang.`, {
    inline_keyboard: [[{ text: '✅ Tasdiqlash', callback_data: `pay:ok:${p.id}` }, { text: 'Rad etish', callback_data: `pay:no:${p.id}` }]],
  }, img);
  return true;
}

const extend = (t, id, months, today) => t`update bots set paid_until = (greatest(coalesce(paid_until, ${today}::date), ${today}::date) + ${months} * interval '1 month')::date
  where id = ${id} returning paid_until::text`;
// To'lovni tasdiqlaydi yoki rad etadi. Ikki marta bosilsa ham obuna bir marta uzayadi
export async function decide(id, ok) {
  const p = await asPlatform(() => sql.begin(async (t) => {
    const [x] = await t`update payments set status = ${ok ? 'paid' : 'rejected'}, decided_at = now() where id = ${id} and status = 'pending' returning id, bot_id, months, amount`;
    if (!x || !ok) return x;
    const [{ paid_until }] = await extend(t, x.bot_id, x.months, tkDate());
    await t`update payments set until = ${paid_until} where id = ${x.id}`;
    return { ...x, until: paid_until };
  }));
  if (p) await after(p, ok);
  return p;
}
export async function addPayment({ bot_id, months, amount, method, note }) {
  const p = await asPlatform(() => sql.begin(async (t) => {
    const [{ paid_until }] = await extend(t, bot_id, months, tkDate());
    await t`insert into payments (bot_id, months, amount, method, note, status, until, decided_at) values (${bot_id}, ${months}, ${amount}, ${method}, ${note}, 'paid', ${paid_until}, now())`;
    return { bot_id, months, amount, until: paid_until };
  }));
  await after(p, true);
  return p;
}
async function after(p, ok) {
  forget(p.bot_id);
  const b = await loadBot(p.bot_id);
  await log(b.id, ok ? `To'lov qabul qilindi: ${som(p.amount)}, ${p.months} oy` : `To'lov rad etildi: ${som(p.amount)}`);
  await asBot(b, () => tellTeachers(ok ? `✅ To'lovingiz qabul qilindi. Obuna <b>${dmy(p.until)}</b> gacha faol. Rahmat!`
    : "To'lovingiz tasdiqlanmadi. Chekni tekshirib, qayta yuboring.", ok ? undefined : teacherButton('Obunani ochish', '?v=sub'), true));
}

// Har 2 daqiqada: hamma faol botlarning jadvali. Bittasidagi xato qolganlarini to'xtatmaydi
export async function cronAll(now = new Date()) {
  const list = (await allBots()).filter((b) => !b.lock);
  for (let i = 0; i < list.length; i += 4) {
    await Promise.all(list.slice(i, i + 4).map((b) => asBot(b, () => cron(now)).catch((e) => console.error('cron', b.id, e))));
  }
  await asPlatform(async () => {
    await sql`delete from photos where created_at < now() - interval '14 days'`;
    // Baza hajmi cheklangan: rasmlar jami 200 MB dan oshsa, tekshirilgan ishlarning eng eskilari o'chiriladi
    await sql`delete from photos where answer_id in (select x.answer_id from (
        select p.answer_id, sum(length(p.data)) over (order by p.created_at desc, p.answer_id desc) total from photos p) x
      join answers an on an.id = x.answer_id join submissions s on s.id = an.submission_id where x.total > 200000000 and s.status = 'done')`;
    await sql`update payments set receipt = null where receipt is not null and decided_at < now() - interval '90 days'`;
    await sql`delete from events where created_at < now() - interval '180 days'`;
  });
  await daily(now);
}

export async function daily(now) {
  const today = tkDate(now), c = await config();
  if (tkTime(now) < '10:00') return;
  // Kuniga bir marta: shu kunni birinchi bo'lib yozgan chaqiruv bajaradi
  const [mine] = await asPlatform(() => sql`insert into platform values ('daily', ${today}) on conflict (key) do update set value = excluded.value where platform.value <> excluded.value returning key`);
  if (!mine) return;
  const news = [], grace = Number(c.grace_days);
  await sendEach(await allBots(), async (b) => {
    let problem = null;
    for (const k of ['parent', 'teacher']) {
      try { await tg('getMe', {}, { token: b[`${k}_token`] || 'yoq' }); } catch (e) {
        if (e.code === 401 || e.code === 404) problem = `${k === 'parent' ? 'Ota-onalar' : "O'qituvchi"} boti tokeni ishlamayapti`;
      }
    }
    if (problem !== b.problem) {
      await asPlatform(() => sql`update bots set problem = ${problem} where id = ${b.id}`);
      forget(b.id);
      if (problem) news.push(`⚠️ <b>${esc(b.name)}</b>: ${problem}`);
    }
    if (b.left === null || b.status === 'paused') return;
    const say = b.left === -grace - 1 && b.lock ? "Obuna tugagani uchun bot to'xtadi. To'lov qilsangiz, ma'lumotlar joyida turgan holda davom etadi."
      : b.left === 3 || b.left === 1 ? `Bot obunasi ${b.left} kundan keyin, <b>${dmy(b.paid_until)}</b> kuni tugaydi.`
      : b.left === 0 ? 'Bot obunasining bugun oxirgi kuni.'
        : b.left === -1 ? `Bot obunasi tugadi.${c.auto_block === '1' ? ` Yana ${grace} kun ishlab turadi, keyin to'xtaydi.` : ''}` : null;
    if (!say) return;
    news.push(`• <b>${esc(b.name)}</b>: ${b.left > 0 ? `${b.left} kun qoldi` : b.left === 0 ? 'bugun tugaydi' : b.lock ? "to'xtadi" : 'tugadi'}`);
    await asBot(b, () => tellTeachers(`🔔 ${say}`, teacherButton("To'lov qilish", '?v=sub'), true)).catch((e) => console.error('obuna eslatmasi', b.id, e));
  });
  if (news.length) await tellOwner(`📋 <b>Bugungi obunalar</b>\n\n${news.slice(0, 40).join('\n')}`, adminButton('Panelni ochish'));
}
