"""
KIYI 2.1 - WebAssembly Collision and Physics Acceleration Kernel Generator
Author: Agency WebAssembly Engineer
Generates a standalone, dependency-free WebAssembly binary module (wasm.js).
Complies with strict single-file CSP (connect-src 'none') and Agency WebAssembly standards.
"""
import base64

def encode_u32(val):
    res = bytearray()
    while True:
        b = val & 0x7F
        val >>= 7
        if val != 0:
            b |= 0x80
        res.append(b)
        if val == 0:
            break
    return bytes(res)

def encode_string(s):
    b = s.encode('utf-8') if isinstance(s, str) else s
    return encode_u32(len(b)) + b

def encode_vector(items):
    res = bytearray(encode_u32(len(items)))
    for item in items:
        res.extend(item)
    return bytes(res)

def make_section(sec_id, payload):
    return bytes([sec_id]) + encode_u32(len(payload)) + payload

F32 = 0x7D
I32 = 0x7F

# Type 0: (f32, f32, f32, f32) -> f32
# Type 1: (f32, f32, f32, f32, f32) -> i32
# Type 2: (i32, i32, i32, f32) -> i32
types = [
    bytes([0x60]) + encode_vector([bytes([F32])] * 4) + encode_vector([bytes([F32])]),
    bytes([0x60]) + encode_vector([bytes([F32])] * 5) + encode_vector([bytes([I32])]),
    bytes([0x60]) + encode_vector([bytes([I32]), bytes([I32]), bytes([I32]), bytes([F32])]) + encode_vector([bytes([I32])]),
]
type_section = make_section(1, encode_vector(types))
func_section = make_section(3, encode_vector([bytes([0]), bytes([1]), bytes([2])]))
memory_section = make_section(5, encode_vector([bytes([0x00]) + encode_u32(1)]))
exports = [
    encode_string('memory') + bytes([0x02, 0x00]),
    encode_string('dist2d') + bytes([0x00, 0x00]),
    encode_string('aabb') + bytes([0x00, 0x01]),
    encode_string('batch_filter_pairs') + bytes([0x00, 0x02]),
]
export_section = make_section(7, encode_vector(exports))

# 1. dist2d(x1, z1, x2, z2) -> f32
code_dist2d = encode_vector([]) + bytes([
    0x20, 0x00, 0x20, 0x02, 0x93, 0x22, 0x00, 0x20, 0x00, 0x94,
    0x20, 0x01, 0x20, 0x03, 0x93, 0x22, 0x01, 0x20, 0x01, 0x94,
    0x92, 0x91, 0x0B
])

# 2. aabb(x1, z1, x2, z2, margin) -> i32
code_aabb = encode_vector([]) + bytes([
    0x20, 0x00, 0x20, 0x02, 0x93, 0x8B, 0x20, 0x04, 0x5F,
    0x20, 0x01, 0x20, 0x03, 0x93, 0x8B, 0x20, 0x04, 0x5F,
    0x71, 0x0B
])

# 3. batch_filter_pairs(actor_ptr, count, out_ptr, margin) -> i32
code_batch = encode_vector([bytes([5, I32])]) + bytes([
    # pairs = 0 (local 6)
    0x41, 0x00, 0x21, 0x06,
    # i = 0 (local 4)
    0x41, 0x00, 0x21, 0x04,

    # Outer block and loop
    0x02, 0x40, # block $outer_break
    0x03, 0x40, # loop $outer_continue
        # if i >= count - 1 br_if $outer_break
        0x20, 0x04, 0x20, 0x01, 0x41, 0x01, 0x6B, 0x4E, 0x0D, 0x01,

        # ptr_i = actor_ptr + i * 32 (local 7)
        0x20, 0x00, 0x20, 0x04, 0x41, 0x20, 0x6C, 0x6A, 0x21, 0x07,
        # j = i + 1 (local 5)
        0x20, 0x04, 0x41, 0x01, 0x6A, 0x21, 0x05,

        # Inner block and loop
        0x02, 0x40, # block $inner_break
        0x03, 0x40, # loop $inner_continue
            # if j >= count br_if $inner_break
            0x20, 0x05, 0x20, 0x01, 0x4E, 0x0D, 0x01,

            # ptr_j = actor_ptr + j * 32 (local 8)
            0x20, 0x00, 0x20, 0x05, 0x41, 0x20, 0x6C, 0x6A, 0x21, 0x08,

            # check dx = abs(x_i - x_j) <= margin
            0x20, 0x07, 0x2A, 0x02, 0x00, # f32.load x_i
            0x20, 0x08, 0x2A, 0x02, 0x00, # f32.load x_j
            0x93, 0x8B, 0x20, 0x03, 0x5F,

            # check dz = abs(z_i - z_j) <= margin
            0x20, 0x07, 0x2A, 0x02, 0x04, # f32.load z_i
            0x20, 0x08, 0x2A, 0x02, 0x04, # f32.load z_j
            0x93, 0x8B, 0x20, 0x03, 0x5F,
            0x71, # i32.and

            # if collision:
            0x04, 0x40, # if
                # out[pairs * 2] = i
                0x20, 0x02, 0x20, 0x06, 0x41, 0x08, 0x6C, 0x6A, 0x20, 0x04, 0x36, 0x02, 0x00,
                # out[pairs * 2 + 1] = j
                0x20, 0x02, 0x20, 0x06, 0x41, 0x08, 0x6C, 0x6A, 0x41, 0x04, 0x6A, 0x20, 0x05, 0x36, 0x02, 0x00,
                # pairs++
                0x20, 0x06, 0x41, 0x01, 0x6A, 0x21, 0x06,
            0x0B, # end if

            # j++
            0x20, 0x05, 0x41, 0x01, 0x6A, 0x21, 0x05,
            # br 0 ($inner_continue)
            0x0C, 0x00,
        0x0B, # end inner loop
        0x0B, # end inner block

        # i++
        0x20, 0x04, 0x41, 0x01, 0x6A, 0x21, 0x04,
        # br 0 ($outer_continue)
        0x0C, 0x00,
    0x0B, # end outer loop
    0x0B, # end outer block

    # return pairs
    0x20, 0x06,
    0x0B # end func
])

code_bodies = [
    encode_u32(len(code_dist2d)) + code_dist2d,
    encode_u32(len(code_aabb)) + code_aabb,
    encode_u32(len(code_batch)) + code_batch,
]
code_section = make_section(10, encode_vector(code_bodies))

wasm_binary = bytes(b'\x00asm\x01\x00\x00\x00') + type_section + func_section + memory_section + export_section + code_section
print(f"Generated WebAssembly module: {len(wasm_binary)} bytes")
b64_wasm = base64.b64encode(wasm_binary).decode('ascii')

js_content = f"""/* KIYI 2.1 WebAssembly Physics & Collision Acceleration Kernel. MIT.
 * Generated by scripts/build_wasm.py. Zero external network dependencies.
 * Complies with strict single-file CSP (connect-src 'none') and Agency WebAssembly standards.
 */
(function(root){{
  'use strict';
  const WASM_B64 = "{b64_wasm}";

  class WasmKernel {{
    constructor() {{
      this.supported = typeof WebAssembly !== 'undefined';
      this.instance = null;
      this.memory = null;
      this.f32View = null;
      this.i32View = null;
      this.init();
    }}

    init() {{
      if (!this.supported) return;
      try {{
        const bin = (typeof Buffer !== 'undefined')
          ? Buffer.from(WASM_B64, 'base64')
          : Uint8Array.from(atob(WASM_B64), c => c.charCodeAt(0));
        const mod = new WebAssembly.Module(bin);
        this.instance = new WebAssembly.Instance(mod, {{}});
        this.memory = this.instance.exports.memory;
        this.f32View = new Float32Array(this.memory.buffer);
        this.i32View = new Int32Array(this.memory.buffer);
      }} catch (e) {{
        console.warn('Wasm initialization fallback to JS:', e.message);
        this.instance = null;
      }}
    }}

    get isWasmActive() {{
      return this.instance !== null;
    }}

    dist2d(x1, z1, x2, z2) {{
      if (this.instance) return this.instance.exports.dist2d(x1, z1, x2, z2);
      return Math.hypot(x1 - x2, z1 - z2);
    }}

    aabb(x1, z1, x2, z2, margin = 6.0) {{
      if (this.instance) return this.instance.exports.aabb(x1, z1, x2, z2, margin) === 1;
      return Math.abs(x1 - x2) <= margin && Math.abs(z1 - z2) <= margin;
    }}

    checkAABBOverlap(minX1, minZ1, maxX1, maxZ1, minX2, minZ2, maxX2, maxZ2) {{
      return !(minX1 > maxX2 || maxX1 < minX2 || minZ1 > maxZ2 || maxZ1 < minZ2);
    }}

    raycastBox(ox, oz, dx, dz, bx, bz, bw, bd) {{
      const invDx = Math.abs(dx) > 1e-5 ? 1.0 / dx : 0;
      const invDz = Math.abs(dz) > 1e-5 ? 1.0 / dz : 0;
      let tmin = 0, tmax = 10000;
      if (invDx !== 0) {{
        const t1 = (bx - bw * 0.5 - ox) * invDx;
        const t2 = (bx + bw * 0.5 - ox) * invDx;
        tmin = Math.max(tmin, Math.min(t1, t2));
        tmax = Math.min(tmax, Math.max(t1, t2));
      }}
      if (invDz !== 0) {{
        const t1 = (bz - bd * 0.5 - oz) * invDz;
        const t2 = (bz + bd * 0.5 - oz) * invDz;
        tmin = Math.max(tmin, Math.min(t1, t2));
        tmax = Math.min(tmax, Math.max(t1, t2));
      }}
      return tmin <= tmax ? tmin : -1.0;
    }}

    batchFilterPairs(actors, margin = 6.0) {{
      const n = actors.length;
      if (n < 2) return [];
      if (!this.instance) {{
        const pairs = [];
        for (let i = 0; i < n; i++) {{
          const a = actors[i].s || actors[i];
          for (let j = i + 1; j < n; j++) {{
            const b = actors[j].s || actors[j];
            if (Math.abs(a.x - b.x) <= margin && Math.abs(a.z - b.z) <= margin) {{
              pairs.push(i, j);
            }}
          }}
        }}
        return pairs;
      }}

      const f32 = this.f32View;
      const i32 = this.i32View;
      for (let i = 0; i < n; i++) {{
        const a = actors[i].s || actors[i];
        const ptr = i * 8;
        f32[ptr] = a.x;
        f32[ptr + 1] = a.z;
        f32[ptr + 2] = a.y || 0;
        f32[ptr + 3] = a.yaw || 0;
      }}

      const outByteOffset = n * 32;
      const pairCount = this.instance.exports.batch_filter_pairs(0, n, outByteOffset, margin);
      const outI32Offset = outByteOffset >> 2;
      const result = [];
      for (let k = 0; k < pairCount * 2; k++) {{
        result.push(i32[outI32Offset + k]);
      }}
      return result;
    }}
  }}

  const api = new WasmKernel();
  root.KiyiWasm = api;
  if (typeof module !== 'undefined') module.exports = api;
}})(typeof globalThis !== 'undefined' ? globalThis : this);
"""

with open("wasm.js", "w", encoding="utf-8") as f:
    f.write(js_content)

print("Generated wasm.js successfully!")