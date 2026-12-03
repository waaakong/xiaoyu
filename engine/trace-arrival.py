"""Trace the bundled graphite plates into closed ink strokes for the startup film."""
from collections import defaultdict
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

MEDIA = Path(__file__).resolve().parents[1] / "web/media/arrival"
FOCUS = ((.55, .25), (.49, .24), (.52, .34), (.5, .43), (.68, .24), (.34, .23), (.72, .30), (.5, .40))
# Marching squares, clockwise edge numbers starting at the top.
SEGMENTS = ((), ((3, 0),), ((0, 1),), ((3, 1),), ((1, 2),), ((3, 0), (1, 2)),
            ((0, 2),), ((3, 2),), ((2, 3),), ((0, 2),), ((0, 1), (2, 3)),
            ((1, 2),), ((1, 3),), ((0, 1),), ((3, 0),), ())


def simplify(points, epsilon=1.4):
    """Reduce a polyline in doubled pixel coordinates."""
    a, b = points[0], points[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    norm = max(1, (dx * dx + dy * dy) ** .5)
    far, split = 0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        distance = abs(dy * (x - a[0]) - dx * (y - a[1])) / norm
        if distance > far:
            far, split = distance, i
    if far <= epsilon:
        return [a, b]
    return simplify(points[:split + 1])[:-1] + simplify(points[split:])


def trace(file, focus):
    image = Image.open(file).convert("L")
    width = 1060
    height = round(width * image.height / image.width)
    grey = np.array(image.resize((width, height), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(.45)))
    grid = np.pad((grey <= np.percentile(grey, 17)).astype(np.uint8), 1)
    cases = grid[:-1, :-1] + 2 * grid[:-1, 1:] + 4 * grid[1:, 1:] + 8 * grid[1:, :-1]
    graph = defaultdict(list)
    for y, x in zip(*np.nonzero((cases > 0) & (cases < 15))):
        xx, yy = 2 * int(x) - 2, 2 * int(y) - 2
        edges = ((xx + 1, yy), (xx + 2, yy + 1), (xx + 1, yy + 2), (xx, yy + 1))
        for a, b in SEGMENTS[cases[y, x]]:
            graph[edges[a]].append(edges[b])
            graph[edges[b]].append(edges[a])
    strokes = []
    while graph:
        start = next(iter(graph))
        path = [start]
        point = start
        while point in graph:
            neighbors = graph.pop(point)
            point = next((p for p in neighbors if p in graph), start)
            if point == start:
                break
            path.append(point)
        if len(path) < 24:
            continue
        half = len(path) // 2
        pts = simplify(path[:half + 1])[:-1] + simplify(path[half:] + [start])[:-1]
        if len(pts) < 4:
            continue
        center = min(((x / (width * 2) - focus[0]) ** 2 + (y / (height * 2) - focus[1]) ** 2
                      for x, y in pts))
        strokes.append((len(path), center, "M" + " ".join(f"{x},{y}" for x, y in pts) + "Z"))
    # Keep salient contours and draw the strokes near the face first.
    strokes = sorted(sorted(strokes, reverse=True)[:520], key=lambda s: s[1])
    out = file.with_name(file.name.replace("-ink.webp", "-strokes.json"))
    out.write_text(json.dumps({"width": width * 2, "height": height * 2,
                               "paths": [s[2] for s in strokes]}, separators=(",", ":")), encoding="utf-8")
    print(out.name, len(strokes), out.stat().st_size)


if __name__ == "__main__":
    for file, focus in zip(sorted(MEDIA.glob("*-ink.webp")), FOCUS, strict=True):
        trace(file, focus)
