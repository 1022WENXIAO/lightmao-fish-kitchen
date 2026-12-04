import { levels, makeRound, applyAction, referenceRoute, steamGateOpen, viewFor, boardFor } from './logic.js?v=4';
import { readTown, mergeTown, updateTown, mountTown } from './town.js?v=3';

const byId = id => document.getElementById(id);
const board = byId('board');
const tiles = byId('tiles');
const tokens = byId('tokens');
const effects = byId('effects');
const intro = byId('intro');
const complete = byId('complete');
const tip = byId('tip');
const undo = byId('undo');
const next = byId('next');
const recipeBook = byId('recipe-book');
const townSettings = byId('town-settings');
const audioToggles = document.querySelectorAll('[data-audio-setting]');
const tabs = levels.map((_, index) => {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'level-tab';
  tab.dataset.level = String(index);
  tab.textContent = String(index + 1);
  return tab;
});
byId('level-tabs').append(...tabs);
const moveKeys = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
const menu = {
  b: { name: '薄荷蓝鱼', dish: '柠檬烤鱼', plate: '金盘', mark: '烤', rawArt: 'mint', cookedArt: 'grilled', sound: 'grilled' },
  p: { name: '莓粉鱼', dish: '清蒸鲜鱼', plate: '粉盘', mark: '蒸', rawArt: 'berry', cookedArt: 'steamed', sound: 'steamed' },
  h: { name: '奶黄金鱼', dish: '香煎奶油鱼', plate: '薄荷绿盘', mark: '煎', rawArt: 'honey', cookedArt: 'buttered', sound: 'grilled' },
};
const storageKey = 'lightmao-fish-kitchen.v1';

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const completed = saved.completed === true;
    const unlocked = completed ? levels.length - 1
      : Number.isInteger(saved.unlocked) ? Math.max(0, Math.min(levels.length - 1, saved.unlocked)) : 0;
    const known = Array.isArray(saved.recipes) ? saved.recipes.filter(kind => Object.hasOwn(menu, kind))
      : [...(unlocked >= 1 ? ['b'] : []), ...(unlocked >= 2 ? ['p'] : [])];
    const bestMoves = Object.fromEntries(levels.flatMap(({ name }) => {
      const steps = saved.bestMoves?.[name];
      return Number.isSafeInteger(steps) && steps > 0 ? [[name, steps]] : [];
    }));
    return {
      music: saved.music !== false,
      sfx: saved.sfx !== false,
      unlocked, recipes: [...new Set(known)], completed, bestMoves, town: readTown(saved.town),
    };
  } catch {
    return { music: true, sfx: true, unlocked: 0, recipes: [], completed: false, bestMoves: {}, town: readTown() };
  }
}

const preferences = readPreferences();
let song;
const soundFiles = {
  step: 'step', push: 'push', bump: 'bump', 'wrong-plate': 'push',
  grilled: 'grilled', steamed: 'steamed', victory: 'victory', 'steam-door': 'steam-door',
};
const soundPlayers = new Map();

let state = makeRound(preferences.unlocked, 'lightmao');
let started = false;
let facing = 'right';
let tileLevel = -1;
let roundTimer = 0;
let victoryTimer = 0;
let recordBroken = false;
let pointer = null;
let lastKeyAt = 0;
let audioReady = false;
let returnScene = 'home';
let levelAward = 0;
const puzzleScreen = byId('puzzle-screen');
const tokenNodes = new Map();
const clearedLevels = () => preferences.completed ? levels.length : preferences.unlocked;

function mergeProgress(saved) {
  preferences.unlocked = Math.max(preferences.unlocked, saved.unlocked);
  preferences.completed ||= saved.completed;
  preferences.recipes = [...new Set([...preferences.recipes, ...saved.recipes])];
  for (const [levelName, steps] of Object.entries(saved.bestMoves)) {
    preferences.bestMoves[levelName] = Math.min(preferences.bestMoves[levelName] ?? Infinity, steps);
  }
  preferences.town = mergeTown(preferences.town, saved.town);
}

function savePreferences() {
  try {
    mergeProgress(readPreferences());
    localStorage.setItem(storageKey, JSON.stringify(preferences));
  } catch {}
}

function syncSound() {
  for (const toggle of audioToggles) {
    toggle.setAttribute('aria-pressed', String(preferences[toggle.dataset.audioSetting]));
  }
  if (audioReady && preferences.music && !document.hidden) {
    if (!song) {
      song = new Audio();
      song.preload = 'none';
      song.loop = true;
      song.volume = .48;
      song.src = './assets/kitchen-theme.mp3';
    }
    if (song.paused) song.play().catch(() => {});
  } else {
    song?.pause();
  }
}

function getSound(filename) {
  if (!soundPlayers.has(filename)) {
    const player = new Audio();
    player.preload = 'auto';
    player.src = './assets/sfx/' + filename + '.mp3';
    soundPlayers.set(filename, player);
  }
  return soundPlayers.get(filename);
}

function sound(name, volume = name === 'step' ? .48 : .70) {
  const filename = soundFiles[name];
  if (!preferences.sfx || !filename || document.hidden) return;
  const source = getSound(filename);
  source.volume = volume;
  source.currentTime = 0;
  source.play().catch(() => {});
}

function place(element, point) {
  element.style.setProperty('--x', point.x);
  element.style.setProperty('--y', point.y);
}

function makeArt(name) {
  const art = document.createElement('div');
  art.className = 'art art-' + name;
  return art;
}

function refreshLevel() {
  const { rows, name } = boardFor(state);
  board.style.setProperty('--cols', rows[0].length);
  board.style.setProperty('--rows', rows.length);
  byId('level-name').textContent = name;
  byId('level-number').textContent = '第 ' + (state.level + 1) + ' 关';
  byId('level-menu').hidden = Boolean(state.order);
  byId('order-title').hidden = !state.order;
  byId('order-title').textContent = name;
  tiles.replaceChildren();
  tokens.replaceChildren();
  effects.replaceChildren();
  tokenNodes.clear();
  const tileNodes = [];
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      const tile = document.createElement('div');
      tile.className = cell === '#' ? 'tile wall' : 'tile floor' + ((x + y) % 2 ? ' alt' : '');
      const target = state.plates.find(plate => plate.x === x && plate.y === y);
      if (target) {
        const kind = menu[target.kind];
        tile.classList.add('target');
        if (target.kind === 'p') tile.classList.add('berry');
        if (target.kind === 'h') tile.classList.add('honey');
        tile.dataset.plate = target.kind;
        tile.dataset.x = String(x);
        tile.dataset.y = String(y);
        tile.append(makeArt('plate'));
        const stamp = document.createElement('span');
        stamp.className = 'stamp';
        stamp.textContent = kind.mark;
        tile.append(stamp);
      }
      if (cell === '+') {
        tile.classList.add('lemon-tile');
        tile.append(makeArt('lemon'));
      }
      if (cell === 'D') {
        tile.classList.add('steam-door');
        const panel = document.createElement('span');
        panel.className = 'steam-door-panel';
        tile.append(panel);
      }
      tileNodes.push(tile);
    });
  });
  tiles.append(...tileNodes);
  byId('order-chips').replaceChildren(...state.plates.map(({ kind }) => {
    const chip = document.createElement('span');
    chip.className = 'order-chip' + (kind === 'p' ? ' berry' : kind === 'h' ? ' honey' : '');
    chip.textContent = menu[kind].name + ' → ' + menu[kind].dish;
    return chip;
  }));
  tileLevel = state.level;
}

function drawPiece(id, point, artName, player = false) {
  let node = tokenNodes.get(id);
  if (!node) {
    node = document.createElement('div');
    node.className = 'positioned token';
    node.append(makeArt(artName));
    if (player) node.dataset.player = '';
    else node.dataset.fish = String(id);
    tokens.append(node);
    tokenNodes.set(id, node);
  }
  place(node, point);
  node.firstElementChild.className = 'art art-' + artName;
  if (player) node.dataset.face = facing;
  else {
    node.dataset.served = String(point.served);
    node.dataset.seasoned = String(point.seasoned && !point.served);
  }
}

function updateTip(gateOpened) {
  let copy = boardFor(state).tip;
  let notice = false;
  if (gateOpened) {
    copy = '清蒸鲜鱼上桌啦！蒸汽把门顶开了。';
    notice = true;
  } else if (state.stuckId !== null) {
    copy = '小鱼卡在墙角了，可以撤销一步。';
    notice = true;
  } else if (state.event === 'gate-locked') {
    copy = '门还关着，先把粉鱼送上蒸盘。';
    notice = true;
  } else if (state.event === 'wrong-plate') {
    copy = '餐盘不匹配，可以继续把鱼推走。';
    notice = true;
  } else if (state.event === 'needs-seasoning') {
    copy = '还差一点柠檬味，先把蓝鱼推过柠檬格。';
    notice = true;
  } else if (state.event === 'season') {
    copy = '调味好了！现在可以把蓝鱼送上金盘。';
    notice = true;
  } else if (state.event === 'bump') {
    copy = '这一步走不通，换个方向试试。';
    notice = true;
  } else if (state.event === 'serve') {
    const cooked = state.fish.find(piece => piece.id === state.servedId);
    copy = menu[cooked.kind].dish + '上桌啦！';
    notice = true;
  }
  if (tip.textContent !== copy) tip.textContent = copy;
  tip.dataset.notice = String(notice);
}

function render(gateOpened = false) {
  if (tileLevel !== state.level) refreshLevel();
  drawPiece('player', state.player, 'player', true);
  for (const piece of state.fish) {
    const item = menu[piece.kind];
    drawPiece(piece.id, piece, piece.served ? item.cookedArt : item.rawArt);
  }
  for (const tile of tiles.querySelectorAll('.target')) {
    tile.classList.toggle('occupied', state.fish.some(piece => piece.served && piece.x === Number(tile.dataset.x) && piece.y === Number(tile.dataset.y)));
  }
  const gateIsOpen = steamGateOpen(state);
  for (const tile of tiles.querySelectorAll('.steam-door')) {
    tile.classList.toggle('door-open', gateIsOpen);
  }
  const view = viewFor(state);
  byId('served-count').textContent = view.served + '/' + view.total;
  byId('moves').textContent = String(state.moves);
  undo.disabled = !state.history.length;
  const clearedCount = clearedLevels();
  byId('cleared-count').textContent = '已通关 ' + clearedCount + '/' + levels.length;
  for (const [index, tab] of tabs.entries()) {
    const cleared = index < clearedCount;
    tab.disabled = index > preferences.unlocked;
    tab.toggleAttribute('data-cleared', cleared);
    if (index === state.level) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
    const progress = cleared ? '已通关' : tab.disabled ? '未解锁' : '已解锁';
    tab.setAttribute('aria-label', '第' + (index + 1) + '关 ' + levels[index].name + '，' + progress);
  }
  updateTip(gateOpened);
}

function celebrate(piece, seasoning = false) {
  if (!piece) return;
  const sparkle = document.createElement('div');
  sparkle.className = 'positioned effect';
  sparkle.textContent = '✦';
  place(sparkle, piece);
  effects.append(sparkle);
  sparkle.addEventListener('animationend', () => sparkle.remove(), { once: true });
  sound(seasoning ? 'push' : menu[piece.kind].sound);
}

function showSteam(piece) {
  const { rows } = boardFor(state);
  for (const gate of state.gates) {
    const trail = document.createElement('span');
    trail.className = 'positioned steam-trail';
    place(trail, piece);
    trail.style.setProperty('--travel-x', (gate.x - piece.x) * board.clientWidth / rows[0].length + 'px');
    trail.style.setProperty('--travel-y', (gate.y - piece.y) * board.clientHeight / rows.length + 'px');
    for (let i = 0; i < 3; i++) trail.append(document.createElement('i'));
    effects.append(trail);
    trail.lastElementChild.addEventListener('animationend', () => trail.remove(), { once: true });
  }
  sound('steam-door', .58);
}

function showStuckFish() {
  const piece = state.fish.find(fish => fish.id === state.stuckId);
  const art = tokenNodes.get(piece.id).firstElementChild;
  const tile = tiles.children[piece.y * boardFor(state).rows[0].length + piece.x];
  art.classList.add('fish-stuck');
  tile.classList.add('stuck-tile');
  art.addEventListener('animationend', () => art.classList.remove('fish-stuck'), { once: true });
  tile.addEventListener('animationend', () => tile.classList.remove('stuck-tile'), { once: true });
  sound('bump', .32);
}

function showResult() {
  const all = state.phase === 'win';
  const lastDish = state.fish.find(piece => piece.id === state.servedId) ?? state.fish[0];
  const art = byId('result-art');
  art.className = 'result-art art art-' + menu[lastDish.kind].cookedArt;
  art.hidden = all;
  const platter = byId('final-platter');
  platter.hidden = !all;
  if (all) {
    platter.replaceChildren(...Object.entries(menu).filter(([kind]) =>
      state.fish.some(piece => piece.kind === kind && piece.served)
    ).map(([, dish]) => {
      const serving = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = dish.dish;
      serving.append(makeArt(dish.cookedArt), label);
      return serving;
    }));
  }
  byId('result-title').textContent = state.order ? menu[lastDish.kind].dish + '做好了！' : all ? '轻喵招牌套餐' : '上菜啦！';
  byId('result-detail').textContent = '本次 ' + state.moves + ' 步 · 推鱼 ' + state.pushes + ' 次'
    + (levelAward ? ' · +' + levelAward + ' 装修积分' : '');
  const best = byId('result-best');
  best.textContent = state.order ? '回厨房就能把菜打包送出去。'
    : '个人最佳 ' + preferences.bestMoves[levels[state.level].name] + ' 步' + (recordBroken ? ' · 新纪录' : '');
  best.toggleAttribute('data-record', recordBroken);
  next.textContent = state.order ? '回厨房' : all ? '再玩一轮' : '下一关';
  byId('replay').hidden = Boolean(state.order);
  byId('result-town').hidden = Boolean(state.order);
  byId('result-recipes').hidden = !all;
  complete.hidden = false;
}

function start() {
  audioReady = true;
  if (!started) {
    started = true;
    intro.hidden = true;
    byId('start').blur();
    if (preferences.sfx) ['step', 'push', 'bump'].forEach(getSound);
  }
  syncSound();
}

function clearCelebration() {
  clearTimeout(roundTimer);
  clearTimeout(victoryTimer);
  recordBroken = false;
  levelAward = 0;
  effects.replaceChildren();
  complete.hidden = true;
}

function changeLevel(index, order = null) {
  clearCelebration();
  facing = 'right';
  state = makeRound(index, state.playerId, order);
  tileLevel = -1;
  render();
}

function dispatch(action) {
  start();
  const previous = state;
  state = applyAction(state, state.playerId, action);
  if (previous === state) return;
  if (action.type === 'move' && (action.direction === 'left' || action.direction === 'right')) facing = action.direction;
  if (action.type !== 'move') clearCelebration();
  if (action.type === 'reset' || action.type === 'next') tileLevel = -1;
  const gateOpened = state.event === 'serve' && steamGateOpen(state) && !steamGateOpen(previous);
  if (state.event === 'serve') {
    const dish = state.fish.find(piece => piece.id === state.servedId);
    celebrate(dish);
    if (gateOpened) showSteam(dish);
    if (state.phase !== 'playing') {
      mergeProgress(readPreferences());
      if (state.order) {
        preferences.town = updateTown(preferences.town, clearedLevels(), { type: 'cook', id: state.order });
      } else {
        const cleared = clearedLevels();
        const levelName = levels[state.level].name;
        const previousBest = preferences.bestMoves[levelName];
        recordBroken = previousBest !== undefined && state.moves < previousBest;
        preferences.bestMoves[levelName] = Math.min(previousBest ?? Infinity, state.moves);
        preferences.unlocked = Math.max(preferences.unlocked, Math.min(state.level + 1, levels.length - 1));
        if (state.phase === 'win') preferences.completed = true;
        levelAward = (clearedLevels() - cleared) * 4;
      }
      preferences.recipes = [...new Set([...preferences.recipes, ...state.fish.filter(piece => piece.served).map(piece => piece.kind)])];
      savePreferences();
      roundTimer = setTimeout(showResult, 720);
      victoryTimer = setTimeout(() => sound('victory'), 650);
    }
  } else if (state.event === 'season') {
    celebrate(state.fish.find(piece => piece.id === state.servedId), true);
  } else if (state.stuckId === null) {
    sound(['needs-seasoning', 'gate-locked'].includes(state.event) ? 'bump' : state.event);
  }
  render(gateOpened);
  if (state.stuckId !== null) showStuckFish();
}

function showRecipes() {
  byId('recipe-status').textContent = preferences.completed
    ? '已解锁轻喵的招牌套餐。'
    : '完成关卡，把做过的菜收进食谱册。';
  byId('recipe-list').replaceChildren(...Object.entries(menu).map(([kind, item]) => {
    const row = document.createElement('li');
    const known = preferences.recipes.includes(kind);
    row.dataset.known = String(known);
    row.append(makeArt(known ? item.cookedArt : 'plate'));
    const text = document.createElement('span');
    text.textContent = known ? item.dish : '待解锁';
    row.append(text);
    return row;
  }));
  if (!recipeBook.open) recipeBook.showModal();
}

function handleTownAction(action) {
  mergeProgress(readPreferences());
  const nextTown = updateTown(preferences.town, clearedLevels(), action);
  if (nextTown === preferences.town) return false;
  preferences.town = nextTown;
  savePreferences();
  return true;
}

function openPuzzle(kind, from) {
  mergeProgress(readPreferences());
  returnScene = from;
  byId('town-game').hidden = true;
  puzzleScreen.hidden = false;
  byId('puzzle-back').textContent = from === 'workshop' ? '‹ 厨房' : from === 'shop' ? '‹ 蒸鱼铺' : '‹ 小镇';
  byId('result-town').textContent = '返回' + (from === 'workshop' ? '厨房' : from === 'shop' ? '蒸鱼铺' : '小镇');
  changeLevel(preferences.unlocked, kind === 'levels' ? null : kind);
  start();
  window.scrollTo(0, 0);
}

const town = mountTown({
  getProgress: () => ({ town: preferences.town, cleared: clearedLevels(), level: preferences.unlocked, total: levels.length }),
  onAction: handleTownAction,
  onPuzzle: openPuzzle,
  onNavigate: () => {
    clearCelebration();
    pointer = null;
    puzzleScreen.hidden = true;
    byId('level-menu').open = false;
  },
  onRecipes: showRecipes,
  playSound: sound,
});

byId('town-settings-open').addEventListener('click', () => townSettings.showModal());
byId('puzzle-back').addEventListener('click', () => town.navigate(returnScene));
byId('result-town').addEventListener('click', () => town.navigate(returnScene));
window.addEventListener('storage', event => {
  if (event.key !== storageKey) return;
  mergeProgress(readPreferences());
  if (puzzleScreen.hidden) town.refresh();
  else render();
});

byId('start').addEventListener('click', start);
byId('open-recipes').addEventListener('click', showRecipes);
byId('result-recipes').addEventListener('click', showRecipes);
undo.addEventListener('click', () => dispatch({ type: 'undo' }));
byId('reset').addEventListener('click', () => dispatch({ type: 'reset' }));
byId('replay').addEventListener('click', () => dispatch({ type: 'reset' }));
next.addEventListener('click', () => {
  if (state.order) town.navigate('workshop');
  else if (state.phase === 'win') changeLevel(0);
  else dispatch({ type: 'next' });
});
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => {
    byId('level-menu').open = false;
    start();
    if (index !== state.level) changeLevel(index);
  });
}
for (const button of document.querySelectorAll('[data-direction]')) {
  button.addEventListener('click', () => dispatch({ type: 'move', direction: button.dataset.direction }));
}
for (const toggle of audioToggles) {
  toggle.addEventListener('click', () => {
    const setting = toggle.dataset.audioSetting;
    preferences[setting] = !preferences[setting];
    if (setting === 'music' && preferences.music) audioReady = true;
    savePreferences();
    syncSound();
    if (setting === 'sfx' && preferences.sfx) sound('push');
  });
}
document.addEventListener('visibilitychange', syncSound);

// Mobile browsers may suppress the synthetic click immediately after a board swipe.
puzzleScreen.addEventListener('touchend', event => {
  if (!event.cancelable || event.changedTouches.length !== 1) return;
  const control = event.target.closest('button, summary');
  if (!control || control.disabled) return;
  const point = event.changedTouches[0];
  if (!control.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
  event.preventDefault();
  control.click();
}, { passive: false });

window.addEventListener('keydown', event => {
  if (puzzleScreen.hidden || recipeBook.open || event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (moveKeys[key]) {
    event.preventDefault();
    if (event.repeat && performance.now() - lastKeyAt < 130) return;
    lastKeyAt = performance.now();
    dispatch({ type: 'move', direction: moveKeys[key] });
  } else if (!event.repeat && (key === 'z' || key === 'r')) {
    event.preventDefault();
    dispatch({ type: key === 'z' ? 'undo' : 'reset' });
  }
});

board.addEventListener('pointerdown', event => {
  if (!started || state.phase !== 'playing' || !event.isPrimary) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  board.setPointerCapture(event.pointerId);
});
board.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  pointer = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 17) return;
  const direction = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  dispatch({ type: 'move', direction });
});
board.addEventListener('pointercancel', () => { pointer = null; });

function runSelfTests() {
  const id = 'test';
  const one = makeRound(0, id);
  const perform = (level, sequence) => [...sequence].reduce((s, letter) => applyAction(s, id, {
    type: 'move', direction: { L: 'left', R: 'right', U: 'up', D: 'down' }[letter],
  }), level);
  const bump = perform(one, 'L');
  const served = perform(one, 'RR');
  const unserved = applyAction(served, id, { type: 'undo' });
  const third = makeRound(3, id);
  const passedWrong = perform(third, 'RUDLLUURR');
  const blockedNear = perform(third, 'ULURR');
  const nine = makeRound(6, id);
  const seasoned = perform(nine, 'RR');
  const cookedLemon = perform(seasoned, 'R');
  const rawByPlate = { ...nine, player: {x: 3, y: 2}, fish: [{...nine.fish[0], x: 4, y: 2}] };
  const unseasoned = perform(rawByPlate, 'R');
  const steam = makeRound(4, id);
  const blockedSteam = perform(steam, 'RRR');
  const openSteam = perform(steam, 'RRU');
  const undoneSteam = applyAction(openSteam, id, { type: 'undo' });
  const stuck = perform(one, 'URDRDL');
  const short = perform(makeRound(5, id), 'RURUULDDRDRDLLLURDRUU');
  const light = perform(makeRound(5, id), 'RDRRUULULDRDRDLLLURDRUU');
  const completed = referenceRoute().reduce((s, step) => applyAction(s, id, step.action), one);
  const steamOrder = perform(makeRound(0, id, 'steam'), 'URR');
  const lemonOrder = perform(makeRound(0, id, 'lemon'), 'RRURD');
  return {
    'Wall blocks input without incrementing moves': { pass: bump.moves === 0 && bump.event === 'bump' },
    'Matching plate serves and undo restores the fish': { pass: served.phase === 'served' && unserved.phase === 'playing' && !unserved.fish[0].served && unserved.moves === 1 },
    'Wrong plate permits a raw fish to pass through': { pass: passedWrong.event === 'wrong-plate' && passedWrong.fish.some(fish => fish.kind === 'p' && !fish.served && fish.x === 4 && fish.y === 2) },
    'Early near plate locks its corridor tile': { pass: blockedNear.fish.some(fish => fish.kind === 'b' && fish.served && fish.x === 4) && blockedNear.phase === 'playing' },
    'Lemon travel persists and seasoning is required': { pass: seasoned.event === 'season' && seasoned.fish[0].seasoned && cookedLemon.fish[0].served && unseasoned.event === 'needs-seasoning' && !unseasoned.fish[0].served },
    'A steamed fish opens the door and undo closes it': { pass: blockedSteam.event === 'gate-locked' && steamGateOpen(openSteam) && !steamGateOpen(undoneSteam) && !steamGateOpen(applyAction(openSteam, id, { type: 'reset' })) },
    'Only an unserved fish in a permanent corner is flagged': { pass: stuck.stuckId === 0 && bump.stuckId === null && served.stuckId === null },
    'Fewer pushes and fewer steps have different routes': { pass: short.phase === 'served' && light.phase === 'served' && short.moves < light.moves && short.pushes > light.pushes },
    'Reference actions complete all 12 levels': { pass: completed.phase === 'win' && completed.level === 11 && completed.fish.length === 3 && completed.fish.every(fish => fish.served) },
    'Shop orders can be cooked independently of level progression': { pass: steamOrder.phase === 'served' && lemonOrder.phase === 'served' },
  };
}

window.__omGame = {
  getState: () => ({ ...viewFor(state), town: preferences.town }),
  getStats: () => ({ entities: state.fish.length + 1, tick: state.moves, audio: { musicOn: preferences.music, musicPlaying: Boolean(song && !song.paused), effectsOn: preferences.sfx } }),
  runSelfTests,
  sendAction(action) {
    if (action.type === 'start' && puzzleScreen.hidden) openPuzzle('levels', 'home');
    else if (action.type === 'start') start();
    else dispatch(action);
  },
};

if (preferences.unlocked > 0) {
  byId('intro-copy').textContent = '从上次解锁的关卡继续，也可以在上方选关重玩。';
  byId('start').textContent = (preferences.completed ? '重玩第 ' : '继续第 ') + (state.level + 1) + ' 关';
}
syncSound();
