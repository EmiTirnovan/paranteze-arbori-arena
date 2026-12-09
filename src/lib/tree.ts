export interface TreeNode {
  val: string;
  left: TreeNode | null;
  right: TreeNode | null;
}

export interface PositionedNode {
  id: string;
  val: string;
  x: number;
  y: number;
  isRoot: boolean;
  isLeaf: boolean;
}

export interface PositionedEdge {
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  side: 'left' | 'right';
}

export interface TreeLayout {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  width: number;
  height: number;
}

/**
 * Normalize a parenthesized binary tree expression:
 * removes whitespace and replaces common dash/empty variants.
 */
export function normalizeExpr(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, '')
    .replace(/[–—−]/g, '-');
}

/**
 * Recursive descent parser for parenthesized binary trees using '-' convention:
 *   Expr := '-' | Value | Value '(' Expr ',' Expr ')'
 *   Value := [A-Za-z0-9]+
 */
export function parseTree(raw: string): { tree: TreeNode | null; error?: string } {
  const s = normalizeExpr(raw);
  if (!s) return { tree: null, error: 'Expresie goală.' };
  let pos = 0;

  function parseNode(): TreeNode | null {
    if (pos >= s.length) throw new Error('Expresie incompletă.');
    if (s[pos] === '-') {
      pos++;
      return null;
    }
    const start = pos;
    while (pos < s.length && /[A-Za-z0-9]/.test(s[pos])) {
      pos++;
    }
    if (pos === start) {
      throw new Error(`Caracter neașteptat '${s[pos]}' la poziția ${pos + 1}.`);
    }
    const val = s.slice(start, pos);
    let left: TreeNode | null = null;
    let right: TreeNode | null = null;

    if (pos < s.length && s[pos] === '(') {
      pos++; // consume '('
      left = parseNode();
      if (pos >= s.length || s[pos] !== ',') {
        throw new Error(`Lipsea virgula ',' după subarborele stâng al lui ${val}.`);
      }
      pos++; // consume ','
      right = parseNode();
      if (pos >= s.length || s[pos] !== ')') {
        throw new Error(`Lipsea paranteza închisă ')' pentru nodul ${val}.`);
      }
      pos++; // consume ')'
      if (left === null && right === null) {
        throw new Error(`Frunza ${val} nu trebuie să aibă paranteze (-,-).`);
      }
    }
    return { val, left, right };
  }

  try {
    const tree = parseNode();
    if (pos !== s.length) {
      return { tree: null, error: `Caractere în plus la final: '${s.slice(pos)}'.` };
    }
    return { tree };
  } catch (err) {
    return { tree: null, error: (err as Error).message };
  }
}

export function serializeTree(node: TreeNode | null): string {
  if (!node) return '-';
  if (!node.left && !node.right) return node.val;
  return `${node.val}(${serializeTree(node.left)},${serializeTree(node.right)})`;
}

export function treesEqual(a: TreeNode | null, b: TreeNode | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.val === b.val && treesEqual(a.left, b.left) && treesEqual(a.right, b.right);
}

export function exprEquals(userInput: string, expectedExpr: string): boolean {
  const normUser = normalizeExpr(userInput).toUpperCase();
  const normExp = normalizeExpr(expectedExpr).toUpperCase();
  if (normUser === normExp) return true;
  const p1 = parseTree(normUser);
  const p2 = parseTree(normExp);
  if (p1.error || p2.error || !p1.tree || !p2.tree) return false;
  return treesEqual(p1.tree, p2.tree);
}

/**
 * Compute clean binary-tree SVG coordinates respecting left/right branching!
 * Uses recursive binary-slot spacing so a single left child clearly leans left
 * and a single right child clearly leans right.
 */
export function layoutTree(root: TreeNode | null): TreeLayout {
  if (!root) return { nodes: [], edges: [], width: 320, height: 180 };

  function getDepth(n: TreeNode | null): number {
    if (!n) return 0;
    return 1 + Math.max(getDepth(n.left), getDepth(n.right));
  }

  const depth = getDepth(root);
  const width = Math.max(360, Math.min(540, 120 + Math.pow(2, Math.min(depth, 4)) * 34));
  const levelH = depth <= 3 ? 76 : depth === 4 ? 66 : 56;
  const topPad = 36;
  const height = topPad + (depth - 1) * levelH + 40;

  const nodes: PositionedNode[] = [];
  const edges: PositionedEdge[] = [];
  let counter = 0;

  function place(
    node: TreeNode,
    x: number,
    y: number,
    spread: number,
    isRoot: boolean
  ): string {
    const id = `n_${++counter}_${node.val}`;
    const isLeaf = !node.left && !node.right;
    nodes.push({ id, val: node.val, x, y, isRoot, isLeaf });

    const nextSpread = Math.max(32, spread * 0.52);
    if (node.left) {
      const lx = x - spread;
      const ly = y + levelH;
      const lid = place(node.left, lx, ly, nextSpread, false);
      edges.push({ fromId: id, toId: lid, x1: x, y1: y, x2: lx, y2: ly, side: 'left' });
    }
    if (node.right) {
      const rx = x + spread;
      const ry = y + levelH;
      const rid = place(node.right, rx, ry, nextSpread, false);
      edges.push({ fromId: id, toId: rid, x1: x, y1: y, x2: rx, y2: ry, side: 'right' });
    }
    return id;
  }

  const initialSpread = Math.min(width * 0.27, depth <= 2 ? 78 : depth === 3 ? 98 : 118);
  place(root, width / 2, topPad, initialSpread, true);

  // Auto-fit viewBox horizontally if wide trees spill past padding
  let minX = Infinity;
  let maxX = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
  }
  const padX = 36;
  const spanX = maxX - minX + padX * 2;
  const finalW = Math.max(width, spanX);
  const shiftX = (finalW - (maxX - minX)) / 2 - minX;

  for (const n of nodes) n.x = Math.round((n.x + shiftX) * 10) / 10;
  for (const e of edges) {
    e.x1 = Math.round((e.x1 + shiftX) * 10) / 10;
    e.x2 = Math.round((e.x2 + shiftX) * 10) / 10;
  }

  return { nodes, edges, width: Math.round(finalW), height: Math.round(height) };
}
