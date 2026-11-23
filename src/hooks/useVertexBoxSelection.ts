import { useEffect, useRef, useState } from "react";
import L from "leaflet";

export interface SelectionBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface UseVertexBoxSelectionOptions {
  map: L.Map | null;
  mapReady: boolean;
  enabled: boolean;
  /** Lista de vértices únicos no formato [lon, lat] */
  vertices: [number, number][];
  onDeleteSelected: (indices: number[]) => void;
}

/**
 * Hook para seleção em área de vértices usando o botão direito do mouse + arraste
 * e exclusão em lote via tecla Delete/Backspace.
 */
export function useVertexBoxSelection({
  map,
  mapReady,
  enabled,
  vertices,
  onDeleteSelected,
}: UseVertexBoxSelectionOptions) {
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [selectionBox, setSelectionBox] = useState<SelectionBoxRect | null>(null);

  const verticesRef = useRef(vertices);
  verticesRef.current = vertices;

  const onDeleteRef = useRef(onDeleteSelected);
  onDeleteRef.current = onDeleteSelected;

  const selectedRef = useRef(selectedIndices);
  selectedRef.current = selectedIndices;

  useEffect(() => {
    if (!enabled) {
      setSelectedIndices(new Set());
      setSelectionBox(null);
    }
  }, [enabled]);

  useEffect(() => {
    if (!mapReady || !map || !enabled) return;

    const container = map.getContainer();
    let isDraggingRight = false;
    let startX = 0;
    let startY = 0;

    const getRelCoords = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
      };
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 2) return;
      e.preventDefault();
      const { x, y } = getRelCoords(e.clientX, e.clientY);
      isDraggingRight = true;
      startX = x;
      startY = y;
      setSelectionBox({ left: x, top: y, width: 0, height: 0 });
      map.dragging.disable();
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingRight) return;
      const { x, y } = getRelCoords(e.clientX, e.clientY);
      setSelectionBox({
        left: Math.min(startX, x),
        top: Math.min(startY, y),
        width: Math.abs(x - startX),
        height: Math.abs(y - startY),
      });
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (!isDraggingRight || e.button !== 2) return;
      isDraggingRight = false;
      map.dragging.enable();

      const { x, y } = getRelCoords(e.clientX, e.clientY);
      const w = Math.abs(x - startX);
      const h = Math.abs(y - startY);
      setSelectionBox(null);

      if (w < 6 && h < 6) {
        if (!e.shiftKey && !e.ctrlKey) {
          setSelectedIndices(new Set());
        }
        return;
      }

      const p1 = map.containerPointToLatLng(L.point(Math.min(startX, x), Math.min(startY, y)));
      const p2 = map.containerPointToLatLng(L.point(Math.max(startX, x), Math.max(startY, y)));
      const bounds = L.latLngBounds(p1, p2);

      const matched = new Set<number>(e.shiftKey || e.ctrlKey ? selectedRef.current : []);
      verticesRef.current.forEach((pt, idx) => {
        if (bounds.contains(L.latLng(pt[1], pt[0]))) {
          matched.add(idx);
        }
      });
      setSelectedIndices(matched);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Escape") {
        setSelectedIndices(new Set());
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedRef.current.size > 0) {
        e.preventDefault();
        const indicesToDelete = Array.from(selectedRef.current);
        setSelectedIndices(new Set());
        onDeleteRef.current(indicesToDelete);
      }
    };

    container.addEventListener("contextmenu", handleContextMenu);
    container.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      container.removeEventListener("contextmenu", handleContextMenu);
      container.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
      map.dragging.enable();
    };
  }, [map, mapReady, enabled]);

  return {
    selectedIndices,
    setSelectedIndices,
    selectionBox,
    clearSelection: () => setSelectedIndices(new Set()),
  };
}
