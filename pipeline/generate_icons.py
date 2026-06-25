"""
Turn the supplied minimap_icons.jpg (black icons on a cream background) into a
transparent, tintable icon atlas for deck.gl's IconLayer.

Output: public/icons/markers.png  — three 256x256 cells, left to right:
  chest (loot), skull (kill), cross (death).
Each icon is an alpha mask (icon shape opaque, background transparent) so deck.gl
can tint it to any colour via `getColor` with `mask: true`.
"""

import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "public", "images", "minimap_icons.jpg")
OUT_DIR = os.path.join(ROOT, "public", "icons")
CELL = 256
PAD = 0.12  # fraction of cell kept as padding


def to_mask(gray: np.ndarray) -> np.ndarray:
    """Dark pixels -> opaque alpha; light background -> transparent."""
    a = 255 - gray.astype(np.int16)  # black(0)->255, cream(~230)->~25
    a[a < 60] = 0  # drop the cream background + noise
    return np.clip(a, 0, 255).astype(np.uint8)


def fit_cell(alpha: np.ndarray) -> Image.Image:
    """Crop an alpha mask to content and centre it in a CELLxCELL white image."""
    ys, xs = np.where(alpha > 0)
    if len(xs) == 0:
        return Image.new("RGBA", (CELL, CELL), (255, 255, 255, 0))
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = alpha[y0 : y1 + 1, x0 : x1 + 1]
    h, w = crop.shape
    target = int(CELL * (1 - 2 * PAD))
    scale = target / max(h, w)
    nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
    icon = Image.fromarray(crop, mode="L").resize((nw, nh), Image.LANCZOS)
    # white RGB so non-mask use still looks fine; alpha carries the shape
    cell = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 0))
    white = Image.new("RGBA", (nw, nh), (255, 255, 255, 255))
    cell.paste(white, ((CELL - nw) // 2, (CELL - nh) // 2), icon)
    return cell


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    img = np.array(Image.open(SRC).convert("L"))
    W = img.shape[1]
    third = W // 3
    atlas = Image.new("RGBA", (CELL * 3, CELL), (255, 255, 255, 0))
    for i in range(3):
        sub = img[:, i * third : (i + 1) * third]
        atlas.paste(fit_cell(to_mask(sub)), (i * CELL, 0))
    out = os.path.join(OUT_DIR, "markers.png")
    atlas.save(out)
    print("wrote", out, atlas.size)


if __name__ == "__main__":
    main()
