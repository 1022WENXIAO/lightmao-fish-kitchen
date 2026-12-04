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
    name: "回字厨房",
    tip: "有时要绕到鱼的另一侧，才能把它推上盘。",
    rows: [
      "########",
      "#X.....#",
      "#..b#p.#",
      "#...#..#",
      "#.@..Y.#",
      "########",
    ],
  },
  {
    name: "交叉备菜",
    tip: "给两条鱼留出转身的过道。",
    rows: [
      "########",
      "#..Y...#",
      "#.#..b.#",
      "#...#..#",
      "#.p.X@.#",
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
    name: "一条长案台",
    tip: "两条鱼要沿着同一条长案台，去不同的餐盘。",
    rows: [
      "#########",
      "#Y.....X#",
      "#.b#p...#",
      "#....#..#",
      "#...#...#",
      "#...@...#",
      "#########",
    ],
  },
  {
    name: "厨房接力",
    tip: "同一条过道要走好几次，先给下一条鱼留路。",
    rows: [
      "#########",
      "#....X..#",
      "#..#....#",
      "#.p..#Y.#",
      "#..b....#",
      "##..@...#",
      "#########",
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
    name: "招牌三菜拼盘",
    tip: "蓝鱼先调味，粉鱼送粉盘，奶黄金鱼送薄荷绿盘。",
    seasoning: true,
    rows: [
      "#########",
      "#...X...#",
      "#.#+...Y#",
      "#..b#p..#",
      "#..@.h..#",
      "#Z..#...#",
      "#########",
    ],
  },
];

const directions = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const maxUndo = 120;

export function makeRound(level, playerId) {
  const fish = [];
  const plates = [];
  const lemons = [];
  let player = { x: 1, y: 1 };
  levels[level].rows.forEach((row, y) => {
    [...row].forEach((symbol, x) => {
      if (symbol === '@') player = { x, y };
      if ('bph'.includes(symbol)) fish.push({ id: fish.length, kind: symbol, x, y, served: false, seasoned: false });
      if ('XYZ'.includes(symbol)) plates.push({ kind: { X: 'b', Y: 'p', Z: 'h' }[symbol], x, y });
      if (symbol === '+') lemons.push({ x, y });
    });
  });
  return { playerId, level, player, fish, plates, lemons, history: [], moves: 0, pushes: 0, phase: 'playing', event: 'start' };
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
    case 'next': return state.phase === 'served';
    default: return false;
  }
}

function occupies(piece, x, y) {
  return piece.x === x && piece.y === y;
}

function floorAt(level, x, y) {
  const symbol = levels[level].rows[y]?.[x];
  return Boolean(symbol && symbol !== '#');
}

function move(state, delta) {
  const x = state.player.x + delta.x;
  const y = state.player.y + delta.y;
  if (!floorAt(state.level, x, y)) return { ...state, event: 'bump' };

  const pushed = state.fish.find(piece => occupies(piece, x, y));
  let fish = state.fish;
  let event = 'step';
  if (pushed) {
    const nextX = x + delta.x;
    const nextY = y + delta.y;
    if (pushed.served || !floorAt(state.level, nextX, nextY) || fish.some(piece => occupies(piece, nextX, nextY))) {
      return { ...state, event: 'bump' };
    }
    const plate = state.plates.find(piece => occupies(piece, nextX, nextY));
    const takesLemon = levels[state.level].seasoning && pushed.kind === 'b';
    const newlySeasoned = takesLemon && !pushed.seasoned && state.lemons.some(tile => occupies(tile, nextX, nextY));
    const seasoned = pushed.seasoned || newlySeasoned;
    const matched = plate?.kind === pushed.kind;
    const served = matched && (!takesLemon || seasoned);
    fish = fish.map(piece => piece.id === pushed.id ? { ...piece, x: nextX, y: nextY, served, seasoned } : piece);
    if (served) event = 'serve';
    else if (newlySeasoned) event = 'season';
    else if (matched) event = 'needs-seasoning';
    else event = plate ? 'wrong-plate' : 'push';
  }

  const allServed = fish.every(piece => piece.served);
  const previous = { player: state.player, fish: state.fish, moves: state.moves, pushes: state.pushes };
  return {
    ...state, player: { x, y }, fish, moves: state.moves + 1, pushes: state.pushes + Number(Boolean(pushed)),
    phase: allServed ? (state.level + 1 === levels.length ? 'win' : 'served') : 'playing',
    event, servedId: event === 'serve' || event === 'season' ? pushed.id : null,
    history: [...state.history.slice(-(maxUndo - 1)), previous],
  };
}

export function applyAction(state, playerId, action) {
  if (!validateAction(state, playerId, action)) return state;
  switch (action.type) {
    case 'move': return move(state, directions[action.direction]);
    case 'undo': return { ...state, ...state.history.at(-1), history: state.history.slice(0, -1), phase: 'playing', event: 'undo', servedId: null };
    case 'reset': return makeRound(state.level, state.playerId);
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

const solutions = ["RR","LDRRUU","RUDLLUURRRRLLDDLULURR","URUDDRRURUULDDUULLL","DLLLULURDRUURURDDRDL","ULLRUURRDRULLLLLDD","LUULULURRRRLLLDDRRURURLLLL","LULLUURDLDRRRRDRULLULDLUULURRR","RRR","LURRLULURRRDRDLLDLUUU","RRRRULLLUURULDDLLUURR","UURRRDDLUDLLLULDUUURRDRRR"];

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
