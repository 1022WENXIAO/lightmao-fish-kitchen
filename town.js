const kitchen = [
  { id: 'water', label: '接水管', hint: '接好水管，之后就能在水槽洗鱼。', cost: 1 },
  { id: 'power', label: '通电', hint: '接好电线，厨房的灯就会亮起来。', cost: 1 },
  { id: 'walls', label: '贴墙砖', hint: '给毛坯墙贴上奶油粉墙砖。', cost: 1 },
  { id: 'floor', label: '铺地砖', hint: '铺好防滑地面，就可以放厨房家具了。', cost: 1 },
  { id: 'sink', label: '装水槽', hint: '接上水管，以后可以在这里洗鱼。', cost: 1 },
  { id: 'counter', label: '装料理台', hint: '留出一块台面给轻喵备菜。', cost: 1 },
  { id: 'steamer', label: '装蒸笼', hint: '蒸笼上桌，清蒸鱼就有着落了。', cost: 1 },
  { id: 'curtain', label: '挂窗帘', hint: '挂上草莓奶油窗帘，厨房就完工啦。', cost: 1 },
];
const seasoning = { id: 'season', label: '装调味台', hint: '添一处摆柠檬的地方，给团团做柠檬烤鱼。', cost: 2, since: 'lemonAsked' };
const shop = [
  { id: 'shop-counter', label: '装店铺柜台', hint: '装好柜台，才能摆上第一份清蒸鱼。', cost: 1 },
  { id: 'table', label: '添桌椅', hint: '有了座位，喜欢堂食的奶泡也会来点单。', cost: 2, since: 'firstServed' },
];
const fixtures = [...kitchen, seasoning, ...shop];
const steps = [
  'prep', 'steamCooked', 'steamSent', 'plated', 'open', 'firstServed', 'lemonAsked',
  'lemonCooked', 'lemonSent', 'lemonServed', 'secondCooked', 'secondSent', 'secondServed',
];
const orderSteps = {
  steam: { from: 'prep', to: 'steamCooked', needs: 'curtain' },
  lemon: { from: 'lemonAsked', to: 'lemonCooked', needs: 'season' },
  refill: { from: 'lemonServed', to: 'secondCooked', needs: 'table' },
};
const nextSteps = {
  steamCooked: 'steamSent', steamSent: 'plated', plated: 'open', open: 'firstServed',
  firstServed: 'lemonAsked', lemonCooked: 'lemonSent', lemonSent: 'lemonServed',
  secondCooked: 'secondSent', secondSent: 'secondServed',
};
const byId = id => document.getElementById(id);
const reached = (state, milestone) => steps.indexOf(state.step) >= steps.indexOf(milestone);
const installed = (state, id) => state.installed.includes(id);

export function readTown(data) {
  const parts = Array.isArray(data?.installed) ? data.installed : [];
  return {
    installed: fixtures.filter(item => parts.includes(item.id)).map(item => item.id),
    step: steps.includes(data?.step) ? data.step : 'prep',
  };
}

export function mergeTown(current, saved) {
  return {
    installed: fixtures.filter(item => installed(current, item.id) || installed(saved, item.id)).map(item => item.id),
    step: reached(current, saved.step) ? current.step : saved.step,
  };
}

export function townPoints(state, cleared) {
  const sales = (reached(state, 'firstServed') ? 4 : 0)
    + (reached(state, 'lemonServed') ? 4 : 0) + (reached(state, 'secondServed') ? 4 : 0);
  return 1 + cleared * 4 + sales - fixtures.reduce((spent, item) => spent + (installed(state, item.id) ? item.cost : 0), 0);
}

function requirement(state, item) {
  if (item.since && !reached(state, item.since)) {
    return item.id === 'season' ? '等团团点了柠檬烤鱼后解锁。' : '先招待蒸鱼铺的第一位客人。';
  }
  const prerequisite = kitchen[kitchen.indexOf(item) - 1];
  return prerequisite && !installed(state, prerequisite.id) ? '先完成「' + prerequisite.label + '」。' : '';
}

export function updateTown(state, cleared, action) {
  if (action.type === 'install') {
    const item = fixtures.find(part => part.id === action.id);
    if (!item || installed(state, item.id) || requirement(state, item) || townPoints(state, cleared) < item.cost) return state;
    return { ...state, installed: [...state.installed, item.id] };
  }
  if (action.type === 'cook') {
    const order = orderSteps[action.id];
    return order && state.step === order.from && installed(state, order.needs) ? { ...state, step: order.to } : state;
  }
  if (action.type !== state.step || !nextSteps[action.type]) return state;
  if (action.type === 'steamSent' && !installed(state, 'shop-counter')) return state;
  return { ...state, step: nextSteps[action.type] };
}

function task(title, copy, label, data = {}) {
  return { title, copy, label, data };
}

function kitchenTask(state) {
  const next = kitchen.find(item => !installed(state, item.id));
  if (next) return task(next.label, next.hint, null);
  switch (state.step) {
    case 'prep': return task('厨房完工啦！', '把莓粉鱼推上蒸盘，做一份开张用的清蒸鱼。', '做第一份清蒸鱼', { puzzle: 'steam' });
    case 'steamCooked': return task('第一锅清蒸鱼出笼', '把鱼打包送到小镇上的蒸鱼铺。', '送去蒸鱼铺', { townAction: 'steamCooked' });
    case 'lemonAsked': return installed(state, 'season')
      ? task('团团的柠檬订单', '让薄荷蓝鱼经过柠檬格，再推上金盘。', '做柠檬烤鱼', { puzzle: 'lemon' })
      : task('团团想尝柠檬烤鱼', '点厨房右下角的调味台，解锁柠檬备菜。', null);
    case 'lemonCooked': return task('柠檬烤鱼出炉', '团团还在等今天的烤鱼。', '送去蒸鱼铺', { townAction: 'lemonCooked' });
    case 'lemonServed': return installed(state, 'table')
      ? task('奶泡想坐下吃清蒸鱼', '再蒸一份鱼，送到铺子里给奶泡。', '给奶泡蒸鱼', { puzzle: 'refill' })
      : task('厨房收工', '去蒸鱼铺添一套桌椅，就能接到堂食订单。', '看看蒸鱼铺', { scene: 'shop' });
    case 'secondCooked': return task('奶泡的清蒸鱼做好了', '把热腾腾的清蒸鱼送到铺子里。', '送去蒸鱼铺', { townAction: 'secondCooked' });
    default: return task('厨房已完工', '柜台和客人都在小镇的另一栋房子里。', '看看蒸鱼铺', { scene: 'shop' });
  }
}

function shopTask(state) {
  switch (state.step) {
    case 'prep':
    case 'steamCooked': return task('蒸鱼铺正在筹备', '先装一张柜台，等厨房送来第一份清蒸鱼。', '去轻喵厨房', { scene: 'workshop' });
    case 'steamSent': return installed(state, 'shop-counter')
      ? task('清蒸鱼送到了', '揭开打包盒，把第一份清蒸鱼摆上柜台。', '把清蒸鱼摆上柜台', { townAction: 'steamSent' })
      : task('清蒸鱼送到了', '先点柜台的虚线位置完成安装。', null);
    case 'plated': return task('准备开张', '把门口的牌子翻过来，等第一位客人进门。', '翻牌开张', { townAction: 'plated' });
    case 'open': return task('团团来点单了', '「闻起来好香！我想来一份清蒸鱼。」', '给团团上菜', { townAction: 'open' });
    case 'firstServed': return task('团团吃完啦 · +4 积分', '「鱼肉好嫩！明天我还想来。」', '看看团团的新点单', { townAction: 'firstServed' });
    case 'lemonAsked':
    case 'lemonCooked': return task('团团又来了', '「今天能来一份带柠檬香的烤鱼吗？」', '回厨房备菜', { scene: 'workshop' });
    case 'lemonSent': return task('团团的柠檬烤鱼到了', '团团已经在柜台边等着了。', '给团团上柠檬烤鱼', { townAction: 'lemonSent' });
    case 'lemonServed': return installed(state, 'table')
      ? task('奶泡坐下了', '「我能坐在这儿吃一份清蒸鱼吗？」', '回厨房蒸鱼', { scene: 'workshop' })
      : task('团团拿到了柠檬烤鱼 · +4 积分', '给铺子摆一套桌椅，喜欢堂食的奶泡就会来。', null);
    case 'secondCooked': return task('奶泡在等清蒸鱼', '菜还在厨房，记得打包送到铺子。', '回厨房取餐', { scene: 'workshop' });
    case 'secondSent': return task('第二桌可以上菜了', '让奶泡尝尝轻喵刚蒸好的鱼。', '给奶泡上菜', { townAction: 'secondSent' });
    default: return task('奶泡吃饱啦 · +4 积分', '「想下次还坐这个位子。」今天的两位客人都记进手册了。', null);
  }
}

function setCard(card, item) {
  const heading = document.createElement('h3');
  const copy = document.createElement('p');
  heading.textContent = item.title;
  copy.textContent = item.copy;
  card.replaceChildren(heading, copy);
  if (!item.label) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'town-primary';
  button.textContent = item.label;
  Object.assign(button.dataset, item.data);
  button.disabled = item.disabled === true;
  card.append(button);
}

function drawRoom(scene, parts, state, cleared, selected) {
  const slotContainer = byId(scene === 'workshop' ? 'kitchen-slots' : 'shop-slots');
  const room = slotContainer.parentElement;
  parts.forEach(item => room.toggleAttribute('data-built-' + item.id, installed(state, item.id)));
  const next = parts.find(item => !installed(state, item.id) && !requirement(state, item));
  slotContainer.replaceChildren(...parts.filter(item => !installed(state, item.id)).map(item => {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'fixture-slot';
    slot.dataset.fixture = item.id;
    slot.toggleAttribute('data-next', item === next);
    slot.setAttribute('aria-pressed', String(selected === item.id));
    slot.textContent = item === next ? '＋ ' + item.label : item.label;
    return slot;
  }));
  const item = parts.find(part => part.id === selected && !installed(state, part.id));
  if (!item) {
    setCard(byId(scene + '-card'), scene === 'workshop' ? kitchenTask(state) : shopTask(state));
    return;
  }
  const why = requirement(state, item);
  const shortfall = item.cost - townPoints(state, cleared);
  const information = why || (shortfall > 0 ? '还差 ' + shortfall + ' 积分，去推鱼过关就能补齐。' : item.hint);
  const panel = task(item.label + ' · ' + item.cost + ' 积分', information,
    shortfall > 0 && !why ? '推鱼赚积分' : '确认安装', shortfall > 0 && !why ? { puzzle: 'levels' } : { install: item.id });
  panel.disabled = Boolean(why);
  setCard(byId(scene + '-card'), panel);
}

function renderGuests(state) {
  const list = byId('guests-list');
  const guests = [];
  if (reached(state, 'firstServed')) guests.push(['团团', reached(state, 'lemonServed') ? '喜欢清蒸鱼，也爱柠檬烤鱼。' : '第一位来尝清蒸鱼的客人。']);
  if (reached(state, 'secondServed')) guests.push(['奶泡', '爱坐窗边，点一份热腾腾的清蒸鱼。']);
  const empty = document.createElement('p');
  empty.textContent = '招待过的客人会记在这里。';
  list.replaceChildren(...(guests.length ? guests.map(([name, bio], index) => {
    const row = document.createElement('article');
    row.className = 'guest-entry';
    const face = document.createElement('span');
    face.className = 'cat-face' + (index ? ' guest-blue' : '');
    face.setAttribute('aria-hidden', 'true');
    face.append(document.createElement('i'));
    const information = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = name;
    const copy = document.createElement('p');
    copy.textContent = bio;
    information.append(heading, copy);
    row.append(face, information);
    return row;
  }) : [empty]));
  byId('guests-count').textContent = guests.length + '/2';
}

export function mountTown({ getProgress, onAction, onPuzzle, onNavigate, onRecipes, playSound }) {
  let current = 'home';
  let selected = null;
  const root = byId('town-game');
  const screens = ['home', 'workshop', 'shop'];

  function refresh() {
    const { town, cleared, level, total } = getProgress();
    const points = townPoints(town, cleared);
    for (const badge of root.querySelectorAll('[data-points]')) {
      badge.textContent = (badge.dataset.points === 'short' ? '积分 ' : '装修积分 ') + points;
    }
    const built = kitchen.filter(item => installed(town, item.id)).length;
    const open = reached(town, 'open');
    byId('map-workshop').textContent = built === kitchen.length ? '可以做菜' : '装修 ' + built + '/' + kitchen.length;
    byId('map-shop').textContent = open ? '营业中' : '筹备中';
    byId('map-shop').toggleAttribute('data-open', open);
    byId('workshop-progress').textContent = built === kitchen.length ? '厨房完工' : '装修进度 ' + built + ' / ' + kitchen.length;
    byId('shop-progress').textContent = open ? '已开张 · ' + (installed(town, 'table') ? '堂食开放' : '柜台接单') : '准备开张';
    byId('shop-sign').textContent = open ? '营业中' : '筹备中';
    byId('shop-sign').classList.toggle('open', open);
    const start = byId('town-levels');
    start.textContent = cleared === total ? '重玩推鱼' : cleared ? '继续推鱼' : '开始推鱼';
    start.setAttribute('aria-label', cleared > 0 && cleared < total ? '继续推鱼 · 第 ' + (level + 1) + ' 关' : start.textContent);
    if (current === 'workshop') {
      drawRoom('workshop', [...kitchen, ...(reached(town, 'lemonAsked') ? [seasoning] : [])], town, cleared, selected);
    } else if (current === 'shop') {
      drawRoom('shop', shop, town, cleared, selected);
      const dish = byId('shop-dish');
      dish.hidden = !['plated', 'open', 'lemonSent', 'secondSent'].includes(town.step);
      dish.className = 'shop-dish art art-' + (town.step === 'lemonSent' ? 'grilled' : 'steamed');
      const guest = byId('shop-guest');
      guest.hidden = !open;
      guest.classList.toggle('guest-blue', installed(town, 'table') && reached(town, 'lemonServed'));
      renderGuests(town);
    }
  }

  function navigate(scene) {
    current = scene;
    selected = null;
    root.hidden = false;
    for (const name of screens) byId('town-' + name).hidden = name !== scene;
    onNavigate();
    refresh();
    window.scrollTo(0, 0);
  }

  root.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control || control.disabled) return;
    const { scene, fixture, puzzle, install, townAction } = control.dataset;
    if (scene) navigate(scene);
    if (fixture) {
      selected = selected === fixture ? null : fixture;
      refresh();
      root.querySelector('[data-fixture="' + fixture + '"]')?.focus({ preventScroll: true });
    }
    if (puzzle) onPuzzle(puzzle, current);
    if (install && onAction({ type: 'install', id: install })) {
      selected = null;
      playSound('push');
      refresh();
    }
    if (townAction && onAction({ type: townAction })) {
      selected = null;
      playSound(['open', 'lemonSent', 'secondSent'].includes(townAction) ? 'victory' : 'steamed');
      if (['steamCooked', 'lemonCooked', 'secondCooked'].includes(townAction)) navigate('shop');
      else refresh();
    }
    if (control.id === 'town-recipes') onRecipes();
    if (control.id === 'guests-open') byId('guest-book').showModal();
  });

  refresh();
  return { navigate, refresh };
}
