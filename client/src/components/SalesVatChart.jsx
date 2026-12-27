import { useMemo, useRef, useState } from 'react';
import { Bi } from './Bilingual.jsx';
import { useLang } from '../context/LanguageContext.jsx';

const WIDTH = 760;
const HEIGHT = 276;
const PAD_LEFT = 44;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 44; // two lines: the month in English and in Arabic

const SALES_COLOR = '#6338cf'; // brand purple — primary series, solid + filled area
const VAT_COLOR = '#a78bfa'; // lighter purple — secondary series, dashed line only (no fill)

function niceMax(max) {
  if (max <= 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const normalized = max / magnitude;
  let step;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 5) step = 5;
  else step = 10;
  return step * magnitude;
}

function formatK(value) {
  if (value === 0) return '0';
  // small figures (a new company's first invoices) stay whole numbers, not "0k"
  if (Math.abs(value) < 1000) return String(Math.round(value));
  return `${Number((value / 1000).toFixed(1))}k`;
}

function smoothPath(points) {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]},${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const mx = (x0 + x1) / 2;
    d += ` C ${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

export default function SalesVatChart({ months, sales, vat }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const svgRef = useRef(null);

  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const maxVal = useMemo(() => niceMax(Math.max(...sales, ...vat) * 1.15), [sales, vat]);
  const gridSteps = 4;

  const xFor = (i) => PAD_LEFT + (i / (months.length - 1)) * plotW;
  const yFor = (v) => PAD_TOP + plotH - (v / maxVal) * plotH;

  const salesPoints = sales.map((v, i) => [xFor(i), yFor(v)]);
  const vatPoints = vat.map((v, i) => [xFor(i), yFor(v)]);

  const areaPath = `${smoothPath(salesPoints)} L ${xFor(months.length - 1)},${PAD_TOP + plotH} L ${xFor(0)},${PAD_TOP + plotH} Z`;

  const onMove = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const fraction = (x - PAD_LEFT) / plotW;
    const idx = Math.round(fraction * (months.length - 1));
    setHoverIdx(Math.min(Math.max(idx, 0), months.length - 1));
  };

  const { lang } = useLang();
  const hoverX = hoverIdx !== null && (xFor(hoverIdx) / WIDTH) * 100;

  // time runs left to right in either language
  return (
    <div dir="ltr">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 18px', marginBottom: 4 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: SALES_COLOR, display: 'inline-block' }} />
          <Bi en="Total sales" ar="إجمالي المبيعات" />
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: VAT_COLOR, display: 'inline-block' }} />
          <Bi en="VAT" ar="الضريبة" />
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible', cursor: 'crosshair' }}
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Six-month trend of total sales and VAT in SAR"
      >
        <defs>
          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SALES_COLOR} stopOpacity="0.14" />
            <stop offset="100%" stopColor={SALES_COLOR} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* gridlines + y labels */}
        {Array.from({ length: gridSteps + 1 }, (_, i) => {
          const val = (maxVal / gridSteps) * i;
          const y = yFor(val);
          return (
            <g key={i}>
              <line x1={PAD_LEFT} y1={y} x2={WIDTH - PAD_RIGHT} y2={y} stroke="var(--border)" strokeWidth="1" />
              <text x={PAD_LEFT - 10} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-faint)">
                {formatK(val)}
              </text>
            </g>
          );
        })}

        {/* x labels */}
        {months.map(({ en, ar }, i) => (
          <text key={en} x={xFor(i)} y={HEIGHT - 22} textAnchor="middle" fontSize="11" fill="var(--text-faint)">
            {lang === 'ar' ? ar : en}
            {lang === 'both' && <tspan x={xFor(i)} dy="16" className="ar">{ar}</tspan>}
          </text>
        ))}

        <path d={areaPath} fill="url(#salesFill)" />
        <path
          d={smoothPath(vatPoints)}
          fill="none"
          stroke={VAT_COLOR}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="6 5"
        />
        <path d={smoothPath(salesPoints)} fill="none" stroke={SALES_COLOR} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {hoverIdx !== null && (
          <g>
            <line
              x1={xFor(hoverIdx)}
              y1={PAD_TOP}
              x2={xFor(hoverIdx)}
              y2={PAD_TOP + plotH}
              stroke="var(--text-faint)"
              strokeWidth="1"
            />
            <circle cx={xFor(hoverIdx)} cy={yFor(sales[hoverIdx])} r="5" fill={SALES_COLOR} stroke="var(--card-bg)" strokeWidth="2" />
            <circle cx={xFor(hoverIdx)} cy={yFor(vat[hoverIdx])} r="5" fill={VAT_COLOR} stroke="var(--card-bg)" strokeWidth="2" />
          </g>
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          style={{
            position: 'relative',
            marginTop: -8,
          }}
        >
          {/* moved back by its own share of the way across, so it never leaves the chart */}
          <div className="chart-tooltip" style={{ left: `${hoverX}%`, transform: `translateX(-${hoverX}%)` }}>
            <div className="chart-tooltip-title"><Bi {...months[hoverIdx]} /></div>
            <div className="chart-tooltip-row">
              <span className="chart-tooltip-key" style={{ background: SALES_COLOR }} />
              <Bi en="Total sales" ar="إجمالي المبيعات" />
              <strong>{sales[hoverIdx].toLocaleString('en-US')} SAR</strong>
            </div>
            <div className="chart-tooltip-row">
              <span className="chart-tooltip-key" style={{ background: VAT_COLOR }} />
              <Bi en="VAT" ar="الضريبة" />
              <strong>{vat[hoverIdx].toLocaleString('en-US')} SAR</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
