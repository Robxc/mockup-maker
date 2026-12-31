"""Turns the full Blender T-shirt into the light model the page loads.

  D:/programs/blender/blender.exe --background --factory-startup --threads 6 --python studio/shirt/make-model.py -- [options]

  --source FILE   the shirt (default: ../blender-mockups/assets/tee/tshirt.blend next to the main checkout)
  --out FILE      default: shirt.glb beside this script
  --spacing MM    distance between points on the cloth (default 6.8, about 50,000 triangles)
  --map PX        size of the detail map (default 2048)
  --hanger        keep the hanger

The .blend is opened, read and never saved.

How it works. Every panel of the shirt has a flat sewing pattern (the UV map "Pattern (metres)"). Each panel is
given a fresh, even mesh in that flat space, and every point is then lifted to its place on the real shirt. Panels
share the same points along their seams, so there are no gaps. What the light mesh misses (stitches, puckers, ribs)
is baked into a normal map, and soft shading into an occlusion map.

What the page gets, per point:
  TEXCOORD_0  place in the two baked maps
  TEXCOORD_1  "cloth": metres round the body (0 = middle of the front, 2 x side = middle of the back, repeating every
              4 x side) and metres up. Sleeves carry on from the body across the armhole seam. Up > 5 is never printed.
  TEXCOORD_2  "sleeve": metres round and along one sleeve, +10 for the wearer's left, +20 for the right.
"""
import argparse, json, struct, sys, tempfile, time
from collections import defaultdict
from pathlib import Path

import warnings

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

here = Path(__file__).resolve().parent
started = time.time()
warnings.filterwarnings("ignore", category=DeprecationWarning)


def say(*words):
    print(f"[{time.time() - started:5.0f}s]", *words, flush=True)


def default_source():
    for folder in here.parents:
        file = folder / "blender-mockups/assets/tee/tshirt.blend"
        if file.exists():
            return file


parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=default_source())
parser.add_argument("--out", type=Path, default=here / "shirt.glb")
parser.add_argument("--spacing", type=float, default=6.8)
parser.add_argument("--map", type=int, default=2048)
parser.add_argument("--hanger", action="store_true")
parser.add_argument("--draft", action="store_true", help="small, rough maps, for a quick look")
options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
if options.draft:
    options.map = 1024
if not options.source or not options.source.exists():
    sys.exit("Shirt not found. Pass it with --source.")
spacing = options.spacing / 1000

bpy.ops.wm.open_mainfile(filepath=str(options.source), load_ui=False)
scene = bpy.context.scene
objects = {o.name.split("  ")[-1].strip(): o for o in bpy.data.objects if o.type == "MESH"}
jersey, stitches, label = objects["Heavyweight jersey"], objects["Cotton coverstitch"], objects["Woven neck label"]


def read(data, name, kind, width=1):
    values = np.empty(len(data) * width, kind)
    data.foreach_get(name, values)
    return values.reshape(-1, width) if width > 1 else values


def unit(v):
    return v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))


# ---------------------------------------------------------------- read the shirt and find its panels
mesh = jersey.data
mesh.calc_loop_triangles()
world = np.array(jersey.matrix_world)
points = read(mesh.vertices, "co", "f", 3) @ world[:3, :3].T + world[:3, 3]
loop_vertex = read(mesh.loops, "vertex_index", "i")
pattern = read(mesh.uv_layers["Pattern (metres)"].data, "uv", "f", 2).astype(float)
tri_loops = read(mesh.loop_triangles, "loops", "i", 3)
tri_face = read(mesh.loop_triangles, "polygon_index", "i")
rib_slots = [i for i, m in enumerate(mesh.materials) if m and "rib" in m.name.lower()]
face_rib = np.isin(read(mesh.polygons, "material_index", "i"), rib_slots)
corner = pattern[tri_loops]
area = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
flat = abs(area) > 1e-12
kind = np.where(area > 0, 1, -1)
# A face takes the direction of its two triangles together; a sliver may disagree with its twin.
face_area = np.bincount(tri_face, area, len(mesh.polygons))
face_flat = abs(face_area) > 1e-11
face_kind = np.where(face_area > 0, 1, -1)
loop_face = np.repeat(np.arange(len(mesh.polygons)), read(mesh.polygons, "loop_total", "i"))

# One whole number per vertex and flat position: far quicker to compare than rows of numbers.
place = np.round((pattern + 1) * 1e5).astype(np.int64)
key = (loop_vertex.astype(np.int64) << 36) | (place[:, 0] << 18) | place[:, 1]
_, first, node = np.unique(key * 4 + (face_kind[loop_face] > 0) * 2 + face_rib[loop_face], return_index=True, return_inverse=True)
say("read", len(points), "points")
node_uv, node_vertex = pattern[first], loop_vertex[first]
used = face_flat[tri_face]
tris = node[tri_loops[used]]
links = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]]])
root = np.arange(len(node_uv))
while True:
    a, b = root[links].T
    low = np.minimum(a, b)
    before = root.copy()
    np.minimum.at(root, a, low)
    np.minimum.at(root, b, low)
    while (root[root] != root).any():
        root = root[root]
    if (root == before).all():
        break

# Slivers where the pattern folds over itself, beside the armholes, belong to the panel they share points with.
found, slot, counts = np.unique(root[tris[:, 0]], return_inverse=True, return_counts=True)
large = np.zeros(len(root), bool)
large[found[counts >= 5000]] = True
node_key = key[first]
by_key = np.argsort(node_key, kind="stable")
sorted_keys = node_key[by_key]
for r in found[counts < 5000]:
    mine = np.unique(tris[root[tris[:, 0]] == r])
    low, high = np.searchsorted(sorted_keys, node_key[mine]), np.searchsorted(sorted_keys, node_key[mine], "right")
    near = [root[by_key[i]] for a, b in zip(low, high) for i in range(a, b) if large[root[by_key[i]]]]
    if near:
        root[mine] = np.bincount(near).argmax()
# Points are now one per vertex, flat position and panel.
face_panel = np.full(len(mesh.polygons), -1)
face_panel[tri_face[used]] = root[tris[:, 0]]
order = np.unique(root[tris[:, 0]], return_inverse=True)
number = np.full(len(mesh.polygons), -1)
number[tri_face[used]] = order[1]
_, first, node = np.unique((key << 5) | (number[loop_face] + 1), return_index=True, return_inverse=True)
node_uv, node_vertex = pattern[first], loop_vertex[first]
tris = node[tri_loops[used]]
corners3d = points[node_vertex[tris]]
centres = corners3d.mean(1)
cross = np.cross(corners3d[:, 1] - corners3d[:, 0], corners3d[:, 2] - corners3d[:, 0])
tri_root = face_panel[tri_face[used]]
middle = (points.min(0) + points.max(0)) / 2
panels = []
for r, count in zip(*np.unique(tri_root, return_counts=True)):
    if count < 5000:
        say("left out a loose piece of", count, "triangles")
        continue
    mine = tri_root == r
    weight = np.linalg.norm(cross[mine], axis=1)
    centre = np.average(centres[mine], axis=0, weights=weight)
    rib = face_rib[tri_face[used][mine]].mean() > 0.5
    sleeve = not rib and abs(centre[0]) > 0.15
    origin = centre if sleeve else middle
    outward = (cross[mine] * (centres[mine] - origin) * [1, 1, 0]).sum()
    side = ("right" if centre[0] < 0 else "left") if sleeve else ("front" if centre[1] < middle[1] else "back")
    panels.append(
        dict(
            name=("rib " if rib else "sleeve " if sleeve else "") + side,
            outside=bool(outward > 0),
            tris=tris[mine],
            sign=1.0 if area[used][mine].sum() > 0 else -1.0,
            root=r,
        )
    )
outer = {p["name"]: p for p in panels if p["outside"]}
inner = {p["name"]: p for p in panels if not p["outside"]}
names = ["front", "back", "sleeve left", "sleeve right", "rib front", "rib back"]
for name in names:
    if name not in outer or name not in inner:
        sys.exit(f"Panel missing: {name}. Found outside {sorted(outer)}, inside {sorted(inner)}.")
if len(panels) != 12:
    sys.exit(f"Expected 12 panels, found {len(panels)}: {[(p['name'], p['outside'], len(p['tris'])) for p in panels]}")
say("panels", {n: len(outer[n]["tris"]) for n in names})


def prepare(p):
    # Seen from outside, so right is always right. This also mirrors the back, as a print needs.
    # Inside panels use the same flat coordinates as the outside ones they line.
    p["flip"] = np.array([outer[p["name"]]["sign"], 1.0])
    p["flat"] = node_uv[p["tris"]] * p["flip"]
    p["solid"] = points[node_vertex[p["tris"]]]
    cell = np.floor(p["flat"].mean(1) / 0.005).astype(int) + 4096
    cell = cell[:, 0] * 8192 + cell[:, 1]
    p["order"] = np.argsort(cell, kind="stable")
    p["cells"] = cell[p["order"]]


for p in panels:
    prepare(p)


def lift(panel, flat_points):
    """Places flat pattern points on the real shirt, using the triangle each point falls in, or the closest one."""
    at = np.asarray(flat_points, float)
    here_cell = np.floor(at / 0.005).astype(int) + 4096
    best = np.full(len(at), -np.inf)
    share = np.zeros((len(at), 3))
    chosen = np.zeros(len(at), int)
    # Look close by first. Only the few points beside a wide triangle need a look further away.
    for far_off in (1, 3):
        around = [(i, j) for i in range(-far_off, far_off + 1) for j in range(-far_off, far_off + 1)]
        missing = ~np.isfinite(best)
        for i, j in around if missing.any() else ():
            cell = (here_cell[:, 0] + i) * 8192 + here_cell[:, 1] + j
            low, high = np.searchsorted(panel["cells"], cell), np.searchsorted(panel["cells"], cell, "right")
            for step in range(int((high - low).max(initial=0))):
                q = np.flatnonzero((low + step < high) & missing)
                t = panel["order"][low[q] + step]
                a, b, c = panel["flat"][t].transpose(1, 0, 2)
                whole = np.cross(b - a, c - a)
                whole = np.where(abs(whole) < 1e-14, 1e-14, whole)
                v, w = np.cross(at[q] - a, c - a) / whole, np.cross(b - a, at[q] - a) / whole
                parts = np.stack([1 - v - w, v, w], 1)
                score = parts.min(1)
                better = score > best[q]
                best[q[better]], share[q[better]], chosen[q[better]] = score[better], parts[better], t[better]
    if not np.isfinite(best).all():
        sys.exit(f"{panel['name']}: {(~np.isfinite(best)).sum()} points are off the cloth.")
    share = np.clip(share, 0, 1)
    share /= share.sum(1, keepdims=True)
    return (share[:, :, None] * panel["solid"][chosen]).sum(1)


# ---------------------------------------------------------------- true distances where the pattern is squeezed
# Where the cloth turns away at the sides, a sliver of pattern covers a wide piece of cloth, which would stretch a
# print. So measure every panel on the shirt itself, row by row, and give it its real width.
def side_edge(name, sign):
    """The outline of a panel on one side, from the bottom up: heights and distances from the middle."""
    least = 0.02 if name.startswith("sleeve") else 0.12
    e = np.concatenate([outer[name]["tris"][:, pair] for pair in ([0, 1], [1, 2], [2, 0])])
    _, index, count = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True)
    at = node_uv[np.unique(e[index[count == 1]])] * outer[name]["flip"]
    at = at[at[:, 0] * sign > least]
    levels = np.arange(at[:, 1].min(), at[:, 1].max(), 0.005)
    slot = np.floor((at[:, 1] - levels[0]) / 0.005).astype(int)
    reach = np.array([abs(at[slot == k][:, 0]).max(initial=0) for k in range(len(levels))])
    seen = reach > least
    return levels[seen] + 0.0025, reach[seen]


def even(extra):
    """Evens out neighbouring rows, so small creases do not make a print wobble."""
    for _ in range(12):
        extra = (np.pad(extra, ((1, 1), (0, 0)), "edge")[:-2] + 2 * extra + np.pad(extra, ((1, 1), (0, 0)), "edge")[2:]) / 4
    return extra


def measure(name, rows):
    """Distances along the cloth from the middle of a panel to its edges, on every row."""
    shares = np.unique(np.r_[np.linspace(0, 1, 70), 1 - 0.15 * np.linspace(0, 1, 50) ** 2])
    halves = []
    for sign in (-1, 1):
        reach = np.interp(rows, *side_edge(name, sign)) - 0.0005
        grid = np.stack([(sign * reach[:, None] * shares).ravel(), np.repeat(rows, len(shares))], 1)
        solid = lift(outer[name], grid).reshape(len(rows), len(shares), 3)
        far = np.concatenate([np.zeros((len(rows), 1)), np.cumsum(np.linalg.norm(np.diff(solid, axis=1), axis=2), axis=1)], 1)
        # Rows differ in width, so even out only what the cloth has more than the pattern.
        far = even(far - reach[:, None] * shares) + reach[:, None] * shares
        halves.append((sign, reach, far))
    return shares, halves


def straighten(name, rows, measured, widths):
    """Gives a panel, inside and out, its real distances. `widths` holds the width of every row, left and right."""
    shares, halves = measured
    for p in (outer[name], inner[name]):
        nodes = np.unique(p["tris"])
        at = node_uv[nodes] * p["flip"]
        moved = at[:, 0].copy()
        level = np.clip((at[:, 1] - rows[0]) / (rows[1] - rows[0]), 0, len(rows) - 1.001)
        row, part = level.astype(int), level % 1
        for (sign, reach, far), width in zip(halves, widths):
            # What a row needs to reach its width is added near the edge, so a print in the middle stays true.
            real = far + (width[:, None] - far[:, -1:]) * shares**3
            edge = reach[row] * (1 - part) + reach[row + 1] * part
            share = abs(at[:, 0]) / edge
            col = np.clip(np.searchsorted(shares, share, "right") - 1, 0, len(shares) - 2)
            f = np.clip((share - shares[col]) / (shares[col + 1] - shares[col]), 0, 1)
            value = lambda r: real[r, col] * (1 - f) + real[r, col + 1] * f
            new = value(row) * (1 - part) + value(row + 1) * part + np.maximum(0, share - 1) * edge
            moved = np.where(at[:, 0] * sign > 0, sign * new, moved)
        node_uv[nodes] = np.stack([moved, at[:, 1]], 1) * p["flip"]
        prepare(p)


def lengthen(name):
    """
    The same along a sleeve, from the seam at its top down to the cuff. Returns what gives points of the sleeve their
    real place. Only prints use it: the detail is baked on the even pattern, where the mesh is at its best.
    """
    f = outer[name]["flat"].reshape(-1, 2)
    low, high = f[:, 1].min(), f[:, 1].max()
    slot = np.floor((f[:, 1] - low) / 0.01).astype(int)
    # Stay where every column runs from the seam to the cuff without leaving the cloth.
    reach = min(abs(f[slot == k][:, 0]).max() for k in range(int(0.06 / 0.01))) - 0.02
    columns = np.linspace(-reach, reach, 2 * int(reach / 0.008) + 1)
    near = np.round((f[:, 0] - columns[0]) / (columns[1] - columns[0])).astype(int)
    top = np.array([f[near == k][:, 1].max() for k in range(len(columns))])
    foot = np.array([f[near == k][:, 1].min() for k in range(len(columns))])
    shares = np.linspace(0, 1, 90)
    # The seam at the top slopes, so keep a little further from it than half a column.
    inset = 0.006
    down = (top - inset)[:, None] - (top - foot - 2 * inset)[:, None] * shares
    solid = lift(outer[name], np.stack([np.repeat(columns, len(shares)), down.ravel()], 1)).reshape(len(columns), len(shares), 3)
    far = np.concatenate([np.zeros((len(columns), 1)), np.cumsum(np.linalg.norm(np.diff(solid, axis=1), axis=2), axis=1)], 1)
    plain = (top - foot - 2 * inset)[:, None] * shares
    far = even(far - plain) + plain
    say(f"{name}, seam to cuff: {(top - foot)[len(top) // 2] * 1000:.0f} mm of pattern is {far[len(top) // 2, -1] * 1000 + 2000 * inset:.0f} mm of cloth")
    # What every point has to move, so the seam at the top stays where it is.
    shift = (top - inset)[:, None] - far - down

    def true_place(at):
        level = np.clip((at[:, 0] - columns[0]) / (columns[1] - columns[0]), 0, len(columns) - 1.001)
        col, part = level.astype(int), level % 1

        def moved(c):
            share = np.clip((down[c, 0] - at[:, 1]) / (down[c, 0] - down[c, -1]), 0, 1) * (len(shares) - 1.001)
            k, rest = share.astype(int), share % 1
            return shift[c, k] * (1 - rest) + shift[c, k + 1] * rest

        return np.stack([at[:, 0], at[:, 1] + moved(col) * (1 - part) + moved(col + 1) * part], 1)

    return true_place


bottom = min(outer[n]["flat"][:, :, 1].min() for n in ("front", "back"))
# The side seam ends where the sleeve begins.
of = {n: np.unique(node_vertex[outer[n]["tris"]]) for n in names}
underarm = {}
for n in ("front", "back"):
    nodes = np.unique(outer[n]["tris"])
    joined = np.isin(node_vertex[nodes], np.r_[of["sleeve left"], of["sleeve right"]])
    underarm[n] = float(node_uv[nodes[joined]][:, 1].min())
say("side seams end at", {n: round(v, 3) for n, v in underarm.items()}, "from hem", round(float(bottom), 3))
body_rows = {}
for n in ("front", "back"):
    f = outer[n]["flat"].reshape(-1, 2)
    # Stay inside the curves of the hem and the neckline.
    columns = np.floor(f[:, 0] / 0.01).astype(int)
    hems = [f[columns == c][:, 1].min() for c in np.unique(columns) if abs(c) < 20]
    neck = min(f[columns == c][:, 1].max() for c in (-1, 0))
    body_rows[n] = np.arange(max(hems) + 0.006, neck - 0.008, 0.01)
found = {n: measure(n, body_rows[n]) for n in ("front", "back")}
below = {n: body_rows[n] < underarm[n] for n in found}
width = float(np.mean([far[below[n], -1].mean() for n, (_, h) in found.items() for _, _, far in h]))
for n, (_, h) in found.items():
    say(f"{n}, middle to side seam:", [round(far[below[n], -1].mean() * 1000) for _, _, far in h], "mm of cloth, from", round(min(far[below[n], -1].min() for _, _, far in h) * 1000), "to", round(max(far[below[n], -1].max() for _, _, far in h) * 1000), "made", round(width * 1000))
    # Front and back meet at the side seam, so there every row gets one width. Above it they are free.
    seam = np.flatnonzero(below[n])[-1]
    straighten(n, body_rows[n], found[n], [np.where(below[n], width, width + far[:, -1] - far[seam, -1]) for _, _, far in h])
true_place = {}
for n in ("sleeve left", "sleeve right"):
    f = outer[n]["flat"].reshape(-1, 2)
    rows = np.arange(f[:, 1].min() + 0.004, -0.02, 0.008)
    measured = measure(n, rows)
    say(f"{n}, middle to edge at the cuff:", [round(far[0, -1] * 1000) for _, _, far in measured[1]], "mm of cloth")
    straighten(n, rows, measured, [far[:, -1] for _, _, far in measured[1]])
    true_place[n] = lengthen(n)

# ---------------------------------------------------------------- seams and open edges, shared between panels
edges = defaultdict(list)
for name in names:
    t = outer[name]["tris"]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    _, index, count = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True)
    for a, b in e[index[count == 1]]:
        edges[tuple(sorted((int(node_vertex[a]), int(node_vertex[b]))))].append((name, {int(node_vertex[a]): int(a), int(node_vertex[b]): int(b)}))

around = defaultdict(list)
for pair, sides in edges.items():
    around[pair[0]].append(pair)
    around[pair[1]].append(pair)
sort_of = {pair: tuple(sorted(s[0] for s in sides)) for pair, sides in edges.items()}
ends = {v for v, near in around.items() if len(near) != 2 or sort_of[near[0]] != sort_of[near[1]]}


# The top of each sleeve is where its front half meets its back half: cut the cuff there too.
def top_of_cuff(name):
    open_edge = [v for pair, s in sort_of.items() if s == (name,) for v in pair]
    nodes = {n for pair, s in sort_of.items() if s == (name,) for _, at in edges[pair] for n in at.values()}
    best = min(nodes, key=lambda n: abs(node_uv[n][0]))
    assert abs(node_uv[best][0]) < 0.003 and open_edge, f"{name}: no point at the top of the cuff"
    return int(node_vertex[best]), best


cuffs = {name: top_of_cuff(name) for name in names if name.startswith("sleeve")}
ends |= {v for v, _ in cuffs.values()}

chains, seen = [], set()
for start in sorted(ends):
    for pair in around[start]:
        if pair in seen:
            continue
        walk, at, now = [start], start, pair
        while True:
            seen.add(now)
            at = now[0] if now[1] == at else now[1]
            walk.append(at)
            if at in ends:
                break
            now = next(p for p in around[at] if p != now)
        sides = []
        for name, nodes in edges[pair]:
            line = [nodes[walk[0]], nodes[walk[1]]]
            for a, b in zip(walk[1:], walk[2:]):
                step = next(s for s in edges[tuple(sorted((a, b)))] if s[0] == name and s[1][a] == line[-1])
                line.append(step[1][b])
            sides.append((name, line))
        chains.append(dict(walk=np.array(walk), sides=sides))
if len(seen) != len(edges):
    sys.exit(f"{len(edges) - len(seen)} seam edges could not be followed.")

low_points, low_index = [], {}


def shared(vertex):
    if vertex not in low_index:
        low_index[vertex] = len(low_points)
        low_points.append(points[vertex])
    return low_index[vertex]


for chain in chains:
    p = points[chain["walk"]]
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    # The cloth turns round sharply at the side seams, so wide steps would show as a jagged edge.
    at_side = {name for name, _ in chain["sides"]} == {"front", "back"} and p[:, 2].mean() < underarm["front"]
    gap = 0.0045 if any("rib" in name for name, _ in chain["sides"]) else spacing / 2 if at_side else spacing
    steps = max(1, round(along[-1] / gap))
    keep = np.unique([abs(along - s).argmin() for s in np.linspace(0, along[-1], steps + 1)])
    chain["low"] = [shared(int(v)) for v in chain["walk"][keep]]
    chain["sides"] = [(name, node_uv[np.array(line)[keep]] * outer[name]["flip"]) for name, line in chain["sides"]]
say("seams", len(chains), "with", len(low_points), "points")


# ---------------------------------------------------------------- a fresh, even mesh for every panel
def distance_to_lines(p, a, b):
    best = np.full(len(p), 9.0)
    for i in range(0, len(a), 64):
        d = b[i : i + 64] - a[i : i + 64]
        t = np.clip(((p[:, None] - a[i : i + 64]) * d).sum(2) / np.maximum(1e-18, (d * d).sum(1)), 0, 1)
        best = np.minimum(best, np.linalg.norm(p[:, None] - a[i : i + 64] - t[..., None] * d, axis=2).min(1))
    return best


built = {}
for name in names:
    panel = outer[name]
    flat_points, ids, lines, lookup = [], [], [], {}

    def put(p, low):
        k = (low, round(p[0], 5), round(p[1], 5))
        if k not in lookup:
            lookup[k] = len(flat_points)
            flat_points.append(p)
            ids.append(low)
        return lookup[k]

    for chain in chains:
        for side, line in chain["sides"]:
            if side == name:
                row = [put(p, low) for p, low in zip(line, chain["low"])]
                lines += list(zip(row, row[1:]))
    if name in cuffs:
        cuff = lookup[next(k for k in lookup if k[0] == low_index[cuffs[name][0]])]
        top = min((i for i in range(len(ids)) if flat_points[i][1] > flat_points[cuff][1] + 0.05), key=lambda i: abs(flat_points[i][0]))
        assert abs(flat_points[top][0]) < 0.003, f"{name}: no point at the top of the armhole"
        a, b = flat_points[cuff], flat_points[top]
        n = max(2, round(np.linalg.norm(b - a) / spacing * 2))
        fold = [a + (b - a) * t for t in np.linspace(0, 1, n + 1)[1:-1]]
        spots = lift(panel, fold)
        row = [cuff]
        for p, spot in zip(fold, spots):
            low_points.append(spot)
            row.append(put(p, len(low_points) - 1))
        row.append(top)
        lines += list(zip(row, row[1:]))
        panel["fold"] = set(row)
    edge = np.array(flat_points)
    h = 0.0036 if "rib" in name else spacing
    x0, y0 = edge.min(0)
    x1, y1 = edge.max(0)
    rows_of = lambda h: np.array(
        [(x + (j % 2) * h / 2, y) for j, y in enumerate(np.arange(y0, y1, h * 0.866)) for x in np.arange(x0, x1, h)]
    )
    grid, room = rows_of(h), h * 0.55
    # Finer where the cloth turns round sharply: beside the side seams and along the top of the sleeves.
    if name in underarm or name in cuffs:
        if name in cuffs:
            at_side = lambda q: abs(q[:, 0]) < 0.018
        else:
            at_side = lambda q: (abs(q[:, 0]) > width - 0.022) & (q[:, 1] < underarm[name])
        fine = rows_of(h / 2)
        grid = np.concatenate([grid[~at_side(grid)], fine[at_side(fine)]])
        room = np.where(at_side(grid), room / 2, room)
    a, b = edge[np.array(lines)].transpose(1, 0, 2)
    # Points inside the outline: a ray to the right crosses it an odd number of times.
    outline = np.array([l for l in lines if not (l[0] in panel.get("fold", ()) and l[1] in panel.get("fold", ()))])
    oa, ob = edge[outline].transpose(1, 0, 2)
    px, py = grid[:, :1], grid[:, 1:]
    crosses = ((oa[:, 1] > py) != (ob[:, 1] > py)) & (
        px < (ob[:, 0] - oa[:, 0]) * (py - oa[:, 1]) / np.where(ob[:, 1] == oa[:, 1], 1e-12, ob[:, 1] - oa[:, 1]) + oa[:, 0]
    )
    grid = grid[(crosses.sum(1) % 2 == 1) & (distance_to_lines(grid, a, b) > room)]
    spots = lift(panel, grid)
    start = len(low_points)
    low_points.extend(spots)
    everything = np.concatenate([edge, grid])
    ids = np.array(ids + list(range(start, start + len(grid))))
    out, _, faces, origin, *_ = delaunay_2d_cdt([Vector(p) for p in everything], lines, [], 1, 1e-7)
    if len(out) != len(everything) or any(len(o) != 1 for o in origin):
        sys.exit(f"{name}: the outline crosses itself ({len(out)} points from {len(everything)}).")
    order = np.array([o[0] for o in origin])
    faces = order[np.array(faces)]
    turn = np.cross(everything[faces[:, 1]] - everything[faces[:, 0]], everything[faces[:, 2]] - everything[faces[:, 0]])
    faces[turn < 0] = faces[turn < 0][:, ::-1]
    built[name] = dict(flat=everything, low=ids, faces=faces)
    say(name, len(faces), "triangles")

# ---------------------------------------------------------------- cloth coordinates for printing
body = np.concatenate([outer["front"]["flat"].reshape(-1, 2), outer["back"]["flat"].reshape(-1, 2)])
hem = body[:, 1].min()
# The side seams, where the front meets the back.
side = float(np.median([abs(p[0]) for c in chains if len(c["sides"]) == 2 for n, line in c["sides"] if n == "front" for p in line if p[1] < hem + 0.3]))
seam_uv = {}
for name, shift in (("front", 0.0), ("back", 2 * side)):
    b = built[name]
    b["cloth"] = b["flat"] + [shift, 0]
    for low, at in zip(b["low"], b["cloth"]):
        seam_uv[(name, low)] = at


def carry_on(name):
    """Lays each half of a sleeve against the body it is sewn to, so a print runs across the seam."""
    b = built[name]
    true = b["true"] = true_place[name](b["flat"])
    halves = np.zeros((2, len(true), 2))
    left = b["flat"][b["faces"]].mean(1)[:, 0] < 0
    half_of = {}
    for h, mask in enumerate((left, ~left)):
        mine = np.unique(b["faces"][mask])
        votes = {n: [i for i in mine if (n, b["low"][i]) in seam_uv] for n in ("front", "back")}
        part = max(votes, key=lambda n: len(votes[n]))
        joined = votes[part]
        a = true[joined]
        c = np.array([seam_uv[(part, b["low"][i])] for i in joined])
        # The left side of the front and of the back meet a whole turn apart.
        # The upper part of the seam counts most: it is the part in view, and the underarm curves cannot match flat.
        weight = np.clip((a[:, 1] - a[:, 1].min()) / np.ptp(a[:, 1]), 0.02, 1)[:, None] ** 2
        am, cm = (np.average(q, axis=0, weights=weight[:, 0]) for q in (a, c))
        s = (np.cross(a - am, c - cm) * weight[:, 0]).sum()
        k = ((a - am) * (c - cm) * weight).sum()
        angle = np.arctan2(s, k)
        turn = np.array([[np.cos(angle), np.sin(angle)], [-np.sin(angle), np.cos(angle)]])
        rough = (true[mine] - am) @ turn + cm
        miss = c - ((a - am) @ turn + cm)
        far = np.linalg.norm(miss, axis=1, keepdims=True)
        miss = miss * np.minimum(1, 0.018 / np.maximum(far, 1e-9))
        d = np.linalg.norm(true[mine][:, None] - a[None], axis=2)
        w = 1 / (d + 1e-4) ** 2
        fix = (w[:, :, None] * miss).sum(1) / w.sum(1)[:, None]
        halves[h, mine] = rough + fix * np.exp(-((d.min(1) / 0.07) ** 2))[:, None]
        half_of[h] = part
        say(name, part, f"half: turned {np.degrees(angle):.0f} degrees, {(far < 0.018).mean() * 100:.0f}% of the seam runs on exactly")
    b["half"], b["halves"] = np.where(left, 0, 1), halves


for name in cuffs:
    carry_on(name)

# ---------------------------------------------------------------- lay the panels out on the baked maps
sizes = {n: np.ptp(built[n]["flat"], axis=0) * (1.6 if "rib" in n else 1) for n in names}
gutter = 0.006


def pack(width):
    x = y = row = 0
    spots = {}
    for n in sorted(names, key=lambda n: -sizes[n][1]):
        w, h = sizes[n] + gutter * 2
        if x + w > width:
            x, y, row = 0, y + row, 0
        spots[n] = (x + gutter, y + gutter)
        x, row = x + w, max(row, h)
    return max(width, y + row), spots


atlas_size, spots = min((pack(w) for w in np.arange(max(s[0] for s in sizes.values()) + 0.02, 2.4, 0.01)), key=lambda r: r[0])
say(f"maps: {atlas_size / options.map * 1000:.2f} mm per pixel")


def atlas(name, flat_points):
    lowest = built[name]["flat"].min(0)
    return ((flat_points - lowest) * (1.6 if "rib" in name else 1) + spots[name]) / atlas_size


# ---------------------------------------------------------------- gather the light mesh
low_points = [np.array(p) for p in low_points]
corner_rows, faces_out, vertex_rows, vertex_index = [], [], [], {}
nowhere = (0.0, 50.0)


def vertex(k, low, uv, cloth, sleeve):
    if k not in vertex_index:
        vertex_index[k] = len(vertex_rows)
        vertex_rows.append((low, *uv, *cloth, *sleeve))
    return vertex_index[k]


for name in names:
    b = built[name]
    uv = atlas(name, b["flat"])
    for f, tri in enumerate(b["faces"]):
        row = []
        half = int(b["half"][f]) if name in cuffs else 0
        for i in tri:
            k = (name, int(i), half)
            if k in vertex_index:
                row.append(vertex_index[k])
                continue
            sleeve = nowhere
            if name in cuffs:
                cloth = b["halves"][half, i]
                sleeve = (b["true"][i][0] + (10 if name == "sleeve left" else 20), b["true"][i][1])
            elif "rib" in name:
                cloth = nowhere
            else:
                cloth = b["cloth"][i]
            row.append(vertex(k, b["low"][i], uv[i], cloth, sleeve))
        faces_out.append(row)
printed = len(faces_out)

# Turned edges: a strip round the hem, the cuffs and the neck, so the cloth has thickness and a lining.
for chain in chains:
    if len(chain["sides"]) != 1:
        continue
    name, line = chain["sides"][0]
    ahead = np.gradient(line, axis=0)
    inward = unit(np.stack([-ahead[:, 1], ahead[:, 0]], 1))
    centre = built[name]["flat"].mean(0)
    if ((centre - line) * inward).sum() < 0:
        inward = -inward
    if "rib" not in name:
        inward = np.tile([0.0, 1.0], (len(line), 1))
    rows = [(chain["low"], line)]
    for depth in (0.0002, 0.005, 0.02):
        at = line + inward * depth
        start = len(low_points)
        low_points.extend(lift(inner[name], at))
        rows.append((list(range(start, start + len(at))), at))
    lining = (0.0, 60.0)
    grid = [
        [vertex((name, "lining", low), low, uv, lining, nowhere) for low, uv in zip(ids, atlas(name, at))] for ids, at in rows
    ]
    a = np.array([low_points[i] for i in rows[1][0]])
    c = np.array([low_points[i] for i in rows[3][0]])
    n = np.cross(np.gradient(a, axis=0), c - a)
    # Away from the outside surface, which sits just beyond the lining.
    outside = lift(outer[name], line + inward * 0.005)
    lined = np.array([low_points[i] for i in rows[2][0]])
    good = ((lined - outside) * n).sum() > 0
    for upper, lower in zip(grid, grid[1:]):
        for i in range(len(upper) - 1):
            quad = [upper[i], upper[i + 1], lower[i + 1], lower[i]]
            if not good:
                quad = quad[::-1]
            faces_out += [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]

low_points = np.array(low_points)
rows = np.array(vertex_rows)
faces_out = np.array(faces_out)
low_of = rows[:, 0].astype(int)
faces_low = low_of[faces_out]
faces_out = faces_out[(faces_low[:, 0] != faces_low[:, 1]) & (faces_low[:, 1] != faces_low[:, 2]) & (faces_low[:, 0] != faces_low[:, 2])]
faces_low = low_of[faces_out]


def smooth_normals(p, f):
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    total = np.zeros_like(p)
    for i in range(3):
        np.add.at(total, f[:, i], n)
    return unit(total)


low_normals = smooth_normals(low_points, faces_low)
position, normal, uv = low_points[low_of], low_normals[low_of], rows[:, 1:3]
say(len(faces_out), "triangles,", len(rows), "points")

# How far the light mesh and its print coordinates stray from the real cloth.
f = faces_out[:printed]
cloth = rows[:, 3:5][f]
ok = (cloth[:, :, 1] < 5).all(1)
e3 = np.linalg.norm(position[f[:, [1, 2, 0]]] - position[f], axis=2)[ok]
e2 = np.linalg.norm(cloth[:, [1, 2, 0]] - cloth, axis=2)[ok]
ratio = e3.sum(1) / np.maximum(1e-9, e2.sum(1))
part = np.repeat(np.arange(len(names)), [len(built[n]["faces"]) for n in names])
part = part[ok] if len(part) == printed else np.zeros(len(ratio), int)
for i, n in enumerate(names[:4]):
    say(n, "stretch, 5th to 95th percentile: {:.2f} to {:.2f}".format(*np.percentile(ratio[part == i], [5, 95])) if (part == i).any() else "")
say("stretch of a print on the cloth: median {:.2f}, middle 90% {:.2f} to {:.2f}".format(np.median(ratio), *np.percentile(ratio, [5, 95])))

# ---------------------------------------------------------------- bake the detail of the real shirt
size = options.map
bake_uv = np.full((len(mesh.loops), 2), -1.0)
for name in names:
    p = outer[name]
    mine = face_panel[loop_face] == p["root"]
    bake_uv[mine] = atlas(name, node_uv[node[mine]] * p["flip"])
layer = mesh.uv_layers.new(name="Page maps") if len(mesh.uv_layers) < 8 else mesh.uv_layers[-1]
layer.data.foreach_set("uv", bake_uv.astype("f").ravel())
mesh.uv_layers.active = layer
layer.active_render = False
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.render.bake.margin = 6
scene.render.bake.margin_type = "EXTEND"
hidden = [o for o in bpy.data.objects if o not in (jersey, stitches, label)]
for o in hidden:
    o.hide_render = True
# The knit is finer than the map can hold and would turn into ripples. The page draws its own; keep the ribbing.
for material in {m for m in mesh.materials if m and "rib" not in m.name.lower()}:
    for spot in material.node_tree.nodes:
        if spot.type == "BUMP":
            spot.inputs["Strength"].default_value = 0
for o in (jersey, stitches, label):
    o.hide_render = False
    o.hide_set(False)


def bake(what, samples, from_stitches=False, size=size):
    image = bpy.data.images.new(what, size, size, float_buffer=True, alpha=True, is_data=True)
    image.generated_color = (0, 0, 0, 0)
    for material in {m for m in mesh.materials if m}:
        material.use_nodes = True
        spot = material.node_tree.nodes.new("ShaderNodeTexImage")
        spot.image = image
        material.node_tree.nodes.active = spot
    bpy.ops.object.select_all(action="DESELECT")
    jersey.select_set(True)
    stitches.select_set(from_stitches)
    bpy.context.view_layer.objects.active = jersey
    scene.cycles.samples = samples
    more = dict(use_selected_to_active=True, cage_extrusion=0.0014, max_ray_distance=0.0026) if from_stitches else {}
    if what.startswith("NORMAL"):
        more["normal_space"] = "OBJECT"
    bpy.ops.object.bake(type=what.split()[0], margin=0 if from_stitches else 6, **more)
    values = np.empty(size * size * 4, "f")
    image.pixels.foreach_get(values)
    say("baked", what)
    return values.reshape(size, size, 4)


real = bake("NORMAL shirt", 2 if options.draft else 4)
thread = bake("NORMAL stitches", 4, True)
shade = bake("AO", 6 if options.draft else 48, size=size // 2)[:, :, 0]
detail = real[:, :, :3] * 2 - 1
sewn = thread[:, :, 3] > 0.5
detail[sewn] = thread[:, :, :3][sewn] * 2 - 1
detail = unit(detail)

# Object directions to the directions three.js works out for itself from the light mesh and its map coordinates.
tangent = np.zeros((size * size, 3), "f")
tangent[:] = (0, 0, 1)
owner = np.full(size * size, -1)  # the triangle each pixel belongs to
inside_of = np.zeros(size * size, bool)
spread = uv[faces_out[:printed]] * size - 0.5


def shares(t, x, y):
    a, b, c = spread[t].transpose(1, 0, 2)
    whole = np.cross(b - a, c - a)
    whole = np.where(abs(whole) < 1e-9, 1e-9, whole)
    at = np.stack([x, y], 1) - a
    return np.cross(at, c - a) / whole, np.cross(b - a, at) / whole


for start in range(0, printed, 2000):
    t = np.arange(start, min(start + 2000, printed))
    low = np.clip(np.floor(spread[t].min(1)).astype(int) - 1, 0, size - 1)
    high = np.clip(np.ceil(spread[t].max(1)).astype(int) + 2, 1, size)
    wide, tall = (high - low).T
    each = np.repeat(np.arange(len(t)), wide * tall)
    count = np.arange(len(each)) - np.repeat(np.cumsum(wide * tall) - wide * tall, wide * tall)
    x, y = low[each, 0] + count % wide[each], low[each, 1] + count // wide[each]
    v, w = shares(t[each], x, y)
    pixel = y * size + x
    near = (v > -0.6) & (w > -0.6) & (v + w < 1.6) & ~inside_of[pixel]
    owner[pixel[near]] = t[each[near]]
    inside = (v >= -1e-6) & (w >= -1e-6) & (v + w <= 1 + 1e-6)
    owner[pixel[inside]] = t[each[inside]]
    inside_of[pixel[inside]] = True
detail = detail.reshape(-1, 3)
drawn = np.flatnonzero(owner >= 0)
for start in range(0, len(drawn), 200000):
    pixel = drawn[start : start + 200000]
    t = owner[pixel]
    tri = faces_out[t]
    v, w = shares(t, pixel % size, pixel // size)
    n = unit((1 - v - w)[:, None] * normal[tri[:, 0]] + v[:, None] * normal[tri[:, 1]] + w[:, None] * normal[tri[:, 2]])
    e1, e2 = position[tri[:, 1]] - position[tri[:, 0]], position[tri[:, 2]] - position[tri[:, 0]]
    d1, d2 = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]
    q2, q1 = np.cross(e2, n), np.cross(n, e1)
    T, B = q2 * d1[:, :1] + q1 * d2[:, :1], q2 * d1[:, 1:] + q1 * d2[:, 1:]
    s = 1 / np.sqrt(np.maximum(1e-30, np.maximum((T * T).sum(1), (B * B).sum(1))))[:, None]
    frame = np.stack([T * s, B * s, n], 2)
    tangent[pixel] = unit(np.linalg.solve(frame + np.eye(3) * 1e-9, detail[pixel][:, :, None])[:, :, 0])
tangent = tangent.reshape(size, size, 3)
filled = inside_of.reshape(size, size)
tangent[tangent[:, :, 2] < 0.05] = (0, 0, 1)
say("steepest detail, 99th percentile: {:.0f} degrees".format(np.degrees(np.arccos(np.percentile(tangent[filled][:, 2], 1)))))


def picture(name, rgb, quality):
    image = bpy.data.images.new(name, rgb.shape[1], rgb.shape[0], alpha=False, is_data=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.concatenate([rgb, np.ones((*rgb.shape[:2], 1))], 2).astype("f").ravel())
    file = Path(tempfile.gettempdir()) / f"shirt-{name}.webp"
    image.file_format = "WEBP"
    image.filepath_raw = str(file)
    image.save(filepath=str(file), quality=quality)
    data = file.read_bytes()
    file.unlink()
    return data


soft = shade
for _ in range(2):
    soft = (soft + np.roll(soft, 1, 0) + np.roll(soft, -1, 0) + np.roll(soft, 1, 1) + np.roll(soft, -1, 1)) / 5
soft = np.repeat(np.clip(soft, 0, 1)[:, :, None], 3, 2)
images = [picture("normal", tangent * 0.5 + 0.5, 75), picture("occlusion", soft, 75)]


# ---------------------------------------------------------------- write the file
def small(o, faces):
    """A light copy of a simple object, with its colour."""
    data = o.data.copy()
    copy = bpy.data.objects.new("copy", data)
    scene.collection.objects.link(copy)
    if len(data.polygons) * 2 > faces:
        copy.modifiers.new("less", "DECIMATE").ratio = faces / (len(data.polygons) * 2)
    data = bpy.data.meshes.new_from_object(copy.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    data.calc_loop_triangles()
    m = np.array(o.matrix_world)
    p = read(data.vertices, "co", "f", 3) @ m[:3, :3].T + m[:3, 3]
    f = read(data.loop_triangles, "vertices", "i", 3)
    return p, smooth_normals(p, f), f


def upright(v):
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


blob, views, accessors, meshes, nodes = bytearray(), [], [], [], []
reach = float(abs(points).max() * 1.05)


def view(data, target=None):
    while len(blob) % 4:
        blob.append(0)
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), **({"target": target} if target else {})))
    blob.extend(data)
    return len(views) - 1


def accessor(values, kind, component, normalized=False, stride=None, limits=False):
    values = np.ascontiguousarray(values)
    count = len(values)
    entry = dict(componentType=component, count=count, type=kind)
    if limits:
        entry.update(min=values.min(0).tolist(), max=values.max(0).tolist())
    if normalized:
        entry["normalized"] = True
    if stride and stride != values.dtype.itemsize * values.shape[1]:
        padded = np.zeros((count, stride // values.dtype.itemsize), values.dtype)
        padded[:, : values.shape[1]] = values
        values = padded
    entry["bufferView"] = view(values.tobytes(), 34963 if kind == "SCALAR" else 34962)
    if stride:
        views[-1]["byteStride"] = stride
    accessors.append(entry)
    return len(accessors) - 1


def add(name, p, n, f, material, extra=None):
    short = lambda v: np.round(np.clip(v, -1, 1) * 32767).astype("<i2")
    at = dict(
        POSITION=accessor(short(upright(p) / reach), "VEC3", 5122, True, 8, True),
        NORMAL=accessor(short(upright(n)), "VEC3", 5122, True, 8),
    )
    if extra is not None:
        # glTF counts map rows from the top.
        maps = np.clip(np.stack([extra[:, 0], 1 - extra[:, 1]], 1), 0, 1)
        at["TEXCOORD_0"] = accessor(np.round(maps * 65535).astype("<u2"), "VEC2", 5123, True, 4)
        at["TEXCOORD_1"] = accessor(extra[:, 2:4].astype("<f4"), "VEC2", 5126)
        at["TEXCOORD_2"] = accessor(extra[:, 4:6].astype("<f4"), "VEC2", 5126)
    index = f.astype("<u2" if len(p) < 65535 else "<u4").ravel()
    meshes.append(
        dict(name=name, primitives=[dict(attributes=at, indices=accessor(index[:, None], "SCALAR", 5123 if len(p) < 65535 else 5125), material=material)])
    )
    nodes.append(dict(name=name, mesh=len(meshes) - 1, scale=[reach] * 3))


front = built["front"]["flat"]
neck = [i for c in chains for n, line in c["sides"] if n == "front" and any("rib" in s for s, _ in c["sides"]) for i in line]
sleeve_box = {}
for name in cuffs:
    p = built[name]["true"]
    sleeve_box[name.split()[1]] = dict(cuff=float(p[:, 1].min()), top=float(p[:, 1].max()), half=float(abs(p[:, 0]).max()))
nodes_extra = dict(
    side=side,
    hem=float(hem),
    neckFront=float(min(p[1] for p in neck)),
    neckBack=float(min(p[1] for c in chains for n, line in c["sides"] if n == "back" and any("rib" in s for s, _ in c["sides"]) for p in line)),
    sleeves=sleeve_box,
)
materials = [
    dict(name="Cotton", doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=0.95),
         normalTexture=dict(index=0), occlusionTexture=dict(index=1)),
    dict(name="Label", doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[0.8, 0.78, 0.72, 1], metallicFactor=0, roughnessFactor=0.9)),
]
add("Shirt", position, normal, faces_out, 0, rows[:, 1:])
nodes[0]["extras"] = nodes_extra
# The label is sewn into the seam. Bring it 2.5 mm forward and 3 mm down, or its top would show through the light mesh.
label_points, *label_rest = small(label, 500)
add("Label", label_points - [0, 0.0025, 0.003], *label_rest, 1)
if options.hanger:
    materials.append(dict(name="Hanger", pbrMetallicRoughness=dict(baseColorFactor=[0.42, 0.25, 0.13, 1], metallicFactor=0, roughnessFactor=0.5)))
    add("Hanger", *small(objects["Hanger"], 3000), 2)
gltf = dict(
    asset=dict(version="2.0", generator="make-model.py"),
    extensionsUsed=["KHR_mesh_quantization", "EXT_texture_webp"],
    extensionsRequired=["KHR_mesh_quantization", "EXT_texture_webp"],
    scene=0,
    scenes=[dict(nodes=list(range(len(nodes))))],
    nodes=nodes,
    meshes=meshes,
    materials=materials,
    samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
    textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(2)],
    images=[dict(bufferView=view(data), mimeType="image/webp") for data in images],
    accessors=accessors,
    bufferViews=views,
)
while len(blob) % 4:
    blob.append(0)
gltf["buffers"] = [dict(byteLength=len(blob))]
text = json.dumps(gltf, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
options.out.write_bytes(
    struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob))
    + struct.pack("<I4s", len(text), b"JSON") + text
    + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob)
)
say(f"{options.out.name}: {options.out.stat().st_size / 1e6:.2f} MB, maps {[len(i) // 1000 for i in images]} kB", json.dumps(nodes_extra))
