import { sql, getSettings, setSetting } from './db.js';
import { tg, send, esc, appButton, safeEqual } from './telegram.js';

export async function approve(id) {
  const [s] = await sql`update students set status = 'active' where id = ${id} and status <> 'active' returning name, parent_id`;
  if (s) await send(s.parent_id, `🎉 <b>${esc(s.name)}</b> sinfga qabul qilindi. Endi topshiriqlarni bajarishingiz mumkin.`, appButton('Ilovani ochish'));
  return s;
}

const isTeacher = async (id) => (await sql`select 1 from users where tg_id = ${id} and role = 'teacher'`).length > 0;

async function linkGroup(chat, from) {
  if (!(await isTeacher(from.id))) {
    await send(chat.id, "Bu guruhni faqat sinf ustozi ulay oladi. Ustoz guruhda /guruh deb yozsin.");
    return;
  }
  await setSetting('group_id', chat.id);
  await setSetting('group_title', chat.title || 'Guruh');
  await send(chat.id, `Assalomu alaykum! Men <b>Yordamchi Ustoz</b>man 📚\n\nHar kuni shu yerga topshiriq tashlayman. Ota-onalar, tugmani bosib, farzandingizni ro'yxatdan o'tkazing. Javob va baholar guruhda ko'rinmaydi.`, {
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
  if (u.callback_query) {
    const c = u.callback_query;
    const m = /^ok:(\d+)$/.exec(c.data || '');
    let text = "Bu tugma faqat ustoz uchun";
    if (m && await isTeacher(c.from.id)) {
      const s = await approve(Number(m[1]));
      text = s ? `${s.name} qabul qilindi` : 'Allaqachon qabul qilingan';
      if (c.message) await tg('editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id }).catch(() => {});
    }
    await tg('answerCallbackQuery', { callback_query_id: c.id, text }).catch(() => {});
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
  const claim = /^\/start ustoz_(\w+)$/.exec(text);
  if (claim) {
    const { claim_code } = await getSettings();
    const used = claim_code && safeEqual(claim[1], claim_code)
      && (await sql`delete from settings where key = 'claim_code' and value = ${claim_code} returning key`).length;
    if (!used) {
      await send(msg.chat.id, "Bu havola eskirgan yoki ishlatib bo'lingan. Ustozdan yangi havola so'rang.");
      return;
    }
    const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ');
    await sql`insert into users (tg_id, name, role) values (${msg.from.id}, ${name}, 'teacher')
      on conflict (tg_id) do update set role = 'teacher'`;
    await send(msg.chat.id, `Assalomu alaykum, <b>${esc(name)}</b>! Siz <b>ustoz</b> sifatida ulandingiz.\n\n1. Meni sinf guruhiga qo'shing.\n2. Ilovani ochib, birinchi topshiriqni tayyorlang.\n3. Ota-onalar so'rov yuborganda «Qabul qilish»ni bosing.`, {
      inline_keyboard: [
        [{ text: "➕ Guruhga qo'shish", url: `https://t.me/${process.env.BOT_USERNAME}?startgroup=sinf` }],
        [{ text: '📱 Ilovani ochish', web_app: { url: `${process.env.APP_URL}/` } }],
      ],
    });
    return;
  }
  await send(msg.chat.id, (await isTeacher(msg.from.id))
    ? 'Topshiriq tuzish, tekshirish va hisobotlar ilovada.'
    : "Assalomu alaykum! Bu ilovada ota-ona farzandi bilan birga kunlik topshiriqlarni bajaradi, natija va takrorlash mashqlarini ko'radi.",
  appButton('📱 Ilovani ochish'));
}
