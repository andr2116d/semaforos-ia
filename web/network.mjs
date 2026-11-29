import {maskedBest} from './engine.mjs';
export const shape = {w1:17*64,b1:64,w2:64*64,b2:64,wa:64*4,ba:4,wv:64,bv:1};

export function workspace() {
  return {h1:new Float32Array(64), h2:new Float32Array(64), q:new Float32Array(4)};
}

export function forward(p, state, {h1,h2,q}) {
  for (let j = 0; j < 64; j++) {
    let value = p.b1[j];
    const base = j * 17;
    for (let i = 0; i < 17; i++) value += p.w1[base + i] * state[i];
    h1[j] = Math.max(0, value);
  }
  for (let j = 0; j < 64; j++) {
    let value = p.b2[j];
    const base = j * 64;
    for (let i = 0; i < 64; i++) value += p.w2[base + i] * h1[i];
    h2[j] = Math.max(0, value);
  }
  let value = p.bv[0], mean = 0;
  for (let i = 0; i < 64; i++) value += p.wv[i] * h2[i];
  for (let j = 0; j < 4; j++) {
    let advantage = p.ba[j];
    for (let i = 0; i < 64; i++) advantage += p.wa[j*64 + i] * h2[i];
    q[j] = advantage;
    mean += advantage / 4;
  }
  for (let j = 0; j < 4; j++) q[j] += value - mean;
  return q;
}

export function dqnPolicy(model, explain = false) {
  const p = {};
  for (const [key, size] of Object.entries(shape)) {
    const values = model.weights?.[key];
    if (!Array.isArray(values) || values.length !== size || values.some(value => !Number.isFinite(value))) throw new Error('Checkpoint incompatible.');
    p[key] = Float32Array.from(values);
  }
  const scratch = workspace();
  return env => {
    const mask = env.mask();
    if (!explain && (mask & (mask - 1)) === 0) return 31 - Math.clz32(mask);
    const q = forward(p, env.observation(), scratch);
    const action = maskedBest(q, mask);
    return explain ? {action, q:[...q].map((value,index) => mask & (1 << index) ? Number(value.toFixed(4)) : null)} : action;
  };
}
