// A4 points. Both platforms paint the same vector layout with native text shaping.
// Rows have a fixed height. Native labels shrink to fit their own bounds.
const ink = '#12344A';
const teal = '#08697A';
const mint = '#E1F5EE';
const gold = '#FFC554';
const muted = '#52697A';
const paper = '#F2F7F8';
const white = '#FFFFFF';
const left = 36;
const width = 523;
const bottom = 777;

export function createLayout({ name, age, end, start, language, incomplete }, t, date) {
  const rtl = language === 'ur';
  const pages = [];
  const range = date(start) + '  –  ' + date(end);
  let page;
  let y;
  const box = (x, top, w, h, color, radius = 0) =>
    page.push([0, rtl ? 595 - x - w : x, top, w, h, color, radius]);
  function text(value, x, top, w, h, size, color = ink, bold = false, align = 0) {
    const clean = String(value ?? '—').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
    page.push([1, rtl ? 595 - x - w : x, top, w, h, color, size, bold, rtl ? 2 - align : align, clean]);
  }

  function newPage() {
    page = [];
    pages.push(page);
    box(0, 0, 595, 5, teal);
    box(465, 0, 130, 5, gold);
    page.push([2, rtl ? 521 : left, 25, 38, 38]);
    text('Silent Screen', 84, 21, 242, 28, 17, ink, true);
    text(t.private, 84, 44, 250, 22, 8, muted, true);
    text(range, 334, 21, 225, 25, 11, teal, true, 2);
    text(t.issued + '  ·  ' + date(end), 334, 45, 225, 21, 8.5, muted, false, 2);
    if (pages.length === 1) {
      box(left, 83, width, 106, teal, 18);
      box(451, 100, 88, 72, '#13798A', 24);
      [19, 43, 28, 12].forEach((h, i) => box(469 + i * 15, 136 - h / 2, 8, h, i === 1 ? gold : white, 4));
      text(t.title, 57, 92, 382, 49, 24, white, true);
      text([name, age && age + ' ' + t.years].filter(Boolean).join('   ·   '), 57, 137, 380, 39, 15, '#DBF8F3', true);
      y = 203;
      if (incomplete) {
        box(left, y, width, 32, '#FFF2D7', 8);
        text(t.incomplete, 48, y, 500, 32, 9.6, '#805017', true);
        y += 44;
      }
    } else {
      box(left, 78, width, 35, paper, 8);
      text(name, 48, 78, 270, 35, 12, teal, true);
      text(t.title, 321, 78, 226, 35, 11, muted, true, 2);
      y = 128;
    }
  }

  function reserve(height) {
    if (y + height > bottom) newPage();
  }
  function heading(label, follow = 42) {
    reserve(42 + follow);
    box(left, y + 11, 4, 19, gold, 2);
    text(label, 49, y, 510, 40, 14.5, ink, true);
    y += 42;
  }
  function note(label) {
    reserve(32);
    text(label, left, y, width, 27, 9.7, muted);
    y += 32;
  }
  function tiles(values) {
    reserve(84);
    const w = (width + 8) / values.length - 8;
    values.forEach(([label, value], i) => {
      const x = left + (w + 8) * i;
      box(x, y, w, 71, i === 0 ? mint : paper, 12);
      text(label, x + 10, y + 4, w - 20, 25, 9.3, muted, true);
      text(value, x + 10, y + 27, w - 20, 38, 17, i === 0 ? teal : ink, true);
    });
    y += 84;
  }
  function bars(rows) {
    reserve(34 * rows.length + 8);
    for (const [label, share, value, color = teal] of rows) {
      text(label, left, y, 155, 33, 10, ink, true);
      box(206, y + 13, 220, 7, '#E5EEF0', 3.5);
      if (share > 0) box(206, y + 13, 220 * Math.min(1, share), 7, color, 3.5);
      text(value, 432, y, 127, 33, 10, ink, true, 2);
      y += 34;
    }
    y += 8;
  }
  function chart(days) {
    const peak = Math.max(0, ...days.map((d) => d.minutes));
    const high = days.findIndex((d) => d.minutes === peak);
    heading(t.rhythm + '   ·   ' + t.minutes, 135);
    box(left, y, width, 122, paper, 12);
    const step = 493 / days.length;
    days.forEach(({ minutes, at }, i) => {
      const x = 51 + step * i;
      const h = peak ? 62 * minutes / peak : 0;
      const w = Math.min(32, step * 0.67);
      if (minutes) box(x + (step - w) / 2, y + 87 - h, w, h, minutes === peak ? '#D99016' : teal, Math.min(3, w / 2));
      if (days.length <= 15 || i % Math.ceil(days.length / 8) === 0) {
        const tick = days.length <= 15 ? step : 32;
        text(new Date(at).getDate(), x + (step - tick) / 2, y + 89, tick, 21, 8.6, muted, true, 1);
      }
      if (minutes && (days.length <= 15 || i === high)) {
        const tick = Math.max(32, step);
        text(minutes < 0.1 ? '<0.1' : Math.round(minutes * 10) / 10,
          x + (step - tick) / 2, y + 67 - h, tick, 19, 8.5, ink, true, 1);
      }
    });
    box(51, y + 87, 493, 1, '#BDCFD5');
    y += 135;
  }
  function table(title, columns, rows, explanation) {
    const rowHeight = 33;
    function paint(values, i) {
      const header = i < 0;
      box(left, y, width, rowHeight, header ? '#DFF1F1' : i % 2 ? paper : white, header ? 6 : 0);
      let x = left;
      columns.forEach(([, weight], j) => {
        const w = width * weight / 100;
        text(values[j], x + 6, y, w - 12, rowHeight, header ? 9.3 : 10.2,
          header ? teal : j === 0 ? ink : muted, header || j === 0, j ? 1 : 0);
        x += w;
      });
      y += rowHeight;
    }
    function startTable(continued) {
      heading(title + (continued ? '   ·   ' + t.continued : ''), rowHeight * 2 + (explanation && !continued ? 32 : 0));
      if (explanation && !continued) note(explanation);
      paint(columns.map(([name]) => name), -1);
    }
    if (!rows.length) { heading(title); note(explanation || t.noData); return; }
    startTable(false);
    rows.forEach((row, i) => {
      if (y + rowHeight > bottom) { newPage(); startTable(true); }
      paint(row, i);
    });
    y += 12;
  }
  newPage();
  return { heading, note, tiles, bars, chart, table, finish() {
    pages.forEach((p, i) => {
      page = p;
      box(left, 791, width, 1, '#D9E7EA');
      text(t.note, left, 796, 440, 29, 8.6, muted);
      text((i + 1) + '  /  ' + pages.length, 479, 796, 80, 29, 9.5, teal, true, 2);
    });
    return pages;
  } };
}
