"""ساخت مدل GLB واقعی (Blender-none): کریستال رونی هشتوجهُ همرنگ بازی.
خروجی: assets/models/soul_crystal.glb — مدل رویهای، بدون Asset خارجی.
"""
import json, struct, math
from pathlib import Path

TOP = (0, 1.0, 0)
BOT = (0, -0.85, 0)
EQ = [(0.52*math.cos(i*math.pi/2), 0.06, 0.52*math.sin(i*math.pi/2)) for i in range(4)]
FACES = []
for i in range(4):
    a, b = EQ[i], EQ[(i+1) % 4]
    FACES.append((TOP, b, a))       # بالا
    FACES.append((BOT, a, b))       # پایین

positions, normals, indices = [], [], []
for tri in FACES:
    ux, uy, uz = (tri[1][0]-tri[0][0], tri[1][1]-tri[0][1], tri[1][2]-tri[0][2])
    vx, vy, vz = (tri[2][0]-tri[0][0], tri[2][1]-tri[0][1], tri[2][2]-tri[0][2])
    nx, ny, nz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx
    ln = math.sqrt(nx*nx+ny*ny+nz*nz) or 1
    nx, ny, nz = nx/ln, ny/ln, nz/ln
    base = len(positions)//3
    for p in tri:
        positions.extend(p)
        normals.extend((nx, ny, nz))
    indices.extend((base, base+1, base+2))

minp = [min(positions[i::3]) for i in range(3)]
maxp = [max(positions[i::3]) for i in range(3)]
bin_data = b''.join(struct.pack('<3f', *v) for v in (
    [tuple(positions[i:i+3]) for i in range(0, len(positions), 3)] +
    [tuple(normals[i:i+3]) for i in range(0, len(normals), 3)]))
bin_data += b''.join(struct.pack('<H', i) for i in indices)
while len(bin_data) % 4:
    bin_data += b'\0'

gltf = {
    "asset": {"version": "2.0", "generator": "Shadowforge procedural crystal builder"},
    "scene": 0,
    "scenes": [{"nodes": [0]}],
    "nodes": [{"mesh": 0, "name": "SoulCrystal"}],
    "meshes": [{"name": "SoulCrystal", "primitives": [{
        "attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 2, "material": 0
    }]}],
    "materials": [{"name": "RunicAmber", "doubleSided": True,
        "pbrMetallicRoughness": {"baseColorFactor": [0.85, 0.62, 0.22, 1],
            "metallicFactor": 0.25, "roughnessFactor": 0.35},
        "emissiveFactor": [0.55, 0.28, 0.05]}],
    "accessors": [
        {"bufferView": 0, "componentType": 5126, "count": len(positions)//3,
         "type": "VEC3", "min": minp, "max": maxp},
        {"bufferView": 1, "componentType": 5126, "count": len(normals)//3, "type": "VEC3"},
        {"bufferView": 2, "componentType": 5123, "count": len(indices), "type": "SCALAR"}
    ],
    "bufferViews": [
        {"buffer": 0, "byteOffset": 0, "byteLength": len(positions)*4},
        {"buffer": 0, "byteOffset": len(positions)*4, "byteLength": len(normals)*4},
        {"buffer": 0, "byteOffset": (len(positions)+len(normals))*4, "byteLength": len(indices)*2}
    ],
    "buffers": [{"byteLength": len(bin_data)}]
}
js = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
while len(js) % 4:
    js += b' '
out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(bin_data))
out += struct.pack('<I4s', len(js), b'JSON') + js
out += struct.pack('<I4s', len(bin_data), b'BIN\0') + bin_data
p = Path('assets/models/soul_crystal.glb')
p.parent.mkdir(parents=True, exist_ok=True)
p.write_bytes(out)
print(f'{p} {len(out)} bytes, {len(indices)//3} faces')
