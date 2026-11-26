import { getTier } from '../data/tiers.js';

let nextTileId = 1;

export function resetTileIds() {
  nextTileId = 1;
}

function makeTile(tier, col, row) {
  return { id: `tile_${nextTileId++}`, tier, col, row };
}

export class Board {
  constructor(cols, rows, capTier = 20) {
    this.cols = cols;
    this.rows = rows;
    this.capTier = capTier;
    this.grid = Array.from({ length: rows }, () => new Array(cols).fill(null));
    this.blocked = new Map();
    this.tiles = new Set();
    this.spawnHistory = [];
  }

  key(col, row) {
    return `${col},${row}`;
  }

  inBounds(col, row) {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  addBlocked(col, row, hp = 2) {
    if (!this.inBounds(col, row)) return;
    this.blocked.set(this.key(col, row), { col, row, hp });
  }

  isBlocked(col, row) {
    return this.blocked.has(this.key(col, row));
  }

  addTile(tier, col, row) {
    if (!this.inBounds(col, row) || this.isBlocked(col, row)) return null;
    if (this.grid[row][col]) return null;
    const tile = makeTile(tier, col, row);
    this.grid[row][col] = tile;
    this.tiles.add(tile);
    return tile;
  }

  removeTile(tile) {
    if (!tile) return;
    if (this.grid[tile.row]?.[tile.col] === tile) this.grid[tile.row][tile.col] = null;
    this.tiles.delete(tile);
  }

  tileAt(col, row) {
    if (!this.inBounds(col, row)) return null;
    return this.grid[row][col];
  }

  availableCells() {
    const cells = [];
    for (let row = 0; row < this.rows; row += 1) {
      for (let col = 0; col < this.cols; col += 1) {
        if (!this.grid[row][col] && !this.isBlocked(col, row)) cells.push({ col, row });
      }
    }
    return cells;
  }

  highestTier() {
    let max = 0;
    for (const tile of this.tiles) max = Math.max(max, tile.tier);
    return max;
  }

  filledCount() {
    return this.tiles.size;
  }

  move(dir) {
    const horizontal = dir === 'left' || dir === 'right';
    const forward = dir === 'left' || dir === 'up';
    const lines = horizontal ? this.rows : this.cols;
    const lineLength = horizontal ? this.cols : this.rows;
    const slides = [];
    const merges = [];
    const createdSpecs = [];
    let changed = false;
    let mergeCount = 0;

    for (let line = 0; line < lines; line += 1) {
      const slots = [];
      for (let k = 0; k < lineLength; k += 1) {
        const idx = forward ? k : lineLength - 1 - k;
        const col = horizontal ? idx : line;
        const row = horizontal ? line : idx;
        if (this.isBlocked(col, row)) slots.push(null);
        else slots.push({ col, row });
      }

      const segments = [];
      let segment = [];
      for (const slot of slots) {
        if (!slot) {
          if (segment.length) segments.push(segment);
          segment = [];
        } else {
          segment.push(slot);
        }
      }
      if (segment.length) segments.push(segment);

      for (const seg of segments) {
        const tiles = [];
        for (const pos of seg) {
          const tile = this.grid[pos.row][pos.col];
          if (tile) tiles.push(tile);
        }
        if (!tiles.length) continue;

        let slotIndex = 0;
        let i = 0;
        while (i < tiles.length) {
          const a = tiles[i];
          const b = tiles[i + 1];
          const pos = seg[slotIndex];
          const canMerge = b && a.tier === b.tier && a.tier < this.capTier;
          if (canMerge) {
            slides.push({ tile: a, col: pos.col, row: pos.row, consumed: true });
            slides.push({ tile: b, col: pos.col, row: pos.row, consumed: true });
            merges.push({
              a,
              b,
              tier: a.tier + 1,
              col: pos.col,
              row: pos.row,
              index: mergeCount
            });
            createdSpecs.push({ tier: a.tier + 1, col: pos.col, row: pos.row });
            mergeCount += 1;
            changed = true;
            i += 2;
          } else {
            slides.push({ tile: a, col: pos.col, row: pos.row, consumed: false });
            if (a.col !== pos.col || a.row !== pos.row) changed = true;
            i += 1;
          }
          slotIndex += 1;
        }
      }
    }

    if (!changed) {
      return { changed: false, slides: [], merges: [], created: [], score: 0, combo: 0, broken: [] };
    }

    const oldPositions = [];
    for (const tile of this.tiles) oldPositions.push([tile.col, tile.row]);
    for (const [col, row] of oldPositions) this.grid[row][col] = null;
    this.tiles.clear();

    for (const slide of slides) {
      if (slide.consumed) continue;
      slide.tile.col = slide.col;
      slide.tile.row = slide.row;
      this.grid[slide.row][slide.col] = slide.tile;
      this.tiles.add(slide.tile);
    }

    const created = [];
    for (const spec of createdSpecs) {
      const tile = makeTile(spec.tier, spec.col, spec.row);
      this.grid[spec.row][spec.col] = tile;
      this.tiles.add(tile);
      created.push(tile);
    }

    let score = 0;
    for (const merge of merges) {
      const comboMultiplier = Math.min(1.5, 1 + merge.index * 0.1);
      score += getTier(merge.tier).value * comboMultiplier;
    }

    const broken = [];
    for (const [key, block] of Array.from(this.blocked.entries())) {
      const hit = merges.some(
        (merge) => Math.abs(merge.col - block.col) + Math.abs(merge.row - block.row) === 1
      );
      if (hit) {
        block.hp -= 1;
        if (block.hp <= 0) {
          this.blocked.delete(key);
          broken.push(block);
        }
      }
    }

    return {
      changed: true,
      slides,
      merges,
      created,
      score: Math.round(score),
      combo: merges.length,
      broken
    };
  }

  spawn(tier, rng = Math.random) {
    const cells = this.availableCells();
    if (!cells.length) return null;

    let pool = cells;
    if (this.spawnHistory.length >= 2) {
      const [a, b] = this.spawnHistory.slice(-2);
      const sameRow = a.row === b.row;
      const sameCol = a.col === b.col;
      if (sameRow || sameCol) {
        const filtered = cells.filter((cell) => (sameRow ? cell.row !== a.row : cell.col !== a.col));
        if (filtered.length) pool = filtered;
      }
    }

    const cell = pool[Math.floor(rng() * pool.length)];
    this.spawnHistory.push({ col: cell.col, row: cell.row });
    if (this.spawnHistory.length > 6) this.spawnHistory.shift();
    return this.addTile(tier, cell.col, cell.row);
  }

  hasMoves() {
    if (this.availableCells().length > 0) return true;
    for (let row = 0; row < this.rows; row += 1) {
      for (let col = 0; col < this.cols; col += 1) {
        const tile = this.grid[row][col];
        if (!tile || tile.tier >= this.capTier) continue;
        const right = this.grid[row]?.[col + 1];
        const down = this.grid[row + 1]?.[col];
        if (right && right.tier === tile.tier) return true;
        if (down && down.tier === tile.tier) return true;
      }
    }
    return false;
  }

  serialize() {
    const cells = this.grid.map((row) =>
      row.map((tile) => {
        if (tile) return tile.tier;
        return 0;
      })
    );
    return {
      cols: this.cols,
      rows: this.rows,
      capTier: this.capTier,
      cells,
      blocked: Array.from(this.blocked.values()).map((block) => ({
        col: block.col,
        row: block.row,
        hp: block.hp
      }))
    };
  }

  static fromSerialized(data) {
    const board = new Board(data.cols, data.rows, data.capTier);
    for (const block of data.blocked || []) board.addBlocked(block.col, block.row, block.hp ?? 2);
    for (let row = 0; row < data.rows; row += 1) {
      for (let col = 0; col < data.cols; col += 1) {
        const tier = data.cells?.[row]?.[col] || 0;
        if (tier > 0) board.addTile(tier, col, row);
      }
    }
    return board;
  }
}
