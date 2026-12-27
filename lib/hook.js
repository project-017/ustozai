import { sql, getSettings, setSetting } from './db.js';
import { tg, send, esc, appButton, teacherButton } from './telegram.js';
import { isTeacher } from './auth.js';

export async function approve(id) {
  const [s] = await sql`update students set status = 'active' where id = ${id} and status <> 'active' returning name, parent_id`;
  if (s) await send(s.parent_id, `🎉 <b>${esc(s.name)}</b> sinfga qabul qilindi. Endi topshiriqlarni bajarishingiz mumkin.`, appButton('Ilovani ochish'));
  return s;
}

async function linkGroup(chat, from) {
  if (!(await isTeacher(from.id))) {
    await send(chat.id, "Bu guruhni faqat sinf ustozi ulay oladi. Ustoz avval ustozlar ilovasiga login bilan kirsin, keyin guruhda /guruh deb yozsin.");
    return;
  }
  await setSetting('group_id', chat.id);
  await setSetting('group_title', chat.title || 'Guruh');
  await send(chat.id, `Assalomu alaykum! Men <b>Bilimdon</b>man 🦉\n\nHar kuni shu yerga topshiriq tashlayman. Ota-onalar, tugmani bosib, farzandingizni ro'yxatdan o'tkazing. Javob va baholar guruhda ko'rinmaydi.`, {
    inline_keyboard: [[{ text: "Ro'yxatdan o'tish", url: `https://t.me/${process.env.BOT_USERNAME}?start=uy` }]],
  });
}

export async function onUpdate(u) {
  if (u.my_chat_member) {
    const m = u.my_chat_member;
    const { group_id } = await getSettings();
    const inside = ['member', 'administrator'].includes(m.new_chat_member.status);
    const was = ['member', 'administrator'].includes(m.old_chat_member.status);
    if (m.chat.type.endsWith('group') && inside && !was) await linkGroup(m.chat, m.from);
    else if (!inside && String(m.chat.id) === group_id) await sql`delete from settings where key in ('group_id', 'group_title')`;
    return;
  }
  const msg = u.message;
  if (!msg) return;
  if (msg.migrate_to_chat_id) {
    await sql`update settings set value = ${String(msg.migrate_to_chat_id)} where key = 'group_id' and value = ${String(msg.chat.id)}`;
    return;
  }
  const text = msg.text || '';
  if (msg.chat.type !== 'private') {
    if (/^\/guruh(@\w+)?\b/i.test(text)) await linkGroup(msg.chat, msg.from);
    return;
  }
  await send(msg.chat.id, "Assalomu alaykum! Men <b>Bilimdon</b>man 🦉\n\nBu yerda farzandingiz bilan birga kunlik topshiriqlarni bajarasiz, baho va izohni ko'rasiz, qiyin mavzularni qayta mashq qilasiz.",
    appButton('Ilovani ochish'));
}

export async function onTeacherUpdate(u) {
  if (u.callback_query) {
    const c = u.callback_query;
    const m = /^ok:(\d+)$/.exec(c.data || '');
    let text = "Bu tugma faqat ustoz uchun";
    if (m && await isTeacher(c.from.id)) {
      const s = await approve(Number(m[1]));
      text = s ? `${s.name} qabul qilindi` : 'Allaqachon qabul qilingan';
      if (c.message) await tg('editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id }, 'teacher').catch(() => {});
    }
    await tg('answerCallbackQuery', { callback_query_id: c.id, text }, 'teacher').catch(() => {});
    return;
  }
  if (u.my_chat_member) {
    const m = u.my_chat_member;
    if (m.chat.type !== 'private' && ['member', 'administrator'].includes(m.new_chat_member.status)) {
      await send(m.chat.id, `Bu bot faqat ustozning shaxsiy chati uchun. Guruhga @${process.env.BOT_USERNAME} ni qo'shing.`, undefined, 'teacher');
      await tg('leaveChat', { chat_id: m.chat.id }, 'teacher').catch(() => {});
    }
    return;
  }
  if (u.message?.chat.type !== 'private') return;
  await send(u.message.chat.id, `Assalomu alaykum! Bu <b>Bilimdon Ustoz</b>: topshiriq tuzish, tekshirish, tahlil va hisobotlar shu yerda.\n\nIlovaga login va parol bilan kiriladi. Ota-ona bo'lsangiz, @${process.env.BOT_USERNAME} ga o'ting.`,
    teacherButton('Ilovani ochish'), 'teacher');
}
