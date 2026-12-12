// Unsigned arithmetic stays bit-exact between CPU and WGSL. A particle retains its four values for the whole shot.
export const particleCount = 131072;
export function seeds(seed: number, count = particleCount) {
  const data = new Uint32Array(count * 4);
  for (let i = 0; i < data.length; i++) {
    let v = (i + Math.imul(seed, 0x9e3779b1)) >>> 0;
    v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
    v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
    data[i] = v ^ (v >>> 16);
  }
  return data;
}

export async function computeSeeds(seed: number, count = particleCount) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error("No WebGPU adapter");
  const device = await adapter.requestDevice();
  try {
    const size = count * 16;
    // STORAGE | COPY_SRC and COPY_DST | MAP_READ from the WebGPU buffer usage flags.
    const target = device.createBuffer({ size, usage: 132 });
    const output = device.createBuffer({ size, usage: 9 });
    const module = device.createShaderModule({
      code: `
 @group(0) @binding(0) var<storage,read_write> points:array<u32>;
 override offset:u32;
 @compute @workgroup_size(128)
 fn main(@builtin(global_invocation_id) id:vec3u) {
  if(id.x>=arrayLength(&points)){return;}
  var v=id.x+offset;
  v=(v^(v>>16u))*0x7feb352du;
  v=(v^(v>>15u))*0x846ca68bu;
  points[id.x]=v^(v>>16u);
 }`,
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module, entryPoint: "main", constants: { offset: Math.imul(seed, 0x9e3779b1) >>> 0 } },
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: target } }],
    });
    const encoder = device.createCommandEncoder(),
      pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil((count * 4) / 128));
    pass.end();
    encoder.copyBufferToBuffer(target, 0, output, 0, size);
    device.queue.submit([encoder.finish()]);
    await output.mapAsync(1);
    const data = new Uint32Array(output.getMappedRange().slice(0));
    output.unmap();
    return data;
  } finally {
    device.destroy();
  }
}
