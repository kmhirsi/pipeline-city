"""The light bake's Blender side.

Source: `src/features/room/light.md`, "Offline bakes" (T179). `bake.mjs` runs it:
  blender -b --factory-startup -P tools/bake/bake.py -- <work dir> [group ...]
It reads the room that `bake.mjs` wrote (`scene.json`, `scene.bin`), bakes each light group's indirect light
(the window's sky and city: all their light) into one float lightmap with Cycles (the receivers share one atlas),
denoises it, and writes `<group>.f32` (RGB float32, rows from the bottom) back into the work dir.

The room bakes empty: a pass for all that never leaves. The decor that makes way for a machine (`BakeMesh.state`: the
name of its set) bakes in a pass of its own for each set, in that empty room, so it leaves no shade on it. The passes
share the atlas: the game shows and hides meshes, no more.

What can stand anywhere has no map. For it each lamp group also bakes at a grid of points (`grid`), on six small faces
at each, into `<group>.grid.f32`; `grid.valid` says which points are in the open air.

The light reaches the lightmaps in the game's units: the irradiance its shader adds (a lamp's: what its real-time
light would give once it bounced; the sky's and the city's: for a radiance of 1 in their half of the sky; the sun's:
for an irradiance of 1). A first bake of one lit plane measures what each kind of Blender light gives (`calibrate`).

Blender's `bpy` and `mathutils` ship no type stubs, so their values are typed `Any` here. The pyright and ruff rules
that fire only on those untyped values are off for this file.
"""

# pyright: reportAny=false, reportExplicitAny=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false, reportUnknownParameterType=false
# pyright: reportUnknownLambdaType=false, reportMissingImports=false
# ruff: noqa: INP001, CPY001, ANN401  # A Blender script run with -P: not a package; no copyright headers; Any is bpy's.
import json
import math
import sys
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any, final

import bpy
import numpy as np
import numpy.typing as npt
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index("--") + 1 :]
WORK, ONLY, PREVIEW = ARGS[0], {a for a in ARGS[1:] if not a.startswith("--")}, "--preview" in ARGS
SOFT = 0.15  # metres: the half-size of a ceiling lamp that no live light stands for; its shadows have no hard edge
# the sides of a grid point's faces, in the file's order: the game's +x, -x, +y, -y, +z, -z (Blender's z is up)
SIDES = ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0))
FACE = 3  # texels a side of such a face
with Path(WORK, "scene.json").open(encoding="utf-8") as f:
    CFG: dict[str, Any] = json.load(f)
BLOB = Path(WORK, "scene.bin").read_bytes()
scene = bpy.context.scene


def log(*a: object) -> None:
    """Print one log line to Blender's console, prefixed `[bake]`."""
    print("[bake]", *a, flush=True)  # noqa: T201  # Blender's console is the log


def arr(off: int, n: int, dt: str) -> npt.NDArray[Any]:
    """Read `n` values of dtype `dt` from the scene blob, from byte `off`."""
    return np.frombuffer(BLOB, dtype=dt, count=n, offset=off)


def cycles(samples: int) -> list[str]:
    """Cycles on the GPU (OptiX), no clamp, no caustics: light as it is, the denoiser takes the noise."""
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    gpu = any(d.use for d in prefs.devices)
    c = scene.cycles
    c.device = "GPU" if gpu else "CPU"
    c.samples = samples
    c.use_adaptive_sampling = False  # every texel takes all its samples: the dark ones too, where the noise shows
    (
        c.max_bounces,
        c.diffuse_bounces,
        c.glossy_bounces,
        c.transmission_bounces,
        c.transparent_max_bounces,
        c.volume_bounces,
    ) = 12, 8, 4, 0, 8, 0
    c.sample_clamp_direct = c.sample_clamp_indirect = 0
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 1.0
    return [d.name for d in prefs.devices if d.use] or ["CPU"]


def tree(idb: Any) -> Any:
    """Return the node tree of a material or a world, making one if it has none."""
    if idb.node_tree is None:
        idb.use_nodes = True
    return idb.node_tree


def float_image(name: str, w: int, h: int) -> Any:
    """Make a float image `name`, `w` by `h` pixels, in a colour space that keeps its numbers as they are."""
    img = bpy.data.images.new(name, w, h, float_buffer=True, alpha=False)
    for cs in ("Non-Color", "Data"):
        try:
            img.colorspace_settings.name = cs
            break
        except TypeError:
            pass
    return img


def material(name: str, colour: Sequence[float], rough: float, metal: float, image: Any) -> Any:
    """Make a Principled surface; a receiver's also holds the bake's image (its active node: Cycles bakes into it)."""
    m = bpy.data.materials.new(name)
    nt = tree(m)
    b = nt.nodes.get("Principled BSDF") or nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (*colour, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if image is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image
        nt.nodes.active = t
    return m


def joined(name: str, parts: list[dict[str, Any]], materials: list[Any]) -> Any:
    """Join many meshes into one object.

    Blender bakes object by object, each a new Cycles session: one object bakes in one. A part: its positions (in
    Blender's frame: metres, z up), normals, triangles and material slot; a receiver's also its lightmap UVs and its
    charts, a value a corner.
    """
    pos: list[npt.NDArray[Any]] = []
    tri: list[npt.NDArray[Any]] = []
    nrm: list[npt.NDArray[Any]] = []
    mats: list[npt.NDArray[Any]] = []
    uvs: list[npt.NDArray[Any]] = []
    charts: list[npt.NDArray[Any]] = []
    base = 0
    for p in parts:
        t = p["idx"].reshape(-1, 3).astype(np.int64)
        v = p["pos"].reshape(-1, 3)
        # three's front face is its counter-clockwise side; a mesh drawn mirrored (or wound the other way) turns so its
        # faces look where its normals do
        face = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        vn = p["nrm"].reshape(-1, 3)[t].sum(axis=1)
        turn = [0, 2, 1] if (np.einsum("ij,ij->i", face, vn) < 0).sum() > len(t) / 2 else [0, 1, 2]
        t = t[:, turn]
        pos.append(v)
        tri.append(t + base)
        nrm.append(p["nrm"].reshape(-1, 3)[t].reshape(-1, 3))
        mats.append(np.full(len(t), p["mat"], np.int32))
        if "uv" in p:
            uvs.append(p["uv"].reshape(-1, 3, 2)[:, turn].reshape(-1, 2))
            charts.append(p["chart"].reshape(-1, 3)[:, turn].ravel())
        base += len(v)
    positions = np.concatenate(pos).astype(np.float32)
    corners = np.concatenate(tri).astype(np.int32).ravel()
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(positions))
    me.vertices.foreach_set("co", positions.ravel())
    me.loops.add(len(corners))
    me.loops.foreach_set("vertex_index", corners)
    me.polygons.add(len(corners) // 3)
    me.polygons.foreach_set("loop_start", np.arange(0, len(corners), 3, dtype=np.int32))
    me.polygons.foreach_set("material_index", np.concatenate(mats))
    me.update(calc_edges=True)
    if uvs:
        me.uv_layers.new(name="lm").data.foreach_set("uv", np.concatenate(uvs).astype(np.float32).ravel())
        rnd = (np.concatenate(charts).astype(np.uint64) * 2654435761) & 0xFFFFFFFF
        col = np.ones((len(corners), 4), np.float32)
        for k in range(3):
            col[:, k] = 0.15 + 0.85 * ((rnd >> np.uint64(8 * k)) & np.uint64(255)) / 255.0
        me.color_attributes.new("chart", "FLOAT_COLOR", "CORNER").data.foreach_set("color", col.ravel())
    me.normals_split_custom_set(np.concatenate(nrm).astype(np.float32))
    for m in materials:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def world(mode: str, strength: float) -> None:
    """Set the world: dark, or a radiance of `strength` over its upper half (the sky) or its lower half (the glow).

    The lower half is the city's glow.
    """
    w = scene.world or bpy.data.worlds.new("bake")
    scene.world = w
    nt = tree(w)
    nt.nodes.clear()
    co, sep, cmp = (
        nt.nodes.new("ShaderNodeTexCoord"),
        nt.nodes.new("ShaderNodeSeparateXYZ"),
        nt.nodes.new("ShaderNodeMath"),
    )
    mul, bg, out = (
        nt.nodes.new("ShaderNodeMath"),
        nt.nodes.new("ShaderNodeBackground"),
        nt.nodes.new("ShaderNodeOutputWorld"),
    )
    cmp.operation = "LESS_THAN" if mode == "city" else "GREATER_THAN"
    cmp.inputs[1].default_value = 0.0
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = strength if mode in ("sky", "city") else 0.0
    bg.inputs["Color"].default_value = (1, 1, 1, 1)
    nt.links.new(co.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], cmp.inputs[0])
    nt.links.new(cmp.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], bg.inputs["Strength"])
    nt.links.new(bg.outputs[0], out.inputs["Surface"])


def light(kind: str, name: str, at: Sequence[float] = (0, 0, 0), rot: Any = None) -> Any:
    """Add a Blender light of `kind` at `at`, turned by `rot` (no turn when `rot` is None)."""
    data = bpy.data.lights.new(name, {"point": "POINT", "spot": "SPOT", "area": "AREA", "sun": "SUN"}[kind])
    if kind in ("point", "spot"):
        data.shadow_soft_size = 0.0
        if hasattr(data, "use_soft_falloff"):
            data.use_soft_falloff = False
    ob = bpy.data.objects.new(name, data)
    turn = Matrix.Identity(3) if rot is None else rot
    ob.matrix_world = Matrix.Translation(Vector(at)) @ turn.to_4x4()
    scene.collection.objects.link(ob)
    return ob


def bake(receivers: list[Any], pass_filter: set[str] | None, kind: str = "DIFFUSE") -> None:
    """Bake `kind` of the `receivers` into their lightmap image."""
    for o in scene.objects:
        o.select_set(state=False)
    for o in receivers:
        o.select_set(state=True)
    bpy.context.view_layer.objects.active = receivers[0]
    opts: dict[str, Any] = {
        "type": kind,
        "use_clear": True,
        "margin": CFG["padding"],
        "margin_type": "EXTEND",
        "target": "IMAGE_TEXTURES",
    }
    if kind == "DIFFUSE":
        opts["pass_filter"] = pass_filter
    if kind == "NORMAL":
        opts["normal_space"] = "OBJECT"
    bpy.ops.object.bake(**opts)


def pixels(img: Any) -> npt.NDArray[np.float32]:
    """Return the pixels of `img` as rows, columns and RGBA channels."""
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def calibrate() -> dict[str, float]:
    """Measure what each Blender light gives a white plane 1 m off (direct light only), in the bake's own numbers."""
    _ = cycles(256)
    img = float_image("cal", 17, 17)  # odd: a texel's centre is the plane's centre
    pos = np.array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], np.float32)
    plane = joined(
        "cal",
        [
            {
                "pos": pos,
                "nrm": np.tile([0, 0, 1], 4).astype(np.float32),
                "idx": np.array([0, 1, 2, 0, 2, 3]),
                "mat": 0,
                "uv": np.array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], np.float32),
                "chart": np.zeros(6, np.uint32),
            }
        ],
        [material("cal", (1, 1, 1), 0.5, 0.0, img)],
    )
    down = Matrix.Identity(3)  # a light looks down its -z

    def measure(ob: Any, *, whole: bool = False) -> float:
        bake([plane], {"DIRECT"})
        px = pixels(img)[..., 0]
        if ob is not None:
            bpy.data.objects.remove(ob)
        return float(px.mean() if whole else px[8, 8])

    world("dark", 0)
    p = light("point", "cal-point", (0, 0, 1))
    p.data.energy = 1
    v_pt = measure(p)
    s = light("spot", "cal-spot", (0, 0, 1), down)
    s.data.energy = 1
    s.data.spot_size = math.radians(120)
    s.data.spot_blend = 0
    v_sp = measure(s)
    a = light("area", "cal-area", (0, 0, 1), down)
    a.data.energy = 1
    a.data.shape = "SQUARE"
    a.data.size = 0.05
    v_ar = measure(a)
    u = light("sun", "cal-sun", (0, 0, 1), down)
    u.data.energy = 1
    u.data.angle = 0
    v_sun = measure(u)
    world("sky", 1.0)
    v_w = measure(None, whole=True)
    world("city", 1.0)
    v_c = measure(None, whole=True)
    world("dark", 0)
    bpy.data.objects.remove(plane)
    cal = {"point": v_pt, "spot": v_sp, "area": v_ar, "sun": v_sun, "sky": v_w, "city_on_up_plane": v_c}
    log("calibration", cal)
    if v_c > 0.02 * v_w:
        msg = "the city's half of the world lights an upward plane: the world mask is wrong"
        raise RuntimeError(msg)
    return cal


def lamp(g: str, k: int, lt: dict[str, Any], cal: dict[str, float], *, live: bool = False) -> Any:
    """Make one of the game's lights as a Blender light of the same power.

    A point's or a spot's intensity (per m²), an area's radiance.

    `live`: the light stands in for the game's own (a `direct` group). The game's area light casts no shadow, so
    this one casts none: the monitor's bias light, behind its housing, gave the wall a fifth of what High's live light
    gives it.
    """
    rot = Matrix.Identity(3)
    if lt["kind"] == "spot":
        rot = Vector(lt["dir"]).to_track_quat("-Z", "Y").to_matrix()
    if lt["kind"] == "area":
        x, y = Vector(lt["x"]), Vector(lt["y"])
        rot = Matrix((x, y, x.cross(y))).transposed()
    ob = light(lt["kind"], f"{g}-{k}", lt["pos"], rot)
    d = ob.data
    d.color = lt["colour"]
    if lt["kind"] == "point":
        d.energy = lt["power"] / cal["point"]
    elif lt["kind"] == "spot":
        d.energy = lt["power"] / cal["spot"]
        d.spot_size = min(math.pi, 2 * lt["angle"])
        c0, c1 = math.cos(lt["angle"]), math.cos(lt["angle"] * (1 - lt["penumbra"]))
        d.spot_blend = max(0.0, min(1.0, (c1 - c0) / (1 - c0)))
    else:
        d.shape, d.size, d.size_y = "RECTANGLE", lt["w"], lt["h"]
        d.energy = lt["power"] * lt["w"] * lt["h"] / cal["area"]
        if live:
            d.use_shadow = False
            if hasattr(d, "cycles") and hasattr(d.cycles, "cast_shadow"):
                d.cycles.cast_shadow = False
    return ob


def denoiser(width: int, height: int) -> tuple[Any, dict[str, Any]]:
    """Make a compositor scene that denoises the lightmap (OIDN).

    It is steered by the charts' colours and the normals, so no chart bleeds into the next.
    """
    s = bpy.data.scenes.new("denoise")
    ng = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
    s.compositing_node_group = ng
    s.render.use_compositing = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = width, height, 100
    s.render.compositor_denoise_final_quality = "HIGH"
    ins = {k: ng.nodes.new("CompositorNodeImage") for k in ("lm", "albedo", "normal")}
    d = ng.nodes.new("CompositorNodeDenoise")
    d.inputs["HDR"].default_value = True
    f = ng.nodes.new("CompositorNodeOutputFile")
    f.file_output_items.new("RGBA", "out")
    f.directory, f.file_name = WORK, "denoised"
    f.format.media_type = "IMAGE"
    f.format.file_format, f.format.color_depth, f.format.color_mode = "OPEN_EXR", "32", "RGB"
    ng.links.new(ins["lm"].outputs["Image"], d.inputs["Image"])
    ng.links.new(ins["albedo"].outputs["Image"], d.inputs["Albedo"])
    ng.links.new(ins["normal"].outputs["Image"], d.inputs["Normal"])
    ng.links.new(d.outputs["Image"], f.inputs[0])
    return s, ins


def denoise(s: Any, ins: dict[str, Any], img: Any) -> npt.NDArray[np.float32]:
    """Denoise the lightmap `img` with the compositor scene `s` and return its pixels."""
    ins["lm"].image = img
    path = Path(WORK) / "denoisedout.exr"
    if path.exists():
        path.unlink()
    bpy.ops.render.render(scene=s.name)
    out = bpy.data.images.load(str(path), check_existing=False)
    px = pixels(out)
    bpy.data.images.remove(out)
    return px


def preview(rec: Any, blockers: Any, img: Any, px: npt.NDArray[np.float32], path: str) -> None:
    """Render a look at one group's lightmap (`--preview`) to `path`.

    The receivers glow with it (as white surfaces would, at an exposure that shows its shape), the blockers hidden,
    from the bed's foot toward the west wall's corner by the glass (the floor lantern's).
    """
    cam = bpy.data.objects.get("preview")
    if cam is None:
        cam = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
        cam.data.lens = 16
        scene.collection.objects.link(cam)
        at, to = Vector((1.2, -3.2, 0.3)), Vector((-2.1, -0.7, -0.4))
        cam.matrix_world = Matrix.Translation(at) @ (to - at).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    scene.camera = cam
    m = bpy.data.materials.get("preview") or bpy.data.materials.new("preview")
    nt = tree(m)
    nt.nodes.clear()
    uv, tex, em, mo = (
        nt.nodes.new("ShaderNodeUVMap"),
        nt.nodes.new("ShaderNodeTexImage"),
        nt.nodes.new("ShaderNodeEmission"),
        nt.nodes.new("ShaderNodeOutputMaterial"),
    )
    uv.uv_map, tex.image = "lm", img
    lit = px[..., :3].max(axis=2)
    em.inputs["Strength"].default_value = (
        0.7 / max(1e-9, float(np.percentile(lit[lit > 0], 95))) if (lit > 0).any() else 1
    )
    nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs[0], mo.inputs["Surface"])
    own = list(rec.data.materials)
    for i in range(len(own)):
        rec.data.materials[i] = m
    blockers.hide_render = True
    hidden = [o for o in scene.objects if o.type == "LIGHT" and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    world("dark", 0)  # the next group sets its own
    s = scene.cycles.samples
    scene.cycles.samples = 16
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1280, 720, 100
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    scene.cycles.samples = s
    for o in hidden:
        o.hide_render = False
    blockers.hide_render = False
    for i, mm in enumerate(own):
        rec.data.materials[i] = mm


@final
class Pass:
    """One state of the room: the receivers it bakes (one object, one image) and the meshes that only block."""

    def __init__(self, name: str, lm: Any, receivers: Any, blockers: Any) -> None:
        """Keep the pass's objects and its image."""
        self.name = name
        self.lm = lm
        self.receivers = receivers
        self.blockers = blockers

    def show(self, *, on: bool) -> None:
        """Show the pass's objects, or hide them."""
        for o in (self.receivers, self.blockers):
            o.hide_render = not on
            o.hide_set(not on)


def part_of(m: dict[str, Any], slot: int, *, lit: bool) -> dict[str, Any]:
    """Read one mesh of the scene blob. `lit`: with its lightmap UVs and its charts."""
    n = m["verts"]
    part: dict[str, Any] = {
        "pos": arr(m["pos"], 3 * n, "<f4"),
        "nrm": arr(m["nrm"], 3 * n, "<f4"),
        "mat": slot,
        "idx": arr(m["index"], m["corners"], "<u4") if m["index"] >= 0 else np.arange(n, dtype=np.uint32),
    }
    if lit:
        part["uv"], part["chart"] = arr(m["uv"], 2 * m["corners"], "<f4"), arr(m["chart"], m["corners"], "<u4")
    return part


def one_object(name: str, meshes: list[dict[str, Any]], image: Any) -> Any:
    """Join `meshes` into one object; the surfaces of one look share a material. `image`: they bake into it."""
    keys: dict[tuple[object, ...], int] = {}
    slots: list[Any] = []
    parts: list[dict[str, Any]] = []
    for m in meshes:
        key = (*(round(c, 4) for c in m["colour"]), round(m["roughness"], 3), round(m["metalness"], 3))
        if key not in keys:
            keys[key] = len(slots)
            slots.append(material(f"{name}{len(slots)}", m["colour"], m["roughness"], m["metalness"], image))
        parts.append(part_of(m, keys[key], lit=image is not None))
    return joined(name, parts, slots)


def build_passes(width: int, height: int, t0: float) -> list[Pass]:
    """Build the passes from the scene blob: the empty room, then each set of the decor in it."""
    meshes = CFG["meshes"]
    room = [m for m in meshes if m.get("state") is None]
    passes: list[Pass] = []
    for name in ("room", *sorted({m["state"] for m in meshes if m.get("state") is not None})):
        own = room if name == "room" else [m for m in meshes if m.get("state") == name]
        image = float_image(f"lm-{name}", width, height)
        dark = [m for m in own if not m["receiver"]] + ([] if name == "room" else room)
        passes.append(
            Pass(
                name,
                image,
                one_object(f"{name}-receivers", [m for m in own if m["receiver"]], image),
                one_object(f"{name}-blockers", dark, None),
            )
        )
    n_recv = sum(1 for m in meshes if m["receiver"])
    log(f"{len(meshes)} meshes ({n_recv} receivers), {len(passes)} passes, built in {time.time() - t0:.0f} s")
    return passes


@final
class Grid:
    """The grid of points: a small face to each side at each of them, all in one object with an image of its own."""

    def __init__(self, room: Pass) -> None:
        """Build the faces and find the points that lie in the open air of `room`."""
        points = np.array(CFG["grid"], np.float32)
        n = len(points)
        self.room = room
        self.image = float_image("grid", FACE * n, FACE * len(SIDES))
        pos, nrm, uv = [], [], []
        square = np.array([(-1, -1), (1, -1), (1, 1), (-1, -1), (1, 1), (-1, 1)], np.float32)
        for k, side in enumerate(SIDES):
            out = np.array(side, np.float32)
            x = np.roll(out, 1)
            y = np.cross(out, x)
            corners = 0.01 * (square[:, :1] * x + square[:, 1:] * y) + 0.011 * out
            pos.append((points[:, None, :] + corners[None]).reshape(-1, 3))
            nrm.append(np.tile(out, (6 * n, 1)))
            cell = (square + 1) / 2 + np.stack((np.arange(n), np.full(n, k)), axis=1)[:, None, :]
            uv.append(cell.reshape(-1, 2) / np.array((n, len(SIDES))))
        part = {
            "pos": np.concatenate(pos).astype(np.float32).ravel(),
            "nrm": np.concatenate(nrm).astype(np.float32).ravel(),
            "idx": np.arange(6 * n * len(SIDES), dtype=np.uint32),
            "mat": 0,
            "uv": np.concatenate(uv).astype(np.float32).ravel(),
            "chart": np.zeros(6 * n * len(SIDES), np.uint32),
        }
        self.faces = joined("grid", [part], [material("grid", (1, 1, 1), 0.5, 0.0, self.image)])
        self.show(on=False)
        deps = bpy.context.evaluated_depsgraph_get()
        self.trees = [BVHTree.FromObject(o, deps) for o in (room.receivers, room.blockers)]
        in_air = np.array([self.is_open(Vector(p)) for p in points.tolist()], np.uint8)
        in_air.tofile(str(Path(WORK) / "grid.valid"))
        log(f"grid: {n} points, {int(in_air.sum())} in the open air")

    def show(self, *, on: bool) -> None:
        """Show the faces, or hide them."""
        self.faces.hide_render = not on
        self.faces.hide_set(not on)

    def is_open(self, at: Any) -> bool:
        """Tell if `at` is outside every solid thing: from inside one, most ways meet the back of its surface."""
        backs = 0
        ways = [Vector((x, y, z)) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if (x, y, z) != (0, 0, 0)]
        for way in ways:
            hits = [h for h in (t.ray_cast(at, way.normalized()) for t in self.trees) if h[0] is not None]
            if hits:
                first = min(hits, key=lambda h: h[3])
                backs += first[1].dot(way) > 0
        return backs * 3 < len(ways)

    def bake(self, passes: list[Pass], g: dict[str, Any]) -> None:
        """Bake the light of group `g` on the faces, in the empty room. What stands there works out a lamp's own light."""
        for q in passes:
            q.show(on=q is self.room)
        self.show(on=True)
        bake([self.faces], group_passes({**g, "whole": False}))
        self.show(on=False)
        px = pixels(self.image)[..., :3].reshape(len(SIDES), FACE, -1, FACE, 3).mean(axis=(1, 3))
        px.astype("<f4").tofile(str(Path(WORK) / f"{g['id']}.grid.f32"))


def bake_passes(passes: list[Pass], covers: list[npt.NDArray[np.bool_]], what: set[str]) -> npt.NDArray[np.float32]:
    """Bake each pass with its own meshes in the way of the light, and put the parts of the atlas together."""
    out: npt.NDArray[np.float32] | None = None
    for p, cover in zip(passes, covers, strict=True):
        for q in passes:
            q.show(on=q is p)
        bake([p.receivers], what)
        px = pixels(p.lm)
        if out is None:
            out = px
        else:
            out[cover] = px[cover]
    if out is None:
        msg = "no pass to bake"
        raise RuntimeError(msg)
    return out


def guides(passes: list[Pass], width: int, height: int) -> tuple[Any, Any, list[npt.NDArray[np.bool_]]]:
    """Bake the denoiser's guides: each chart's colour (an emission bake) and the normals.

    The guides go through one shared material for the moment. Return the albedo and the normal images of the whole
    atlas, and for each pass the texels that are its own.
    """
    aux = bpy.data.materials.new("aux")
    nt = tree(aux)
    nt.nodes.clear()
    at, em, mo, tex = (
        nt.nodes.new("ShaderNodeAttribute"),
        nt.nodes.new("ShaderNodeEmission"),
        nt.nodes.new("ShaderNodeOutputMaterial"),
        nt.nodes.new("ShaderNodeTexImage"),
    )
    at.attribute_name = "chart"
    nt.links.new(at.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs[0], mo.inputs["Surface"])
    nt.nodes.active = tex
    scene.cycles.samples = 4
    albedo, normal = float_image("albedo", width, height), float_image("normal", width, height)
    whole = {"EMIT": np.zeros((height, width, 4), np.float32), "NORMAL": np.zeros((height, width, 4), np.float32)}
    covers: list[npt.NDArray[np.bool_]] = []
    for p in passes:
        for q in passes:
            q.show(on=q is p)
        slots = p.receivers.data.materials
        own = list(slots)
        for i in range(len(own)):
            slots[i] = aux
        cover = np.zeros((height, width), np.bool_)
        for kind, img in (("EMIT", albedo), ("NORMAL", normal)):
            tex.image = img
            bake([p.receivers], None, kind)
            px = pixels(img)
            if kind == "EMIT":
                cover = px[..., :3].sum(axis=2) > 0
            whole[kind][cover] = px[cover]
        covers.append(cover)
        for i, m in enumerate(own):
            slots[i] = m
    whole["NORMAL"][..., :3] = whole["NORMAL"][..., :3] * 2 - 1
    albedo.pixels.foreach_set(whole["EMIT"].ravel())
    normal.pixels.foreach_set(whole["NORMAL"].ravel())
    scene.cycles.samples = CFG["samples"]
    return albedo, normal, covers


def make_lights(cal: dict[str, float]) -> dict[str, list[Any]]:
    """Make the lights of every group. A group's lights show alone when it bakes."""
    lights: dict[str, list[Any]] = {}
    for g in CFG["groups"]:
        if g["kind"] in ("lamp", "direct"):
            lights[g["id"]] = [
                lamp(g["id"], k, lt, cal, live=g["kind"] == "direct") for k, lt in enumerate(g["lights"])
            ]
            for ob in lights[g["id"]]:
                if g.get("whole") and ob.data.type == "SPOT":  # (no live light draws its shadow, so it can be soft)
                    ob.data.shadow_soft_size = SOFT
                    ob.location.z -= SOFT  # (below the ceiling: a lamp cut by it lights it from inside, a white ring)
        elif g["kind"] == "sun":
            ob = light("sun", g["id"], (0, 0, 5), Vector(g["dir"]).to_track_quat("Z", "Y").to_matrix())
            ob.data.energy, ob.data.angle = 1 / cal["sun"], math.radians(0.53)
            lights[g["id"]] = [ob]
        else:
            lights[g["id"]] = []
    return lights


def show_group(lights: dict[str, list[Any]], gid: str) -> None:
    """Show only the lights of group `gid`."""
    for k, obs in lights.items():
        for ob in obs:
            ob.hide_render = k != gid


def group_passes(g: dict[str, Any]) -> set[str]:
    """Return the light passes the group `g` bakes.

    The window (its sky and its city) has no live light on the still meshes: the game's `key` stands in for it only
    on what moves. So it is baked whole, direct and bounced. A lamp's and the sun's direct light is live, so only
    their bounce is baked. A `direct` group is a lamp group's direct light alone, for when the game's lamp cap takes
    its lights out of the scene. A lamp that is never live (`whole`) is baked as the window is.
    """
    kind = g["kind"]
    if kind in ("sky", "city") or g.get("whole"):
        return {"DIRECT", "INDIRECT"}
    if kind == "direct":
        return {"DIRECT"}
    return {"INDIRECT"}


def main() -> None:
    """Bake the lightmap of each group (only the groups named, when any are), denoise it and write it."""
    t0 = time.time()
    for o in list(bpy.data.objects):  # the start-up scene's cube, lamp and camera
        bpy.data.objects.remove(o)
    cal = calibrate()
    devices = cycles(CFG["samples"])
    log("devices", devices, "samples", CFG["samples"])
    width, height = CFG["width"], CFG["height"]
    passes = build_passes(width, height, t0)
    grid = Grid(passes[0])
    albedo, normal, covers = guides(passes, width, height)
    atlas = float_image("atlas", width, height)
    dn, ins = denoiser(width, height)
    ins["albedo"].image, ins["normal"].image = albedo, normal
    lights = make_lights(cal)
    for g in CFG["groups"]:
        if ONLY and g["id"] not in ONLY:
            continue
        t1 = time.time()
        show_group(lights, g["id"])
        world(g["kind"], math.pi / cal["sky"])
        raw = bake_passes(passes, covers, group_passes(g))
        atlas.pixels.foreach_set(raw.ravel())
        out = denoise(dn, ins, atlas) if CFG["denoise"] else raw
        out[..., :3].astype("<f4").tofile(str(Path(WORK) / f"{g['id']}.f32"))
        if g["kind"] != "direct":
            grid.bake(passes, g)
        if PREVIEW:
            show = bpy.data.images.get("show") or float_image("show", width, height)
            show.pixels.foreach_set(out.ravel())
            for p in passes:
                for q in passes:
                    q.show(on=q is p)
                preview(p.receivers, p.blockers, show, out, str(Path(WORK) / f"preview-{g['id']}-{p.name}.png"))
        log(f"{g['id']}: {time.time() - t1:.0f} s, mean {raw[..., :3].mean():.4g}, max {raw[..., :3].max():.4g}")
    log(f"done in {time.time() - t0:.0f} s")


main()
