"""The models of the objects on the board of Four Fevers (T62, T80): four fevers alive and cured, the ground under three
pieces, four pawns, a research station, two markers, four vials, a plane, a boat and a helicopter. objects.py renders them.
One unit is about the height of a piece. A marker and a vial have a radius of one, and a vehicle has a length of one.
objects.py makes them as large as their places.

A model is a function that gives its parts, and takes the materials, a number that chance starts from, and "" or " cured".
Another order of the draws of chance gives another shape.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise


def lin(h, k=1.0):
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * k
    return (*map(float, c), 1.0)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


COLOUR = {'ember': '#ff8c5e', 'glass': '#6fd3ff', 'moss': '#a6d93f', 'static': '#d98cff'}

# --- Materials --------------------------------------------------------------------------


def material(name, base, rough=0.4, **more):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = base
    p.inputs['Roughness'].default_value = rough
    for k, v in more.items():
        p.inputs[k.replace('_', ' ')].default_value = v
    return m


def nodes(m):
    t = m.node_tree
    p = t.nodes['Principled BSDF']

    def new(kind, **inputs):
        n = t.nodes.new(kind)
        for k, v in inputs.items():
            n.inputs[int(k[1:]) if k[0] == 'i' and k[1:].isdigit() else k].default_value = v
        return n

    return t, p, new


def lit_by_attribute(m, attribute, stops, strength, base_stops=None):
    """Light and colour that follow a value stored on the mesh."""
    t, p, new = nodes(m)
    a = new('ShaderNodeAttribute')
    a.attribute_name = attribute

    def ramp(stops):
        r = new('ShaderNodeValToRGB')
        e = r.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (at, c) in zip(e, stops):
            el.position, el.color = at, c
        t.links.new(a.outputs['Fac'], r.inputs[0])
        return r

    if stops:
        t.links.new(ramp(stops).outputs[0], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = strength
    if base_stops:
        t.links.new(ramp(base_stops).outputs[0], p.inputs['Base Color'])
    return m


def facets(m, low, high):
    """Every crystal face lets a little more or less light through."""
    t, p, new = nodes(m)
    a = new('ShaderNodeAttribute')
    a.attribute_name = 'facet'
    r = new('ShaderNodeMapRange', **{'To Min': low, 'To Max': high})
    k = new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    t.links.new(a.outputs['Fac'], r.inputs[0])
    t.links.new(r.outputs[0], k.inputs[0])
    e = p.inputs['Emission Strength']
    k.inputs[1].default_value = e.default_value
    if e.is_linked:
        t.links.new(e.links[0].from_socket, k.inputs[1])
    t.links.new(k.outputs[0], e)
    h = new('ShaderNodeMix')
    h.data_type = 'RGBA'
    h.blend_type = 'MULTIPLY'
    h.inputs[0].default_value = 1
    h.inputs[6].default_value = p.inputs['Base Color'].default_value
    v = new('ShaderNodeMapRange', **{'To Min': 0.45, 'To Max': 1})
    t.links.new(a.outputs['Fac'], v.inputs[0])
    t.links.new(v.outputs[0], h.inputs[7])
    t.links.new(h.outputs[2], p.inputs['Base Color'])
    return m


def inner_light(m, core, rim, strength, blend=0.45, start=0):
    """Bright where one looks deep into the body, darker at its edge, as in thick glass. The other way round in thin glass,
    whose edge begins at `start`."""
    t, p, new = nodes(m)
    w = new('ShaderNodeLayerWeight', Blend=blend)
    r = new('ShaderNodeMix')
    r.data_type = 'RGBA'
    t.links.new(w.outputs['Facing'], r.inputs[0])
    if start:
        edge = new('ShaderNodeMapRange', **{'From Min': start})
        t.links.new(w.outputs['Facing'], edge.inputs[0])
        t.links.new(edge.outputs[0], r.inputs[0])
    r.inputs[6].default_value, r.inputs[7].default_value = core, rim
    t.links.new(r.outputs[2], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m


def bump(m, scale, strength, distance=0.02):
    t, p, new = nodes(m)
    c = new('ShaderNodeTexCoord')
    n = new('ShaderNodeTexNoise', Scale=scale, Detail=5)
    b = new('ShaderNodeBump', Strength=strength, Distance=distance)
    t.links.new(c.outputs['Object'], n.inputs['Vector'])
    t.links.new(n.outputs[0], b.inputs['Height'])
    t.links.new(b.outputs[0], p.inputs['Normal'])
    return m


BLACK = (0, 0, 0, 1)


def keep_light_in(m):
    """The light is seen in the piece and in polish, but does not fall on what stands round it."""
    t, p, new = nodes(m)
    e = p.inputs['Emission Strength']
    if e.default_value == 0:
        return
    l, k = new('ShaderNodeLightPath'), new('ShaderNodeMath')
    k.operation = 'MULTIPLY_ADD'
    k.inputs[1].default_value, k.inputs[2].default_value = -e.default_value, e.default_value
    t.links.new(l.outputs['Is Diffuse Ray'], k.inputs[0])
    t.links.new(k.outputs[0], e)


def clear_shadow(m):
    """Light falls through thin glass, so that its shadow is paler than that of a solid thing."""
    t, p, new = nodes(m)
    path, clear, either = new('ShaderNodeLightPath'), new('ShaderNodeBsdfTransparent', Color=(0.7, 0.7, 0.7, 1)), new('ShaderNodeMixShader')
    t.links.new(path.outputs['Is Shadow Ray'], either.inputs[0])
    t.links.new(p.outputs[0], either.inputs[1])
    t.links.new(clear.outputs[0], either.inputs[2])
    t.links.new(either.outputs[0], t.nodes['Material Output'].inputs['Surface'])


def materials():
    M = {}
    E, G, V, S = (lin(COLOUR[f]) for f in ('ember', 'glass', 'moss', 'static'))
    # Ember
    M['coal'] = bump(
        lit_by_attribute(
            material('coal', lin('#4b3a36'), 0.58, Specular_IOR_Level=0.7),
            'crack',
            [(0, lin('#1c0805')), (0.25, lin('#4a0a02')), (0.6, lin('#ff4410')), (1, lin('#ffc050'))],
            2.4,
        ),
        16,
        0.9,
    )
    M['cinder'] = material('cinder', lin('#1a1312'), 0.8)
    M['thorn'] = lit_by_attribute(
        material('thorn', lin('#ff7a45'), 0.18, Coat_Weight=0.6, Subsurface_Weight=0.4),
        'along',
        [(0, lin('#ffb648')), (0.3, lin('#f4511a')), (0.7, lin('#8a2408')), (1, lin('#ff8c5e'))],
        0.75,
    )
    # Glass
    M['crystal'] = inner_light(
        material('crystal', lin('#b4efff'), 0.04, Transmission_Weight=0.6, IOR=1.45, Specular_IOR_Level=0.9),
        lin('#3cc4f2'),
        lin('#0a4a86'),
        0.24,
    )
    M['crystal core'] = material('crystal core', lin('#bff2ff'), 0.5, Emission_Color=lin('#86ecff'), Emission_Strength=1.1)
    # Moss
    M['rot'] = lit_by_attribute(
        material(
            'rot',
            lin('#7fae1e'),
            0.14,
            Coat_Weight=1,
            Coat_Roughness=0.05,
            Subsurface_Weight=0.15,
            Subsurface_Radius=(0.3, 0.5, 0.1),
            Subsurface_Scale=0.08,
        ),
        'tone',
        [(0, lin('#1a0216')), (0.2, lin('#0a1402')), (0.6, lin('#4f8a08')), (1, lin('#c8e060'))],
        0.30,
        [(0, lin('#1d0a1a')), (0.2, lin('#161f06')), (0.42, lin('#3f5f10')), (0.62, lin('#8fc22a')), (1, lin('#e2ea96'))],
    )
    M['rot cured'] = lit_by_attribute(
        material('rot cured', lin('#cfd2c4'), 0.8),
        'tone',
        None,
        0,
        [(0, lin('#2b2a26')), (0.2, lin('#4d4d44')), (0.45, lin('#b4b8a6')), (0.62, lin('#d9dccb')), (1, lin('#f2f3e6'))],
    )
    M['slime'] = material('slime', lin('#5f8f14'), 0.08, Coat_Weight=1, Emission_Color=lin('#4c7a08'), Emission_Strength=0.12)
    # Static
    M['ring'] = inner_light(
        material('ring', lin('#d79bff'), 0.07, Transmission_Weight=0.55, IOR=1.4, Specular_IOR_Level=0.9),
        lin('#a63cf0'),
        lin('#3a0c78'),
        0.34,
    )
    M['ring core'] = material('ring core', lin('#ff9cf4'), 0.5, Emission_Color=lin('#ff8cf6'), Emission_Strength=2.2)
    M['splinter'] = inner_light(material('splinter', lin('#d79aff'), 0.1, Specular_IOR_Level=0.8), lin('#b85cf5'), lin('#5a1ca0'), 0.4)

    # Cured: the same bodies, no light in them, dull and pale.
    def dead(name, c, rough=0.62, **kw):
        M[name + ' cured'] = bump(material(name + ' cured', c, rough, **kw), 9, 0.35)

    pale = {f: mix(lin(COLOUR[f]), lin('#f2f4ff'), 0.82) for f in COLOUR}
    glass_dead = mix(lin('#6fd3ff'), lin('#e6e6e2'), 0.82)
    dead('coal', lin('#b4aca8'))
    dead('thorn', pale['ember'])
    dead('cinder', lin('#6d6764'))
    dead('crystal', glass_dead, 0.85)
    dead('slime', lin('#a9ac9c'))
    dead('ring', pale['static'], 0.55)
    dead('splinter', pale['static'], 0.6)
    # The ground under three
    M['ember ground'] = bump(
        lit_by_attribute(
            material('ember ground', lin('#0e0a0a'), 0.85),
            'crack',
            [(0, BLACK), (0.3, lin('#3a0700')), (0.65, lin('#ff3c08')), (1, lin('#d03408'))],
            0.5,
        ),
        18,
        0.5,
    )
    M['glass ground'] = lit_by_attribute(
        material('glass ground', lin('#9fdcf2'), 0.22, Coat_Weight=0.6, Subsurface_Weight=0.3),
        'crack',
        [(0, lin('#04141f')), (0.6, lin('#0d3a55')), (1, lin('#8fd4ea'))],
        0.25,
        [(0, lin('#1f4a60')), (1, lin('#b5dcea'))],
    )
    M['moss ground'] = bump(
        lit_by_attribute(
            material('moss ground', lin('#3f6b14'), 0.4, Coat_Weight=0.6), 'crack', None, 0, [(0, lin('#3a5a14')), (1, lin('#0d1a04'))]
        ),
        22,
        0.9,
        0.03,
    )
    M['static ground'] = bump(
        lit_by_attribute(
            material('static ground', lin('#3a2f4c'), 0.4),
            'crack',
            [(0, BLACK), (0.35, lin('#2c0650')), (0.7, lin('#b23cff')), (1, lin('#f08cff'))],
            1.3,
        ),
        18,
        0.3,
    )
    M['glass ground cured'] = lit_by_attribute(
        material('glass ground cured', lin('#8b979e'), 0.85),
        'crack',
        None,
        0,
        [(0, lin('#39444b')), (0.4, lin('#2a3339')), (1, lin('#0a0d10'))],
    )
    M['ember ground cured'] = bump(
        lit_by_attribute(
            material('ember ground cured', lin('#5d5754'), 0.9),
            'crack',
            None,
            0,
            [(0, lin('#55504d')), (0.4, lin('#332f2d')), (1, lin('#0c0a0a'))],
        ),
        18,
        0.5,
    )
    M['moss ground cured'] = bump(
        lit_by_attribute(material('moss ground cured', lin('#5a5d4c'), 0.9), 'crack', None, 0, [(0, lin('#63674f')), (1, lin('#1a1c14'))]),
        22,
        0.9,
        0.03,
    )
    M['static ground cured'] = bump(
        lit_by_attribute(
            material('static ground cured', lin('#7f7988'), 0.7), 'crack', None, 0, [(0, lin('#77717f')), (1, lin('#1b1820'))]
        ),
        18,
        0.4,
    )
    # Pawns, station, board
    M['white wood'] = material('white wood', lin('#f7f4ee'), 0.22, Coat_Weight=1, Coat_Roughness=0.08)
    M['peach wood'] = material('peach wood', lin('#ffd9b3'), 0.22, Coat_Weight=1, Coat_Roughness=0.08)
    M['green wood'] = material('green wood', lin('#b3f2cc'), 0.22, Coat_Weight=1, Coat_Roughness=0.08)
    M['violet wood'] = material('violet wood', lin('#e6ccff'), 0.22, Coat_Weight=1, Coat_Roughness=0.08)
    M['band'] = material('band', lin('#1b2230'), 0.25, Coat_Weight=1)
    M['wall'] = bump(material('wall', lin('#fffaf0'), 0.6, Emission_Color=lin('#ffe9c4'), Emission_Strength=0.05), 12, 0.12)
    M['roof'] = bump(material('roof', lin('#b9dcf4'), 0.45, Emission_Color=lin('#a8d4f2'), Emission_Strength=0.16), 16, 0.25)
    M['lit'] = material('lit', lin('#ffd890'), 0.4, Emission_Color=lin('#ffc05a'), Emission_Strength=5)
    M['door'] = material('door', lin('#2b1a12'), 0.5)
    # Markers and vials
    M['outbreaks'] = bump(
        lit_by_attribute(
            material('outbreaks', lin('#ffb347'), 0.45, Coat_Weight=0.25, Coat_Roughness=0.3),
            'crack',
            None,
            0,
            [(0, lin('#ffb347')), (0.35, lin('#d8862a')), (0.6, lin('#5a2c10')), (1, lin('#1c0d06'))],
        ),
        7,
        0.12,
    )
    M['rate'] = material('rate', lin('#63d98b'), 0.35, Coat_Weight=0.5, Coat_Roughness=0.2)
    M['vial'] = inner_light(
        material('vial', lin('#eaf6ff'), 0.03, Transmission_Weight=1, IOR=1.3, Specular_IOR_Level=0.8), BLACK, lin('#b9dcf5'), 0.9, 0.5, 0.45
    )
    M['glint'] = material('glint', lin('#ffffff'), 0.3, Emission_Color=lin('#eef8ff'), Emission_Strength=0.8)
    for f in COLOUR:
        M[f'{f} stopper'] = material(f'{f} stopper', lin(COLOUR[f]), 0.4, Coat_Weight=0.4)
        M[f'{f} cure'] = material(f'{f} cure', lin(COLOUR[f]), 0.2, Emission_Color=lin(COLOUR[f]), Emission_Strength=0.5)
    # Vehicles. The lamp is warm, so these are greyer than they look: cream would come near the peach of a seat.
    M['enamel'] = material('enamel', lin('#f0f1ef'), 0.28, Coat_Weight=1, Coat_Roughness=0.1)
    M['grey enamel'] = material('grey enamel', lin('#8d9499'), 0.3, Coat_Weight=0.8, Coat_Roughness=0.1)
    M['pale enamel'] = material('pale enamel', lin('#ccd0cf'), 0.3, Coat_Weight=0.8, Coat_Roughness=0.1)
    M['pane'] = material('pane', lin('#4d5b68'), 0.15, Coat_Weight=1)
    M['deck'] = bump(material('deck', lin('#c4bfb3'), 0.5, Coat_Weight=0.3), 14, 0.15)
    M['brass'] = material('brass', lin('#d8b877'), 0.3, Metallic=0.7)
    for x in list(M.values()):
        if x.name != 'lit':
            keep_light_in(x)
    clear_shadow(M['vial'])
    facets(M['crystal'], 0.1, 2.0)
    facets(M['ring'], 0.45, 1.5)
    facets(M['splinter'], 0.3, 1.6)
    lit_by_attribute(
        M['crystal cured'], 'hollow', None, 0, [(0, glass_dead), (0.5, glass_dead), (0.62, lin('#4a5a66')), (1, lin('#0c1218'))]
    )
    facets(M['ring cured'], 1, 1)
    M['scorch'] = m = bpy.data.materials.new('scorch')
    m.use_nodes = True
    t, p, new = nodes(m)
    p.inputs['Base Color'].default_value = (0.004, 0.003, 0.003, 1)
    p.inputs['Roughness'].default_value = 0.9
    a = new('ShaderNodeAttribute')
    a.attribute_name = 'fade'
    t.links.new(a.outputs['Fac'], p.inputs['Alpha'])
    return M


# --- Shapes ------------------------------------------------------------------------------


def add(name, mesh, mats, smooth=True):
    o = bpy.data.objects.new(name, mesh)
    for m in mats:
        mesh.materials.append(m)
    if smooth:
        mesh.shade_smooth()
    return o


def faceted(me, seed, run=1):
    """`run` keeps that many faces along a ring alike."""
    a = me.attributes.new('facet', 'FLOAT', 'FACE')
    i = np.arange(len(me.polygons))
    if run > 1:
        i = i % 114 // 8 // run * 8 + i % 114 % 8 + i // 114 * 1000
    a.data.foreach_set('value', np.random.default_rng(seed).uniform(0, 1, i.max() + 1)[i].astype(np.float32))
    return me


def raw(verts, faces, attributes=None):
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    for k, v in (attributes or {}).items():
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, dtype=np.float32))
    me.update()
    return me


def lathe(profile, sides=64, power=None):
    """Turned on a lathe. `power` gives another cross-section than a circle: a function of the angle."""
    v, f = [], []
    for r, z in profile:
        for i in range(sides):
            a = math.tau * i / sides
            k = power(a) if power else 1
            v.append((r * k * math.cos(a), r * k * math.sin(a), z))
    n = len(profile)
    for j in range(n - 1):
        for i in range(sides):
            k = (i + 1) % sides
            f.append((j * sides + i, j * sides + k, (j + 1) * sides + k, (j + 1) * sides + i))
    f.append(tuple(range(sides))[::-1])
    f.append(tuple((n - 1) * sides + i for i in range(sides)))
    return raw(v, f)


def rounded(points, steps=6):
    """A smooth line through the points (Catmull-Rom)."""
    P = [np.array(p, float) for p in points]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for s in range(steps):
            t = s / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return out + [P[-2]]


def tube(path, radii, sides=10):
    v, f, along = [], [], []
    path = [Vector(map(float, p)) for p in path]
    up = Vector((0.31, 0.77, 0.55)).normalized()
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        s = d.cross(up).normalized()
        u = s.cross(d)
        for j in range(sides):
            a = math.tau * j / sides
            v.append(p + (s * math.cos(a) + u * math.sin(a)) * radii[i])
            along.append(i / (len(path) - 1))
    for i in range(len(path) - 1):
        for j in range(sides):
            k = (j + 1) % sides
            f.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
    f.append(tuple(range(sides))[::-1])
    f.append(tuple((len(path) - 1) * sides + j for j in range(sides)))
    return v, f, along


def joined(parts, attribute=None):
    V, F, A = [], [], []
    for p in parts:
        n = len(V)
        V += list(p[0])
        F += [tuple(i + n for i in f) for f in p[1]]
        A += list(p[2]) if len(p) > 2 else [0] * len(p[0])
    return raw(V, F, {attribute: A} if attribute else None)


def ball_points(n, rng):
    p = rng.normal(size=(n, 3))
    return p / np.linalg.norm(p, axis=1)[:, None]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ico(levels, radius=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=levels, radius=radius)
    v = np.array([tuple(x.co) for x in bm.verts])
    f = [tuple(x.index for x in g.verts) for g in bm.faces]
    bm.free()
    return v, f


def ember(M, seed, end):
    """A cracked lump of coal, hot in the cracks, with long thorns."""
    rng = np.random.default_rng(seed)
    v, f = ico(6)
    n = ball_points(400, rng)
    # spread the facets evenly
    keep = []
    for p in n:
        if all(np.dot(p, q) < math.cos(math.radians(32)) for q in keep):
            keep.append(p)
    n = np.array(keep)
    h = rng.uniform(0.86, 1.08, len(n))
    reach = h[None] / np.maximum(v @ n.T, 1e-3)
    order = np.sort(reach, axis=1)
    r = np.minimum(order[:, 0], 1.25)
    gap = order[:, 1] - order[:, 0]
    rock = np.array([noise.noise(Vector(q) * 3.1 + Vector((seed, 0, 0))) + 0.5 * noise.noise(Vector(q) * 8) for q in v])
    wide = np.clip(0.75 + 1.5 * rock, 0.22, 2)
    crack = 1 - smoothstep(0.006, 0.075 * wide, gap)
    r = r - 0.13 * crack + 0.055 * rock * (1 - crack)
    R = 0.345
    p = v * r[:, None] * R * np.array([1.05, 1, 0.92]) + np.array([0, 0, 0.33])
    body = add('ember', raw(p, f, {'crack': crack}), [M['coal' + end]])
    thorns = []
    dirs, tries = [], 0
    while len(dirs) < 11 and tries < 4000:
        tries += 1
        d = ball_points(1, rng)[0]
        if d[2] > -0.32 and all(np.dot(d, q) < math.cos(math.radians(40)) for q in dirs):
            dirs.append(d)
    for d in dirs:
        d = Vector(d)
        length = rng.uniform(0.20, 0.34) * (1.12 if d.z > 0.5 else 1)
        bend = Vector(ball_points(1, rng)[0]) * 0.07 + Vector((0, 0, 0.05))
        path = [Vector((0, 0, 0.33)) + d * (R * 0.72 + length * t) + bend * t * t for t in np.linspace(0, 1, 9)]
        thorns.append(tube(path, [0.084 * (1 - t) ** 0.9 + 0.003 for t in np.linspace(0, 1, 9)], 9))
    return [body, add('thorns', joined(thorns, 'along'), [M['thorn' + end]])]


def crystal(base, direction, length, radius, rng, k=1.0, snapped=False):
    """A six-sided crystal with an uneven point."""
    turn = rng.uniform(0, 1)
    ring = [
        (radius * rng.uniform(0.82, 1.12) * math.cos(a + turn), radius * rng.uniform(0.82, 1.12) * math.sin(a + turn))
        for a in np.arange(6) * math.tau / 6
    ]
    tip = (radius * rng.uniform(-0.35, 0.35), radius * rng.uniform(-0.35, 0.35))
    shoulder = [length * rng.uniform(0.62, 0.76) for _ in ring]
    v = (
        [(x * 0.72 * k, y * 0.72 * k, 0.02 if k < 1 else 0) for x, y in ring]
        + [(x * k, y * k, s * (1 if k == 1 else 0.93)) for (x, y), s in zip(ring, shoulder)]
        + [(tip[0] * k, tip[1] * k, length * (1 if k == 1 else 0.86))]
    )
    if snapped:
        # The point is gone. What is left is an uneven, hollow stump.
        high = [length * rng.uniform(0.62, 0.90) for _ in ring]
        v = (
            v[:6]
            + [(x, y, s) for (x, y), s in zip(ring, high)]
            + [(x * 0.60, y * 0.60, s - 0.01) for (x, y), s in zip(ring, high)]
            + [(0, 0, min(high) * 0.55)]
        )
        f = [tuple(range(6))[::-1]] + [
            q
            for i in range(6)
            for q in (
                (i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i),
                (6 + i, 6 + (i + 1) % 6, 12 + (i + 1) % 6, 12 + i),
                (12 + i, 12 + (i + 1) % 6, 18),
            )
        ]
        q = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
        return [q @ Vector(x) + Vector(base) for x in v], f, [0] * 12 + [0.6] * 6 + [1]
    f = (
        [tuple(range(6))[::-1]]
        + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)]
        + [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    )
    q = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    return [q @ Vector(x) + Vector(base) for x in v], f


def glass(M, seed, end):
    """A cluster of sharp, leaning crystals."""
    rng = np.random.default_rng(seed)
    specs = [((0, 0.02, -0.05), (0.06, 0.03, 1), 1.06, 0.165)]
    first = rng.uniform(0, 1)
    for i in range(6):
        a = first + i * math.tau / 6 + rng.uniform(-0.2, 0.2)
        lean = rng.uniform(0.34, 0.72)
        specs.append(
            (
                (0.13 * math.cos(a), 0.13 * math.sin(a), -0.05),
                (lean * math.cos(a), lean * math.sin(a), 1),
                rng.uniform(0.46, 0.84),
                rng.uniform(0.088, 0.125),
            )
        )
    out, core = [], []
    for s in specs:
        state = rng.bit_generator.state
        out.append(crystal(*s, rng, snapped=bool(end)))
        rng.bit_generator.state = state
        core.append(crystal(*s, rng, 0.42))
    o = add('crystals', faceted(joined(out, 'hollow'), seed), [M['crystal' + end]], False)
    b = o.modifiers.new('b', 'BEVEL')
    b.width = 0.009
    b.segments = 1
    parts = [o]
    if not end:
        parts.append(add('light', joined(core), [M['crystal core']], False))
    return parts


def fused(balls, voxel=0.022):
    """Balls grown together into one wet body."""
    mb = bpy.data.metaballs.new('mb')
    mb.resolution = voxel
    mb.render_resolution = voxel
    mb.threshold = 0.55
    o = bpy.data.objects.new('mb', mb)
    bpy.context.scene.collection.objects.link(o)
    for c, r in balls:
        e = mb.elements.new()
        e.co, e.radius, e.stiffness = c, r * 1.42, 2.4
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bpy.data.metaballs.remove(mb)
    me.materials.clear()
    return me


def moss(M, seed, end):
    """A diseased, rotting growth: wet folds, open pores, crooked fingers, and slime that runs down from it."""
    rng = np.random.default_rng(seed)
    balls = [((0, 0, 0.20), 0.33), ((rng.uniform(-0.08, 0.08), 0.04, 0.46), 0.23)]
    a0 = rng.uniform(0, 6)
    for i in range(6):
        a = a0 + i * math.tau / 6 + rng.uniform(-0.35, 0.35)
        r = rng.uniform(0.12, 0.22)
        balls.append(((rng.uniform(0.22, 0.32) * math.cos(a), rng.uniform(0.20, 0.30) * math.sin(a), rng.uniform(0.10, 0.30)), r))
    # Slime runs out over the board
    for i in range(5):
        a = a0 + 0.6 + i * math.tau / 5 + rng.uniform(-0.3, 0.3)
        bend = rng.uniform(-0.5, 0.5)
        for t in np.linspace(0, 1, 6):
            q = 0.26 + 0.24 * t
            balls.append(((q * math.cos(a + bend * t), q * math.sin(a + bend * t), 0.025), 0.10 - 0.045 * t + (0.03 if t == 1 else 0)))
    # Fingers, grown out of the body. The dead one has lost them, and has sunk in.
    for i in range(0 if end else 5):
        a = a0 + i * math.tau / 5 + rng.uniform(-0.3, 0.3)
        out = np.array([math.cos(a), math.sin(a) * 0.8, 0])
        height, q = rng.uniform(0.20, 0.46), rng.uniform(0.06, 0.16)
        side = rng.uniform(-0.14, 0.14, 2)
        for t in np.linspace(0, 1, 9):
            p = out * (q + 0.16 * t * t) + np.array([side[0] * math.sin(3.5 * t), side[1] * math.sin(3.1 * t), 0.50 + height * t])
            balls.append((tuple(p), 0.088 * (1 - t) ** 0.7 + 0.016))
    me = fused(balls, 0.021)
    n = len(me.vertices)
    co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    # Folds: deep, wandering furrows
    warp = [Vector((c[0], c[1], c[2] * 0.8)) * 5.2 + Vector((seed, 0, 0)) for c in co]
    ridge = np.array([abs(noise.noise(w + Vector((noise.noise(w * 0.7) * 1.3, 0, 0)))) for w in warp])
    furrow = 1 - smoothstep(0.0, 0.17, ridge)
    body = smoothstep(0.05, 0.14, co[:, 2]) * (1 - smoothstep(0.56, 0.74, co[:, 2]))
    furrow = furrow * (0.25 + 0.75 * body)
    # Pores: a few wide open ones and many small, all round
    centres = []
    order = rng.permutation(np.flatnonzero((co[:, 2] > 0.16) & (co[:, 2] < 0.66) & (no[:, 2] > -0.25)))
    for i in order:
        r = rng.uniform(0.085, 0.115) if len(centres) < 7 else rng.uniform(0.028, 0.055)
        if all(np.linalg.norm(co[i] - c) > 1.15 * (r + q) for c, q in centres):
            centres.append((co[i].copy(), r))
        if len(centres) > 34:
            break
    pore, rim = np.zeros(n), np.zeros(n)
    for c, r in centres:
        d = np.linalg.norm(co - c, axis=1) / r
        pore = np.maximum(pore, 1 - smoothstep(0.45, 0.80, d))
        rim = np.maximum(rim, np.exp(-(((d - 0.98) / 0.20) ** 2)))
    furrow = furrow * (1 - np.maximum(rim, pore))
    co = co + no * (0.030 * rim - 0.075 * pore - 0.050 * furrow)[:, None]
    me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.update()
    if end:
        co[:, 2] *= 0.62
        me.vertices.foreach_set('co', co.astype(np.float32).ravel())
        me.update()
    # 0 is the bottom of a pore, .25 a fold, .6 the skin, 1 the swollen edge of a pore
    tone = np.clip(0.62 - 0.42 * furrow + 0.38 * rim, 0, 1) * (1 - pore)
    me.attributes.new('tone', 'FLOAT', 'POINT').data.foreach_set('value', tone.astype(np.float32))
    return [add('growth', me, [M['rot' + end]])]


def shard(base, direction, length, radius, rng):
    q = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    t = rng.uniform(0, 6)
    ring = [
        (
            radius * rng.uniform(0.7, 1.2) * math.cos(t + a),
            radius * rng.uniform(0.7, 1.2) * math.sin(t + a),
            length * rng.uniform(0.25, 0.4),
        )
        for a in np.arange(4) * math.tau / 4
    ]
    v = [(0, 0, 0)] + ring + [(0, 0, length)]
    f = [(0, 1 + (i + 1) % 4, 1 + i) for i in range(4)] + [(5, 1 + i, 1 + (i + 1) % 4) for i in range(4)]
    return [q @ Vector(x) + Vector(base) for x in v], f


def static(M, seed, end):
    """A broken ring on edge, with splinters round it."""
    rng = np.random.default_rng(seed)
    R, w, d = 0.365, 0.105, 0.098
    section = [(math.cos(a) * w, math.sin(a) * d) for a in (np.arange(8) + 0.5) * math.tau / 8]
    lean = Matrix.Rotation(math.radians(-14), 4, 'X')
    outer, core, bits = [], [], []
    start = math.radians(28) + rng.uniform(-0.12, 0.12)
    spans = [math.radians(x) for x in (76, 66, 72, 58)]
    gaps = [math.radians(x) for x in (20, 24, 21, 23)]
    a = start
    for i, (span, gap) in enumerate(zip(spans, gaps)):
        slip = Matrix.Translation((rng.uniform(-0.012, 0.012), rng.uniform(-0.03, 0.03), 0)) @ Matrix.Rotation(
            rng.uniform(-0.10, 0.10), 4, 'Z'
        )
        steps = 14
        nib = [rng.uniform(-0.24, 0.20, 8), rng.uniform(-0.20, 0.24, 8)]
        v, c = [], []
        for s in range(steps + 1):
            t = s / steps
            for j, (x, y) in enumerate(section):
                b = a + span * t + (nib[0][j] * max(0, 1 - s / 2) + nib[1][j] * max(0, 1 - (steps - s) / 2))
                v.append(slip @ Vector(((R + x) * math.cos(b), y, (R + x) * math.sin(b))))
            if 2 <= s <= steps - 2:
                b = a + span * t
                c.append(slip @ Vector((R * math.cos(b), 0, R * math.sin(b))))
        f = [(s * 8 + j, s * 8 + (j + 1) % 8, (s + 1) * 8 + (j + 1) % 8, (s + 1) * 8 + j) for s in range(steps) for j in range(8)]
        f += [tuple(range(8))[::-1], tuple(steps * 8 + j for j in range(8))]
        # In the dead one the upper left part is gone.
        if not (end and i == 1):
            outer.append((v, f))
        core.append(tube(c, [0.036] * len(c), 8)[:2])
        m = a + span + gap / 2
        # One splinter sticks out where the ring broke
        o = Vector((math.cos(m), 0, math.sin(m)))
        if o.z > -0.2 and not end:
            bits.append(shard(o * (R - 0.05), o + Vector(ball_points(1, rng)[0]) * 0.25, rng.uniform(0.20, 0.27), 0.04, rng))
        a += span + gap
    up = Matrix.Translation((0, 0, R + w - 0.05)) @ lean

    def place(parts):
        return [([up @ x for x in p[0]], p[1]) for p in parts]

    parts = [add('ring', faceted(joined(place(outer)), seed, 5), [M['ring' + end]], False)]
    if not end:
        parts.append(add('light', joined(place(core)), [M['ring core']]))
    bits = place(bits)
    for i in range(9):
        a = rng.uniform(0, 0.4) + i * math.tau / 9
        o = Vector((math.cos(a), math.sin(a) * 0.8, 0))
        bits.append(
            shard(
                o * rng.uniform(0.22, 0.40) + Vector((0, 0, -0.04)),
                o * rng.uniform(0.4, 0.9) + Vector((0, 0, 1)),
                rng.uniform(0.16, 0.32),
                rng.uniform(0.035, 0.052),
                rng,
            )
        )
    parts.append(add('splinters', faceted(joined(bits), seed), [M['splinter' + end]], False))
    return parts


FEVERS = {'ember': ember, 'glass': glass, 'moss': moss, 'static': static}

# --- The ground under three -------------------------------------------------------------


def ground(M, fever, seed, end=''):
    """The board itself, broken or overgrown. Radius about 1. It rises out of the board, so its edge is uneven."""
    rng = np.random.default_rng(seed)
    n = 210
    g = np.linspace(-1.15, 1.15, n)
    x, y = np.meshgrid(g, g)
    P = np.stack([x.ravel(), y.ravel()], 1)
    wob = np.array([noise.noise(Vector((p[0] * 2.2, p[1] * 2.2, seed * 1.7))) for p in P])
    fine = np.array([noise.noise(Vector((p[0] * 7, p[1] * 7, seed * 0.7))) for p in P])
    r = np.hypot(P[:, 0], P[:, 1]) + 0.30 * wob + 0.06 * fine
    f = 1 - smoothstep(0.55, 1.0, r)
    cells = {'ember': 34, 'static': 30, 'glass': 46, 'moss': 60}[fever]
    c = rng.uniform(-1.1, 1.1, (cells, 2))
    d = np.linalg.norm(P[:, None] - c[None], axis=2)
    order = np.argsort(d, axis=1)
    d1, d2 = (np.take_along_axis(d, order[:, [i]], 1)[:, 0] for i in (0, 1))
    near = order[:, 0]
    crack = 1 - smoothstep(0.0, 0.11 if fever == 'ember' else 0.07, d2 - d1)
    up = rng.uniform(0, 1, cells)[near]
    tilt = rng.uniform(-1, 1, (cells, 2))[near]
    slope = np.sum((P - c[near]) * tilt, axis=1)
    if fever in ('ember', 'static'):
        k = 0.10 if fever == 'ember' else 0.13
        z = f * (0.02 + k * up * smoothstep(0.35, 0.8, r) + 0.26 * slope * smoothstep(0.2, 0.6, r) - 0.08 * crack) - 0.035 * (1 - f)
        glow = crack * (1 - smoothstep(0.45, 1.0, r))
    elif fever == 'glass':
        z = f * (0.03 + 0.05 * up + 0.16 * slope + 0.02 * fine) - 0.03 * (1 - f)
        glow = crack
    else:
        lump = np.sqrt(np.clip(1 - (d1 / 0.17) ** 2, 0, 1))
        z = f * (0.03 + 0.075 * lump + 0.03 * fine) - 0.03 * (1 - f)
        glow = 1 - lump
    idx = np.arange(n * n).reshape(n, n)
    quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    parts = [
        add(
            fever + ' ground', raw(np.column_stack([P, z]), quads, {'crack': glow}), [M[f'{fever} ground{end}']], fever in ('moss', 'ember')
        )
    ]
    extra, unit = [], ico(3)
    for i in range(0 if fever == 'glass' and end else {'ember': 9, 'static': 9, 'glass': 13, 'moss': 16}[fever]):
        a, q = rng.uniform(0, math.tau), rng.uniform(0.62, 0.92)
        at = Vector((q * math.cos(a), q * math.sin(a), -0.01))
        if fever == 'glass':
            extra.append(crystal(at, (0.5 * math.cos(a), 0.5 * math.sin(a), 1), rng.uniform(0.13, 0.30), rng.uniform(0.03, 0.05), rng))
        elif fever == 'moss':
            s = rng.uniform(0.04, 0.085)
            extra.append((unit[0] * s * np.array([1.5, 1.5, 0.5]) + np.array(at) + [0, 0, s * 0.1], unit[1]))
        elif fever == 'static':
            extra.append(shard(at, (0.8 * math.cos(a), 0.8 * math.sin(a), 1), rng.uniform(0.14, 0.26), rng.uniform(0.03, 0.05), rng))
        else:
            v = ico(1)
            s = rng.uniform(0.035, 0.075)
            extra.append((v[0] * s * rng.uniform(0.7, 1.2, (len(v[0]), 1)) + np.array(at) + [0, 0, s * 0.6], v[1]))
    if not extra:
        return parts
    mat = {'glass': 'crystal', 'moss': 'slime', 'static': 'splinter', 'ember': 'cinder'}[fever] + end
    parts.append(add(fever + ' bits', faceted(joined(extra, 'crack'), seed), [M[mat]], fever == 'moss'))
    if fever in ('ember', 'static'):
        # Soot that the board has taken up, soft at its edge
        rr = np.hypot(P[:, 0], P[:, 1]) + 0.22 * wob
        soot = raw(np.column_stack([P * 1.28, np.full(len(P), 0.004)]), quads, {'fade': 0.85 * (1 - smoothstep(0.45, 1.0, rr))})
        parts.append(add('soot', soot, [M['scorch']]))
    return parts


# --- Pawns, station ----------------------------------------------------------------


def pawn(M, seat):
    """Turned on a lathe. The head has the shape of the seat on the page: a ball, three sides, a cube and a diamond."""
    foot = [(0.0, 0), (0.27, 0), (0.30, 0.02), (0.305, 0.06), (0.28, 0.10), (0.235, 0.125)]
    if seat == 0:
        body = foot[1:] + [
            (0.225, 0.15),
            (0.20, 0.18),
            (0.135, 0.27),
            (0.098, 0.40),
            (0.088, 0.52),
            (0.10, 0.585),
            (0.165, 0.61),
            (0.17, 0.635),
            (0.11, 0.665),
        ]
        ball = [(0.215 * math.sin(a), 0.845 - 0.215 * math.cos(a)) for a in np.linspace(0.5, math.pi - 0.02, 18)]
        main = lathe(rounded(body, 4) + ball)
        return [
            add('pawn', main, [M['white wood']]),
            add('band', lathe([(0.236, 0.118), (0.247, 0.125), (0.247, 0.150), (0.225, 0.158)]), [M['band']]),
        ]
    body = foot[1:] + [
        (0.225, 0.15),
        (0.215, 0.19),
        (0.155, 0.24),
        (0.125, 0.33),
        (0.118, 0.42),
        (0.135, 0.475),
        (0.20, 0.495),
        (0.205, 0.52),
        (0.14, 0.545),
    ]
    if seat == 3:  # A small collar, so that the lower half of the diamond shows
        body = body[:-3] + [(0.150, 0.488), (0.152, 0.508), (0.10, 0.525)]
    main = lathe(rounded(body, 4))

    def three(a):
        a = (a + math.radians(42)) % (math.tau / 3) - math.pi / 3
        return 0.56 / max(math.cos(a), 0.5)

    head = lathe([(0.20, 0.54), (0.295, 0.552), (0.31, 0.575), (0.29, 0.61), (0.035, 1.03), (0.012, 1.045)], 60, three)
    if seat > 1:
        head = cube_head() if seat == 2 else diamond_head()
    wood = M[('white wood', 'peach wood', 'green wood', 'violet wood')[seat]]
    h = add('head', head, [wood], seat == 1)
    b = h.modifiers.new('b', 'BEVEL')
    b.width = 0.012
    b.segments = 3
    b.limit_method = 'ANGLE'
    return [add('pawn', main, [wood]), h, add('band', lathe([(0.236, 0.118), (0.247, 0.125), (0.247, 0.150), (0.225, 0.158)]), [M['band']])]


def cube_head():
    s, z = 0.185, 0.535
    turn = math.radians(24)
    v, f = box(-s, s, -s, s, z, z + 2 * s * 1.06)
    return raw([(x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn), h) for x, y, h in v], f)


def diamond_head():
    # Stands on its lower point, which is sunk in the collar. Turned so that one edge comes towards the eye.
    r, low, middle, high = 0.265, 0.47, 0.87, 1.21
    ring = [(r * math.cos(a), r * math.sin(a), middle) for a in np.arange(4) * math.tau / 4 + math.radians(8)]
    return raw(
        [(0, 0, low)] + ring + [(0, 0, high)],
        [(0, 1 + (i + 1) % 4, 1 + i) for i in range(4)] + [(5, 1 + i, 1 + (i + 1) % 4) for i in range(4)],
    )


def box(x0, x1, y0, y1, z0, z1):
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    return v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def bevelled(o, w=0.012, s=2):
    b = o.modifiers.new('b', 'BEVEL')
    b.width = w
    b.segments = s
    b.limit_method = 'ANGLE'
    return o


def station(M):
    """A small house with a lit window."""
    w, d, h, r = 0.36, 0.26, 0.42, 0.74
    walls = (
        [(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w, -d, h), (w, -d, h), (w, d, h), (-w, d, h), (-w, 0, r), (w, 0, r)],
        [(3, 2, 1, 0), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 9, 5), (3, 0, 4, 8, 7), (4, 5, 9, 8), (6, 7, 8, 9)],
    )
    parts = [
        bevelled(
            add(
                'walls',
                joined([walls, box(-w - 0.05, w + 0.05, -d - 0.05, d + 0.05, -0.02, 0.05), box(-0.25, -0.13, 0.02, 0.13, 0.6, 0.92)]),
                [M['wall']],
                False,
            )
        )
    ]
    t, o = 0.05, 0.06
    slope = (r - h) / d

    def roof(s):
        e = d + o
        z = lambda y: r + 0.015 - slope * y
        ys = (0, e)
        v = [(x, s * y, z(y) + k) for k in (0, t) for x in (-w - o, w + o) for y in ys]
        f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)]
        return v, f

    parts.append(bevelled(add('roof', joined([roof(-1), roof(1)]), [M['roof']], False)))
    y = -d - 0.004
    parts.append(add('window', joined([box(-0.30, 0.04, y - 0.004, y + 0.02, 0.13, 0.39)]), [M['lit']], False))
    parts.append(
        add(
            'bars',
            joined(
                [
                    box(-0.14, -0.12, y - 0.016, y, 0.12, 0.40),
                    box(-0.31, 0.05, y - 0.016, y, 0.25, 0.27),
                    box(-0.33, 0.07, y - 0.022, y, 0.105, 0.13),
                    box(0.12, 0.29, y - 0.012, y + 0.02, 0.05, 0.34),
                ]
            ),
            [M['door']],
            False,
        )
    )
    parts.append(add('gable light', joined([box(w - 0.01, w + 0.006, -0.07, 0.07, 0.2, 0.36)]), [M['lit']], False))
    return parts


# --- Markers, vials --------------------------------------------------------------------


def six_sided(angle):
    """How far the side of a hexagon with corners at the top and the bottom lies from its middle."""
    return math.cos(math.pi / 6) / math.cos((angle + math.pi / 6) % (math.pi / 3) - math.pi / 6)


def marker_profile(high, rim, dip=0.0):
    """The wall and the flat top of a marker, from the foot to the middle, fine enough to be worn. `dip` sinks the top inside
    the rim."""
    corner = 0.07
    wall = [(1.0, z) for z in np.linspace(0, high - corner, 16)]
    bend = [(1 - corner * (1 - math.cos(a)), high - corner * (1 - math.sin(a))) for a in np.linspace(0, math.pi / 2, 7)[1:]]
    edge = [(r, high) for r in np.linspace(1 - corner, rim, 12)[1:]]
    return wall + bend + edge + [(r, high - dip) for r in np.linspace(rim - 0.6 * dip, 0.02, 24)]


def marker_outbreaks(M):
    """A thick six-sided block, chipped and cracked at its rim. The middle of its top stays calm for the number."""
    high, sides = 0.485, 360
    mesh = lathe(marker_profile(high, 0.8), sides, six_sided)
    points = np.array([tuple(vertex.co) for vertex in mesh.vertices])
    rng = np.random.default_rng(5)
    angle, away = np.arctan2(points[:, 1], points[:, 0]), np.hypot(points[:, 0], points[:, 1])
    away = away / np.array([six_sided(a) for a in angle])
    near_rim = smoothstep(0.80, 0.98, away) * smoothstep(0.1, high, points[:, 2])
    rough = np.array([noise.noise(Vector(p) * 5) + 0.6 * noise.noise(Vector(p) * 12) for p in points])
    chip = near_rim * smoothstep(0.12, 0.5, rough)
    crack = np.zeros(len(points))
    for at in np.arange(9) * math.tau / 9 + rng.uniform(-0.25, 0.25, 9):
        reach, sway = rng.uniform(0.66, 0.84), rng.uniform(0, 9)
        path = at + 0.07 * np.sin(away * 17 + sway) + 0.05 * np.sin(points[:, 2] * 14 + sway)
        across = np.abs((angle - path + math.pi) % math.tau - math.pi) * away
        crack = np.maximum(crack, (1 - smoothstep(0.012, 0.045, across)) * smoothstep(reach, reach + 0.12, away))
    points[:, :2] *= (1 - 0.05 * chip - 0.04 * crack)[:, None]
    points[:, 2] -= 0.09 * chip + 0.05 * crack * smoothstep(0.1, high, points[:, 2])
    mesh.vertices.foreach_set('co', points.astype(np.float32).ravel())
    mesh.attributes.new('crack', 'FLOAT', 'POINT').data.foreach_set('value', np.maximum(crack, 0.5 * chip).astype(np.float32))
    mesh.update()
    return [add('marker', mesh, [M['outbreaks']])]


def marker_rate(M):
    """A thick round token with a rim and grooves in its wall."""
    high = 0.54
    mesh = lathe(marker_profile(high, 0.84, 0.05), 360)
    points = np.array([tuple(vertex.co) for vertex in mesh.vertices])
    angle, away = np.arctan2(points[:, 1], points[:, 0]), np.hypot(points[:, 0], points[:, 1])
    groove = smoothstep(0.55, 0.85, np.cos(angle * 20)) * smoothstep(0.93, 0.97, away)
    points[:, :2] *= (1 - 0.06 * groove)[:, None]
    mesh.vertices.foreach_set('co', points.astype(np.float32).ravel())
    mesh.update()
    return [add('marker', mesh, [M['rate']])]


def glint():
    """The light of a window on the left of the bottle, which the one lamp does not give to an upright wall."""
    rows, columns, v = 24, 6, []
    for i in range(rows + 1):
        up = i / rows
        wide = 0.09 * min(1, 5 * up, 5 * (1 - up)) ** 0.5
        v += [(0.965 * math.cos(a), 0.965 * math.sin(a), 0.62 + 2.1 * up) for a in np.linspace(3.9 - wide, 3.9 + wide, columns)]
    f = [(i * columns + j, i * columns + j + 1, (i + 1) * columns + j + 1, (i + 1) * columns + j) for i in range(rows) for j in range(columns - 1)]
    return raw(v, f)


def vial(M, fever, is_full):
    """A glass bottle on its foot, with a stopper in the colour of its fever. Full, the cure stands nearly to its shoulder."""
    # The shoulder is a quarter of an oval, since a bend that is not even looks like the surface of something in it.
    quarter = np.linspace(0, math.pi / 2, 24)
    outside = rounded([(0.93, 0), (1.0, 0.04), (1.0, 0.16), (0.95, 0.24), (0.95, 0.34)], 5)
    outside += [(0.52 + 0.43 * math.cos(a), 2.7 + 0.95 * math.sin(a)) for a in quarter]
    outside += rounded([(0.50, 3.85), (0.60, 3.9), (0.62, 4.0), (0.58, 4.08)], 5)
    inside = [(0.44, 4.08)] + [(0.43 + 0.43 * math.cos(a), 2.7 + 0.86 * math.sin(a)) for a in quarter[::-1]]
    inside += rounded([(0.86, 0.45), (0.80, 0.30), (0.03, 0.27)], 5)
    stopper = [(0.42, 3.75), (0.43, 4.08), (0.56, 4.12), (0.60, 4.22), (0.60, 4.65), (0.52, 4.76), (0.02, 4.78)]
    parts = [
        add('bottle', lathe(outside + inside, 96), [M['vial']]),
        add('stopper', lathe(rounded(stopper, 5), 64), [M[f'{fever} stopper']]),
        add('glint', glint(), [M['glint']]),
    ]
    if is_full:
        cure = [(0.03, 0.29), (0.78, 0.32), (0.845, 0.46), (0.845, 2.7), (0.80, 2.72), (0.02, 2.7)]
        parts.append(add('cure', lathe(cure, 96), [M[f'{fever} cure']]))
    return parts


# --- Vehicles ----------------------------------------------------------------------------
# About one unit long, with the nose to the right. They stand on the board.


def hull(sections, sides=40):
    """A round body along its length. Each section has its place, half its width, its lowest and its highest point."""
    v, f = [], []
    for x, wide, low, high in sections:
        for i in range(sides):
            a = math.tau * i / sides
            v.append((x, wide * math.cos(a), (low + high) / 2 + (high - low) / 2 * math.sin(a)))
    for j in range(len(sections) - 1):
        for i in range(sides):
            k = (i + 1) % sides
            f.append((j * sides + i, j * sides + k, (j + 1) * sides + k, (j + 1) * sides + i))
    return v, f + [tuple(range(sides))[::-1], tuple((len(sections) - 1) * sides + i for i in range(sides))]


def slab(outline, low, high, under=1.0, is_upright=False):
    """A board sawn along an outline. It lies between two heights, or stands between two places across the vehicle. `under`
    makes its lower side smaller."""
    n = len(outline)
    v = [(x * k, y * k, z) for z, k in ((low, under), (high, 1)) for x, y in outline]
    if is_upright:
        v = [(x, z, y) for x, y, z in v]
    return v, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


def both_sides(half):
    """An outline that is the same on both sides of the middle, from its one half, back to front."""
    return [(x, -y) for x, y in half] + [(x, y) for x, y in half[::-1] if y]


def plane(M):
    """A short body with broad wings, and a propeller of brass."""
    body = [(-0.48, 0.02, 0.17, 0.23), (-0.30, 0.06, 0.10, 0.25), (-0.05, 0.10, 0.04, 0.28), (0.20, 0.11, 0.03, 0.28)]
    body += [(0.36, 0.095, 0.05, 0.25), (0.43, 0.06, 0.09, 0.21)]
    cabin = [(-0.02, 0.02, 0.24, 0.28), (0.05, 0.075, 0.20, 0.33), (0.15, 0.085, 0.18, 0.345), (0.26, 0.02, 0.20, 0.27)]
    nose = [(0.42, 0.055, 0.095, 0.205), (0.46, 0.045, 0.105, 0.195), (0.50, 0.01, 0.14, 0.16)]
    wings = both_sides([(-0.04, 0.01), *rounded([(-0.04, 0.36), (-0.02, 0.45), (0.06, 0.49), (0.15, 0.46), (0.20, 0.36)]), (0.23, 0.01)])
    tail = both_sides([(-0.50, 0.01), *rounded([(-0.50, 0.14), (-0.48, 0.19), (-0.42, 0.20), (-0.38, 0.15)]), (-0.34, 0.01)])
    fin = [(-0.50, 0.20), (-0.33, 0.20), (-0.41, 0.40), (-0.45, 0.43), (-0.50, 0.43)]
    boards = [slab(wings, 0.11, 0.165), slab(tail, 0.19, 0.235), slab(fin, -0.022, 0.022, is_upright=True)]
    return [
        add('body', raw(*hull(rounded(body))), [M['enamel']]),
        bevelled(add('wings', joined(boards), [M['enamel']], False), 0.015, 3),
        add('cabin', raw(*hull(rounded(cabin))), [M['band']]),
        add('nose', raw(*hull(rounded(nose))), [M['brass']]),
        bevelled(add('propeller', raw(*box(0.435, 0.468, -0.18, 0.18, 0.12, 0.18)), [M['brass']], False)),
    ]


def boat(M):
    """A broad hull with a sharp bow and a deck of wood, a house with dark windows, and a funnel."""
    half = [(-0.50, 0.10), (-0.48, 0.17), (-0.40, 0.21), (-0.20, 0.23), (0.05, 0.225), (0.22, 0.185), (0.36, 0.11), (0.50, 0)]
    line = both_sides(rounded(half))
    funnel = [(0.075, 0.38), *((0.075 - 0.012 * (1 - math.cos(a)), 0.55 + 0.012 * math.sin(a)) for a in np.linspace(0, math.pi, 9))]
    funnel += [(0.05, 0.50), (0.01, 0.50)]
    chimney = bevelled(add('funnel', lathe(funnel, 40), [M['brass']], False))
    chimney.data.transform(Matrix.Translation((-0.17, 0, 0)))
    return [
        bevelled(add('hull', raw(*slab(line, 0, 0.17, 0.80)), [M['enamel']], False), 0.015, 3),
        bevelled(add('stripe', raw(*slab([(x, y * 1.03) for x, y in line], 0.095, 0.13)), [M['band']], False), 0.006),
        add('deck', raw(*slab([(x * 0.88 - 0.01, y * 0.80) for x, y in line], 0.15, 0.178)), [M['deck']], False),
        bevelled(add('house', raw(*box(-0.30, 0.06, -0.115, 0.115, 0.16, 0.36)), [M['enamel']], False), 0.02, 3),
        bevelled(add('windows', raw(*box(-0.26, 0.068, -0.123, 0.123, 0.255, 0.325)), [M['band']], False)),
        bevelled(add('roof', raw(*box(-0.33, 0.10, -0.14, 0.14, 0.355, 0.395)), [M['grey enamel']], False), 0.015, 3),
        chimney,
    ]


def helicopter(M):
    """A round cabin on two skids, a thin tail, and four blades that are broad enough to be seen from afar."""
    cabin = [(-0.20, 0.03, 0.17, 0.27), (-0.11, 0.12, 0.09, 0.34), (0.06, 0.19, 0.05, 0.385), (0.22, 0.185, 0.05, 0.37)]
    cabin += [(0.35, 0.125, 0.08, 0.30), (0.42, 0.02, 0.15, 0.20)]
    glass = [(0.19, 0.11, 0.22, 0.35), (0.27, 0.16, 0.18, 0.365), (0.35, 0.13, 0.16, 0.32), (0.415, 0.03, 0.18, 0.23)]
    tail = tube([(-0.10, 0, 0.24), (-0.30, 0, 0.24), (-0.47, 0, 0.25)], [0.085, 0.06, 0.045], 20)[:2]
    fin = slab([(-0.53, 0.16), (-0.42, 0.16), (-0.37, 0.27), (-0.45, 0.42), (-0.53, 0.42)], -0.028, 0.028, is_upright=True)
    blade = both_sides([(0.02, 0.05), (0.10, 0.07), *rounded([(0.33, 0.08), (0.38, 0.065), (0.39, 0.03)])])
    hub, turned = Vector((0.11, 0, 0)), []
    for quarter in range(4):
        turn = Matrix.Translation(hub) @ Matrix.Rotation(math.radians(45 + 90 * quarter), 4, 'Z')
        v, f = slab(blade, 0.42, 0.45)
        turned.append(([turn @ Vector(p) for p in v], f))
    mast = lathe([(0.045, 0.35), (0.045, 0.41), (0.075, 0.415), (0.075, 0.465), (0.04, 0.485)], 32)
    mast.transform(Matrix.Translation(hub))
    skids = [tube([(-0.14, y, 0.025), (0.30, y, 0.025), (0.37, y, 0.06)], [0.025] * 3)[:2] for y in (-0.175, 0.175)]
    legs = [tube([(x, 0, 0.10), (x, y, 0.025)], [0.02] * 2)[:2] for x in (-0.02, 0.22) for y in (-0.175, 0.175)]
    return [
        add('cabin', raw(*hull(rounded(cabin))), [M['enamel']]),
        add('glass', raw(*hull(rounded(glass))), [M['pane']]),
        add('tail', raw(*tail), [M['enamel']]),
        bevelled(add('fin', raw(*fin), [M['enamel']], False)),
        bevelled(add('blades', joined(turned), [M['pale enamel']], False), 0.006),
        add('mast', mast, [M['brass']]),
        add('skids', joined(skids + legs), [M['brass']]),
    ]


VEHICLES = {'plane': plane, 'boat': boat, 'helicopter': helicopter}
