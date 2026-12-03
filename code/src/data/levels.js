export const LEVELS = [
  {
    id: 1, name: '草原公路', cols: 4, rows: 4, targetTier: 6, capTier: 8,
    moves: 45, spawnTier: 1, seeds: [[1, 6], [2, 4]], blocked: [],
    mood: 'grass', scene: 'grass', par2: 38, par3: 32, special3: null,
    tip: '向同一方向滑动，让两辆小车合成更大的车'
  },
  {
    id: 2, name: '豆豆号登场', cols: 4, rows: 4, targetTier: 7, capTier: 9,
    moves: 50, spawnTier: 2, seeds: [[2, 6], [3, 2]], blocked: [],
    mood: 'day', par2: 42, par3: 36, special3: null,
    tip: '两个相同的方块会变成更大的方块'
  },
  {
    id: 3, name: '团子登场', cols: 4, rows: 4, targetTier: 8, capTier: 9,
    moves: 60, spawnTier: 3, seeds: [[3, 6], [4, 2]], blocked: [],
    mood: 'day', par2: 50, par3: 42, special3: null,
    tip: '第一次合成高阶车辆，图鉴会自动记录'
  },
  {
    id: 4, name: '精打细算', cols: 4, rows: 4, targetTier: 8, capTier: 10,
    moves: 42, spawnTier: 3, seeds: [[3, 4], [4, 4]], blocked: [],
    mood: 'day', par2: 36, par3: 30, special3: 'noBooster',
    tip: '不用任何道具通关，可获得第三颗星'
  },
  {
    id: 5, name: '雨棚之下', cols: 4, rows: 4, targetTier: 9, capTier: 10,
    moves: 55, spawnTier: 4, seeds: [[4, 6], [5, 2]], blocked: [],
    mood: 'rain', par2: 47, par3: 40, special3: null,
    tip: '雨天路滑，但方块不会打滑'
  },
  {
    id: 6, name: '街角咖啡', cols: 4, rows: 4, targetTier: 9, capTier: 11,
    moves: 60, spawnTier: 4, seeds: [[4, 4], [5, 4]], blocked: [[1, 1]],
    mood: 'day', par2: 50, par3: 42, special3: 'combo3',
    tip: '一次滑动合成 3 组以上，可获得第三颗星'
  },
  {
    id: 7, name: '环城高架', cols: 4, rows: 4, targetTier: 10, capTier: 11,
    moves: 70, spawnTier: 5, seeds: [[5, 6], [6, 2]], blocked: [[2, 2]],
    mood: 'day', par2: 60, par3: 50, special3: null,
    tip: '路障挡住的路，需要相邻合成两次才能震碎'
  },
  {
    id: 8, name: '小镇车展', cols: 4, rows: 4, targetTier: 10, capTier: 12,
    moves: 70, spawnTier: 5, seeds: [[5, 4], [6, 4]], blocked: [],
    mood: 'day', par2: 60, par3: 50, special3: 'cap',
    tip: '继续合成出「疾风」，可获得第三颗星'
  },
  {
    id: 9, name: '湖畔公路', cols: 4, rows: 5, targetTier: 11, capTier: 12,
    moves: 85, spawnTier: 6, seeds: [[6, 6], [7, 4]], blocked: [],
    mood: 'dusk', par2: 72, par3: 60, special3: null, conveyorEvery: 5,
    tip: '传送带每 5 步会额外送来一个方块'
  },
  {
    id: 10, name: '湖底隧道', cols: 4, rows: 5, targetTier: 11, capTier: 13,
    moves: 80, spawnTier: 6, seeds: [[6, 4], [7, 4], [8, 2]], blocked: [],
    mood: 'night', par2: 68, par3: 56, special3: null,
    tip: '车灯亮起的夜晚，最适合慢慢思考'
  },
  {
    id: 11, name: '疾风初现', cols: 4, rows: 5, targetTier: 12, capTier: 13,
    moves: 95, spawnTier: 7, seeds: [[7, 6], [8, 4]], blocked: [],
    mood: 'dusk', par2: 80, par3: 68, special3: null,
    tip: '合成第一辆跑车「疾风」'
  },
  {
    id: 12, name: '雨中换胎', cols: 4, rows: 5, targetTier: 12, capTier: 14,
    moves: 90, spawnTier: 7, seeds: [[7, 4], [8, 4], [9, 2]], blocked: [],
    mood: 'rain', par2: 78, par3: 66, special3: null,
    tip: '雨声会盖过一点引擎声，注意听合成音'
  },
  {
    id: 13, name: '月下山道', cols: 4, rows: 5, targetTier: 13, capTier: 14,
    moves: 105, spawnTier: 8, seeds: [[8, 6], [9, 4]], blocked: [[1, 1], [2, 3]],
    mood: 'dusk', par2: 90, par3: 76, special3: null,
    tip: '两个路障会压缩你的停车位'
  },
  {
    id: 14, name: '云海公路', cols: 4, rows: 5, targetTier: 13, capTier: 15,
    moves: 100, spawnTier: 8, seeds: [[8, 4], [9, 4], [10, 2]], blocked: [],
    mood: 'dusk', par2: 86, par3: 72, special3: null,
    tip: '敞篷车的海风，会从屏幕里吹出来'
  },
  {
    id: 15, name: '赤焰山谷', cols: 5, rows: 5, targetTier: 14, capTier: 15,
    moves: 120, spawnTier: 9, seeds: [[9, 6], [10, 4]], blocked: [],
    mood: 'night', par2: 102, par3: 88, special3: null, conveyorEvery: 5,
    tip: '更大的棋盘，更长的连击'
  },
  {
    id: 16, name: '金冠老爷', cols: 5, rows: 5, targetTier: 14, capTier: 16,
    moves: 115, spawnTier: 9, seeds: [[9, 4], [10, 6]], blocked: [],
    mood: 'dusk', par2: 100, par3: 86, special3: null,
    tip: '香槟金的镀铬件，需要耐心打磨'
  },
  {
    id: 17, name: '流星之夜', cols: 5, rows: 5, targetTier: 15, capTier: 16,
    moves: 130, spawnTier: 10, seeds: [[10, 6], [11, 4]], blocked: [],
    mood: 'night', par2: 112, par3: 96, special3: null,
    tip: '把车灯都打开，今晚没有路灯'
  },
  {
    id: 18, name: '云雀之翼', cols: 5, rows: 5, targetTier: 15, capTier: 17,
    moves: 125, spawnTier: 10, seeds: [[10, 4], [11, 4], [12, 2]], blocked: [[1, 1], [3, 3]],
    mood: 'dusk', par2: 108, par3: 92, special3: null,
    tip: '路障会挡住长车掉头，先清出中间通道'
  },
  {
    id: 19, name: '极光雪原', cols: 5, rows: 6, targetTier: 16, capTier: 18,
    moves: 145, spawnTier: 11, seeds: [[11, 6], [12, 4]], blocked: [],
    mood: 'storm', par2: 120, par3: 104, special3: null, conveyorEvery: 5,
    tip: '暴雨和传送带同时出现，保持棋盘通畅'
  },
  {
    id: 20, name: '天空之城', cols: 5, rows: 6, targetTier: 17, capTier: 20,
    moves: 165, spawnTier: 12, seeds: [[11, 4], [12, 4], [13, 2]], blocked: [],
    mood: 'legend', par2: 140, par3: 120, special3: null,
    tip: '终点就在云上，合成「流星」'
  },
  {
    id: 21, name: '挑战·无道具', cols: 5, rows: 5, targetTier: 13, capTier: 15,
    moves: 90, spawnTier: 9, seeds: [[9, 6], [10, 4]], blocked: [],
    mood: 'night', par2: 80, par3: 70, special3: null, noBoosters: true,
    tip: '本关禁用全部道具'
  },
  {
    id: 22, name: '挑战·连击', cols: 5, rows: 5, targetTier: 14, capTier: 16,
    moves: 100, spawnTier: 10, seeds: [[10, 6], [11, 4]], blocked: [],
    mood: 'dusk', par2: 90, par3: 80, special3: 'combo5',
    tip: '一次滑动合成 5 组，可获得第三颗星'
  },
  {
    id: 23, name: '挑战·限时', cols: 4, rows: 5, targetTier: 12, capTier: 14,
    moves: 9999, timeLimit: 300, spawnTier: 7, seeds: [[7, 6], [8, 4]], blocked: [],
    mood: 'storm', par2: 240, par3: 180, special3: null,
    tip: '5 分钟内合成「疾风」'
  },
  {
    id: 24, name: '挑战·传奇', cols: 5, rows: 6, targetTier: 18, capTier: 20,
    moves: 210, spawnTier: 13, seeds: [[13, 6], [14, 4]], blocked: [[2, 2], [2, 3]],
    mood: 'legend', par2: 180, par3: 150, special3: null,
    tip: '全机关随机出现，合成「云雀」'
  }
];

export function getLevel(id) {
  return LEVELS.find((level) => level.id === Number(id));
}

export const MAIN_LEVEL_COUNT = LEVELS.filter((level) => level.id <= 20).length;
export const TOTAL_LEVELS = LEVELS.length;
