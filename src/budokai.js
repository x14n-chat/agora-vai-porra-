import './budokai.css';
import { PHASES, CHARACTERS } from './budokai-data.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID_LINES = 4;
const FIRST = 150;
const STEP = 140;
const LINE_A = FIRST - 36;
const LINE_B = FIRST + STEP * (GRID_LINES - 1) + 36;

const phaseById = new Map(PHASES.map((phase) => [phase.id, phase]));
const charById = new Map(CHARACTERS.map((character) => [character.id, character]));

// cellId -> [{ character, phase }]
const occurrences = new Map();
for (const character of CHARACTERS) {
  for (const [phaseId, cells] of Object.entries(character.balls)) {
    const phase = phaseById.get(phaseId);
    for (const cell of cells) {
      if (!occurrences.has(cell)) occurrences.set(cell, []);
      occurrences.get(cell).push({ character, phase });
    }
  }
}

const state = {
  character: 'all',
  phases: new Set(PHASES.map((phase) => phase.id)),
  hover: null,
  pinned: null,
};

const svg = document.querySelector('#map');
const charList = document.querySelector('#char-list');
const phaseList = document.querySelector('#phase-list');
const detailsTitle = document.querySelector('#details-title');
const detailsBody = document.querySelector('#details-body');
const cellGroups = new Map();

const CLUSTERS = {
  1: [[0, 0]],
  2: [[-16, 0], [16, 0]],
  3: [[-27, 0], [0, 0], [27, 0]],
  4: [[-16, -16], [16, -16], [-16, 16], [16, 16]],
};

function svgEl(name, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (parent) parent.append(node);
  return node;
}

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function cellPos(v, hIndex) {
  return [FIRST + (v - 1) * STEP, FIRST + (hIndex - 1) * STEP];
}

function visibleOccurrences(cellId) {
  return (occurrences.get(cellId) || []).filter((entry) =>
    state.phases.has(entry.phase.id) &&
    (state.character === 'all' || entry.character.id === state.character));
}

function buildMap() {
  const defs = svgEl('defs', {}, svg);
  const grad = svgEl('radialGradient', { id: 'ball-grad', cx: '38%', cy: '32%', r: '75%' }, defs);
  svgEl('stop', { offset: '0%', 'stop-color': '#fff3b8' }, grad);
  svgEl('stop', { offset: '45%', 'stop-color': '#ffb347' }, grad);
  svgEl('stop', { offset: '100%', 'stop-color': '#d96a00' }, grad);

  const grid = svgEl('g', { class: 'grid' }, svg);
  for (let i = 1; i <= GRID_LINES; i++) {
    const pos = FIRST + (i - 1) * STEP;
    svgEl('line', { x1: pos, y1: LINE_A, x2: pos, y2: LINE_B, class: 'grid-line' }, grid);
    const vLabel = svgEl('text', { x: pos, y: LINE_A - 16, class: 'axis-label', 'text-anchor': 'middle' }, grid);
    vLabel.textContent = `V${i}`;
    svgEl('line', { x1: LINE_A, y1: pos, x2: LINE_B, y2: pos, class: 'grid-line' }, grid);
    const hLabel = svgEl('text', { x: LINE_A - 16, y: pos + 6, class: 'axis-label', 'text-anchor': 'end' }, grid);
    hLabel.textContent = `H${i}`;
  }

  for (let v = 1; v <= GRID_LINES; v++) {
    for (let hIndex = 1; hIndex <= GRID_LINES; hIndex++) {
      const id = `v${v}.h${hIndex}`;
      const [x, y] = cellPos(v, hIndex);
      const g = svgEl('g', { class: 'cell', transform: `translate(${x} ${y})`, tabindex: '0', role: 'button' }, svg);
      svgEl('circle', { r: 36, class: 'cell-glow' }, g);
      svgEl('circle', { r: 5, class: 'cell-dot' }, g);
      svgEl('g', { class: 'marker-layer' }, g);
      svgEl('circle', { r: 34, class: 'cell-hit' }, g);
      const title = svgEl('title', {}, g);
      title.textContent = id;

      g.addEventListener('pointerenter', () => setHover(id));
      g.addEventListener('pointerleave', () => { if (state.hover === id) setHover(null); });
      g.addEventListener('focus', () => setHover(id));
      g.addEventListener('blur', () => { if (state.hover === id) setHover(null); });
      g.addEventListener('click', () => togglePin(id));
      g.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          togglePin(id);
        }
      });
      cellGroups.set(id, g);
    }
  }
}

function setHover(id) {
  if (state.hover === id) return;
  state.hover = id;
  updateHighlight();
  renderDetails();
}

function togglePin(id) {
  state.pinned = state.pinned === id ? null : id;
  updateHighlight();
  renderDetails();
}

function updateHighlight() {
  for (const [id, g] of cellGroups) {
    g.classList.toggle('hot', state.hover === id);
    g.classList.toggle('pinned', state.pinned === id);
  }
}

function renderMarkers() {
  for (const [id, g] of cellGroups) {
    const layer = g.querySelector('.marker-layer');
    layer.replaceChildren();
    const list = visibleOccurrences(id);
    const plural = list.length === 1 ? 'esfera' : 'esferas';
    g.classList.toggle('has-balls', list.length > 0);
    g.querySelector('title').textContent = `${id}: ${list.length} ${plural}`;
    g.setAttribute('aria-label', `${id}: ${list.length} ${plural}`);
    if (!list.length) continue;
    if (state.character === 'all') drawCountBadge(layer, list);
    else drawBallCluster(layer, list, id);
  }
}

function drawCountBadge(layer, list) {
  const badge = svgEl('g', { class: 'badge' }, layer);
  svgEl('circle', { r: 21, class: 'badge-bg' }, badge);
  const count = svgEl('text', { y: 6, class: 'badge-count', 'text-anchor': 'middle' }, badge);
  count.textContent = String(list.length);

  const phasesHere = PHASES.filter((phase) => list.some((entry) => entry.phase.id === phase.id));
  phasesHere.forEach((phase, index) => {
    const x = (index - (phasesHere.length - 1) / 2) * 14;
    svgEl('circle', { cx: x, cy: 34, r: 4.5, fill: phase.color, class: 'badge-phase' }, badge);
  });
}

function drawBallCluster(layer, list, id) {
  const count = Math.min(list.length, 4);
  const radius = count === 1 ? 18 : count === 2 ? 14 : count === 3 ? 13 : 12;
  const layout = CLUSTERS[count];
  let bottom = 0;

  list.forEach((entry, index) => {
    const [dx, dy] = layout[index] || [0, 0];
    bottom = Math.max(bottom, dy + radius + 6);
    const ball = svgEl('g', { class: 'ball', transform: `translate(${dx} ${dy})` }, layer);
    const title = svgEl('title', {}, ball);
    title.textContent = `${entry.character.name} · ${entry.phase.label} · ${id}`;
    svgEl('circle', { r: radius + 4, fill: 'none', stroke: entry.phase.color, 'stroke-width': 3, class: 'ball-ring' }, ball);
    svgEl('circle', { r: radius, fill: 'url(#ball-grad)', stroke: '#7a3a00', 'stroke-width': 2 }, ball);
    svgEl('circle', { cx: -radius * 0.32, cy: -radius * 0.32, r: radius * 0.24, fill: '#fff', opacity: 0.75 }, ball);
  });

  const phasesHere = PHASES.filter((phase) => list.some((entry) => entry.phase.id === phase.id));
  const label = svgEl('text', { y: bottom + 10, class: 'phase-label', 'text-anchor': 'middle' }, layer);
  phasesHere.forEach((phase, index) => {
    const tspan = svgEl('tspan', { fill: phase.color }, label);
    tspan.textContent = index ? ` · ${phase.label}` : phase.label;
  });
}

function makeChip(label, kind) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip';
  btn.dataset.kind = kind;
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = label;
  return btn;
}

function buildControls() {
  const allBtn = makeChip('Todos', 'char');
  allBtn.dataset.character = 'all';
  allBtn.addEventListener('click', () => selectCharacter('all'));
  charList.append(allBtn);

  for (const character of CHARACTERS) {
    const btn = makeChip(character.name, 'char');
    btn.dataset.character = character.id;
    btn.addEventListener('click', () => selectCharacter(character.id));
    charList.append(btn);
  }

  for (const phase of PHASES) {
    const btn = makeChip(phase.label, 'phase');
    btn.classList.add('phase-chip');
    btn.dataset.phase = phase.id;
    btn.style.setProperty('--c', phase.color);
    btn.setAttribute('aria-pressed', 'true');
    btn.title = phase.name;
    const dot = document.createElement('i');
    dot.setAttribute('aria-hidden', 'true');
    btn.prepend(dot);
    btn.addEventListener('click', () => togglePhase(phase.id, btn));
    phaseList.append(btn);
  }
}

function selectCharacter(id) {
  state.character = id;
  state.pinned = null;
  for (const btn of charList.querySelectorAll('.chip')) {
    btn.setAttribute('aria-pressed', String((btn.dataset.character || 'all') === id));
  }
  renderMarkers();
  updateHighlight();
  renderDetails();
}

function togglePhase(id, btn) {
  if (state.phases.has(id)) state.phases.delete(id);
  else state.phases.add(id);
  btn.setAttribute('aria-pressed', String(state.phases.has(id)));
  renderMarkers();
  renderDetails();
}

function phaseTag(phase, text) {
  const tag = h('span', 'phase-tag', text || phase.label);
  tag.style.setProperty('--c', phase.color);
  tag.title = phase.name;
  return tag;
}

function renderDetails() {
  const activeCell = state.hover || state.pinned;
  detailsBody.replaceChildren();
  if (activeCell) {
    renderCellDetails(activeCell);
  } else if (state.character !== 'all') {
    renderCharacterSummary(charById.get(state.character));
  } else {
    renderAllSummary();
  }
}

function renderCellDetails(cellId) {
  detailsTitle.textContent = cellId;
  const list = visibleOccurrences(cellId);
  if (!list.length) {
    detailsBody.append(h('p', 'empty', 'Nenhuma esfera neste cruzamento com os filtros atuais.'));
    return;
  }
  const ul = h('ul', 'detail-list');
  for (const entry of list) {
    const li = h('li');
    li.append(h('strong', null, entry.character.name), phaseTag(entry.phase));
    ul.append(li);
  }
  detailsBody.append(ul);
  detailsBody.append(h('p', 'empty', state.pinned === cellId
    ? 'Cruzamento fixado — clique nele novamente para soltar.'
    : 'Clique no cruzamento para fixá-lo.'));
}

function renderCharacterSummary(character) {
  detailsTitle.textContent = character.name;
  let any = false;
  for (const phase of PHASES) {
    if (!state.phases.has(phase.id)) continue;
    const cells = character.balls[phase.id] || [];
    if (!cells.length) continue;
    any = true;
    const group = h('div', 'detail-group');
    const header = h('div', 'detail-phase');
    const dot = document.createElement('i');
    dot.style.setProperty('--c', phase.color);
    header.append(dot, document.createTextNode(`${phase.label} — ${phase.name}`));
    group.append(header);

    const row = h('div', 'cell-row');
    for (const cell of cells) {
      const btn = h('button', 'cell-btn', cell);
      btn.type = 'button';
      btn.setAttribute('aria-current', String(state.pinned === cell));
      btn.addEventListener('click', () => togglePin(cell));
      row.append(btn);
    }
    group.append(row);
    detailsBody.append(group);
  }
  if (!any) detailsBody.append(h('p', 'empty', 'Nenhuma fase ativa para este personagem.'));
}

function renderAllSummary() {
  detailsTitle.textContent = 'Resumo';
  let total = 0;
  for (const phase of PHASES) {
    if (!state.phases.has(phase.id)) continue;
    const count = CHARACTERS.reduce((sum, character) => sum + (character.balls[phase.id]?.length || 0), 0);
    total += count;
    const row = h('div', 'stat-line');
    row.append(phaseTag(phase, `${phase.label} · ${phase.name}`), h('strong', null, String(count)));
    detailsBody.append(row);
  }
  const totalRow = h('div', 'stat-line total-line');
  totalRow.append(h('span', null, 'Total de esferas'), h('strong', null, String(total)));
  detailsBody.append(totalRow);
  detailsBody.append(h('p', 'empty', 'Escolha um personagem ou passe o mouse sobre um cruzamento do mapa para ver cada esfera.'));
}

buildMap();
buildControls();
renderMarkers();
updateHighlight();
renderDetails();

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && (state.pinned || state.hover)) {
    state.pinned = null;
    state.hover = null;
    updateHighlight();
    renderDetails();
  }
});
