# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 ILIA MAKSIMENKA
"""Aperture: match the machined optic to its printed likeness.

The shared surface-to-object manifest supplies the barrel and camera registration.
Frames 1-186 correspond to composition frames 0-185. Frame 186 is perpendicular
to the front ring, which becomes the first print frame in Remotion. The camera
pulls focus off the engraved marks towards the glass as the full instrument appears.

Shot keys beyond toy_kit.COMMON: metalRoughness, frostRoughness, plasticRoughness.
Use a matching aspect ratio and play the result with SurfaceToObject's plate prop.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import TYPE_CHECKING

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import studio_kit as studio
import toy_kit as toy
from kit import light, look

if TYPE_CHECKING:
    from collections.abc import Iterable, Sequence

    import bpy

Vec3 = tuple[float, float, float]
SAMPLES = 128
MANIFEST = Path(__file__).resolve().parents[3].joinpath("src/motion/library/three/surface-to-object.json")
STUDY = json.loads(MANIFEST.read_text(encoding="utf-8"))


def _world(coords: Sequence[float]) -> Vec3:
    """Remotion Y-up to the Blender plate convention of Z-up and the optic towards -Y."""
    return coords[0], -coords[2], coords[1]


def _ease(start: int, end: int, frame: int) -> float:
    p = toy.clamp01((frame - start) / (end - start))
    return p * p * (3 - 2 * p)


def _lerp(a: Sequence[float], b: Sequence[float], p: float) -> Vec3:
    return (
        toy.mix(a[0], b[0], p),
        toy.mix(a[1], b[1], p),
        toy.mix(a[2], b[2], p),
    )


def _metal(name: str, colour: str, roughness: float) -> bpy.types.Material:
    mat = toy.principled(name, colour, roughness=roughness, Metallic=0.94)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    anisotropy = next((socket for socket in nodes["Principled BSDF"].inputs if socket.name.startswith("Anisotropic") and "Rotation" not in socket.name), None)
    if anisotropy is not None:
        anisotropy.default_value = 0.62
    coords = nodes.new("ShaderNodeTexCoord")
    stretch = nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    stretch.inputs[1].default_value = (4, 280, 4)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.3
    noise.inputs["Detail"].default_value = 1.4
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.004
    bump.inputs["Strength"].default_value = 0.26
    links.new(coords.outputs["Object"], stretch.inputs[0])
    links.new(stretch.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    return mat


def _profile(name: str, cross_section: Sequence[tuple[float, float]], mat: bpy.types.Material) -> None:
    """Lathe a closed radius/depth profile around the optical axis."""
    angles = [2 * math.pi * i / SAMPLES for i in range(SAMPLES)]
    verts = [_world((r * math.cos(a), r * math.sin(a), z)) for r, z in cross_section for a in angles]
    faces = []
    for i in range(len(cross_section)):
        near, far = i * SAMPLES, ((i + 1) % len(cross_section)) * SAMPLES
        for j in range(SAMPLES):
            k = (j + 1) % SAMPLES
            faces.append((near + j, near + k, far + k, far + j))
    obj = toy.mesh_object(name, verts, faces)
    toy.recalc_normals(obj)
    obj.data.materials.append(mat)


def _collar(name: str, radii: tuple[float, float], z: float, depth: float, material: bpy.types.Material) -> None:
    outer, inner = radii
    start, end = z - depth / 2, z + depth / 2
    _profile(name, [(outer, start), (outer, end), (inner, end), (inner, start)], material)


def _rounded_edge(name: str, z: float, r: float, fillet: float, material: bpy.types.Material) -> None:
    section = [(r + fillet * math.cos(i * math.pi / 8), z + fillet * math.sin(i * math.pi / 8)) for i in range(16)]
    _profile(name, section, material)


def _engraving() -> None:
    verts: list[Vec3] = []
    faces = []
    mark = toy.principled("Etched scale", "#f0d9b4", roughness=0.48, Emission_Color=(0.48, 0.36, 0.23, 1), Emission_Strength=0.18)
    witness = toy.principled("Vermilion zero", "#dd4925", roughness=0.46, Emission_Color=(0.67, 0.08, 0.012, 1), Emission_Strength=0.3)
    for i in range(60):
        a = i * math.pi / 30
        length = 0.085 if i % 5 == 0 else 0.033
        width = 0.009 if i % 5 == 0 else 0.004
        offset = len(verts)
        for q, w in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            x = 0.75 + q * length / 2
            y = w * width / 2
            verts.append(_world((x * math.cos(a) - y * math.sin(a), y * math.cos(a) + x * math.sin(a), 0.7792)))
        faces.append((offset, offset + 1, offset + 2, offset + 3))
    scale = toy.mesh_object("Engraved divisions", verts, faces, smooth=False)
    scale.data.materials.append(mark)
    scale.data.materials.append(witness)
    scale.data.polygons[45].material_index = 1


def _instrument(roughness: float, frost: float, plastic: float) -> None:
    face, edge = STUDY["opticFace"], STUDY["opticRadius"]
    brushed = _metal("Radially brushed steel", "#a99982", roughness)
    trim = toy.principled("Polished brass edge", "#c6a17c", roughness=roughness * 0.84, Metallic=0.93)
    black = toy.principled("Optical polymer", "#292522", roughness=plastic, Metallic=0.08)
    black_steel = _metal("Anodised barrel", "#50483f", roughness)
    materials = {"steel": brushed, "plastic": black, "anodised": black_steel}
    for i, band in enumerate(STUDY["barrel"]):
        _collar(f"Barrel {i + 1}", (band["radius"], 0.626), band["z"], band["depth"], materials[band["finish"]])
    for z, r, fillet in ((-0.675, 0.793, 0.018), (0.405, 0.817, 0.015), (face, edge - 0.02, 0.02)):
        _rounded_edge("Bead", z, r, fillet, trim)
    _collar("Etched ring", (0.809, 0.584), 0.774, 0.008, black_steel)
    _engraving()
    for z, radius, material in ((0.74, 0.557, black_steel), (0.75, 0.58, black_steel), (0.76, 0.621, trim)):
        _rounded_edge("Optical gasket", z, radius, 0.012, material)
    grip = toy.rounded_box("Milled grip", (0.022, 0.234, 0.013), bevel=0.002, segments=2)
    grip.data.materials.append(black_steel)
    for i in range(96):
        a = i * math.tau / 96
        tooth = grip if i == 0 else toy.link(grip.copy())
        tooth.location = _world((math.cos(a) * 0.824, math.sin(a) * 0.824, 0.085))
        tooth.rotation_euler.y = -a
    base = toy.rounded_box("Contact shoe", (1.24, 0.66, 0.106), bevel=0.033)
    base.location = _world((0, STUDY["mountHeight"] + 0.055, -0.18))
    base.data.materials.append(black)
    lower = toy.uv_sphere("Coated optic", 0.555, _world((0, 0, 0.51)), segments=96, rings=48)
    lower.scale.y = 0.29
    lower.data.materials.append(toy.principled("Optical coating", "#193237", roughness=0.16, Metallic=0.64, Coat_Weight=0.84, Coat_Roughness=0.13))
    glass = toy.uv_sphere("Frosted element", 0.558, _world((0, 0, 0.582)), segments=96, rings=48)
    glass.scale.y = 0.12
    glass.data.materials.append(toy.principled("Frosted glass", "#a4baa7", roughness=frost, IOR=1.46, Transmission_Weight=0.91))


def _main() -> None:
    args = toy.args(
        {
            "frames": STUDY["cut"],
            "fstop": 1.4,
            "metalRoughness": STUDY["metalRoughness"],
            "frostRoughness": STUDY["frostRoughness"],
            "plasticRoughness": STUDY["plasticRoughness"],
        },
    )
    for key, lo, hi in (
        ("metalRoughness", 0.16, 0.46),
        ("frostRoughness", 0.12, 0.65),
        ("plasticRoughness", 0.3, 0.8),
    ):
        value = args[key]
        if type(value) not in {int, float} or not lo <= value <= hi:
            msg = f"{key} must be in {lo}-{hi}"
            raise ValueError(msg)
    scene = toy.reset(args)
    scene.cycles.max_bounces = 7
    scene.cycles.transmission_bounces = 5
    scene.render.use_persistent_data = True
    look.motion_blur(scene, 0.22)
    light.world(strength=0.31, colour="#87969a")
    key = studio.area("Overhead square key", 1150, 4.4, _world((-3, 5, 4)), colour=(1, 0.83, 0.64), ratio=0.62)
    rim = studio.area("Cool rim", 1450, 3.8, _world((2.6, 2.4, -4)), colour=(0.62, 0.82, 1), ratio=0.3)
    card = studio.area("Moving reflection strip", 615, 0.55, _world((-1.72, 1.76, 2.13)), colour=(1, 0.74, 0.55), ratio=5.73)
    key.data.spread = math.radians(110)
    rim.data.spread = math.radians(100)
    _instrument(args["metalRoughness"], args["frostRoughness"], args["plasticRoughness"])
    floor = STUDY["mountHeight"] - 0.006
    radius, start = STUDY["sweepRadius"], STUDY["sweepStart"]
    angles = [math.pi * i / 48 for i in range(25)]
    lines = [(floor, 20), *((floor + radius * (1 - math.cos(a)), start - radius * math.sin(a)) for a in angles), (12, start - radius)]
    verts = [_world((x, y, z)) for y, z in lines for x in (-18, 18)]
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(lines) - 1)]
    sweep = toy.mesh_object("Slate studio sweep", verts, faces)
    sweep.data.materials.append(toy.principled("Slate", "#232a2c", roughness=0.92))
    camera = toy.camera(args, _world(STUDY["macroCamera"]), _world(STUDY["macroTarget"]))
    camera.rotation_mode = "QUATERNION"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.lens = camera.data.sensor_height / (2 * math.tan(math.radians(STUDY["fieldOfView"]) / 2))
    camera.data.clip_start = 0.05
    camera.data.clip_end = 30
    focus = camera.data.dof.focus_object
    aligned = (0.0, 0.0, STUDY["opticFace"])

    def pose(frame: int) -> Iterable[tuple[bpy.types.bpy_struct, str]]:
        sweep = _ease(0, 61, frame)
        reveal = _ease(36, STUDY["reveal"], frame)
        align = _ease(145, STUDY["cut"] - 1, frame)
        rack = _ease(49, 79, frame)
        camera.location = _world(_lerp(_lerp(STUDY["macroCamera"], STUDY["heroCamera"], reveal), (0, 0, STUDY["printCameraDistance"]), align))
        mx, my, mz = STUDY["macroTarget"]
        target = _world(_lerp(_lerp((toy.mix(mx, 0.34, sweep), my, mz), STUDY["heroTarget"], reveal), aligned, align))
        camera.rotation_quaternion = (Vector(target) - camera.location).to_track_quat("-Z", "Y")
        card.location.x = toy.mix(-1.72, 2.7, sweep)
        toy.look_at(card, _world((0, 0.18, 0.7)))
        yield camera, "location"
        yield camera, "rotation_quaternion"
        yield card, "location"
        yield card, "rotation_euler"
        if focus:
            focus.location = _world(_lerp(_lerp(STUDY["macroFocus"], STUDY["heroFocus"], rack), aligned, align))
            camera.data.dof.aperture_fstop = toy.mix(toy.mix(args["fstop"], 4.4, reveal), 16, align)
            yield focus, "location"
            yield camera.data, "dof.aperture_fstop"

    toy.per_frame(args, pose)


_main()
