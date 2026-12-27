import bidiFactory from 'bidi-js';

// Text for the PDF, laid out by us instead of by pdfkit's own line wrapper (which puts Arabic words in the
// wrong order and drops the spaces). The Unicode bidirectional algorithm (bidi-js) says which stretches
// of a line read right to left (Arabic) and which left to right (English, numbers); each stretch is then drawn
// on its own, in visual order. pdfkit/fontkit joins the Arabic letters correctly inside a stretch, but only when it is
// given a `features` option (even an empty one): without it a whole Arabic phrase comes out with its words reversed.
const bidi = bidiFactory();
export const hasArabic = (s) => /[\u0600-\u06FF]/.test(String(s ?? ''));

const fontName = (run, bold) => `${hasArabic(run) ? 'ar' : 'en'}${bold ? '-b' : ''}`;

// splits one line into runs of the same direction, in logical order
function runsOf(line) {
  const { levels, paragraphs } = bidi.getEmbeddingLevels(line);
  const base = paragraphs[0]?.level ?? 0;
  const runs = [];
  for (let i = 0; i < line.length; ) {
    const level = levels[i];
    let j = i;
    let chunk = '';
    while (j < line.length && levels[j] === level) {
      const ch = line[j];
      chunk += level % 2 === 1 ? bidi.getMirroredCharacter(ch) || ch : ch;
      j += 1;
    }
    runs.push({ text: chunk, level });
    i = j;
  }
  return { runs, rtl: base % 2 === 1 };
}

// Unicode bidi rule L2: from the highest level down to 1, flip every unbroken stretch of runs at that level or deeper.
// This puts the runs of a line in the order they appear on the page, left to right.
function visualOrder(runs) {
  const out = [...runs];
  const max = Math.max(0, ...out.map((r) => r.level));
  for (let level = max; level >= 1; level -= 1) {
    for (let i = 0; i < out.length; ) {
      if (out[i].level < level) {
        i += 1;
        continue;
      }
      let j = i;
      while (j < out.length && out[j].level >= level) j += 1;
      const flipped = out.slice(i, j).reverse();
      out.splice(i, j - i, ...flipped);
      i = j;
    }
  }
  return out;
}

function runWidth(doc, run, size, bold) {
  return doc.font(fontName(run.text, bold)).fontSize(size).widthOfString(run.text, { features: [] });
}

function lineWidth(doc, line, size, bold) {
  return runsOf(line).runs.reduce((w, r) => w + runWidth(doc, r, size, bold), 0);
}

// Greedy word wrap on the logical text. Returns the lines, each with its direction.
export function wrapLines(doc, value, width, size, bold) {
  const out = [];
  for (const paragraph of String(value ?? '').split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && lineWidth(doc, candidate, size, bold) > width) {
        out.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    out.push(current);
  }
  return out;
}

export const lineHeightFor = (size, arabic) => size * (arabic ? 1.55 : 1.35);

export function heightOfText(doc, value, width, { size = 9, bold = false } = {}) {
  const ar = hasArabic(value);
  return wrapLines(doc, value, width, size, bold).length * lineHeightFor(size, ar);
}

// Draws the text in the box [x, x + width]. Returns the y just below it.
export function drawText(doc, value, x, y, width, { size = 9, bold = false, color = '#000', align } = {}) {
  const ar = hasArabic(value);
  const lines = wrapLines(doc, value, width, size, bold);
  const lh = lineHeightFor(size, ar);
  let cy = y;
  for (const line of lines) {
    if (line) {
      const { runs, rtl } = runsOf(line);
      const visual = visualOrder(runs);
      const total = visual.reduce((w, r) => w + runWidth(doc, r, size, bold), 0);
      const a = align || (rtl ? 'right' : 'left');
      let cx = a === 'right' ? x + width - total : a === 'center' ? x + (width - total) / 2 : x;
      for (const r of visual) {
        doc.font(fontName(r.text, bold)).fontSize(size).fillColor(color).text(r.text, cx, cy, { lineBreak: false, features: [] });
        cx += runWidth(doc, r, size, bold);
      }
    }
    cy += lh;
  }
  return cy;
}
