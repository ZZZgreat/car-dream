const palette = (body, dark, accent, glass) => ({ body, dark, accent, glass });

export const TIERS = [
  {
    tier: 1, value: 2, name: '废铁片', kind: 'material', style: 'scrap', scale: 0.38,
    palette: palette('#A9876A', '#4E3B2C', '#C9A227', '#9FB8C4'),
    desc: '别小看它，所有伟大的车都从一块铁皮开始。'
  },
  {
    tier: 2, value: 4, name: '螺丝与齿轮', kind: 'material', style: 'gear', scale: 0.42,
    palette: palette('#C9A227', '#5A4A2E', '#E8D7A0', '#9FB8C4'),
    desc: '扳手猫最喜欢的玩具，滚起来会叮当响。'
  },
  {
    tier: 3, value: 8, name: '旧轮胎', kind: 'material', style: 'tire', scale: 0.46,
    palette: palette('#3E3A38', '#24211F', '#D8CBB4', '#9FB8C4'),
    desc: '曾经属于一辆邮差车，胎纹里还夹着三叶草。'
  },
  {
    tier: 4, value: 16, name: '车架', kind: 'material', style: 'chassis', scale: 0.50,
    palette: palette('#4A4A4E', '#2A2A2E', '#B07A45', '#9FB8C4'),
    desc: '夜深人静时，车架会轻轻哼歌。'
  },
  {
    tier: 5, value: 32, name: '发动机', kind: 'material', style: 'engine', scale: 0.54,
    palette: palette('#7A7F86', '#3B3F45', '#D97742', '#9FB8C4'),
    desc: '单缸的心跳，固执又可爱。'
  },
  {
    tier: 6, value: 64, name: '车壳', kind: 'material', style: 'shell', scale: 0.58,
    palette: palette('#EFE0C4', '#B8A88E', '#8FB8D9', '#8FB8C8'),
    desc: '还没装轮子，就已经梦想着去海边。'
  },
  {
    tier: 7, value: 128, name: '豆豆号', kind: 'car', style: 'truck', scale: 0.62,
    palette: palette('#8FC9A8', '#4F7D63', '#E8B44A', '#7FA8B8'),
    desc: '镇上面包店的送货车，车斗里总有苹果香。'
  },
  {
    tier: 8, value: 256, name: '团子', kind: 'car', style: 'bubble', scale: 0.66,
    palette: palette('#F2E3C6', '#BFAE8E', '#E8A0A8', '#8FB8C8'),
    desc: '车灯像两只圆眼睛，转弯时会害羞。'
  },
  {
    tier: 9, value: 512, name: '瓢虫', kind: 'car', style: 'beetle', scale: 0.70,
    palette: palette('#C8534A', '#7D2F2A', '#F2D9A8', '#9FC4D4'),
    desc: '樱桃红的小甲虫，雨后会出来散步。'
  },
  {
    tier: 10, value: 1024, name: '风之旅', kind: 'car', style: 'wagon', scale: 0.74,
    palette: palette('#8FB8D9', '#4F7391', '#EFE3C8', '#B8D8E8'),
    desc: '车顶的行李箱里装着整个夏天。'
  },
  {
    tier: 11, value: 2048, name: '山猫', kind: 'car', style: 'jeep', scale: 0.78,
    palette: palette('#8A9A6B', '#4E5A3A', '#3E3A38', '#A8C4C8'),
    desc: '能爬上风见町最高的山坡，从不喘气。'
  },
  {
    tier: 12, value: 4096, name: '疾风', kind: 'car', style: 'coupe', scale: 0.82,
    palette: palette('#D97840', '#8A4420', '#F5E2C4', '#A8D0E0'),
    desc: '沿着湖岸跑一圈，只留下一阵橙色的风。'
  },
  {
    tier: 13, value: 8192, name: '月影', kind: 'car', style: 'gt', scale: 0.86,
    palette: palette('#4A6FA5', '#263E60', '#DCE6EA', '#8FC4E0'),
    desc: '夜里经过时，车窗会映出月亮。'
  },
  {
    tier: 14, value: 16384, name: '海风', kind: 'car', style: 'convertible', scale: 0.90,
    palette: palette('#E8E3D6', '#A79F8E', '#C9A227', '#A8D0E0'),
    desc: '敞篷打开，海盐味就涌进来。'
  },
  {
    tier: 15, value: 32768, name: '赤焰', kind: 'car', style: 'super', scale: 0.93,
    palette: palette('#C8402F', '#741D16', '#2A2A2E', '#8FC0D8'),
    desc: '引擎声像远处的雷，但从不吓人。'
  },
  {
    tier: 16, value: 65536, name: '金冠', kind: 'car', style: 'limo', scale: 0.95,
    palette: palette('#D9B36C', '#8A6A2F', '#FFF2D0', '#A8C8DC'),
    desc: '老爷车的尊严：慢一点，也要体面。'
  },
  {
    tier: 17, value: 131072, name: '流星', kind: 'car', style: 'hyper', scale: 0.97,
    palette: palette('#9FB8CC', '#4F6A80', '#E8B44A', '#B8E0F0'),
    desc: '只在最晴朗的夜里出现，尾灯像流星。'
  },
  {
    tier: 18, value: 262144, name: '云雀', kind: 'car', style: 'luxgt', scale: 0.98,
    palette: palette('#EFE9DF', '#A89F8F', '#C9A227', '#9FC8E0'),
    desc: '长尾 GT，唱起歌来像清晨的鸟。'
  },
  {
    tier: 19, value: 524288, name: '极光', kind: 'car', style: 'concept', scale: 0.99,
    palette: palette('#7FD9CF', '#2F7A74', '#E8FFF8', '#BFFFF6'),
    desc: '从未来的车展偷偷溜出来的概念车。'
  },
  {
    tier: 20, value: 1048576, name: '天空之城号', kind: 'car', style: 'legend', scale: 1.0,
    palette: palette('#F0DFB0', '#9A7A3A', '#FFF4D0', '#BFE3FF'),
    desc: '传说集齐所有车辆的人，能乘它回到云端。'
  }
];

export const TIER_BY_TIER = new Map(TIERS.map((t) => [t.tier, t]));
export const TIER_BY_VALUE = new Map(TIERS.map((t) => [t.value, t]));

export function getTier(tier) {
  return TIER_BY_TIER.get(tier) || TIERS[0];
}

export const MAX_TIER = TIERS.length;
