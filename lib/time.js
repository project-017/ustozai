// O'zbekiston vaqti: UTC+5, yozgi vaqt yo'q.
const OFFSET = 5 * 3600e3;
export const tkDate = (d = new Date()) => new Date(+d + OFFSET).toISOString().slice(0, 10);
export const tkTime = (d = new Date()) => new Date(+d + OFFSET).toISOString().slice(11, 16);
export const tkAt = (date, time) => new Date(`${date}T${time}:00+05:00`);
export const addDays = (d, n) => new Date(+d + n * 864e5);
export const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(tkAt(s, '00:00'));
export const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
