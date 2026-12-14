const playerRadius = .245;
const playerHeight = 1.70;
const stepHeight = .245;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function insidePolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j];
    const [bx, bz] = polygon[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function groundAt(world, x, z) {
  for (const surface of world.floors) {
    if (surface.rect) {
      const [left, right, near, far] = surface.rect;
      if (x >= left && x <= right && z >= near && z <= far) return surface.y;
    } else if (insidePolygon(x, z, surface.polygon)) {
      return surface.y;
    }
  }
  return -.045;
}

export function collides(world, x, z, minY, maxY, radius = playerRadius) {
  for (const o of world.obstacles) {
    if (maxY <= o.vertical[0] || minY >= o.vertical[1]) continue;
    const dx = x - o.center[0];
    const dz = z - o.center[1];
    const [cos, sin] = o.axis;
    const ox = dx * cos + dz * sin;
    const oz = -dx * sin + dz * cos;
    const distanceX = ox - clamp(ox, -o.half[0], o.half[0]);
    const distanceZ = oz - clamp(oz, -o.half[1], o.half[1]);
    if (distanceX * distanceX + distanceZ * distanceZ < radius * radius) return true;
  }
  return false;
}

export function walk(world, player, dx, dz) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .055));
  for (let i = 0; i < steps; i++) {
    attempt(clamp(player.x + dx / steps, -14, 20), player.z);
    attempt(player.x, clamp(player.z + dz / steps, -16, 21));
  }
  function attempt(x, z) {
    const y = groundAt(world, x, z);
    if (y - player.y > stepHeight) return;
    if (collides(world, x, z, y + .07, y + playerHeight)) return;
    player.x = x;
    player.y = y;
    player.z = z;
  }
}
