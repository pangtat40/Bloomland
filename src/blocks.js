export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const WOOD = 5;
export const LEAVES = 6;
export const MOSS = 7;
export const CRYSTAL = 8;
export const BLOOM = 9;

export const BLOCK_DEFS = {
  [GRASS]:   { name: 'Rumput',  color: 0x74bd4b, topColor: 0x93d95e, css: '#93d95e' },
  [DIRT]:    { name: 'Tanah',   color: 0x8b6244, topColor: 0x9a6f4e, css: '#8b6244' },
  [STONE]:   { name: 'Batu',    color: 0x8a8f98, topColor: 0x9aa0a8, css: '#8a8f98' },
  [SAND]:    { name: 'Pasir',   color: 0xe3d49b, topColor: 0xefe0a8, css: '#e3d49b' },
  [WOOD]:    { name: 'Kayu',    color: 0x6f4f31, topColor: 0x7d5a39, css: '#6f4f31' },
  [LEAVES]:  { name: 'Daun',    color: 0x4f9b4a, topColor: 0x5cae55, css: '#4f9b4a' },
  [MOSS]:    { name: 'Lumut',   color: 0x4a8a3c, topColor: 0x62a850, css: '#62a850' },
  [CRYSTAL]: { name: 'Kristal', color: 0x6fe3ff, topColor: 0x9af0ff, css: '#6fe3ff' },
  [BLOOM]:   { name: 'Bunga',   color: 0xffcf5c, topColor: 0xffe08a, css: '#ffcf5c' },
};

export const HOTBAR = [GRASS, DIRT, STONE, SAND, WOOD, MOSS, CRYSTAL];
