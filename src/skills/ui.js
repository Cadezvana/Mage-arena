/**
 * MAGE ARENA — skill tree interface.
 *
 * Three columns: schools/pairs on the left, the node network in the middle,
 * and the selected node's full combat contract on the right.
 *
 * The network is drawn with absolutely positioned nodes plus an SVG layer of
 * prerequisite edges, so the graph is explicit rather than a decorative list.
 */
import {
  ELEMENTS,
  ELEMENT_META,
  TREE,
  TIERS,
  FUSION_STAGES,
  MAX_MASTERY,
  treeStats,
} from './index.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const TIER_LABEL = {
  basic: 'Basic',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  master: 'Master',
  ultimate: 'Ultimate',
  transformation: 'Transformation',
};

/** Short, human-readable combat summary for a node. */
function contractRows(node) {
  const e = node.effect;
  if (!e) return [];
  const rows = [];
  if (e.damage > 0) rows.push(['Damage', String(e.damage)]);
  if (e.range > 0) rows.push(['Range', `${e.range} m`]);
  if (e.cooldown > 0) rows.push(['Cooldown', `${e.cooldown}s`]);
  if (e.mana >= 0) rows.push(['Mana', String(e.mana)]);
  if (e.radius > 0) rows.push(['Area', `${e.radius} m`]);
  if (e.duration > 0) rows.push(['Duration', `${e.duration}s`]);
  if (e.status) rows.push(['Effect', e.status]);
  return rows;
}

export function createSkillTreeUi({ progression, onClose, onChanged } = {}) {
  const screen = $('#skill-screen');
  const rail = $('#tree-rail');
  const canvas = $('#tree-canvas');
  const detail = $('#tree-detail');
  const tabSchools = $('#tab-schools');
  const tabFusions = $('#tab-fusions');
  const tabSecrets = $('#tab-secrets');
  const pointsEl = $('#tree-points');
  const boundEl = $('#tree-bound');
  const buildEl = $('#tree-build');
  const stageEl = $('#tree-stage');
  const hintEl = $('#tree-hint');

  const index = TREE.__index;
  const stats = treeStats();

  let view = { mode: 'school', school: 'fire', pair: null };
  let selectedId = null;
  let open = false;

  const isOpen = () => open;

  // -------------------------------------------------------------- rail list
  function renderTabs() {
    tabSchools.replaceChildren();
    const label = el('span', 'tab-caption', 'Schools');
    tabSchools.append(label);
    for (const id of ELEMENTS) {
      const meta = ELEMENT_META[id];
      const b = el('button', 'tab tab-school');
      b.type = 'button';
      b.dataset.school = id;
      b.style.setProperty('--el', meta.css);
      b.append(el('span', 'tab-glyph', meta.glyph));
      const name = el('span', 'tab-name', meta.name);
      b.append(name);
      const lvl = el('span', 'tab-level', String(progression.masteryOf(id)));
      b.append(lvl);
      b.addEventListener('click', () => {
        view = { mode: 'school', school: id, pair: null };
        selectedId = null;
        render();
      });
      tabSchools.append(b);
    }

    tabFusions.replaceChildren();
    tabFusions.append(el('span', 'tab-caption', 'Fusions'));
    for (const pair of TREE.fusions) {
      const stage = progression.pairStage(pair.id);
      const b = el('button', 'tab tab-pair');
      b.type = 'button';
      b.dataset.pair = pair.id;
      b.style.setProperty('--el', pair.css);
      b.style.setProperty('--el2', pair.secondary);
      b.append(el('span', 'tab-glyph', '⊕'));
      b.append(el('span', 'tab-name', pair.name));
      const pips = el('span', 'stage-pips');
      for (let i = 0; i < 5; i++) {
        pips.append(el('i', i < stage ? 'on' : ''));
      }
      b.append(pips);
      b.title = `${pair.id.replace('+', ' + ')} · ${FUSION_STAGES[stage].label}`;
      b.addEventListener('click', () => {
        view = { mode: 'pair', school: null, pair: pair.id };
        selectedId = null;
        render();
      });
      tabFusions.append(b);
    }

    tabSecrets.replaceChildren();
    tabSecrets.append(el('span', 'tab-caption', `Secrets · ${progression.secretsFound().length}/${TREE.secrets.length}`));
    const b = el('button', 'tab tab-secret');
    b.type = 'button';
    b.append(el('span', 'tab-glyph', '✷'));
    b.append(el('span', 'tab-name', 'Hidden paths'));
    const found = el('span', 'tab-level', `${progression.discoverableSecrets().length}`);
    b.append(found);
    b.addEventListener('click', () => {
      view = { mode: 'secret', school: null, pair: null };
      selectedId = null;
      render();
    });
    tabSecrets.append(b);
  }

  // ----------------------------------------------------------- school view
  /**
   * Lay a school out as four horizontal branch lanes. Each lane is a chain of
   * its own nodes, so prerequisites read left to right.
   */
  function renderSchool(schoolId) {
    const school = TREE.schools.find((s) => s.id === schoolId);
    const meta = ELEMENT_META[schoolId];
    canvas.style.setProperty('--el', meta.css);
    canvas.style.setProperty('--el-glow', meta.glow);
    canvas.replaceChildren();

    const head = el('div', 'cv-head');
    const h = el('div', 'cv-title');
    h.append(el('span', 'cv-glyph', meta.glyph));
    const t = el('div');
    t.append(el('h2', null, `${meta.name} — ${meta.epithet}`));
    t.append(el('p', null, meta.blurb));
    h.append(t);
    head.append(h);

    const prog = progression.masteryProgress(schoolId);
    const mast = el('div', 'cv-mastery');
    mast.append(el('span', 'cm-label', 'Mastery'));
    const bar = el('div', 'cm-bar');
    const fill = el('i');
    fill.style.width = `${prog.ratio * 100}%`;
    bar.append(fill);
    mast.append(bar);
    mast.append(el('span', 'cm-val', prog.ratio >= 1 ? 'MAX' : `${prog.level} · ${Math.round(prog.ratio * 100)}%`));
    head.append(mast);
    canvas.append(head);

    const lanes = el('div', 'lanes');
    for (const branch of school.branches) {
      const lane = el('div', 'lane');
      const lh = el('div', 'lane-head');
      lh.append(el('strong', null, branch.name));
      lh.append(el('span', null, branch.blurb));
      lane.append(lh);

      const track = el('div', 'lane-track');
      branch.nodes.forEach((node, i) => {
        if (i > 0) {
          const link = el('div', 'lane-link');
          const prev = branch.nodes[i - 1];
          if (progression.isUnlocked(prev.id)) link.classList.add('live');
          track.append(link);
        }
        track.append(nodeChip(node));
      });
      lane.append(track);
      lanes.append(lane);
    }
    canvas.append(lanes);

    const caps = el('div', 'capstones');
    caps.append(el('span', 'cap-label', 'Capstones'));
    for (const cap of school.capstones) caps.append(nodeChip(cap, 'cap'));
    canvas.append(caps);

    // Cross-links: every pair this school belongs to, with its stage. This is
    // what makes the six trees read as one network rather than six lists.
    const pairs = TREE.fusions.filter((f) => f.elements.includes(schoolId));
    const net = el('div', 'cross-links');
    net.append(el('span', 'cap-label', 'Fusions'));
    const grid = el('div', 'xl-grid');
    for (const pair of pairs) {
      const stage = progression.pairStage(pair.id);
      const other = pair.elements.find((e) => e !== schoolId);
      const otherMeta = ELEMENT_META[other];
      const b = el('button', 'xl-card');
      b.type = 'button';
      b.style.setProperty('--el', pair.css);
      b.classList.toggle('ready', stage >= 2);
      const top = el('div', 'xl-top');
      top.append(el('span', 'xl-eyebrow', `${meta.name} + ${otherMeta.name}`));
      top.append(el('span', 'xl-stage', FUSION_STAGES[stage].label));
      b.append(top);
      b.append(el('strong', 'xl-name', pair.name));
      const pips = el('span', 'stage-pips');
      for (let i = 0; i < 5; i++) pips.append(el('i', i < stage ? 'on' : ''));
      b.append(pips);
      b.addEventListener('click', () => {
        view = { mode: 'pair', school: null, pair: pair.id };
        selectedId = null;
        render();
      });
      grid.append(b);
    }
    net.append(grid);
    canvas.append(net);
  }

  // ------------------------------------------------------------- pair view
  function renderPair(pairId) {
    const pair = TREE.fusions.find((f) => f.id === pairId);
    const stage = progression.pairStage(pairId);
    const metaA = ELEMENT_META[pair.elements[0]];
    const metaB = ELEMENT_META[pair.elements[1]];
    canvas.style.setProperty('--el', pair.css);
    canvas.style.setProperty('--el-glow', metaA.glow);
    canvas.replaceChildren();

    const head = el('div', 'cv-head');
    const h = el('div', 'cv-title');
    h.append(el('span', 'cv-glyph', '⊕'));
    const t = el('div');
    t.append(el('h2', null, `${pair.name} — ${metaA.name} + ${metaB.name}`));
    t.append(el('p', null, pair.blurb));
    h.append(t);
    head.append(h);
    canvas.append(head);

    // Five-stage ladder.
    const ladder = el('div', 'fusion-ladder');
    FUSION_STAGES.slice(1).forEach((s, i) => {
      const step = el('div', 'fl-step');
      if (stage >= s.stage) step.classList.add('reached');
      if (stage === s.stage) step.classList.add('current');
      step.append(el('span', 'fl-num', String(s.stage)));
      step.append(el('span', 'fl-label', s.label));
      step.append(el('span', 'fl-note', s.note));
      ladder.append(step);
      if (i < 4) ladder.append(el('div', 'fl-link'));
    });
    canvas.append(ladder);

    // The five hybrid nodes as a rising chain.
    const chain = el('div', 'fusion-chain');
    pair.nodes.forEach((n, i) => {
      const wrap = el('div', 'fc-slot');
      wrap.style.setProperty('--i', String(i));
      wrap.append(nodeChip(n, 'fusion'));
      chain.append(wrap);
    });
    canvas.append(chain);

    // Mastery requirement for the pair.
    const req = el('div', 'pair-req');
    for (const id of pair.elements) {
      const m = ELEMENT_META[id];
      const held = progression.masteryOf(id);
      const row = el('div', 'pr-row');
      row.style.setProperty('--el', m.css);
      row.append(el('span', 'pr-name', `${m.name} mastery`));
      const pips = el('span', 'stage-pips');
      for (let i = 0; i < MAX_MASTERY; i++) pips.append(el('i', i < held ? 'on' : ''));
      row.append(pips);
      row.append(el('span', 'pr-num', `${held}/${MAX_MASTERY}`));
      req.append(row);
    }
    canvas.append(req);
  }

  // ----------------------------------------------------------- secret view
  function renderSecrets() {
    canvas.style.setProperty('--el', '#e8cd94');
    canvas.replaceChildren();

    const head = el('div', 'cv-head');
    const t = el('div', 'cv-title');
    t.append(el('span', 'cv-glyph', '✷'));
    const txt = el('div');
    txt.append(el('h2', null, 'Hidden Paths'));
    txt.append(el('p', null, 'Triple-element secrets. These cannot be bought — you have to happen to qualify.'));
    t.append(txt);
    head.append(t);
    canvas.append(head);

    const grid = el('div', 'secret-grid');
    const discoverable = new Set(progression.discoverableSecrets().map((s) => s.id));
    for (const secret of TREE.secrets) {
      const bound = progression.isUnlocked(secret.id);
      const ready = progression.checkUnlock(secret.id);
      const revealed = bound || discoverable.has(secret.id);
      const near = secret.condition && !bound;
      const card = el('div', 'secret-card');
      card.dataset.secret = secret.id;
      if (bound) card.classList.add('bound');
      else if (ready.ok || (near && progression.discoverableSecrets().some((s) => s.id === secret.id))) {
        card.classList.add('available');
      }

      const title = el('div', 'sc-title');
      title.append(el('strong', null, revealed ? secret.name : '???'));
      const tag = el('span', 'sc-tag', secret.elements.map((e) => ELEMENT_META[e].name).join(' · '));
      title.append(tag);
      card.append(title);

      card.append(el('p', 'sc-desc', revealed ? secret.desc : secret.hint));
      card.append(el('span', 'sc-state', bound ? 'Bound' : revealed ? 'Condition met' : 'Undiscovered'));
      card.addEventListener('click', () => {
        selectedId = secret.id;
        renderDetail();
      });
      grid.append(card);
    }
    canvas.append(grid);
  }

  // ------------------------------------------------------------ node chip
  function nodeChip(node, variant) {
    const unlocked = progression.isUnlocked(node.id);
    const check = progression.checkUnlock(node.id);
    const button = el('button', variant ? `node ${variant}` : 'node');
    button.type = 'button';
    button.dataset.node = node.id;
    button.title = node.name;
    if (unlocked) button.classList.add('bound');
    else if (check.ok) button.classList.add('available');
    else button.classList.add('locked');
    if (selectedId === node.id) button.classList.add('selected');
    button.style.setProperty('--el', chipColor(node));

    const glyphs = {
      active: '◆',
      passive: '●',
      ultimate: '★',
      transformation: '✹',
    };
    button.append(el('span', 'node-glyph', glyphs[node.type] || '◆'));
    button.append(el('span', 'node-name', node.name));
    button.append(el('span', 'node-tier', TIER_LABEL[node.tier] || node.tier));
    if (!unlocked) {
      const cost = el('span', 'node-cost', String(progression.nodeCost(node)));
      if (progression.points >= progression.nodeCost(node)) cost.classList.add('affordable');
      button.append(cost);
    }
    button.addEventListener('click', () => {
      selectedId = node.id;
      for (const n of canvas.querySelectorAll('.node.selected')) n.classList.remove('selected');
      button.classList.add('selected');
      renderDetail();
    });
    return button;
  }

  function chipColor(node) {
    if (node.kind === 'fusion') {
      const pair = index.pairs.get(node.pair);
      return pair ? pair.css : '#e8cd94';
    }
    if (node.element && ELEMENT_META[node.element]) return ELEMENT_META[node.element].css;
    return '#e8cd94';
  }

  // ---------------------------------------------------------- detail panel
  function renderDetail() {
    detail.replaceChildren();
    if (!selectedId) {
      detail.append(el('p', 'dt-empty', 'Select a node to see its full combat profile, prerequisites and cost.'));
      return;
    }
    const node = progression.node(selectedId);
    if (!node) return;

    const unlocked = progression.isUnlocked(node.id);
    const check = progression.checkUnlock(node.id);

    const head = el('div', 'dt-head');
    head.style.setProperty('--el', chipColor(node));
    head.append(el('span', 'dt-type', `${node.type} · ${TIER_LABEL[node.tier] || node.tier}`));
    head.append(el('h3', null, node.name));
    const owners = node.kind === 'fusion'
      ? index.pairs.get(node.pair)?.name
      : node.element
        ? `${ELEMENT_META[node.element].name}${node.branch ? ` · ${node.branch}` : ''}`
        : node.elements?.map((e) => ELEMENT_META[e].name).join(' + ');
    head.append(el('span', 'dt-owner', owners || 'Secret'));
    detail.append(head);

    detail.append(el('p', 'dt-desc', node.desc));

    const rows = contractRows(node);
    if (rows.length) {
      const dl = el('dl', 'dt-stats');
      for (const [k, v] of rows) {
        dl.append(el('dt', null, k));
        dl.append(el('dd', null, v));
      }
      detail.append(dl);
    }

    if (node.passive) {
      const box = el('div', 'dt-passive');
      box.append(el('span', 'dt-sub', 'Passive effect'));
      const ul = el('ul');
      for (const [k, v] of Object.entries(node.passive)) {
        const label = {
          damage: 'Damage',
          manaCost: 'Mana cost',
          cooldown: 'Cooldown',
          range: 'Range',
          aoe: 'Area',
          duration: 'Duration',
          crit: 'Critical chance',
          lifesteal: 'Lifesteal',
          healPower: 'Healing',
          moveSpeed: 'Move speed',
          manaRegen: 'Mana regen',
          burn: 'Burn damage',
          statusPower: 'Status strength',
        }[k] || k;
        const shown = ['crit', 'lifesteal', 'burn'].includes(k)
          ? `+${Math.round(v * 100)}%`
          : `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
        ul.append(el('li', null, `${label} ${shown}`));
      }
      box.append(ul);
      detail.append(box);
    }

    // Requirements --------------------------------------------------------
    const reqBox = el('div', 'dt-req');
    reqBox.append(el('span', 'dt-sub', unlocked ? 'Bound' : 'To bind'));
    if (node.requires && node.requires.length) {
      const ul = el('ul');
      for (const r of node.requires) {
        const parent = progression.node(r);
        const held = progression.isUnlocked(r);
        const li = el('li', held ? 'met' : 'unmet', `${held ? '✓' : '·'} ${parent ? parent.name : r}`);
        ul.append(li);
      }
      reqBox.append(ul);
    }
    if (!unlocked) {
      for (const b of check.blockers) reqBox.append(el('p', 'dt-blocker', b));
    }
    detail.append(reqBox);

    // Action ---------------------------------------------------------------
    const action = el('button', 'tree-bind');
    if (unlocked) {
      action.textContent = 'Already bound';
      action.disabled = true;
    } else if (check.ok) {
      action.textContent = `Bind · ${check.cost} point${check.cost === 1 ? '' : 's'}`;
      action.addEventListener('click', () => {
        const res = progression.unlock(node.id);
        if (res.ok) {
          onChanged?.(res);
          refresh();
        }
      });
    } else {
      action.textContent = 'Locked';
      action.disabled = true;
    }
    detail.append(action);
  }

  // ---------------------------------------------------------------- chrome
  function renderSummary() {
    pointsEl.textContent = String(progression.points);
    boundEl.replaceChildren(
      document.createTextNode(String(progression.unlocked().length)),
      Object.assign(el('span', 'th-of'), { textContent: `/${stats.total}` }),
    );
    buildEl.textContent = progression.buildIdentity().label;
  }

  /** Pick the first thing worth looking at in the current view. */
  function autoSelect() {
    const candidates = [];
    const consider = (nodes) => {
      for (const n of nodes) {
        const check = progression.checkUnlock(n.id);
        if (check.ok) return n.id;
        if (!progression.isUnlocked(n.id)) candidates.push(n.id);
      }
      return null;
    };
    let pick = null;
    if (view.mode === 'school') {
      const school = TREE.schools.find((s) => s.id === view.school);
      for (const b of school.branches) {
        pick = consider(b.nodes);
        if (pick) break;
      }
    } else if (view.mode === 'pair') {
      const pair = TREE.fusions.find((f) => f.id === view.pair);
      if (pair) pick = consider(pair.nodes);
    }
    selectedId = pick || candidates[0] || null;
  }

  function render() {
    renderTabs();
    if (!selectedId) autoSelect();
    for (const t of document.querySelectorAll('.tab')) t.classList.remove('active');
    const sel =
      view.mode === 'school'
        ? $(`.tab[data-school="${view.school}"]`)
        : view.mode === 'pair'
          ? $(`.tab[data-pair="${view.pair}"]`)
          : $('.tab-secret');
    sel?.classList.add('active');

    if (view.mode === 'school') renderSchool(view.school);
    else if (view.mode === 'pair') renderPair(view.pair);
    else renderSecrets();

    renderSummary();
    renderDetail();

    // Footer shows the pair's current fusion stage, or the school's Xp.
    if (view.mode === 'pair') {
      const stage = progression.pairStage(view.pair);
      stageEl.textContent = `${FUSION_STAGES[stage].label} · stage ${stage}/5`;
    } else if (view.mode === 'school') {
      const p = progression.masteryProgress(view.school);
      stageEl.textContent = `${ELEMENT_META[view.school].name} mastery ${p.level}/${MAX_MASTERY} · ${p.into}/${p.need} xp`;
    } else {
      stageEl.textContent = `${progression.secretsFound().length} of ${TREE.secrets.length} secrets bound`;
    }
  }

  /** Re-render without losing the current tab. */
  function refresh() {
    render();
    hintEl.textContent = progression.points > 0 ? 'Points available — bind a node' : 'Earn mastery by casting to unlock more';
  }

  /** Keep the UI live if something else changes progression while open. */
  function sync() {
    if (open) refresh();
  }

  function show(showIt = true) {
    open = showIt;
    screen.classList.toggle('hidden', !showIt);
    screen.setAttribute('aria-hidden', showIt ? 'false' : 'true');
    if (showIt) refresh();
  }

  function close() {
    show(false);
    onClose?.();
  }

  // ------------------------------------------------------------------ wire
  $('#tree-close')?.addEventListener('click', close);
  screen?.addEventListener('click', (e) => {
    if (e.target === screen) close();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (!open || e.key !== 'Escape') return;
      // Only claim Escape while the tree is actually on screen, and stop it
      // reaching the game's own pause handling in the same press.
      e.stopPropagation();
      e.preventDefault();
      close();
    },
    true,
  );

  render();

  return { show, close, isOpen, refresh, sync, render };
}
