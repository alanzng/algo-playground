import type { Costs } from '../core/types';

/** One page holds 3 entry slots, so a node holds at most 3 keys. */
export const BTREE_MAX_KEYS = 3;

export interface BEvent {
  kind: 'insert' | 'overwrite' | 'delete' | 'missing' | 'split' | 'get' | 'scan';
  key?: number;
  /** Inner node ids walked (in memory), root first. */
  path: number[];
  /** Node ids read from disk. */
  read: number[];
  /** Node ids written (new nodes included). */
  written: number[];
  /** Split only: the key sent to the parent. */
  promoted?: number;
  /** Get only. */
  found?: boolean;
  /** Scan only: keys returned. */
  keys?: number[];
}

interface Node {
  id: number;
  keys: number[];
  /** Empty for leaves. */
  children: number[];
  /** Next leaf, for leaves only. */
  next?: number;
}

/**
 * A B+ tree that counts page I/O. Inner pages are held in memory (walking them
 * is free), so only the leaf is ever read; every page that changes is written.
 */
export class BTree {
  private nodes = new Map<number, Node>();
  private nextId = 0;
  private rootId: number;
  private c = { writes: 0, gets: 0, scans: 0, pagesWritten: 0, pagesRead: 0, getReads: 0, scanReads: 0 };

  constructor() {
    this.rootId = this.newNode([], []).id;
  }

  private newNode(keys: number[], children: number[]): Node {
    const n: Node = { id: this.nextId++, keys, children };
    this.nodes.set(n.id, n);
    return n;
  }

  private node(id: number): Node {
    return this.nodes.get(id)!;
  }

  private isLeaf(n: Node): boolean {
    return n.children.length === 0;
  }

  /** Walk from the root to the leaf for `key`; returns inner ancestors (root first) and the leaf. */
  private descend(key: number): { inner: Node[]; leaf: Node } {
    const inner: Node[] = [];
    let n = this.node(this.rootId);
    while (!this.isLeaf(n)) {
      inner.push(n);
      let i = 0;
      while (i < n.keys.length && key >= n.keys[i]) i++;
      n = this.node(n.children[i]);
    }
    return { inner, leaf: n };
  }

  private write(ev: BEvent, ids: number[]): void {
    ev.written.push(...ids);
    this.c.pagesWritten += ids.length;
  }

  put(key: number): BEvent[] {
    this.c.writes++;
    const { inner, leaf } = this.descend(key);
    const path = inner.map((n) => n.id);
    this.c.pagesRead++;
    const at = leaf.keys.findIndex((k) => k >= key);
    const exists = at >= 0 && leaf.keys[at] === key;
    const ev: BEvent = { kind: exists ? 'overwrite' : 'insert', key, path, read: [leaf.id], written: [] };
    if (exists) {
      this.write(ev, [leaf.id]);
      return [ev];
    }
    leaf.keys.splice(at < 0 ? leaf.keys.length : at, 0, key);
    if (leaf.keys.length <= BTREE_MAX_KEYS) {
      this.write(ev, [leaf.id]);
      return [ev];
    }
    // Overflow: the split events carry the page writes, so the insert writes nothing itself.
    const events = [ev];
    const right = this.newNode(leaf.keys.splice(2), []);
    right.next = leaf.next;
    leaf.next = right.id;
    let promoted = right.keys[0];
    let left: Node = leaf;
    let newRight: Node = right;
    for (let depth = inner.length - 1; ; depth--) {
      const parent = depth >= 0 ? inner[depth] : undefined;
      const split: BEvent = { kind: 'split', key, path: [...path], read: [], written: [], promoted };
      events.push(split);
      if (!parent) {
        const root = this.newNode([promoted], [left.id, newRight.id]);
        this.rootId = root.id;
        this.write(split, [left.id, newRight.id, root.id]);
        break;
      }
      const ci = parent.children.indexOf(left.id);
      parent.keys.splice(ci, 0, promoted);
      parent.children.splice(ci + 1, 0, newRight.id);
      if (parent.keys.length <= BTREE_MAX_KEYS) {
        this.write(split, [left.id, newRight.id, parent.id]);
        break;
      }
      // The parent overflows too: its own split event will write it.
      this.write(split, [left.id, newRight.id]);
      const up = parent.keys[2];
      const rightInner = this.newNode(parent.keys.slice(3), parent.children.slice(3));
      parent.keys = parent.keys.slice(0, 2);
      parent.children = parent.children.slice(0, 3);
      promoted = up;
      left = parent;
      newRight = rightInner;
    }
    return events;
  }

  delete(key: number): BEvent[] {
    this.c.writes++;
    const { inner, leaf } = this.descend(key);
    this.c.pagesRead++;
    const at = leaf.keys.indexOf(key);
    const ev: BEvent = {
      kind: at >= 0 ? 'delete' : 'missing',
      key,
      path: inner.map((n) => n.id),
      read: [leaf.id],
      written: [],
    };
    if (at >= 0) {
      leaf.keys.splice(at, 1);
      this.write(ev, [leaf.id]);
    }
    return [ev];
  }

  get(key: number): BEvent[] {
    this.c.gets++;
    const { inner, leaf } = this.descend(key);
    this.c.pagesRead++;
    this.c.getReads++;
    return [
      { kind: 'get', key, path: inner.map((n) => n.id), read: [leaf.id], written: [], found: leaf.keys.includes(key) },
    ];
  }

  scan(from: number, to: number): BEvent[] {
    this.c.scans++;
    const { inner, leaf } = this.descend(from);
    const ev: BEvent = { kind: 'scan', key: from, path: inner.map((n) => n.id), read: [], written: [], keys: [] };
    let cur: Node | undefined = leaf;
    while (cur) {
      ev.read.push(cur.id);
      this.c.pagesRead++;
      this.c.scanReads++;
      for (const k of cur.keys) if (k >= from && k <= to) ev.keys!.push(k);
      if (cur.keys.length > 0 && cur.keys[cur.keys.length - 1] >= to) break;
      cur = cur.next === undefined ? undefined : this.node(cur.next);
    }
    return [ev];
  }

  /** Nodes by level, root first, each level left to right. */
  levels(): { id: number; keys: number[] }[][] {
    const out: { id: number; keys: number[] }[][] = [];
    let level = [this.node(this.rootId)];
    while (level.length > 0) {
      out.push(level.map((n) => ({ id: n.id, keys: [...n.keys] })));
      level = level.flatMap((n) => n.children.map((id) => this.node(id)));
    }
    return out;
  }

  /** Depth of every leaf reached through child links, left to right (root = 0). */
  leafDepths(): number[] {
    const out: number[] = [];
    const walk = (id: number, d: number) => {
      const n = this.node(id);
      if (this.isLeaf(n)) out.push(d);
      else n.children.forEach((c) => walk(c, d + 1));
    };
    walk(this.rootId, 0);
    return out;
  }

  /** Leaf ids by following the next links from the leftmost leaf. */
  leafChain(): number[] {
    let n = this.node(this.rootId);
    while (!this.isLeaf(n)) n = this.node(n.children[0]);
    const out = [n.id];
    while (n.next !== undefined) {
      n = this.node(n.next);
      out.push(n.id);
    }
    return out;
  }

  /** All leaf keys, ascending. */
  keys(): number[] {
    const leaves = this.levels().at(-1)!;
    return leaves.flatMap((n) => n.keys);
  }

  costs(): Costs {
    return {
      ...this.c,
      slotsOnDisk: this.nodes.size * BTREE_MAX_KEYS,
      liveKeys: this.keys().length,
      liveOnDisk: this.keys().length,
    };
  }
}
