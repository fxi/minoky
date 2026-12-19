"""Build Minoky in Blender. Design coordinates are Y-up, with the nose towards -Z."""
from math import sin, cos, exp, sqrt, pi, tau
from pathlib import Path
import bmesh
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)


def xyz(x, y, z):
    return (x, -z, y)


def node(name, parent=None, pos=(0, 0, 0), mesh=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(*pos)
    return obj


def surface(name, points, faces, parent=None, colors=None, closed=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([xyz(*p) for p in points], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    if colors:
        paint = mesh.color_attributes.new(name='Coat', type='FLOAT_COLOR', domain='POINT')
        for c, rgb in zip(paint.data, colors):
            c.color = (*rgb, 1)
    mesh.update()
    obj = node(name, parent, mesh=mesh)
    if closed:
        obj.shape_key_add(name='Open')
        blink = obj.shape_key_add(name='Blink')
        for v, p in zip(blink.data, closed):
            v.co = xyz(*p)
    return obj


def bridge(faces, start, rows, sides, cap=True):
    for i in range(rows - 1):
        for j in range(sides):
            a = start + i * sides + j
            b = start + i * sides + (j + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if cap:
        last = start + (rows - 1) * sides
        faces.extend([tuple(range(start, start + sides)), tuple(range(last, last + sides))])


def loft(name, rings, parent=None, vertical=False, sides=20):
    points, faces = [], []
    for station, width, low, high in rings:
        for j in range(sides):
            a = j * tau / sides
            x = width * cos(a)
            v = (low + high + (high - low) * sin(a)) * .5
            points.append((x, -station, v) if vertical else (x, v, station))
    bridge(faces, 0, len(rings), sides)
    return surface(name, points, faces, parent)


def strands(name, paths, parent, sides=5):
    # Tapered curves are solid, so they also work on the WebGL fallback.
    points, faces = [], []
    for path in paths:
        bridge(faces, len(points), len(path), sides)
        for i, (p, radius) in enumerate(path):
            direction = Vector(path[min(i+1, len(path)-1)][0]) - Vector(path[max(i-1, 0)][0])
            right = direction.cross(Vector((0, 0, 1))).normalized()
            up = right.cross(direction).normalized()
            for j in range(sides):
                a = j * tau / sides
                points.append(Vector(p) + radius * (right*cos(a) + up*sin(a)))
    return surface(name, points, faces, parent)


def bell(x, y):
    return exp(-x*x - y*y)


# Horizontal contours of chin, muzzle, cheeks, temples and crown.
skull = [
    (-.142, .020, -.122, -.068), (-.137, .048, -.150, -.032),
    (-.125, .078, -.167, .017), (-.108, .111, -.173, .064),
    (-.088, .139, -.180, .103), (-.064, .159, -.182, .126),
    (-.040, .174, -.173, .143), (-.012, .181, -.165, .154),
    (.018, .183, -.161, .159), (.049, .179, -.156, .157),
    (.076, .168, -.143, .145), (.102, .153, -.122, .129),
    (.125, .128, -.099, .108), (.144, .100, -.073, .084),
    (.157, .067, -.046, .059), (.164, .037, -.023, .035),
    (.167, .010, -.002, .015)
]


def profile(rings, y):
    # Smooth cubic interpolation at irregularly spaced sections.
    i = next(j for j in range(len(rings)-1) if y <= rings[j+1][0])
    a, b, c, d = rings[max(0,i-1)], rings[i], rings[i+1], rings[min(i+2,len(rings)-1)]
    h = c[0] - b[0]
    t = (y - b[0]) / h
    return [b[k] + (c[k]-b[k])*t*t*(3-2*t)
            + h*t*(1-t)*((1-t)*(c[k]-a[k])/(c[0]-a[0]) - t*(d[k]-b[k])/(d[0]-b[0]))
            for k in range(1, 4)]


def cheek(x, y, depth):
    # A narrow nasal bridge, two soft whisker pads and a brow above each orbit.
    w, front, back = profile(skull, y)
    z = (back+front)/2 - depth*(back-front)/2
    if depth < 0:
        return z
    x = abs(x)
    return z - depth * (
        .019 * bell(x/.032, (y+.032)/.052)
        + .021 * bell((x-.038)/.036, (y+.069)/.032)
        + .009 * bell(x/.055, (y+.102)/.024)
        + .009 * bell((x-.077)/.049, (y-.055)/.024)
        + .009 * bell((x-.117)/.045, (y+.021)/.039)
        - .004 * bell(x/.009, (y+.077)/.017))


def face(x, y):
    return cheek(x, y, sqrt(max(0, 1-(x/profile(skull, y)[0])**2)))


head = node('Head')
points, faces, paint = [], [], []
sides = 96
rows = 44
for i in range(rows):
    y = -.142 + .309*i/(rows-1)
    w = profile(skull, y)[0]
    for j in range(sides):
        a = tau*j/sides
        x = w*sin(a)
        z = cheek(x, y, cos(a))
        orbit = bell((abs(x)-.074)/.048, (y-.010)/.041) if z < 0 else 0
        points.append((x, y, z + .004*orbit))
        shade = .86 - .61*orbit + .13*bell(x/.08, (y+.063)/.04)
        paint.append((shade,)*3)
bridge(faces, 0, rows, sides)
surface('Skull', points, faces, head, paint)

# Almond apertures, dark waterlines and a raised fold. The moving lid edges
# meet on the same arc. The iris is projected onto the cornea at runtime.
def eyes(name, lid):
    opened, closed, faces, colors = [], [], [], []
    width = 40
    for side in (-1, 1):
        for upper in ((-1, 1) if lid else (1,)):
            start = len(opened)
            sections = 6 if lid else 13
            for i in range(width+1):
                t = pi*(i/width-.5)
                u, h = sin(t), max(.015, cos(t))
                x = side*(.071 + .037*u)
                y0 = .009 + .002*u
                for j in range(sections):
                    if i and j:
                        p = start + i*sections + j
                        faces.append((p-sections-1, p-sections, p, p-1))
                    if lid:
                        sign = upper
                        distance = (0, .0018, .0035, .007, .013, .021)[j] * (.25+.75*h)
                        bulge = (.003, .0038, .004, .004, .002, -.004)[j] * h
                        value = (.055, .035, .33, .54, .72, .74)[j]
                        colors.append((value,)*3)
                    else:
                        sign = 2*j/(sections-1)-1
                        distance = 0
                        bulge = .0029*h + .012*h*h*(1-sign*sign)
                    for array, blink in ((opened, False), (closed, True)):
                        dy = -.005*h if blink else (.032*sign - .002)*h
                        y = y0 + dy + (upper*distance if lid else 0)
                        # The fold flattens against the cheek when closed.
                        if blink:
                            bulge = (.0018, .002, .0018, .001, -.001, -.004)[j]*h if lid else .001*h
                        z = face(x, y) - bulge
                        array.append((x, y, z))
    surface(name, opened, faces, head, colors, closed)


eyes('Cornea', False)
eyes('Lids', True)

# Ears have a rolled outer edge, a hollow inside, and a broad base set into
# the temples. The inner colour fades to charcoal at the rim and ear canal.
ear = [(-.042, .063, .008, .065), (-.016, .079, .004, .076),
       (.016, .082, .002, .077), (.052, .075, .009, .066),
       (.092, .061, .024, .053), (.133, .042, .041, .038),
       (.166, .022, .055, .021), (.18, .010, .059, .011),
       (.184, .003, .060, .004)]
for side, suffix in [(-1, 'L'), (1, 'R')]:
    pivot = node('Ear'+suffix, head, (side*.109, .071, .006))
    points, faces, colors = [], [], []
    rows, sides = 24, 40
    for i in range(rows):
        y = -.042+.226*i/(rows-1)
        w, center, d = profile(ear, y)
        for j in range(sides):
            a = j*tau/sides
            u, front = sin(a), cos(a)
            x = center + w*u
            hollow = max(0, min(1, (y-.001)*32, (.181-y)*43)) * max(0, front)
            z = .15*y - d*front + .23*w*u + d*1.42*hollow*exp(-2.35*u*u)
            z -= .007*bell((abs(u)-.69)/.14,(y-.092)/.068)*max(0,front)
            points.append((side*x, y, z))
            tint = min(1, hollow**2*1.46) * bell((u-.09)/.67, (y-.108)/.081)
            colors.append((.68 + .32*tint, .68-.46*tint, .68-.48*tint))
    bridge(faces, 0, rows, sides)
    surface('Pinna'+suffix, points, faces, pivot, colors)

# The rhinarium tapers to the philtrum. Its nostrils sit under the top edge.
loft('Nose', [
    (.034, .009, -.206, -.186), (.038, .021, -.211, -.181),
    (.043, .024, -.215, -.183), (.049, .022, -.216, -.185),
    (.055, .014, -.215, -.187), (.062, .006, -.211, -.192),
    (.063, .002, -.207, -.195)], head, vertical=True, sides=32)
lines, whiskers = [], []
for side in (-1, 1):
    lines.append([((side*x, y, z), r) for x,y,z,r in [
        (.006,-.052,-.214,.0006), (.009,-.048,-.2145,.0023),
        (.014,-.046,-.212,.0029), (.018,-.047,-.209,.002), (.021,-.049,-.206,.0006)]])
    lines.append([])
    for i in range(17):
        t = i/16
        x, y = side*.054*t, -.081 - .012*sin(pi*t*.96)
        lines[-1].append(((x,y,face(x,y)-.0008), .0018*(1-.95*t)))
    for i, (x, y, extent, rise, bow) in enumerate([
            (.055,-.059,.213,.033,.081), (.043,-.065,.245,.010,.09),
            (.06,-.072,.202,-.013,.080), (.048,-.078,.18,-.039,.059),
            (.087,.055,.098,.082,.025)]):
        path = []
        for j in range(15):
            t = j/14
            path.append(((side*(x+extent*t), y+rise*t + .09*t*(1-t),
                          face(x,y)-.003-bow*t*(1.6-t)), .00076*(1-.96*t)))
        whiskers.append(path)
lines.append([((0,y,z),.0015) for y,z in [(-.06,-.209),(-.068,-.199),(-.082,-.192)]])
strands('Mouth', lines, head)
strands('Whiskers', whiskers, head, 4)
jaw = node('Jaw',head,(0,-.078,-.128))
loft('Chin', [(-.057,.012,-.025,-.014),(-.054,.027,-.033,-.012),
              (-.046,.046,-.044,-.008),(-.031,.061,-.055,.0),
              (.002,.065,-.056,.005),(.024,.045,-.036,.005)],jaw)
loft('Tongue', [(-.103,.004,-.075,-.073),(-.101,.014,-.076,-.066),
                (-.097,.021,-.071,-.057),(-.091,.023,-.058,-.04),
                (-.084,.024,-.042,-.022),(-.067,.024,-.022,-.004),
                (-.022,.02,-.016,.004)],jaw)

# The first few sections sweep up from the shoulders to meet the skull.
# The animator gives them a moving centre and inclination.
loft('Torso', [
    (-.56,.092,-.082,.085), (-.515,.116,-.111,.108),
    (-.47,.118,-.118,.114), (-.425,.121,-.122,.12),
    (-.38,.132,-.138,.128), (-.34,.143,-.16,.14),
    (-.29,.155,-.182,.151), (-.24,.16,-.189,.157),
    (-.19,.161,-.19,.158), (-.13,.159,-.185,.156),
    (-.06,.154,-.171,.154), (.01,.148,-.149,.157),
    (.08,.144,-.132,.163), (.15,.146,-.124,.17),
    (.21,.155,-.131,.176), (.268,.162,-.148,.171),
    (.323,.157,-.149,.16), (.37,.14,-.129,.135),
    (.405,.11,-.094,.108), (.428,.072,-.058,.076),
    (.44,.032,-.018,.048)], sides=28)

# Leg sections run continuously through the elbow / stifle (1), carpus /
# hock (2) and ankle (3), leaving enough topology to fold into a sit.
for name, sections in {
    'Foreleg': [(-.57,.023,.035),(-.45,.054,.076),(-.23,.076,.099),
                (.02,.082,.103),(.29,.076,.098),(.58,.069,.083),
                (.82,.063,.071),(1,.061,.065),(1.16,.06,.064),
                (1.45,.055,.057),(1.76,.049,.052),(2,.047,.048),
                (2.42,.046,.046),(2.82,.047,.045),(3.12,.043,.041)],
    'Hindleg': [(-.56,.033,.044),(-.44,.067,.093),(-.25,.089,.126),
                (0,.098,.145),(.24,.097,.149),(.5,.091,.141),
                (.73,.08,.116),(.9,.071,.091),(1,.067,.075),
                (1.15,.065,.074),(1.4,.06,.072),(1.67,.053,.061),
                (1.87,.047,.051),(2,.045,.047),(2.23,.043,.045),
                (2.55,.041,.042),(2.87,.041,.042),(3.13,.038,.037)]
}.items():
    loft(name, [(u,w,-d,d) for u,w,d in sections],vertical=True,sides=16)

# One low, round foot with a scalloped toe line and a flat sole.
points, faces = [], []
paw = [(0,.046,-.076,.029),(.004,.054,-.084,.041),(.012,.061,-.09,.048),
       (.026,.064,-.092,.053),(.041,.063,-.089,.055),(.055,.059,-.083,.053),
       (.066,.054,-.071,.052),(.075,.047,-.05,.049),(.081,.039,-.031,.046),
       (.086,.027,-.016,.037),(.088,.013,.001,.028)]
sides = 56
for y,w,front,back in paw:
    for j in range(sides):
        a = tau*j/sides
        x = sin(a)
        z = (front+back-(back-front)*cos(a))*.5
        crease = exp(-14*sin(2*pi*x)**2) * max(0,cos(a)) * min(1, (.088-y)*40)
        points.append((w*x, y, z + .009*crease))
bridge(faces, 0, len(paw), sides)
surface('Paw',points,faces)

loft('Tail',[(i/40,r,-r,r) for i in range(41)
             for r in [.056-.014*i/40-.008*(i/40)**7]] +
     [(1.025,.027,-.027,.027),(1.05,.017,-.017,.017),(1.075,.006,-.006,.006)],sides=16)

bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1]/'public/minoky.glb'),
    export_format='GLB', export_animations=False, export_yup=True,
    export_vertex_color='ACTIVE',export_all_vertex_colors=False)
