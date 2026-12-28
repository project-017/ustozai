// Sertifikatni canvas'da chizadi. Ustoz ham, ota-ona ilovasi ham shu bitta fayldan foydalanadi. Asosiy o'lcham: A4 yotiq, 2000×1414.
export const W = 2000, H = 1414;
const SERIF = '"Cert Serif"', HAND = '"Cert Hand"', SANS = '"Cert Sans"';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212', EXT = 'U+0100-02BA,U+1E00-1E9F', CYR = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
let fonts;
const loadFonts = () => (fonts ??= Promise.all([
  ['Cert Serif', 'playfair-display', '-700-normal', '700'], ['Cert Hand', 'marck-script', '-400-normal', '400'], ['Cert Sans', 'onest', '-wght-normal', '100 900'],
].flatMap(([name, file, end, weight]) => [['latin', LATIN], ['latin-ext', EXT], ['cyrillic', CYR]].map(([part, unicodeRange]) => {
  const f = new FontFace(name, `url(/fonts/${file}-${part}${end}.woff2)`, { weight, unicodeRange });
  document.fonts.add(f);
  return f.load();
}))).catch((e) => { fonts = null; throw e; }));

// O'zbekcha belgilar: o‘ g‘ va tutuq belgisi ’
export const typo = (s) => String(s ?? '').replace(/([oOgG])[ʻʼ‘’`´']/g, '$1‘').replace(/[ʻʼ`´']/g, '’').replace(/"\s*([^"]*?)\s*"/g, '«$1»');
const TAU = Math.PI * 2;
const seeded = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const circle = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); };
const poly = (c, pts, fill) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); };
const star = (c, x, y, R, r, n, fill, turn = -Math.PI / 2) => poly(c, Array.from({ length: n * 2 }, (_, i) => { const a = turn + i * Math.PI / n, k = i % 2 ? r : R; return [x + Math.cos(a) * k, y + Math.sin(a) * k]; }), fill);
const fill = (c, stops, x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); c.fillStyle = g; c.fillRect(0, 0, W, H); };

function owl(c, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size / 182, size / 182); c.translate(-20, -10);
  const p = (d, f) => { c.fillStyle = f; c.fill(new Path2D(d)); }, l = (d, s, w) => { c.strokeStyle = s; c.lineWidth = w; c.lineCap = 'round'; c.stroke(new Path2D(d)); };
  p('M50 62 Q40 40 46 26 Q62 34 78 44 Q100 38 122 44 Q138 34 154 26 Q160 40 150 62 Q164 84 162 118 Q160 176 100 178 Q40 176 38 118 Q36 84 50 62Z', '#FFC24B');
  p('M39 112 Q24 134 40 160 Q54 156 56 130Z M161 112 Q176 134 160 160 Q146 156 144 130Z', '#EFA62A');
  c.beginPath(); c.ellipse(100, 142, 38, 34, 0, 0, TAU); c.fillStyle = '#FFF1CF'; c.fill();
  l('M93 160q7 8 14 0', '#F0B24A', 4);
  for (const [a, b, r, f] of [[76, 92, 26, '#fff'], [124, 92, 26, '#fff'], [79, 93, 15, '#16264F'], [121, 93, 15, '#16264F'], [84, 87, 5, '#fff'], [126, 87, 5, '#fff']]) circle(c, a, b, r, f);
  p('M91 106 Q100 100 109 106 L100 122Z', '#E2523F'); l('M80 177v8M90 178v8M110 178v8M120 177v8', '#E2523F', 6);
  p('M52 122 Q100 146 148 122 L150 134 Q100 160 50 134Z', '#E2523F'); p('M118 142 L134 137 L140 172 L122 174Z', '#C9402F');
  c.restore();
}

const MEDAL = { 1: ['#f6cf5b', '#c8922a', '#5a3a05'], 2: ['#e3e8ec', '#98a4ae', '#2f3a44'], 3: ['#eab184', '#b06a37', '#4a240b'] };
// Lentali nishon: o'rin bo'lsa raqam, bo'lmasa yulduz
function rosette(c, x, y, r, place, [light, dark, ink], ribbon) {
  for (const s of [-1, 1]) poly(c, [[x + s * r * .12, y], [x + s * r * .78, y + r * .3], [x + s * r * .92, y + r * 1.75], [x + s * r * .56, y + r * 1.5], [x + s * r * .26, y + r * 1.82]], ribbon);
  star(c, x, y, r, r * .9, 28, dark); circle(c, x, y, r * .82, light); circle(c, x, y, r * .74, dark); circle(c, x, y, r * .7, light);
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (place) {
    c.font = `700 ${r * .84}px ${SERIF}`; c.fillText(String(place), x, y + r * .2);
    c.font = `700 ${r * .23}px ${SANS}`; c.fillText('o‘rin', x, y + r * .5);
  } else star(c, x, y, r * .46, r * .19, 5, ink);
}

const wrap = (c, text, w) => { const out = []; for (const part of text.split('\n')) { let line = ''; for (const word of part.split(/\s+/)) { const t = line ? `${line} ${word}` : word; if (line && c.measureText(t).width > w) { out.push(line); line = word; } else line = t; } out.push(line); } return out; };
// Matn joyga sig'maguncha kichraytiriladi
function line(c, text, x, y, w, size, font, color) {
  if (!text) return;
  let s = size; do { c.font = font(s); s -= 2; } while (c.measureText(text).width > w && s > 16);
  c.fillStyle = color; c.fillText(text, x, y);
}

function write(c, d, o) {
  const { x = W / 2, align = 'center', w = 1420, dy = 0, ink, soft, title, accent, foot = 1205, footInk = ink, footSoft = soft, name = HAND, nameSize = 138, head = SERIF, headWeight = 700, rule = accent } = o;
  const center = align === 'center', left = center ? x - w / 2 : x;
  c.textAlign = align; c.textBaseline = 'alphabetic';
  line(c, typo(d.school), x, 232 + dy, w, 36, (s) => `600 ${s}px ${SANS}`, soft);
  line(c, typo(d.doc).toUpperCase(), x, 372 + dy, w, 132, (s) => `${headWeight} ${s}px ${head}`, title);
  line(c, typo(d.award), x, 452 + dy, w, 48, (s) => `600 ${s}px ${SANS}`, accent);
  line(c, typo(d.name), x, 640 + dy, w, nameSize, (s) => `${name === SANS ? 700 : 400} ${s}px ${name}`, ink);
  c.fillStyle = rule; c.fillRect(center ? x - 330 : left, 684 + dy, 660, 4);
  line(c, d.cls && `${typo(d.cls)} o‘quvchisi`, x, 748 + dy, w, 38, (s) => `500 ${s}px ${SANS}`, soft);
  let size = 44, rows; do { c.font = `400 ${size}px ${SANS}`; rows = wrap(c, typo(d.text), w - 60); size -= 2; } while (rows.length * size * 1.45 > (o.maxText || 225) && size > 22);
  c.fillStyle = ink; rows.forEach((r, i) => c.fillText(r, x, 834 + dy + i * (size + 2) * 1.4));
  // Sana va imzo joyi
  const fw = 430, a = o.footLeft ?? 190, b = o.footRight ?? W - 190 - fw;
  c.fillStyle = footSoft; c.fillRect(a, foot, fw, 3); c.fillRect(b, foot, fw, 3);
  c.textAlign = 'center';
  line(c, d.date.split('-').reverse().join('.'), a + fw / 2, foot - 18, fw, 40, (s) => `600 ${s}px ${SANS}`, footInk);
  line(c, 'Sana', a + fw / 2, foot + 40, fw, 28, (s) => `400 ${s}px ${SANS}`, footSoft);
  line(c, typo(d.signer), b + fw / 2, foot + 44, fw, 34, (s) => `600 ${s}px ${SANS}`, footInk);
  line(c, 'Ustoz imzosi', b + fw / 2, foot + 82, fw, 26, (s) => `400 ${s}px ${SANS}`, footSoft);
}
const medal = (d, other) => MEDAL[d.place] || other;

export const TEMPLATES = {
  klassik: { name: 'Klassik', draw(c, d) {
    c.fillStyle = '#fbf7ec'; c.fillRect(0, 0, W, H);
    // Himoya naqshi: hujjat qog'ozidagi kabi ingichka to'lqinli halqalar
    c.lineWidth = 1.6; c.strokeStyle = 'rgba(176,132,47,.2)';
    for (let k = 0; k < 14; k++) { c.beginPath(); for (let i = 0; i <= 360; i++) { const a = i * TAU / 360, r = 330 + 110 * Math.sin(a * 12 + k * .45); c.lineTo(W / 2 + Math.cos(a) * r * 1.45, 690 + Math.sin(a) * r); } c.stroke(); }
    const frame = (m, n, w, col) => { c.beginPath(); c.moveTo(m + n, m); c.lineTo(W - m - n, m); c.arc(W - m, m, n, Math.PI, Math.PI / 2, true); c.lineTo(W - m, H - m - n); c.arc(W - m, H - m, n, -Math.PI / 2, Math.PI, true); c.lineTo(m + n, H - m); c.arc(m, H - m, n, 0, -Math.PI / 2, true); c.lineTo(m, m + n); c.arc(m, m, n, Math.PI / 2, 0, true); c.closePath(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
    frame(48, 92, 16, '#1d2f5c'); frame(76, 92, 5, '#b0842f'); frame(92, 92, 2, '#b0842f');
    for (const [x, y] of [[82, 82], [W - 82, 82], [82, H - 82], [W - 82, H - 82]]) { star(c, x, y, 42, 17, 8, '#b0842f'); circle(c, x, y, 9, '#fbf7ec'); }
    write(c, d, { ink: '#1a2443', soft: '#5b6076', title: '#1d2f5c', accent: '#8a6214', rule: '#b0842f' });
    rosette(c, W / 2, 1120, 100, d.place, medal(d, MEDAL[1]), '#8f2330');
  } },
  milliy: { name: 'Milliy naqsh', draw(c, d) {
    c.fillStyle = '#0e6f78'; c.fillRect(0, 0, W, H);
    const tile = (x, y, s, h) => {
      c.save(); c.translate(x + s / 2, y + h / 2); c.scale(1, h / s);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) poly(c, [[a * s / 2, b * s / 2], [a * s * .2, b * s / 2], [a * s / 2, b * s * .2]], '#e0b04a');
      star(c, 0, 0, s * .48, s * .36, 8, '#f7f3e6'); star(c, 0, 0, s * .4, s * .3, 8, '#17408b'); star(c, 0, 0, s * .22, s * .1, 8, '#e0b04a'); circle(c, 0, 0, s * .06, '#a92f2a'); c.restore();
    };
    const s = 100, h = H / 14;
    for (let i = 0; i < 20; i++) { tile(i * s, 0, s, h); tile(i * s, H - h, s, h); }
    for (let j = 1; j < 13; j++) { tile(0, j * h, s, h); tile(W - s, j * h, s, h); }
    c.fillStyle = '#e0b04a'; c.fillRect(100, h, W - 200, H - 2 * h); c.fillStyle = '#fdfaf0'; c.fillRect(110, h + 10, W - 220, H - 2 * h - 20);
    // Peshtoq (ravoq) chizig'i
    c.beginPath(); c.moveTo(150, H - h - 50); c.lineTo(150, 470); c.bezierCurveTo(150, 250, 420, 178, W / 2, 142); c.bezierCurveTo(W - 420, 178, W - 150, 250, W - 150, 470); c.lineTo(W - 150, H - h - 50); c.closePath();
    c.fillStyle = '#eef6f3'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#0e6f78'; c.stroke();
    write(c, d, { w: 1340, dy: 10, maxText: 180, ink: '#12305f', soft: '#4c6670', title: '#0e6f78', accent: '#a92f2a', rule: '#e0b04a', foot: 1150, footLeft: 215, footRight: W - 215 - 430 });
    rosette(c, W / 2, 1122, 92, d.place, medal(d, ['#f2ca63', '#17408b', '#12305f']), '#17408b');
  } },
  qish: { name: 'Qish ertagi', draw(c, d) {
    fill(c, ['#14245a', '#27468f', '#5a83c4']);
    const r = seeded(7); c.beginPath(); c.arc(1730, 235, 105, -2.2, 2.3); c.arc(1682, 222, 96, 1.75, -1.55, true); c.closePath(); c.fillStyle = '#fff3cf'; c.fill();
    for (let i = 0; i < 170; i++) { const x = r() * W, y = r() * 1080, s = 2 + r() * 6; c.globalAlpha = x > 380 && x < 1600 && y > 180 && y < 1000 ? .1 : .4 + r() * .55; circle(c, x, y, s, '#fff'); } c.globalAlpha = 1;
    const fir = (x, y, s, col) => { for (let k = 0; k < 3; k++) { const t = y - s * (.55 + k * .42), w = s * (.62 - k * .15); poly(c, [[x, t - s * .62], [x + w, t + s * .12], [x - w, t + s * .12]], col); poly(c, [[x, t - s * .62], [x + w * .42, t - s * .3], [x, t - s * .36], [x - w * .42, t - s * .3]], '#fff'); } };
    fir(1800, 1150, 210, '#17554a'); fir(1640, 1140, 130, '#1f6d5e'); fir(110, 1150, 150, '#1f6d5e');
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 1100); c.bezierCurveTo(400, 1010, 760, 1130, 1080, 1075); c.bezierCurveTo(1400, 1020, 1700, 1130, W, 1060); c.lineTo(W, H); c.lineTo(0, H); c.fill();
    c.fillStyle = '#e4edf9'; c.beginPath(); c.moveTo(0, 1360); c.bezierCurveTo(500, 1290, 1200, 1400, W, 1320); c.lineTo(W, H); c.lineTo(0, H); c.fill();
    owl(c, 215, 868, 210);
    write(c, d, { w: 1180, dy: -28, ink: '#fff', soft: '#cfdcf5', title: '#ffd36b', accent: '#fff', rule: '#ffd36b', foot: 1255, footInk: '#16264f', footSoft: '#5a6b93' });
    rosette(c, W / 2, 1160, 102, d.place, medal(d, ['#ffd36b', '#d9992a', '#16264f']), '#c4372a');
  } },
  qalam: { name: 'Rangli qalamlar', draw(c, d) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#dbe7f5'; c.lineWidth = 2; for (let y = 47; y < H; y += 47) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } for (let x = 47; x < W; x += 47) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    [['#e2473b', 800], ['#f39a1f', 690], ['#f7cb2d', 760], ['#38a169', 640], ['#2b7fd4', 720], ['#7a4fc0', 830]].forEach(([col, y], i) => {
      const x = 1376 + i * 98, w = 90;
      poly(c, [[x, y + 130], [x + w / 2, y], [x + w, y + 130]], '#f3d3a4'); poly(c, [[x + w * .33, y + 44], [x + w / 2, y], [x + w * .67, y + 44]], col);
      c.fillStyle = col; c.fillRect(x, y + 124, w, H); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x + w * .3, y + 124, w * .4, H);
    });
    c.fillStyle = '#e2473b'; c.fillRect(94, 0, 5, H);
    write(c, d, { x: 160, align: 'left', w: 1130, ink: '#1c2440', soft: '#5a6480', title: '#2b6cc0', accent: '#c4372a', rule: '#f7cb2d', head: SANS, headWeight: 800, footLeft: 160, footRight: 760 });
    rosette(c, 1670, 325, 165, d.place, medal(d, ['#f7cb2d', '#e08a12', '#5a3a05']), '#2b7fd4');
  } },
  kosmos: { name: 'Kosmos', draw(c, d) {
    fill(c, ['#0b2a3c', '#0d4150', '#16606a'], 0, 0, W, H);
    const r = seeded(21); for (let i = 0; i < 230; i++) { const x = r() * W, y = r() * H; c.globalAlpha = x < 1330 && y > 180 && y < 1300 ? .12 : .35 + r() * .65; circle(c, x, y, 1 + r() * 3.6, '#fff'); } c.globalAlpha = 1;
    c.save(); c.translate(1640, 430); c.rotate(-.35); circle(c, 0, 0, 190, '#f2836b'); c.save(); c.beginPath(); c.arc(0, 0, 190, 0, TAU); c.clip(); c.fillStyle = '#e2664f'; c.fillRect(-200, -70, 400, 42); c.fillRect(-200, 40, 400, 70); c.fillStyle = '#f9ab91'; c.fillRect(-200, -130, 400, 22); c.restore();
    c.lineWidth = 26; c.strokeStyle = '#ffd98a'; c.beginPath(); c.ellipse(0, 0, 310, 74, 0, -.12, Math.PI + .12); c.stroke(); c.restore();
    circle(c, 1390, 165, 44, '#cfe6e3'); circle(c, 1378, 155, 10, '#a9cbc8'); circle(c, 1405, 178, 7, '#a9cbc8');
    // Raketa
    c.save(); c.translate(1420, 830); c.rotate(.5); poly(c, [[-34, 110], [0, 235], [34, 110]], '#ffb52e'); poly(c, [[-17, 110], [0, 180], [17, 110]], '#fff1c4'); poly(c, [[-52, 40], [-104, 130], [-46, 112]], '#e2523f'); poly(c, [[52, 40], [104, 130], [46, 112]], '#e2523f');
    c.fillStyle = '#f4f7f8'; c.fill(new Path2D('M0 -170 C70 -90 70 40 46 114 L-46 114 C-70 40 -70 -90 0 -170Z')); c.fillStyle = '#e2523f'; c.fill(new Path2D('M0 -170 C30 -136 47 -98 55 -62 L-55 -62 C-47 -98 -30 -136 0 -170Z')); circle(c, 0, 0, 32, '#16606a'); circle(c, 0, 0, 23, '#9fe0e6'); c.restore();
    write(c, d, { x: 150, align: 'left', w: 1130, ink: '#fff', soft: '#b5d6d8', title: '#ffd98a', accent: '#ffb8a4', rule: '#f2836b', name: SANS, nameSize: 104, head: SANS, headWeight: 800, footLeft: 150, footRight: 740 });
    rosette(c, 1690, 985, 150, d.place, medal(d, ['#ffd98a', '#e09a2a', '#0b2a3c']), '#e2523f');
  } },
  lola: { name: 'Lolazor', draw(c, d) {
    fill(c, ['#fffdf6', '#fdf3ea', '#e6f2d8']);
    circle(c, 1700, 215, 120, '#ffdf8e'); circle(c, 1700, 215, 88, '#ffcf5a');
    c.fillStyle = '#cfe5b4'; c.beginPath(); c.moveTo(0, 1210); c.bezierCurveTo(420, 1120, 780, 1240, 1150, 1180); c.bezierCurveTo(1500, 1120, 1760, 1210, W, 1150); c.lineTo(W, H); c.lineTo(0, H); c.fill();
    const r = seeded(4);
    const tulip = (x, y, s, col, dark) => { c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 9; c.strokeStyle = '#4c8a3c'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 260); c.stroke(); c.fillStyle = '#62a34d'; c.fill(new Path2D('M0 220 C-70 180 -78 90 -66 60 C-30 100 -4 150 0 220Z M0 230 C60 200 76 130 70 95 C32 125 6 170 0 230Z')); c.fillStyle = dark; c.fill(new Path2D('M0 -96 C34 -66 40 -20 0 14 C-40 -20 -34 -66 0 -96Z')); c.fillStyle = col; c.fill(new Path2D('M-50 -84 C-20 -66 0 -40 0 16 C-44 16 -66 -24 -50 -84Z M50 -84 C20 -66 0 -40 0 16 C44 16 66 -24 50 -84Z')); c.restore(); };
    for (let i = 0; i < 19; i++) { const [a, b] = [['#e2473b', '#b92f28'], ['#f28a2e', '#cc6715'], ['#e8628c', '#bf4169']][i % 3]; tulip(50 + i * 106, 1318 + r() * 34, .62 + r() * .2, a, b); }
    write(c, d, { dy: -62, ink: '#2d3a24', soft: '#66735a', title: '#c4372a', accent: '#3f7d34', rule: '#f28a2e', foot: 1070 });
    rosette(c, W / 2, 1025, 92, d.place, medal(d, ['#ffcf5a', '#d98e1c', '#5a3a05']), '#3f7d34');
  } },
};

// d: { template, doc, award, text, name, cls, school, signer, date, place }
export async function drawCert(canvas, d, width = 1000) {
  await loadFonts();
  canvas.width = width; canvas.height = Math.round(width * H / W);
  const c = canvas.getContext('2d'); c.scale(width / W, width / W);
  (TEMPLATES[d.template] || TEMPLATES.klassik).draw(c, d);
  return canvas;
}
export async function certJpg(d) {
  const c = await drawCert(document.createElement('canvas'), d, W);
  for (const q of [.92, .86, .78, .66]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 1_150_000) return u; }
  throw new Error("Rasm tayyorlab bo'lmadi");
}

export const DOCS = ['Sertifikat', 'Diplom', 'Faxriy yorliq', 'Tashakkurnoma'];
export const AWARDS = [
  ["A'lochi o'quvchi", ["O'qishdagi a'lo natijalari va bilimga chanqoqligi uchun taqdirlanadi.", "Barcha fanlardan yuqori natija ko'rsatgani va sinfdoshlariga o'rnak bo'lgani uchun taqdirlanadi.", "Tirishqoqligi, mehnatsevarligi va a'lo baholari uchun taqdirlanadi. Kelgusi o'qishlariga omad tilaymiz!"]],
  ['Matematika bilimdoni', ["Matematika fanidan ko'rsatgan a'lo bilimi va aniq fikrlashi uchun taqdirlanadi.", "Masala va misollarni tez, to'g'ri yechgani uchun taqdirlanadi.", "Murakkab masalalarga qiziqishi va mustaqil izlanishi uchun taqdirlanadi."]],
  ['Ona tili bilimdoni', ["Ona tili fanidan a'lo bilimi va chiroyli nutqi uchun taqdirlanadi.", "Savodli yozuvi va boy so'z boyligi uchun taqdirlanadi.", "Ona tilimizga bo'lgan mehri va yozma ishlardagi yutuqlari uchun taqdirlanadi."]],
  ['Eng yaxshi kitobxon', ["Kitobga mehri va mutolaadagi faolligi uchun taqdirlanadi.", "Ko'p kitob o'qib, o'qiganlarini mazmunli so'zlab bergani uchun taqdirlanadi.", "Ifodali o'qishi va kitobxonlikda tengdoshlariga o'rnak bo'lgani uchun taqdirlanadi."]],
  ['Tabiat bilimdoni', ["Tabiiy fanlardan chuqur bilimi va qiziquvchanligi uchun taqdirlanadi.", "Kuzatuvchanligi va tabiatga g'amxo'rligi uchun taqdirlanadi."]],
  ['Ingliz tili bilimdoni', ["Ingliz tilini o'rganishdagi yutuqlari uchun taqdirlanadi.", "Ingliz tilida dadil so'zlashgani va so'z boyligini oshirgani uchun taqdirlanadi."]],
  ["Eng faol o'quvchi", ["Darslardagi faolligi va tashabbuskorligi uchun taqdirlanadi.", "Barcha topshiriqlarda faol qatnashgani va sinf hayotiga qo'shgan hissasi uchun taqdirlanadi."]],
  ["Eng katta o'sish", ["Qisqa vaqt ichida natijasini sezilarli oshirgani uchun taqdirlanadi.", "Qiyinchilikdan cho'chimay, o'z ustida tinmay ishlagani uchun taqdirlanadi."]],
  ["Mas'uliyatli o'quvchi", ["Topshiriqlarni o'z vaqtida va sifatli bajargani uchun taqdirlanadi.", "Intizomi, tartibliligi va so'zining ustidan chiqqani uchun taqdirlanadi."]],
  ['Namunali xulq', ["Odobi, kattalarga hurmati va namunali xulqi uchun taqdirlanadi.", "Do'stlariga mehribonligi va doim yordamga tayyorligi uchun taqdirlanadi."]],
  ["Ijodkor o'quvchi", ["Ijodiy yondashuvi va go'zal ishlari uchun taqdirlanadi.", "Rasm va qo'l mehnatidagi iqtidori uchun taqdirlanadi."]],
  ['Zukko va topqir', ["Mantiqiy fikrlashi, zukkoligi va topqirligi uchun taqdirlanadi.", "Aql o'yinlarida ko'rsatgan yuqori natijasi uchun taqdirlanadi."]],
  ["Qishki ta'til faoli", ["Qishki ta'til davrida topshiriqlarni muntazam bajarib, bilimini mustahkamlagani uchun taqdirlanadi.", "Uyda ham o'qishdan to'xtamay, ta'tilni foydali o'tkazgani uchun taqdirlanadi."]],
];
