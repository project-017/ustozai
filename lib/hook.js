import { sql, bot, getSettings, setSetting } from './db.js';
import { tg, send, esc, appButton, teacherButton } from './telegram.js';
import { isTeacher } from './auth.js';
import { tellTeachers } from './work.js';

export async function approve(id) {
  const [s] = await sql`update students set status = 'active' where id = ${id} and status <> 'active' returning name, parent_id`;
  if (s) await send(s.parent_id, `🎉 <b>${esc(s.name)}</b> sinfga qabul qilindi. Endi topshiriqlarni bajarishingiz mumkin.`, appButton('Ilovani ochish'));
  return s;
}

// Ustoz bo'lmagan odam yoki anonim admin so'rasa, guruh ustoz tasdig'ini kutadi
async function askGroup(chat, from) {
  if (await isTeacher(from.id)) return linkGroup(chat);
  const { group_id, pending_group } = await getSettings();
  if (group_id === String(chat.id)) return send(chat.id, 'Bu guruh allaqachon ulangan ✅');
  if (group_id) return send(chat.id, "Bot boshqa sinf guruhiga ulangan. Almashtirish uchun ustozning o'zi shu yerda /guruh deb yozsin.");
  const old = pending_group && JSON.parse(pending_group);
  if (!(old?.id === chat.id && Date.now() - old.at < 60_000)) {
    await setSetting('pending_group', JSON.stringify({ id: chat.id, title: chat.title || 'Guruh', at: Date.now() }));
    await tellTeachers(`👥 <b>${esc(chat.title || 'Guruh')}</b> guruhi ulanishni so'rayapti.\n\nBu sizning sinf guruhingiz bo'lsa, tasdiqlang. Topshiriqlar shu guruhga chiqadi.`,
      { inline_keyboard: [[{ text: 'Guruhni ulash', callback_data: `grp:${chat.id}` }]] });
  }
  return send(chat.id, `Ulash so'rovi ustozga yuborildi. Ustoz @${bot().teacher_username} chatida yoki ilovaning «Bugun» sahifasida <b>Guruhni ulash</b> tugmasini bossin.`);
}

export async function linkGroup(chat) {
  await setSetting('group_id', chat.id);
  await sql`delete from settings where key = 'pending_group'`;
  await setSetting('group_title', chat.title || 'Guruh');
  await send(chat.id, `Assalomu alaykum! Men <b>Bilimdon</b>man 🦉\n\nHar kuni shu yerga topshiriq tashlayman. Ota-onalar, tugmani bosib, farzandingizni ro'yxatdan o'tkazing. Javob va baholar guruhda ko'rinmaydi.`, {
    inline_keyboard: [[{ text: "Ro'yxatdan o'tish", url: `https://t.me/${bot().parent_username}?start=uy` }]],
  });
}

export async function confirmGroup(id) {
  const { pending_group } = await getSettings();
  const p = pending_group && JSON.parse(pending_group);
  if (p?.id !== id) return false;
  await linkGroup(p);
  return true;
}

export async function onUpdate(u) {
  if (u.my_chat_member) {
    const m = u.my_chat_member;
    const { group_id } = await getSettings();
    const inside = ['member', 'administrator'].includes(m.new_chat_member.status);
    const was = ['member', 'administrator'].includes(m.old_chat_member.status);
    if (m.chat.type.endsWith('group') && inside && !was) await askGroup(m.chat, m.from);
    else if (!inside) {
      await sql`delete from settings where key = 'pending_group' and (value::json->>'id') = ${String(m.chat.id)}`;
      if (String(m.chat.id) === group_id) await sql`delete from settings where key in ('group_id', 'group_title')`;
    }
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
    if (/^\/guruh(@\w+)?\b/i.test(text)) await askGroup(msg.chat, msg.from);
    return;
  }
  if (/^\/farzand\b/i.test(text)) {
    await send(msg.chat.id, "Yana bir farzandingiz shu sinfda o'qisa, uni ham qo'shing.", appButton("Farzand qo'shish", '?v=yangi'));
    return;
  }
  if (/^\/ai\b/i.test(text)) {
    const [x] = await sql`update users set ai_ok = not ai_ok where tg_id = ${msg.from.id} and consent_at is not null returning ai_ok`;
    await send(msg.chat.id, !x ? "Avval ilovada ro'yxatdan o'ting." : x.ai_ok
      ? "Yoqildi: yozma ishlarni sun'iy intellekt (Google Gemini) tekshiradi. O'chirish uchun yana /ai deb yozing."
      : "O'chirildi: yozma ishlarni faqat ustoz tekshiradi. Yoqish uchun yana /ai deb yozing.", x ? undefined : appButton('Ilovani ochish'));
    return;
  }
  if (bot().lock) { await send(msg.chat.id, 'Bot vaqtincha to\'xtatilgan. Sinf rahbaringizga murojaat qiling.'); return; }
  await send(msg.chat.id, "Assalomu alaykum! Men <b>Bilimdon</b>man 🦉\n\nBu yerda farzandingiz bilan birga kunlik topshiriqlarni bajarasiz, baho va izohni ko'rasiz, qiyin mavzularni qayta mashq qilasiz.",
    appButton('Ilovani ochish'));
}

export async function onTeacherUpdate(u) {
  if (u.callback_query) {
    const c = u.callback_query;
    const m = /^ok:(\d+)$/.exec(c.data || ''), g = /^grp:(-\d+)$/.exec(c.data || '');
    let text = "Bu tugma faqat ustoz uchun";
    if (m && await isTeacher(c.from.id)) {
      const s = await approve(Number(m[1]));
      text = s ? `${s.name} qabul qilindi` : 'Allaqachon qabul qilingan';
      if (c.message) await tg('editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id }, 'teacher').catch(() => {});
    }
    if (g && await isTeacher(c.from.id)) {
      text = (await confirmGroup(Number(g[1]))) ? 'Guruh ulandi' : "So'rov eskirgan. Guruhda /guruh deb qayta yozing.";
      if (c.message) await tg('editMessageReplyMarkup', { chat_id: c.message.chat.id, message_id: c.message.message_id }, 'teacher').catch(() => {});
    }
    await tg('answerCallbackQuery', { callback_query_id: c.id, text }, 'teacher').catch(() => {});
    return;
  }
  if (u.my_chat_member) {
    const m = u.my_chat_member;
    if (m.chat.type !== 'private' && ['member', 'administrator'].includes(m.new_chat_member.status)) {
      await send(m.chat.id, `Bu bot faqat ustozning shaxsiy chati uchun. Guruhga @${bot().parent_username} ni qo'shing.`, undefined, 'teacher');
      await tg('leaveChat', { chat_id: m.chat.id }, 'teacher').catch(() => {});
    }
    return;
  }
  if (u.message?.chat.type !== 'private') return;
  await send(u.message.chat.id, `Assalomu alaykum! Bu <b>Bilimdon Ustoz</b>: topshiriq tuzish, tekshirish, tahlil va hisobotlar shu yerda.\n\nIlovaga login va parol bilan kiriladi. Ota-ona bo'lsangiz, @${bot().parent_username} ga o'ting.`,
    teacherButton('Ilovani ochish'), 'teacher');
}
