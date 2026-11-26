import type { LngLat } from './types';

const K = (Math.PI / 180) * 6_371_008.8;

/**
 * Douglas–Peucker trong hệ phẳng cục bộ (equirectangular quanh vĩ độ trung bình, đơn vị m).
 * Luôn giữ hai đầu và mọi chỉ số trong keepIdx (bỏ qua chỉ số ngoài phạm vi).
 * Trả về các phần tử gốc (cùng tham chiếu), theo thứ tự ban đầu.
 */
export function simplifyLine(coords: LngLat[], toleranceM: number, keepIdx: number[] = []): LngLat[] {
  const n = coords.length;
  if (n <= 2) return coords.slice();

  let latSum = 0;
  for (const c of coords) latSum += c[1];
  const cos = Math.cos((latSum / n) * (Math.PI / 180));
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = coords[i][0] * cos * K;
    ys[i] = coords[i][1] * K;
  }

  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  for (const k of keepIdx) if (Number.isInteger(k) && k >= 0 && k < n) keep[k] = 1;

  const tol2 = toleranceM * toleranceM;
  // Chạy DP trên từng đoạn giữa hai điểm bắt buộc liên tiếp (ngăn xếp thay vì đệ quy).
  const anchors: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) anchors.push(i);
  const stack: number[] = [];
  for (let a = 0; a + 1 < anchors.length; a++) {
    stack.push(anchors[a], anchors[a + 1]);
    while (stack.length) {
      const last = stack.pop()!;
      const first = stack.pop()!;
      if (last - first < 2) continue;
      const ax = xs[first];
      const ay = ys[first];
      const dx = xs[last] - ax;
      const dy = ys[last] - ay;
      const len2 = dx * dx + dy * dy;
      let maxD = -1;
      let idx = -1;
      for (let i = first + 1; i < last; i++) {
        const px = xs[i] - ax;
        const py = ys[i] - ay;
        let t = len2 === 0 ? 0 : (px * dx + py * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - t * dx;
        const ey = py - t * dy;
        const d = ex * ex + ey * ey;
        if (d > maxD) {
          maxD = d;
          idx = i;
        }
      }
      if (maxD > tol2) {
        keep[idx] = 1;
        stack.push(first, idx, idx, last);
      }
    }
  }

  const out: LngLat[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(coords[i]);
  return out;
}
