# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 ILIA MAKSIMENKA
"""Reveal a fluted rose-gold iris under a passing strip of light.

Geometry Nodes instances one twisted blade about a common hub. A gliding camera
resolves a diagonal macro into the whole silhouette. The key travels against
the rotation so the highlights lead the eye towards the central aperture.
The 120-frame plate replaces a hero insert in Optical. Its first and last poses
are deliberately different. Requires the local studio HDRI.
"""

from __future__ import annotations

import math

import bpy

import toy_kit as toy
from kit import anim, camera, curves, light, look

settings = toy.args({"frames": 120, "count": 88, "colour": "#cb8159", "twist": 0.76, "lens": 68.0})
count = settings["count"]
duration = settings["frames"]
if not isinstance(count, int) or not 32 <= count <= 160 or not 0.0 <= settings["twist"] <= 1.4 or duration < 2:
    msg = "Use 32 to 160 blades, twist between 0 and 1.4 and at least two frames."
    raise ValueError(msg)

scene = toy.reset(settings, samples=16)
scene.render.film_transparent = True
tl = anim.Timeline(range(duration))
vertices: list[tuple[float, float, float]] = []
faces: list[tuple[int, int, int, int]] = []
steps = 42
for i in range(steps + 1):
    t = i / steps
    radius = 0.31 + 0.69 * t
    phase = settings["twist"] * (t**1.4 - 0.2)
    bend = 0.145 * math.sin(math.pi * t)
    for j in range(8):
        a = j * math.tau / 8
        offset = math.sin(a) * radius * 2.6 / count
        depth = math.cos(a) * (0.014 + 0.035 * math.sin(t * math.pi))
        vertices.append((radius * math.cos(phase) - offset * math.sin(phase), bend + depth, radius * math.sin(phase) + offset * math.cos(phase)))
        if i:
            index = i * 8 + j
            nxt = i * 8 + (j + 1) % 8
            faces.append((index - 8, nxt - 8, nxt, index))
flower = toy.mesh_object("Corona", vertices, faces)
flower.data.materials.append(toy.principled("Brushed copper", settings["colour"], Metallic=0.92, roughness=0.24, Coat_Weight=0.35))
tree = bpy.data.node_groups.new("Radial lathe", "GeometryNodeTree")
for side in ("INPUT", "OUTPUT"):
    tree.interface.new_socket(name="Geometry", in_out=side, socket_type="NodeSocketGeometry")
nodes = tree.nodes
link = tree.links.new
source = nodes.new("NodeGroupInput")
points = nodes.new("GeometryNodeMeshLine")
points.inputs["Count"].default_value = count
points.inputs["Offset"].default_value = (0, 0, 0)
idx = nodes.new("GeometryNodeInputIndex")
radians = nodes.new("ShaderNodeMath")
radians.operation = "MULTIPLY"
radians.inputs[1].default_value = math.tau / count
link(idx.outputs["Index"], radians.inputs[0])
angles = nodes.new("ShaderNodeCombineXYZ")
link(radians.outputs[0], angles.inputs["Y"])
instances = nodes.new("GeometryNodeInstanceOnPoints")
link(points.outputs["Mesh"], instances.inputs["Points"])
link(source.outputs["Geometry"], instances.inputs["Instance"])
link(angles.outputs[0], instances.inputs["Rotation"])
link(instances.outputs["Instances"], nodes.new("NodeGroupOutput").inputs["Geometry"])
flower.modifiers.new("Lathe", "NODES").node_group = tree


def rotation(frame: float) -> tuple[float, float, float]:
    """Settle to a three-quarter view with an unbroken highlight."""
    t = curves.progress(frame, 0, duration - 1, "glide")
    return (0.12 + 0.3 * t, -0.83 * t, 0.65 - 0.92 * t)


tl.add(flower, "rotation_euler", rotation)
cam = camera.Rig(settings, role="hero", target=(0, 0, 0), subject=(2, 2), lens=settings["lens"], fstop=0.0, pitch=8, fill=1.36)
cam.push_in(1.82, at=0, frames=duration - 1, intent="glide")
cam.bake(tl)
rig = light.mood("rim-hero", target=(0, 0, 0), size=2, exposure=1.5, hdri_rotation=72, world_strength=0.32)
rig.sweep("key", -65, 55, at=0, frames=duration - 1).bake(tl)
look.apply(scene, "agx-contrast")
look.grade(scene, "clean", background="#090d12", vignette=0.15, bloom=0.06)
tl.bake()
