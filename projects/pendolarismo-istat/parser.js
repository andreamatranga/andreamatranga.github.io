// Streaming parser for the ISTAT 2011 commuting matrix (matrice del pendolarismo).
// Fields are located by inferring fixed-width columns from the first lines, so blank
// fields (e.g. no transport mode on "S" records) stay in place.
const FIELDS15 = ['tipo','tipores','prov','com','sesso','motivo','luogo','provd','comd','stato','mezzo','orario','tempo','stim','n'];
const FIELDS14 = ['tipo','prov','com','sesso','motivo','luogo','provd','comd','stato','mezzo','orario','tempo','stim','n'];


// Align inferred column spans to the expected field sequence by their widths.
// Fields that are blank in every sampled line produce no span, so the template allows skips.
const TEMPLATE = [['tipores',1],['prov',3],['com',3],['sesso',1],['motivo',1],['luogo',1],['provd',3],['comd',3],['stato',3],['mezzo',2],['orario',1],['tempo',1]];
const SKIP_COST = { tipores: 1, stato: 1, provd: 3, comd: 3, mezzo: 4, orario: 4, tempo: 4 };
function assignNames(spans, lines) {
  const w = spans.map(([a, b]) => { let m = 0; for (const l of lines) m = Math.max(m, l.slice(a, b).trim().length); return m; });
  const hasDot = spans.map(([a, b]) => lines.some(l => /[.,]/.test(l.slice(a, b))));
  const names = new Array(spans.length).fill('');
  names[0] = 'tipo';
  // trailing count columns: wider than 3, or decimal
  let end = spans.length;
  const counts = [];
  while (end > 1 && counts.length < 2 && (w[end - 1] > 3 || hasDot[end - 1])) counts.unshift(--end);
  if (counts.length === 2) { names[counts[0]] = 'stim'; names[counts[1]] = 'n'; }
  else if (counts.length === 1) names[counts[0]] = 'n';
  const mid = []; for (let i = 1; i < end; i++) mid.push(i);
  // DP: f[i][j] = min cost aligning first i spans to first j template fields
  const n = mid.length, m = TEMPLATE.length, INF = 1e9;
  const f = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF));
  const bt = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  f[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (f[i][j] >= INF) continue;
    if (j < m) { const c = f[i][j] + (SKIP_COST[TEMPLATE[j][0]] ?? 6); if (c < f[i][j + 1]) { f[i][j + 1] = c; bt[i][j + 1] = 1; } }
    if (i < n && j < m) { const ww = w[mid[i]], tw = TEMPLATE[j][1]; const c = f[i][j] + (ww === tw ? 0 : ww < tw ? 2 : 50); if (c < f[i + 1][j + 1]) { f[i + 1][j + 1] = c; bt[i + 1][j + 1] = 2; } }
  }
  let i = n, j = m;
  if (f[n][m] >= INF) return FIELDS15.slice(0, spans.length);
  while (i > 0 || j > 0) { if (bt[i][j] === 2) { names[mid[i - 1]] = TEMPLATE[j - 1][0]; i--; j--; } else j--; }
  return names;
}

class MatrixParser {
  constructor(codeIndex, opts = {}) {
    this.codeIndex = codeIndex;          // Map procom(int) -> idx
    this.extra = [];                     // unknown codes appended
    this.mapping = opts.mapping || null; // user override: array of names
    this.buf = '';
    this.sample = [];
    this.spans = null;
    this.cap = 1 << 20; this.len = 0;
    this.alloc(this.cap);
    this.stats = { lines: 0, S: 0, L: 0, other: 0, bad: 0, unknownCodes: 0 };
    this.firstLines = [];
  }
  alloc(cap) {
    const g = (T, old) => { const a = new T(cap); if (old) a.set(old.subarray(0, this.len)); return a; };
    this.o = g(Uint16Array, this.o); this.d = g(Uint16Array, this.d);
    this.meta = g(Uint8Array, this.meta); this.mz = g(Uint8Array, this.mz);
    this.tm = g(Uint8Array, this.tm); this.orr = g(Uint8Array, this.orr);
    this.v = g(Float32Array, this.v);
    this.cap = cap;
  }
  idx(prov, com) {
    const code = prov * 1000 + com;
    let i = this.codeIndex.get(code);
    if (i === undefined) {
      i = this.codeIndex.size; this.codeIndex.set(code, i); this.extra.push(code);
      this.stats.unknownCodes++;
    }
    return i;
  }
  feed(text) {
    this.buf += text;
    let start = 0, nl;
    const lines = [];
    while ((nl = this.buf.indexOf('\n', start)) !== -1) { lines.push(this.buf.slice(start, nl).replace(/\r$/, '')); start = nl + 1; }
    this.buf = this.buf.slice(start);
    for (const ln of lines) this.line(ln);
  }
  finish() { if (this.buf) this.line(this.buf); this.buf = ''; if (!this.spans && this.sample.length) this.infer(); }
  line(ln) {
    if (!ln.trim()) return;
    if (!this.spans) {
      this.sample.push(ln);
      if (this.firstLines.length < 8) this.firstLines.push(ln);
      if (this.sample.length >= 4000) this.infer();
      return;
    }
    this.parse(ln);
  }
  infer() {
    const data = this.sample.filter(l => /^\s*[A-Za-z]\s/.test(l));
    const W = Math.max(...data.map(l => l.length), 1);
    const used = new Uint8Array(W);
    for (const l of data) for (let c = 0; c < l.length; c++) if (l[c] !== ' ' && l[c] !== '\t') used[c] = 1;
    const spans = [];
    for (let c = 0; c < W; c++) { if (used[c] && (c === 0 || !used[c - 1])) spans.push([c, c + 1]); else if (used[c]) spans[spans.length - 1][1] = c + 1; }
    // widen the last span to end of line (counts may grow)
    if (spans.length) spans[spans.length - 1][1] = 1e9;
    this.spans = spans;
    this.names = this.mapping || assignNames(spans, data);
    this.pos = {}; this.names.forEach((n, i) => this.pos[n] = i);
    const s = this.sample; this.sample = [];
    for (const l of s) this.parse(l);
  }
  parse(ln) {
    this.stats.lines++;
    const f = this.spans.map(([a, b]) => ln.slice(a, b).trim());
    const P = this.pos, get = k => (P[k] === undefined ? '' : f[P[k]] || '');
    const t = get('tipo').toUpperCase();
    if (t !== 'S' && t !== 'L') { this.stats.other++; return; }
    const prov = parseInt(get('prov'), 10), com = parseInt(get('com'), 10);
    if (!(prov > 0) || !(com > 0)) { this.stats.bad++; return; }
    const motivo = parseInt(get('motivo'), 10), sesso = parseInt(get('sesso'), 10);
    let luogo = parseInt(get('luogo'), 10);
    const pd = parseInt(get('provd'), 10), cd = parseInt(get('comd'), 10);
    if (!(luogo >= 1 && luogo <= 3)) luogo = (pd > 0 && cd > 0) ? ((pd === prov && cd === com) ? 1 : 2) : 3;
    const oi = this.idx(prov, com);
    let di;
    if (luogo === 1) di = oi;
    else if (luogo === 3) di = 0xFFFF;
    else { if (!(pd > 0 && cd > 0)) { this.stats.bad++; return; } di = this.idx(pd, cd); }
    const isL = t === 'L';
    let val;
    const stim = get('stim').replace(',', '.'), n = get('n').replace(',', '.');
    if (isL) val = stim !== '' ? parseFloat(stim) : parseFloat(n);
    else val = n !== '' ? parseFloat(n) : parseFloat(stim);
    if (!isFinite(val)) { this.stats.bad++; return; }
    if (this.len >= this.cap) this.alloc(this.cap * 2);
    const i = this.len++;
    this.o[i] = oi; this.d[i] = di;
    this.meta[i] = (isL ? 1 : 0) | (sesso === 2 ? 2 : 0) | (motivo === 1 ? 4 : motivo === 2 ? 8 : 0);
    this.mz[i] = parseInt(get('mezzo'), 10) || 0;
    this.orr[i] = parseInt(get('orario'), 10) || 0;
    this.tm[i] = parseInt(get('tempo'), 10) || 0;
    this.v[i] = val;
    if (isL) this.stats.L++; else this.stats.S++;
  }
}
if (typeof module !== 'undefined') module.exports = { MatrixParser };
