"""Build Minoky's sculpted low-poly sections. Design coordinates are Y-up, nose toward -Z."""
from math import sin, cos, tau
from pathlib import Path

import bmesh
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def xyz(x, y, z):
    return (x, -z, y)


def node(name, parent=None, pos=(0, 0, 0), mesh=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(*pos)
    return obj


def surface(name, points, faces, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([xyz(*p) for p in points], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return node(name, parent, mesh=mesh)


def loft(name, rings, parent=None, vertical=False, sides=12):
    # Each cross section sets its own width, lower edge and upper edge.
    verts, faces = [], []
    for i, (station, width, low, high) in enumerate(rings):
        for j in range(sides):
            a = j * tau / sides
            x = width * cos(a)
            v = (low + high + (high - low) * sin(a)) * .5
            verts.append((x, -station, v) if vertical else (x, v, station))
            if i:
                p = (i-1) * sides + j
                q = (i-1) * sides + (j+1) % sides
                faces.extend([(p, q, q+sides), (p, q+sides, p+sides)])
    faces.extend([tuple(range(sides)), tuple(range(len(verts)-sides, len(verts)))])
    return surface(name, verts, faces, parent)


def bead(name, parent, pos, radii):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    obj = bpy.context.object
    obj.parent = parent
    obj.name = name
    obj.location = xyz(*pos)
    obj.scale = (radii[0], radii[2], radii[1])
    return obj


# An uninterrupted contour from the brisket through the rib cage, waist and croup.
loft('Torso', [
    (-.397, .055, -.054, .092), (-.358, .113, -.114, .132),
    (-.278, .155, -.165, .162), (-.18, .168, -.178, .155),
    (-.08, .163, -.169, .149), (.025, .148, -.139, .15),
    (.122, .131, -.098, .165), (.207, .154, -.104, .184),
    (.283, .166, -.134, .183), (.354, .142, -.127, .152),
    (.407, .094, -.084, .11), (.43, .045, -.029, .078)
], sides=16)
loft('Neck', [(-.2,.092,-.09,.085), (0,.124,-.1,.103),
              (.53,.137,-.115,.114), (1,.145,-.16,.14)], vertical=True)

head = node('Head')
loft('Skull', [
    (-.179,.04,-.06,.012), (-.145,.087,-.096,.073),
    (-.1,.14,-.124,.113), (-.042,.172,-.135,.147),
    (.025,.176,-.122,.147), (.093,.142,-.103,.115),
    (.149,.084,-.083,.077), (.164,.034,-.049,.043)
], head, sides=16)
loft('Chin', [(-.21,.032,-.09,-.056),(-.183,.071,-.119,-.018),
              (-.122,.093,-.133,-.014),(-.066,.089,-.116,.007)], head)
bead('Nose',head,(0,-.039,-.204),(.036,.019,.018))
for s, side in [(-1,'L'),(1,'R')]:
    ear = node('Ear'+side, head, (s*.1,.077,.006))
    outline = [(-.082,.013,-.065),(.073,-.04,-.068),(.066,-.04,.086),
               (-.067,.016,.07),(.073,.195,.048),(.012,.018,-.041)]
    surface('Pinna'+side,[(s*x,y,z) for x,y,z in outline],
            [(0,1,2,3),(0,4,5),(1,5,4),(0,5,1),(1,4,2),(2,4,3),(3,4,0)],ear)
    surface('Velvet'+side,[(s*x,y,z) for x,y,z in [
        (-.046,.034,-.06),(.054,.006,-.062),(.061,.157,.02)]],[(0,1,2)],ear)
    eye = node('Eye'+side,head,(s*.087,.011,-.135))
    eye.rotation_euler.z = -s*.52
    bead('Amber'+side,eye,(0,0,0),(.034,.021,.013))
    bead('Pupil'+side,eye,(0,0,-.012),(.009,.021,.005))
    bead('Catchlight'+side,eye,(-.01,.009,-.014),(.006,.006,.004))
    bead('WhiskerPad'+side,head,(s*.04,-.069,-.164),(.053,.042,.046))

# Unit-length profiles along local -Y. Each runtime joint spans two anchors.
for name, profile in {
    'UpperArm': [(-.44,.055,.06),(-.16,.083,.099),(.22,.082,.111),(.68,.062,.077),(1,.046,.051),(1.09,.029,.031)],
    'Forearm': [(-.14,.037,.043),(.08,.052,.061),(.4,.048,.052),(.82,.034,.035),(1.1,.032,.033)],
    'Thigh': [(-.38,.047,.058),(-.14,.083,.103),(.2,.102,.145),(.57,.092,.124),(.88,.071,.094),(1.12,.042,.049)],
    'Shin': [(-.12,.055,.061),(.15,.064,.081),(.54,.053,.064),(.86,.037,.043),(1.09,.032,.031)],
    'Ankle': [(-.13,.033,.032),(.24,.035,.036),(.79,.031,.033),(1.14,.036,.04)]
}.items():
    loft(name,[(u,w,-d,d) for u,w,d in profile],vertical=True,sides=10)

loft('Paw',[(-.087,.022,.005,.035),(-.067,.045,.001,.052),(-.023,.053,0,.075),
            (.023,.047,0,.094),(.052,.03,.008,.069)],sides=10)
loft('Tail',[(i/24,.052-.025*(i/24),-.052+.025*(i/24),.052-.025*(i/24))
             for i in range(25)]+[(1.022,.009,-.009,.009)],sides=8)

bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'public/minoky.glb'),
    export_format='GLB',export_animations=False,export_yup=True)
