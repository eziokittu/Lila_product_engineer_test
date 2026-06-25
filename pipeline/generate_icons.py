"""
Turn the supplied minimap_icons.jpg (black icons on a cream background) into
TWO transparent, tintable icon atlases for deck.gl's IconLayer:

  public/icons/markers_fill.png  — solid silhouette (interior flood-filled)
  public/icons/markers_line.png  — the original outline / detail strokes

The app stacks them: the fill atlas tinted with the event colour, and the line
atlas on top tinted with a darker shade — so each marker reads as a filled icon
with a darker outline. Three 256x256 cells, left→right: chest, skull, cross.
Both are alpha masks (`mask: true`) so deck.gl tints them per marker.
"""

import os
from collections import deque

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(HERE, "assets", "minimap_icons.jpg")
OUT_DIR = os.path.join(ROOT, "public", "icons")
CELL = 256
PAD = 0.12


def to_mask(gray: np.ndarray) -> np.ndarray:
    """Dark pixels -> opaque alpha; light background -> transparent."""
    a = 255 - gray.astype(np.int16)
    a[a < 60] = 0
    return np.clip(a, 0, 255).astype(np.uint8)


def place_in_cell(alpha: np.ndarray) -> np.ndarray:
    """Crop a mask to content and centre it in a CELLxCELL alpha array."""
    ys, xs = np.where(alpha > 0)
    cell = np.zeros((CELL, CELL), dtype=np.uint8)
    if len(xs) == 0:
        return cell
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = alpha[y0 : y1 + 1, x0 : x1 + 1]
    h, w = crop.shape
    target = int(CELL * (1 - 2 * PAD))
    scale = target / max(h, w)
    nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
    icon = np.array(
        Image.fromarray(crop, mode="L").resize((nw, nh), Image.LANCZOS)
    )
    oy, ox = (CELL - nh) // 2, (CELL - nw) // 2
    cell[oy : oy + nh, ox : ox + nw] = icon
    return cell


def fill_interior(alpha: np.ndarray) -> np.ndarray:
    """Solid silhouette: strokes + any region enclosed by them.

    Flood-fill the background inward from the border through non-stroke pixels;
    everything NOT reached (strokes + enclosed holes) becomes the filled shape.
    """
    H, W = alpha.shape
    stroke = alpha > 40
    outside = np.zeros((H, W), dtype=bool)
    dq = deque()

    def seed(y, x):
        if not stroke[y, x] and not outside[y, x]:
            outside[y, x] = True
            dq.append((y, x))

    for x in range(W):
        seed(0, x)
        seed(H - 1, x)
    for y in range(H):
        seed(y, 0)
        seed(y, W - 1)
    while dq:
        y, x = dq.popleft()
        if y > 0:
            seed(y - 1, x)
        if y < H - 1:
            seed(y + 1, x)
        if x > 0:
            seed(y, x - 1)
        if x < W - 1:
            seed(y, x + 1)

    filled = np.where(~outside, 255, 0).astype(np.uint8)
    return np.maximum(filled, alpha)  # keep anti-aliased stroke edges


def to_rgba(alpha: np.ndarray) -> Image.Image:
    rgba = np.zeros((*alpha.shape, 4), dtype=np.uint8)
    rgba[..., 0:3] = 255  # white; alpha carries the shape, deck.gl tints it
    rgba[..., 3] = alpha
    return Image.fromarray(rgba, mode="RGBA")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    img = np.array(Image.open(SRC).convert("L"))
    third = img.shape[1] // 3

    line_atlas = Image.new("RGBA", (CELL * 3, CELL), (255, 255, 255, 0))
    fill_atlas = Image.new("RGBA", (CELL * 3, CELL), (255, 255, 255, 0))
    for i in range(3):
        sub = img[:, i * third : (i + 1) * third]
        line = place_in_cell(to_mask(sub))
        fill = fill_interior(line)
        line_atlas.paste(to_rgba(line), (i * CELL, 0))
        fill_atlas.paste(to_rgba(fill), (i * CELL, 0))

    line_atlas.save(os.path.join(OUT_DIR, "markers_line.png"))
    fill_atlas.save(os.path.join(OUT_DIR, "markers_fill.png"))
    print("wrote markers_line.png + markers_fill.png", line_atlas.size)


if __name__ == "__main__":
    main()
