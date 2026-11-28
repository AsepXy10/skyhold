// Turns the whole voxel map into two merged meshes: opaque blocks and translucent water.
// Faces between two solid blocks are skipped, and each face samples a tile from the atlas.

import { BLOCK, BLOCKS } from './config.js';
import { hash3 } from './random.js';

const FACES = [
  {
    normal: [1, 0, 0],
    shade: 0.8,
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [-1, 0, 0],
    shade: 0.69,
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [0, 0, 1],
    shade: 0.87,
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [0, 0, -1],
    shade: 0.74,
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [0, 1, 0],
    shade: 1,
    corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
    uvs: [[0, 0], [0, 1], [1, 1], [1, 0]],
  },
  {
    normal: [0, -1, 0],
    shade: 0.5,
    corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
];

function tileFor(info, face) {
  if (face.normal[1] > 0) return info.top;
  if (face.normal[1] < 0) return info.bottom;
  return info.side;
}

function buildGeometry(world, tileUV, onlyWater) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  let vertex = 0;

  for (const [key, id] of world.blocks) {
    const isWater = id === BLOCK.WATER;
    if (onlyWater !== isWater) continue;
    const [x, y, z] = key.split(',').map(Number);
    const info = BLOCKS[id];
    if (!info) continue;

    for (const face of FACES) {
      const nx = x + face.normal[0];
      const ny = y + face.normal[1];
      const nz = z + face.normal[2];
      const neighbour = world.get(nx, ny, nz);
      if (onlyWater) {
        if (neighbour === BLOCK.WATER || (neighbour !== BLOCK.AIR && BLOCKS[neighbour]?.solid)) continue;
        if (face.normal[1] < 0) continue;
      } else if (neighbour !== BLOCK.AIR && neighbour !== BLOCK.WATER && BLOCKS[neighbour]?.solid) {
        continue;
      }

      const tile = tileUV(tileFor(info, face));
      const tint = isWater ? 1 : 0.94 + hash3(x, y, z) * 0.12;
      const shade = face.shade * tint;
      const offset = vertex;
      for (let i = 0; i < 4; i += 1) {
        const corner = face.corners[i];
        const uv = face.uvs[i];
        positions.push(x + corner[0], y + corner[1] - (isWater && face.normal[1] > 0 ? 0.1 : 0), z + corner[2]);
        normals.push(face.normal[0], face.normal[1], face.normal[2]);
        uvs.push(uv[0] === 0 ? tile.u0 : tile.u1, uv[1] === 0 ? tile.v0 : tile.v1);
        if (isWater) colors.push(shade * 0.95, shade, shade * 1.05);
        else colors.push(shade, shade, shade);
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
      vertex += 4;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return { geometry, faces: indices.length / 6 };
}

/** Build the two geometries for a world. Empty geometries are fine and still valid meshes. */
export function buildIslandGeometry(world, tileUV) {
  return {
    solid: buildGeometry(world, tileUV, false),
    water: buildGeometry(world, tileUV, true),
  };
}
