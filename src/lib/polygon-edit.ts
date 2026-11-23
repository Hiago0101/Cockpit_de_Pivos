/**
 * Insere um novo vértice [lon, lat] no anel do polígono, na aresta mais próxima do ponto clicado.
 * Mantém o anel fechado (primeiro ponto igual ao último) quando ele já estiver fechado.
 */
export function insertVertexAtNearestEdge(
  ring: [number, number][],
  pt: [number, number]
): [number, number][] {
  if (!ring || ring.length < 2) return [...(ring || []), pt];

  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  const isClosed = first[0] === last[0] && first[1] === last[1];
  const open = isClosed ? ring.slice(0, -1) : [...ring];

  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < open.length; i++) {
    const a = open[i]!;
    const b = open[(i + 1) % open.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1e-18;
    let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a[0] + t * dx;
    const py = a[1] + t * dy;
    const d = (pt[0] - px) ** 2 + (pt[1] - py) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  const next = [...open];
  next.splice(bestIdx + 1, 0, pt);
  if (isClosed) next.push([next[0]![0], next[0]![1]]);
  return next;
}
