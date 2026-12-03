const palette = (body, dark, accent, glass) => ({ body, dark, accent, glass });

export const TIERS = [
  {
    tier: 1, value: 2, name: '豆丁', style: 'tri', scale: 0.420,
    palette: palette('#F2C14E', '#8A6A2F', '#E8603C', '#9FC4D4'),
    desc: '三条腿的小货车，跑起来叮叮当当。'
  },
  {
    tier: 2, value: 4, name: '面包', style: 'van', scale: 0.451,
    palette: palette('#F2E3C6', '#BFAE8E', '#7FB8A8', '#8FB8C8'),
    desc: '圆圆的车头，肚子里装得下整个杂货铺。'
  },
  {
    tier: 3, value: 8, name: '小橘', style: 'hatch', scale: 0.481,
    palette: palette('#E8874A', '#8A4420', '#F5E2C4', '#A8D0E0'),
    desc: '镇上送报纸的小车，拐弯从不减速。'
  },
  {
    tier: 4, value: 16, name: '蓝皮', style: 'pickup', scale: 0.512,
    palette: palette('#8FB8D9', '#4F7391', '#E8B44A', '#B8D8E8'),
    desc: '后斗里总堆着木箱，还有一条打盹的狗。'
  },
  {
    tier: 5, value: 32, name: '跳跳', style: 'buggy', scale: 0.542,
    palette: palette('#5FBFAE', '#2F6E63', '#F2E3C6', '#BFE3FF'),
    desc: '没有车顶，风会直接吹到耳朵里。'
  },
  {
    tier: 6, value: 64, name: '钢炮', style: 'rally', scale: 0.573,
    palette: palette('#8A7AC8', '#4A3E78', '#F2C14E', '#BFD8F0'),
    desc: '小小的车身，装着一颗不服输的心。'
  },
  {
    tier: 7, value: 128, name: '豆豆号', style: 'truck', scale: 0.603,
    palette: palette('#8FC9A8', '#4F7D63', '#E8B44A', '#7FA8B8'),
    desc: '镇上面包店的送货车，车斗里总有苹果香。'
  },
  {
    tier: 8, value: 256, name: '团子', style: 'bubble', scale: 0.634,
    palette: palette('#F2E3C6', '#BFAE8E', '#E8A0A8', '#8FB8C8'),
    desc: '车灯像两只圆眼睛，转弯时会害羞。'
  },
  {
    tier: 9, value: 512, name: '瓢虫', style: 'beetle', scale: 0.664,
    palette: palette('#C8534A', '#7D2F2A', '#F2D9A8', '#9FC4D4'),
    desc: '樱桃红的小甲虫，雨后会出来散步。'
  },
  {
    tier: 10, value: 1024, name: '风之旅', style: 'wagon', scale: 0.695,
    palette: palette('#8FB8D9', '#4F7391', '#EFE3C8', '#B8D8E8'),
    desc: '车顶的行李箱里装着整个夏天。'
  },
  {
    tier: 11, value: 2048, name: '山猫', style: 'jeep', scale: 0.725,
    palette: palette('#8A9A6B', '#4E5A3A', '#3E3A38', '#A8C4C8'),
    desc: '能爬上风见町最高的山坡，从不喘气。'
  },
  {
    tier: 12, value: 4096, name: '疾风', style: 'coupe', scale: 0.756,
    palette: palette('#D97840', '#8A4420', '#F5E2C4', '#A8D0E0'),
    desc: '沿着湖岸跑一圈，只留下一阵橙色的风。'
  },
  {
    tier: 13, value: 8192, name: '月影', style: 'gt', scale: 0.786,
    palette: palette('#4A6FA5', '#263E60', '#DCE6EA', '#8FC4E0'),
    desc: '夜里经过时，车窗会映出月亮。'
  },
  {
    tier: 14, value: 16384, name: '海风', style: 'convertible', scale: 0.817,
    palette: palette('#E8E3D6', '#A79F8E', '#C9A227', '#A8D0E0'),
    desc: '敞篷打开，海盐味就涌进来。'
  },
  {
    tier: 15, value: 32768, name: '赤焰', style: 'super', scale: 0.847,
    palette: palette('#C8402F', '#741D16', '#2A2A2E', '#8FC0D8'),
    desc: '引擎声像远处的雷，但从不吓人。'
  },
  {
    tier: 16, value: 65536, name: '金冠', style: 'limo', scale: 0.878,
    palette: palette('#D9B36C', '#8A6A2F', '#FFF2D0', '#A8C8DC'),
    desc: '老爷车的尊严：慢一点，也要体面。'
  },
  {
    tier: 17, value: 131072, name: '流星', style: 'hyper', scale: 0.908,
    palette: palette('#9FB8CC', '#4F6A80', '#E8B44A', '#B8E0F0'),
    desc: '只在最晴朗的夜里出现，尾灯像流星。'
  },
  {
    tier: 18, value: 262144, name: '云雀', style: 'luxgt', scale: 0.939,
    palette: palette('#EFE9DF', '#A89F8F', '#C9A227', '#9FC8E0'),
    desc: '长尾 GT，唱起歌来像清晨的鸟。'
  },
  {
    tier: 19, value: 524288, name: '极光', style: 'concept', scale: 0.969,
    palette: palette('#7FD9CF', '#2F7A74', '#E8FFF8', '#BFFFF6'),
    desc: '从未来的车展偷偷溜出来的概念车。'
  },
  {
    tier: 20, value: 1048576, name: '天空之城号', style: 'legend', scale: 1.000,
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
