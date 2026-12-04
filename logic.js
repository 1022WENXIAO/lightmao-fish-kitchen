export const meta = { minPlayers: 1, maxPlayers: 1, tickRate: 20, serverTick: false };

export const levels = [
  {
    name: "先来一盘",
    tip: "把薄荷蓝小鱼推到金色餐盘。",
    rows: [
      "#######",
      "#.....#",
      "#@b.X.#",
      "#.....#",
      "#######",
    ],
  },
  {
    name: "两鱼两味",
    tip: "薄荷蓝鱼送金盘，莓粉鱼送粉盘。",
    rows: [
      "#######",
      "#..Y..#",
      "#..p..#",
      "#.@...#",
      "#.b.X.#",
      "#######",
    ],
  },
  {
    name: "拐个弯上菜",
    tip: "绕到鱼的另一边，先横推，再把它送进金盘。",
    rows: [
      "#######",
      "#.....#",
      "#..b.@#",
      "#.#...#",
      "#...X.#",
      "#######",
    ],
  },
  {
    name: "窄道上菜",
    tip: "餐盘上菜后会占住一格。想想最里面那盘该什么时候上。",
    rows: [
      "########",
      "#...####",
      "#...X.Y#",
      "#.bp####",
      "#.@.####",
      "########",
    ],
  },
  {
    name: "蒸汽厨房",
    tip: "粉鱼上蒸盘会顶开糖果门。门开了，蓝鱼才能去烤盘。",
    rows: [
      "#########",
      "#..Y#...#",
      "#..p#...#",
      "#@..D.X.#",
      "#..b#...#",
      "#...#...#",
      "#########",
    ],
  },
  {
    name: "两条备菜路",
    tip: "想少推几次，还是少走几步？两种走法都能上齐。",
    rows: [
      "########",
      "#..#...#",
      "#....Y.#",
      "####p..#",
      "#..@.b.#",
      "#.X....#",
      "########",
    ],
  },
  {
    name: "柠檬初课",
    tip: "先把薄荷蓝鱼推过柠檬格，再把它送上金盘。",
    seasoning: true,
    rows: [
      "########",
      "#......#",
      "#@b.+X.#",
      "#......#",
      "########",
    ],
  },
  {
    name: "往角落送菜",
    tip: "先把鱼对准餐盘所在的那一列。",
    rows: [
      "########",
      "#..#..Y#",
      "#...p..#",
      "#.#.#..#",
      "#..b...#",
      "#X..@..#",
      "########",
    ],
  },
  {
    name: "拐弯腌鱼",
    tip: "调味后可以继续推，柠檬味会跟着鱼走。",
    seasoning: true,
    rows: [
      "########",
      "#..X...#",
      "#.....Y#",
      "#..p#..#",
      "#..b.+.#",
      "#..@...#",
      "########",
    ],
  },
  {
    name: "错峰备菜",
    tip: "粉鱼可以直接上菜。薄荷蓝鱼要先碰到柠檬格。",
    seasoning: true,
    rows: [
      "#########",
      "#..+.X..#",
      "#..#....#",
      "#...b..Y#",
      "#.#....p#",
      "#..@....#",
      "#########",
    ],
  },
  {
    name: "柠檬蒸汽",
    tip: "用粉鱼开门，再推蓝鱼穿过门去找柠檬和金盘。",
    seasoning: true,
    rows: [
      "#########",
      "#..X#Y..#",
      "#...#p..#",
      "#..+#...#",
      "#...D..@#",
      "#...#b..#",
      "#...#...#",
      "#########",
    ],
  },
  {
    name: "招牌三菜拼盘",
    tip: "粉鱼开门，蓝鱼过柠檬格。绿盘上菜后会占用过道，安排好上菜顺序。",
    seasoning: true,
    rows: [
      "##########",
      "#..Y#...X#",
      "#..p#....#",
      "#...D.Z..#",
      "#..b#.+..#",
      "#...#.h..#",
      "#@..#....#",
      "##########",
    ],
  },
];

export const orders = {
  steam: {
    name: '开张第一锅',
    tip: '绕到莓粉鱼左边，把它推到粉色蒸盘。',
    rows: ['#######', '#.....#', '#..p.Y#', '#.@...#', '#######'],
  },
  lemon: {
    name: '常客的柠檬订单',
    tip: '先把蓝鱼推过柠檬，再从上面把鱼送进金盘。',
    seasoning: true,
    rows: ['#######', '#.....#', '#@b.+.#', '#...X.#', '#######'],
  },
};
orders.refill = { ...orders.steam, name: '奶泡的堂食订单' };

export function boardFor(state) {
  return state.order ? orders[state.order] : levels[state.level];
}

const directions = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const maxUndo = 120;

export function makeRound(level, playerId, order = null) {
  const fish = [];
  const plates = [];
  const lemons = [];
  const gates = [];
  let player = { x: 1, y: 1 };
  boardFor({ level, order }).rows.forEach((row, y) => {
    [...row].forEach((symbol, x) => {
      if (symbol === '@') player = { x, y };
      if ('bph'.includes(symbol)) fish.push({ id: fish.length, kind: symbol, x, y, served: false, seasoned: false });
      if ('XYZ'.includes(symbol)) plates.push({ kind: { X: 'b', Y: 'p', Z: 'h' }[symbol], x, y });
      if (symbol === '+') lemons.push({ x, y });
      if (symbol === 'D') gates.push({ x, y });
    });
  });
  return { playerId, level, order, player, fish, plates, lemons, gates, history: [], moves: 0, pushes: 0, phase: 'playing', event: 'start', servedId: null, stuckId: null };
}

export function setup(ctx, players) {
  return makeRound(0, players[0] ?? 'lightmao');
}

export function validateAction(state, playerId, action) {
  if (playerId === null || playerId !== state.playerId || !action || typeof action !== 'object') return false;
  switch (action.type) {
    case 'move': return state.phase === 'playing' && Object.hasOwn(directions, action.direction);
    case 'undo': return state.history.length > 0;
    case 'reset': return true;
    case 'next': return !state.order && state.phase === 'served';
    default: return false;
  }
}

function occupies(piece, x, y) {
  return piece.x === x && piece.y === y;
}

function isWall(layout, x, y) {
  const symbol = layout.rows[y]?.[x];
  return !symbol || symbol === '#';
}

export function steamGateOpen(state) {
  return state.gates.length > 0 && state.fish.some(piece => piece.kind === 'p' && piece.served);
}

function inWallCorner(layout, x, y) {
  return (isWall(layout, x - 1, y) || isWall(layout, x + 1, y))
    && (isWall(layout, x, y - 1) || isWall(layout, x, y + 1));
}

function move(state, delta) {
  const layout = boardFor(state);
  const x = state.player.x + delta.x;
  const y = state.player.y + delta.y;
  const open = steamGateOpen(state);
  const blockedGate = (atX, atY) => !open && state.gates.some(gate => occupies(gate, atX, atY));
  if (isWall(layout, x, y)) return { ...state, event: 'bump', stuckId: null };
  if (blockedGate(x, y)) return { ...state, event: 'gate-locked', stuckId: null };

  const pushed = state.fish.find(piece => occupies(piece, x, y));
  let fish = state.fish;
  let event = 'step';
  let stuckId = null;
  if (pushed) {
    const nextX = x + delta.x;
    const nextY = y + delta.y;
    if (pushed.served || isWall(layout, nextX, nextY) || fish.some(piece => occupies(piece, nextX, nextY))) {
      return { ...state, event: 'bump', stuckId: null };
    }
    if (blockedGate(nextX, nextY)) return { ...state, event: 'gate-locked', stuckId: null };
    const plate = state.plates.find(piece => occupies(piece, nextX, nextY));
    const takesLemon = layout.seasoning && pushed.kind === 'b';
    const newlySeasoned = takesLemon && !pushed.seasoned && state.lemons.some(tile => occupies(tile, nextX, nextY));
    const seasoned = pushed.seasoned || newlySeasoned;
    const matched = plate?.kind === pushed.kind;
    const served = matched && (!takesLemon || seasoned);
    fish = fish.map(piece => piece.id === pushed.id ? { ...piece, x: nextX, y: nextY, served, seasoned } : piece);
    if (!served && inWallCorner(layout, nextX, nextY)) stuckId = pushed.id;
    if (served) event = 'serve';
    else if (newlySeasoned) event = 'season';
    else if (matched) event = 'needs-seasoning';
    else event = plate ? 'wrong-plate' : 'push';
  }

  const allServed = fish.every(piece => piece.served);
  const previous = { player: state.player, fish: state.fish, moves: state.moves, pushes: state.pushes };
  return {
    ...state, player: { x, y }, fish, moves: state.moves + 1, pushes: state.pushes + Number(Boolean(pushed)),
    phase: allServed ? (!state.order && state.level + 1 === levels.length ? 'win' : 'served') : 'playing',
    event, stuckId, servedId: event === 'serve' || event === 'season' ? pushed.id : null,
    history: [...state.history.slice(-(maxUndo - 1)), previous],
  };
}

export function applyAction(state, playerId, action) {
  if (!validateAction(state, playerId, action)) return state;
  switch (action.type) {
    case 'move': return move(state, directions[action.direction]);
    case 'undo': return { ...state, ...state.history.at(-1), history: state.history.slice(0, -1), phase: 'playing', event: 'undo', servedId: null, stuckId: null };
    case 'reset': return makeRound(state.level, state.playerId, state.order);
    case 'next': return makeRound(state.level + 1, state.playerId);
    default: return state;
  }
}

export function isGameOver(state) {
  return { over: state.phase === 'win', winners: state.phase === 'win' ? [state.playerId] : [] };
}

export function viewFor(state) {
  const { x, y } = state.player;
  return {
    phase: state.phase, selfId: state.playerId, players: { [state.playerId]: { x, z: y } },
    level: state.level + 1, moves: state.moves, pushes: state.pushes,
    served: state.fish.filter(piece => piece.served).length, total: state.fish.length,
  };
}

export function summarize(state) {
  const { level, moves, pushes, served, total, phase } = viewFor(state);
  return { level, moves, pushes, served, total, phase };
}

const solutions = [
  "RR",
  "LDRRUU",
  "LULLDRURDD",
  "RUDLLUURRRRLLDDLULURR",
  "RRULDDDRULURRR",
  "RURUULDDRDRDLLLURDRUU",
  "RRR",
  "ULLRUURRDRULLLLLDD",
  "LURRLULURRRDRDLLDLUUU",
  "RRRRULLLUURULDDLLUURR",
  "LLUURDDDDLURULLLULLDRDRUUU",
  "RUUURULDDDRULURRRURDLDRLDDRUURDRUUU",
];

export function referenceRoute() {
  const actions = [];
  solutions.forEach((sequence, index) => {
    if (index) actions.push({ type: 'next' });
    for (const letter of sequence) {
      actions.push({ type: 'move', direction: { L: 'left', R: 'right', U: 'up', D: 'down' }[letter] });
    }
  });
  return actions.map((action, index) => ({ fromTick: index + 1, toTick: index + 1, action }));
}
