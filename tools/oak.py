"""Build the ancient oak for The Last Leaf. Run from the project root with
blender -b --factory-startup --python-exit-code 1 --python tools/oak.py
All measurements below use the game's Y-up frame in metres.
"""
import math
import os
import random
import bpy
from mathutils import Vector, noise

rng = random.Random(62)
rand = rng.uniform
tau = math.tau
sin, cos = math.sin, math.cos
bpy.ops.wm.read_factory_settings(use_empty=True)
vertices, faces, crowns = [], [], []


def sweep(samples, ridges=0.04, sides=14):
    """Transport a fluted section along a crooked limb with a slight twist."""
    points = [Vector(p[:3]) for p in samples]
    side = Vector((1, 0.2, 0.1))
    start = len(vertices)
    phase = rand(0, tau)
    for j, (p, sample) in enumerate(zip(points, samples)):
        n = (points[min(j + 1, len(points) - 1)] - points[max(j - 1, 0)]).normalized()
        v = n.cross(side).normalized()
        side = v.cross(n)
        first = len(vertices)
        for k in range(sides):
            a = tau * k / sides
            m = phase + 5 * a + j * 0.22
            r = sample[3] * (1 + ridges * (sin(m) + .55 * sin(9*a - j*.33) + .45*cos(3*m)))
            q = p + (side*cos(a) + v*sin(a)) * r
            vertices.append((q.x, -q.z, q.y))
            if j:
                i = first + k
                h = first + (k+1) % sides
                faces.append((i-sides, h-sides, h, i))
    faces.append(tuple(reversed(range(start, start+sides))))
    faces.append(tuple(range(first, first+sides)))


sweep([(0,-.36,0,1.94),(-.08,.38,0,1.63),(-.14,1,.02,1.37),(-.14,1.8,-.08,1.23),
       (.03,2.9,-.08,1.15),(.15,3.9,.01,1.06),(.14,4.78,0,1.18),(-.04,5.67,-.08,1.22),
       (-.22,6.65,-.48,.84),(.25,7.32,-.84,.66),(.22,8.57,-1.12,.47),(-.15,9.28,-.74,.29),
       (-.54,10.15,-.83,.18),(-.31,10.84,-.68,.085)], .092, 70)
crowns.append([-.31,10.84,-.68, -.15,1,.2])
for i in range(14):
    a = tau*(i+.23)/14
    length = rand(2.48,4.88)
    if cos(a) > .72:
        length = 1.69
    root = []
    for r,h,w in [(0.82,rand(1.1,2.85),.38),(1.19,.69,.42),(1.56,.24,.32),
                  (length*.77,.055,.18),(length,-.15,.09)]:
        a += rand(-.145,.145)
        root.append((r*sin(a),h,r*cos(a),w))
    sweep(root)
    if length > 2.5:
        sweep([root[2],(length*.7*sin(a+.15),.07,length*.7*cos(a+.15),.15),
               (length*.9*sin(a+.23),-.13,length*.9*cos(a+.23),.05)])

# Banks of the perspective join, cleared above the spiral stair.
sweep([(0,4.9,.18,.74),(-.2,5.42,1.3,.47),(0,5.46,2.03,.4),(.97,5.66,2.81,.38),
       (1.65,5.92,3.55,.31),(2.23,6.18,4.15,.28),(2.60,6.43,4.70,.15)])
sweep([(-.36,5.86,.1,.68),(-1.67,6.41,1.07,.5),(-2.16,6.26,2.41,.43),(-2.06,6.44,3.71,.355),
       (-1.65,6.91,4.7,.31),(-1.1,7.42,5.47,.26),(-.75,7.82,6.28,.24),
       (-.16,7.93,6.99,.24),(.74,8.22,7.8,.2),(1.5,8.45,8.62,.15)])
sweep([(-.28,6.25,-.24,.25),(-1.91,7.13,-.6,.18),(-2.94,7.71,-1.31,.132),(-3.37,8.31,-1.71,.075)])
crowns.append([-3.37,8.31,-1.71,-.76,.68,.32])

def limb(path):
    sweep(path)
    p = Vector(path[-1][:3])
    step = (p-Vector(path[-2][:3])).normalized()
    crowns.append([*p,*step])
    # Split off the shoulders of the limb, leaving a few dry old snags.
    for j in (2, 3, 4):
        a = Vector(path[j][:3])
        d = Vector(path[j+1][:3]) - a
        lateral = Vector((-d.z,0,d.x)).normalized() * (-1 if j % 2 else 1)
        b = a + d*.44 + lateral*rand(.38,.84) + Vector((0,rand(.22,.74),0))
        c = b + lateral*rand(.25,.69) + Vector((rand(-.45,.45),rand(.22,.97),rand(-.37,.37)))
        e = c + Vector((rand(-.54,.54),rand(.22,.7),rand(-.57,.57)))
        sweep([(*a, path[j][3]*.76),(*b,.154),(*c,.118),(*e,.062)])
        if rng.random() > .08:
            crowns.append([*e,*(e-c).normalized()])

# Uneven tiers give the oak a broad spreading silhouette.
for i, (deg, height, reach, lift) in enumerate([
    (-85,5.72,7.8,2.25),(69,5.58,7,1.86),(-139,4.7,7.2,2.76),(151,5.4,7.2,2.46),
    (-51,6.82,7.52,2.74),(108,5.21,7.62,2.54),(-103,6.1,6.86,2.72),(-173,6.54,6.8,2.42),
    (36,7.17,6.2,2.36),(-57,6.17,5.7,3.76),(87,6.6,4.8,3.78),(-124,7.06,4.8,3.93),
    (175,7.6,4.75,3.01),(-19,6.53,4.41,4.1),(129,7.38,4.35,3.3),
    (54,7.8,3.29,3.34),(-79,7.56,3.48,3.46),(-157,8.3,3.18,2.94)]):
    a = math.radians(deg)
    path = [(0,height,min(0,6-height)*.44,.55)]
    for j,(distance,rise,radius) in enumerate([(.18,.42,.49),(.35,.53,.4),(.54,.65,.34),(.72,.74,.232),(.9,.79,.16),(1,1,.08)]):
        angle = a + rand(-.13,.13)
        r = reach*distance
        path.append((r*sin(angle), height+rise*lift+rand(-.22,.22), r*cos(angle), radius))
    limb(path)

mesh = bpy.data.meshes.new('Heartwood')
mesh.from_pydata(vertices, [], faces)
mesh.update()
tree = bpy.data.objects.new('Quercus', mesh)
bpy.context.collection.objects.link(tree)
bpy.context.view_layer.objects.active = tree
tree.select_set(True)
# Fuse the cambium across every fork, then weather the ridges.
tree.data.remesh_voxel_size = .055
bpy.ops.object.voxel_remesh()
smooth = tree.modifiers.new('Round collars', 'SMOOTH')
smooth.factor = .75
smooth.iterations = 5
bpy.ops.object.modifier_apply(modifier=smooth.name)
normals = [v.normal.copy() for v in tree.data.vertices]
for v, normal in zip(tree.data.vertices, normals):
    p = v.co
    d = noise.noise(Vector((3.4*p.x,3.4*p.y,1.4*p.z)), noise_basis='PERLIN_ORIGINAL')
    v.co += normal * (.057*d)
decimate = tree.modifiers.new('Retain the silhouette', 'DECIMATE')
decimate.ratio = min(1, 42000 / len(tree.data.polygons))
bpy.ops.object.modifier_apply(modifier=decimate.name)
bpy.ops.object.shade_smooth()
triangles = tree.modifiers.new('Fixed diagonals', 'TRIANGULATE')
bpy.ops.object.modifier_apply(modifier=triangles.name)
tree.data.validate(verbose=True)
tree.data.update()
bpy.context.view_layer.update()
tree['tips'] = [round(v,4) for tip in crowns for v in tip]
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/oak.glb'),export_format='GLB',
                          export_extras=True,export_materials='NONE',export_normals=True)
print('Oak', len(tree.data.polygons), 'faces,',len(crowns),'crown anchors')
