"""Export the current Bonfim Blender scene as the self-contained game module."""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector


def periodic_noise(size, cells, rng):
    corners = rng.random((cells, cells))
    grid = np.arange(size) * cells / size
    first = grid.astype(int)
    next_index = (first + 1) % cells
    fraction = grid - first
    smooth = fraction * fraction * (3 - 2 * fraction)
    row = corners[:, first] * (1 - smooth) + corners[:, next_index] * smooth
    return row[first] * (1 - smooth[:, None]) + row[next_index] * smooth[:, None]


def texture_patterns(size=256):
    rng = np.random.default_rng(2026)
    broad = periodic_noise(size, 5, rng)
    middle = periodic_noise(size, 14, rng)
    fine = periodic_noise(size, 45, rng)
    grain = rng.random((size, size))
    vertical, horizontal = np.indices((size, size)) / size
    veins = np.sin(math.tau * (4 * vertical + horizontal + broad * .48))
    return {
        "cement": (broad*.23+middle*.21+fine*.22+grain*.34-.5, fine*.27+grain*.73),
        "rock": (broad * .56 + middle * .32 + fine * .22 + veins * .12 - .55, fine * .51 + middle * .38 + grain * .11),
        "grass": (broad * .67 + middle * .21 + fine * .17 - .525, fine * .7 + grain * .3),
        "plaster": (broad * .50 + middle * .20 + fine * .19 + grain * .11 - .5, fine * .59 + grain * .41),
        "tile": (broad * .54 + middle * .24 + fine * .22 - .5, fine * .6 + grain * .4),
        "path": (broad * .39 + middle * .38 + fine * .23 - .5, fine * .65 + grain * .35),
        "wood": (np.sin(math.tau * (13 * horizontal + broad * .24)) * .10 + broad * .32 + fine * .23 - .275, fine),
    }


def image(name, pixels, data=False):
    size = pixels.shape[0]
    result = bpy.data.images.new(name, width=size, height=size, alpha=False, is_data=data)
    result.pixels.foreach_set(pixels.astype(np.float32).ravel())
    result.pack()
    return result


def texture_kind(name):
    if name.startswith("Cimento do cais"): return "cement"
    if name.startswith(("Costão | granito", "Laje | granito", "Granito ")):
        return "rock"
    if name.startswith(("Gramado |", "Transição | terra")):
        return "grass"
    if name.startswith(("Cal |", "Muro |")):
        return "plaster"
    if name.startswith(("Telha |", "Fundos | terracota")):
        return "tile"
    if name.startswith(("Caminho |", "Solo |", "Escada |", "Prainha", "Fundo Bonfim")):
        return "path"
    if name.startswith(("Portas |", "Segunda porta |", "Tronco |")):
        return "wood"
    return None


def export_materials(meshes):
    patterns = texture_patterns()
    normals = {}
    strength = {"cement": .38, "rock": .76, "grass": .48, "plaster": .16, "tile": .48, "path": .65, "wood": .35}
    contrast = {"cement": .53, "rock": .72, "grass": .62, "plaster": .21, "tile": .53, "path": .52, "wood": .42}
    used = {m for obj in meshes for m in obj.data.materials if m}
    for material in sorted(used, key=lambda item: item.name):
        kind = texture_kind(material.name)
        color = tuple(material.diffuse_color[:3])
        roughness = material.roughness
        material.use_nodes = True
        tree = material.node_tree
        tree.nodes.clear()
        add = tree.nodes.new
        link = tree.links.new
        bsdf = add("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = roughness
        output = add("ShaderNodeOutputMaterial")
        link(bsdf.outputs["BSDF"], output.inputs["Surface"])
        if not kind:
            continue
        pattern, height = patterns[kind]
        size = height.shape[0]
        if kind not in normals:
            vector = np.ones((size, size, 3))
            vector[:, :, 0] = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * strength[kind]
            vector[:, :, 1] = (np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)) * strength[kind]
            vector /= np.linalg.norm(vector, axis=2, keepdims=True)
            rgba = np.ones((size, size, 4))
            rgba[:, :, :3] = vector * .5 + .5
            normals[kind] = image("Normal Bonfim " + kind, rgba, True)
        rgba = np.ones((size, size, 4))
        linear = np.clip(np.array(color) * (1 + pattern[:, :, None] * contrast[kind]), 0, 1)
        rgba[:, :, :3] = np.where(linear <= .0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - .055)
        diffuse = add("ShaderNodeTexImage")
        diffuse.image = image(material.name, rgba)
        link(diffuse.outputs["Color"], bsdf.inputs["Base Color"])
        texture = add("ShaderNodeTexImage")
        texture.image = normals[kind]
        normal = add("ShaderNodeNormalMap")
        link(texture.outputs["Color"], normal.inputs["Color"])
        link(normal.outputs["Normal"], bsdf.inputs["Normal"])


def project_uv(obj):
    scales = {"cement": .45, "plaster": 2.15, "rock": .61, "grass": .43, "tile": 2.1, "path": .90, "wood": 1.05}
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name="Bonfim")
    points = [obj.matrix_world @ vertex.co for vertex in mesh.vertices]
    normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
    for face in mesh.polygons:
        normal = normal_matrix @ face.normal
        axis = max(range(3), key=lambda component: abs(normal[component]))
        axes = ((1, 2), (0, 2), (0, 1))[axis]
        material = mesh.materials[face.material_index] if mesh.materials else None
        scale = scales.get(texture_kind(material.name), 1) if material else 1
        for loop in face.loop_indices:
            point = points[mesh.loops[loop].vertex_index]
            uv.data[loop].uv = (point[axes[0]] * scale, point[axes[1]] * scale)


def join(objects, name):
    if not objects:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    bpy.context.object.name = name


def seabed_height(x,y):
    hit,point,_,_=bpy.data.objects["Ilha_Costao_Continuo_Areia"].ray_cast((x,y,10),(0,0,-1))
    return point.z if hit else 0.


def reef():
    rng = random.Random(261)
    rock_vertices, rock_faces = [], []
    grass_vertices, grass_faces, grass_tones = [], [], []
    for cx, cy in [(-11,-7),(-13,2),(-12,16),(-18,6),(-4,-21),(9,-8),(10,9),(3,23),(-24,-12)]:
        for patch in range(13):
            x, y = cx + rng.uniform(-3, 3), cy + rng.uniform(-3, 3)
            z = seabed_height(x, y)
            if z > -.85 or (-17 < x < -11 and 9 < y < 13):
                continue
            radius = rng.uniform(.22, 1.05)
            start = len(rock_vertices)
            widths = [rng.uniform(.77, 1.16) * radius for _ in range(8)]
            for scale, level in [(1, -.19), (.94, .13), (.53, min(.78, radius * .67))]:
                for i, width in enumerate(widths):
                    theta = math.tau * i / 8
                    rock_vertices.append((x+math.cos(theta)*width*scale, y+math.sin(theta)*width*scale, min(z+level,seabed_height(x+math.cos(theta)*width*scale,y+math.sin(theta)*width*scale)-.2) if level<0 else min(-.38,z+level)))
            for ring in range(2):
                for i in range(8):
                    a = start + ring*8+i
                    b = start + ring*8+(i+1)%8
                    rock_faces.append((a,b,b+8,a+8))
            rock_faces.append(tuple(range(start+16,start+24)))
            for _ in range(rng.randint(7, 15)):
                angle = rng.random() * math.tau
                dx, dy = math.cos(angle), math.sin(angle)
                bx = x + rng.uniform(-1.4,1.4)
                by = y + rng.uniform(-1.4,1.4)
                bz = seabed_height(bx,by) - .08
                height = min(-.18-bz,rng.uniform(.22,.92))
                if height < .12:
                    continue
                k = len(grass_vertices)
                for t, w in [(0,.05),(.36,.085),(.75,.053)]:
                    curl = .19*t*t
                    grass_vertices.extend((bx+dx*curl-sign*dy*w,by+dy*curl+sign*dx*w,bz+height*t) for sign in (-1,1))
                grass_vertices.append((bx+dx*.32,by+dy*.32,bz+height))
                grass_faces.extend([(k,k+1,k+3,k+2),(k+2,k+3,k+5,k+4),(k+4,k+5,k+6)])
                grass_tones.extend([patch % 3]*3)

    def make(name, verts, faces, colors, tones=()):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(ob)
        for i, color in enumerate(colors):
            label = "Laje | granito recife" if name.startswith("Recife") else "Vegetação submersa"
            material = bpy.data.materials.new(f"{label} {i}")
            material.diffuse_color = (*color,1)
            material.roughness = .86
            mesh.materials.append(material)
        for face, tone in zip(mesh.polygons, tones):
            face.material_index = tone
        return ob

    make("Recife | afloramentos e fragmentos",rock_vertices,rock_faces,[(.26,.171,.086)])
    make("Veg_Algas_e_capim_marinho",grass_vertices,grass_faces,[(.075,.19,.057),(.14,.27,.065),(.25,.22,.05)],grass_tones)


def marker(name, location):
    ob = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = location


def clear_pier_access(objects):
    for obj in objects:
        if not obj.name.startswith(("Acesso | degrau", "Laje", "Pedra avulsa")):
            continue
        matrix = obj.matrix_world.copy()
        inverse = matrix.inverted()
        points = [matrix @ vertex.co for vertex in obj.data.vertices]
        if obj.name.startswith("Acesso | degrau"):
            top = max(point.z for point in points)
            top_limit = 1.36 if top > 1.4 else 1.18 if top > 1.2 else 1.02
            for vertex, point in zip(obj.data.vertices, points):
                point.z = min(point.z, top_limit)
                vertex.co = inverse @ point
        else:
            for vertex, point in zip(obj.data.vertices, points):
                # The rock can meet the deck and risers without entering the walkway.
                x, y, _ = point
                lateral = abs(y - (11.05 - .071 * (x + 6)))
                if -8.15 < x < -5.65 and lateral < 1.25:
                    level = max(.96, min(1.35, 1.35 + (x + 6) * .36))
                    blend = min(1, max(0, (lateral - .70) / .55))
                    point.z = min(point.z, level + blend * .8)
                    vertex.co = inverse @ point
        obj.data.update()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    bpy.context.scene.world = None
    original_names = {obj.name for obj in bpy.context.scene.objects}
    assert "Varanda | fuste do apoio central à direita" in original_names
    assert "Laje de ligação | Cabeceira sob o muro" in original_names
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH" or obj.hide_render:
            bpy.data.objects.remove(obj, do_unlink=True)

    reef()
    bpy.context.view_layer.update()
    clear_pier_access(list(bpy.context.scene.objects))
    terrain = []
    decorative = []
    for obj in list(bpy.context.scene.objects):
        name = obj.name
        if name.startswith(("Laje", "Pedra avulsa", "Prainha", "Pátio | plataforma", "Fundos | transição")):
            obj.name = "Ilha_Costao_Continuo_" + name
        if name.startswith(("Pátio | plataforma", "Prainha", "Laje", "Pedra avulsa")):
            terrain.append(obj)
        if any(collection.name.startswith(("08 | Árvores", "10 | Fragmentos")) for collection in obj.users_collection):
            decorative.append(obj)
        elif name.startswith(("Gramado | touceiras", "Caminho lateral | pedras", "Passagem | pedras")):
            obj.name = "Veg_" + name
        project_uv(obj)

    join(terrain, "Ilha_Costao_Continuo_Rochas_Patio_e_Praia")
    join(decorative, "Veg_Bonfim_Arvores_e_Fragmentos")
    join([o for o in bpy.context.scene.objects if o.name.startswith(("Varanda longitudinal | capa", "Nave | lado da varanda | capa", "Nave | lado do campanário | capa"))], "Veg_Capas_das_cumeeiras")
    export_materials(list(bpy.context.scene.objects))
    # Align the new pier with the runtime's existing fish route and seaward direction.
    fishing = Vector((-17.82, 11.88, 1.0))
    rotation = Matrix.Rotation(math.pi + math.atan(.071), 4, "Z")
    target = Vector((16.10, -8.55, 1.0))
    shift = target - rotation @ fishing
    transform = Matrix.Translation(shift) @ rotation
    marker("Spawn_Patio", (-3.0, 10.16, 1.386))
    marker("Spawn_Vista", (-.2, 4.15, 1.386))
    marker("Pesca_Ponta_Pier", (-17.48, 11.856, 1.0))
    marker("Nivel_Mar_Z0", (0, 0, 0))
    bpy.context.view_layer.update()
    for ob in bpy.context.scene.objects:
        ob.matrix_world = transform @ ob.matrix_world
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_format="GLB", export_extras=True)


if __name__ == "__main__":
    main()

