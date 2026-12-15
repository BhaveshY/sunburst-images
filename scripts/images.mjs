#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export function options(argv) {
  const command = argv.shift() || 'help';
  const out = { command, image: [] };
  const flags = new Set(['experimental', 'dry-run', '4k']);
  const values = new Set(['home', 'project', 'prompt', 'prompt-file', 'image', 'out', 'size', 'quality']);
  while (argv.length) {
    const key = argv.shift().replace(/^--/, '');
    if (flags.has(key)) { out[key] = true; continue; }
    if (!values.has(key) || !argv.length || argv[0].startsWith('--')) throw new Error('Unknown or incomplete option: ' + key);
    const value = argv.shift();
    if (key === 'image') out.image.push(value); else out[key] = value;
  }
  return out;
}

export function validateSize(size, experimental) {
  const m = /^(\d+)x(\d+)$/.exec(size);
  if (!m) throw new Error('Size must be WIDTHxHEIGHT.');
  const [w, h] = m.slice(1).map(Number);
  if (w % 16 || h % 16 || Math.min(w, h) === 0 || Math.max(w, h) > 3840 || Math.max(w, h) / Math.min(w, h) > 3 || w * h < 655360 || w * h > 8294400) throw new Error('Size exceeds Sunburst dimension constraints.');
  if (!experimental && (Math.max(w, h) > 2560 || Math.min(w, h) > 1440)) throw new Error('This size requires --experimental. Stable default: 2560x1440.');
  return [w, h];
}

export function parseKey(text) {
  const matches = text.split(/\r?\n/).filter(line => /^\s*OPENAI_API_KEY\s*=/.test(line));
  if (matches.length !== 1) throw new Error('Expected exactly one OPENAI_API_KEY in .env.local.');
  const key = matches[0].slice(matches[0].indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
  if (!/^sk-[A-Za-z0-9_-]+$/.test(key)) throw new Error('Invalid key format in .env.local.');
  return key;
}

export function pngSize(bytes) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error('API returned an invalid PNG.');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

async function request(endpoint, headers, body) {
  let response;
  try {
    response = await fetch('https://api.openai.com/v1/' + endpoint, { method: body ? 'POST' : 'GET', headers, body, signal: AbortSignal.timeout(600000) });
  } catch { throw new Error('Network request failed or timed out. No automatic retry: a generation might still have been billed.'); }
  const requestId = response.headers.get('x-request-id');
  let data;
  try { data = await response.json(); } catch { throw new Error('Invalid API response; request ID: ' + requestId); }
  if (!response.ok) {
    const code = String(data.error?.code || data.error?.type || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '').slice(0,100);
    throw new Error(`API HTTP ${response.status}, code ${code}, request ${requestId}. No automatic retry.`);
  }
  return { data, requestId };
}

export async function main(argv) {
  const args = options([...argv]);
  if (args.command === 'help') {
    console.log('Node 22+. Commands: configure --project proj_ID; check; generate --prompt-file brief.txt; edit --image input.png --prompt-file changes.txt. Options: --home PATH --out FILE.png --size 2560x1440 --quality max --experimental --dry-run. Repeat --image for multiple edit inputs.');
    return;
  }
  if (!['configure','check','generate','edit'].includes(args.command)) throw new Error('Unknown command. Run help.');
  const home = path.resolve(args.home || process.env.CODEX_IMAGES_HOME || path.join(os.homedir(), 'Documents', 'Codex Images'));
  if (args.command === 'configure') {
    if (!/^proj_[A-Za-z0-9]+$/.test(args.project || '')) throw new Error('Supply your assigned project ID with --project.');
    await fs.mkdir(home, { recursive: true });
    await fs.writeFile(path.join(home, 'profile.json'), JSON.stringify({ project: args.project }, null, 2), { flag: 'wx' });
    console.log('Project configured. Store its key securely in ' + path.join(home,'.env.local'));
    return;
  }
  const profile = JSON.parse(await fs.readFile(path.join(home,'profile.json'),'utf8'));
  if (!/^proj_[A-Za-z0-9]+$/.test(profile.project || '')) throw new Error('Invalid profile project.');
  const models = ['gpt-image-2.6-sunburst', 'gpt-image-2.5-sunburst'];
  let payload;
  let output;
  if (args.command !== 'check') {
    if (args.prompt && args['prompt-file']) throw new Error('Choose --prompt or --prompt-file.');
    const prompt = args['prompt-file'] ? await fs.readFile(path.resolve(args['prompt-file']), 'utf8') : args.prompt;
    if (!prompt?.trim()) throw new Error('A prompt or prompt file is required.');
    if (args['4k'] && args.size) throw new Error('Choose --4k or --size, not both.');
    const size = args['4k'] ? '3840x2160' : (args.size || '2560x1440');
    validateSize(size, args.experimental || args['4k']);
    const quality = args.quality || 'max';
    if (!['low','medium','high','xhigh','max','auto'].includes(quality)) throw new Error('Invalid quality.');
    if (args.command === 'edit' && !args.image.length) throw new Error('Edit needs --image.');
    if (args.command === 'generate' && args.image.length) throw new Error('Use edit for image inputs.');
    output = path.resolve(args.out || path.join(home, 'output', `${args.command}-${new Date().toISOString().replace(/[:.]/g,'-')}.png`));
    if (path.extname(output).toLowerCase() !== '.png') throw new Error('Output must use .png extension.');
    for (const target of [output,output+'.json']) {
      try { await fs.access(target); throw new Error('Refusing to overwrite ' + target); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    payload = { prompt, size, quality, n: 1, output_format: 'png' };
    if (args['dry-run']) { console.log(JSON.stringify({ project:profile.project, model:models[0], ...payload, output, inputs: args.image },null,2)); return; }
  }
  const key = parseKey(await fs.readFile(path.join(home,'.env.local'),'utf8'));
  const headers = { Authorization: 'Bearer ' + key, 'OpenAI-Project': profile.project };
  const check = await request('models', headers);
  const model = models.find(id => check.data.data?.some(m => m.id === id));
  if (!model) throw new Error('Sunburst is not listed for this key/project.');
  if (args.command === 'check') { console.log(JSON.stringify({ authenticated:true, project:profile.project, modelAvailable:model })); return; }
  payload.model = model;
  let body;
  if (args.command === 'edit') {
    body = new FormData();
    for (const [k,v] of Object.entries(payload)) body.append(k,String(v));
    if (args.image.length > 16) throw new Error('Maximum 16 input images.');
    for (const input of args.image) {
      const ext = path.extname(input).toLowerCase();
      const mime = {'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}[ext];
      if (!mime) throw new Error('Inputs must be PNG, JPEG, or WebP.');
      const stat = await fs.stat(input);
      if (stat.size > 50*1024*1024) throw new Error('Input exceeds 50 MB.');
      body.append('image[]',new Blob([await fs.readFile(input)],{type:mime}),path.basename(input));
    }
  } else { headers['Content-Type'] = 'application/json'; body = JSON.stringify(payload); }
  await fs.mkdir(path.dirname(output),{recursive:true});
  const start = Date.now();
  const {data,requestId} = await request(args.command === 'edit' ? 'images/edits' : 'images/generations',headers,body);
  if (!data.data?.[0]?.b64_json) throw new Error('No image returned; request '+requestId);
  const bytes = Buffer.from(data.data[0].b64_json,'base64');
  const actual = pngSize(bytes);
  await fs.writeFile(output,bytes,{flag:'wx'});
  const record = { model, project:profile.project, prompt:payload.prompt, quality:payload.quality, requestedSize:payload.size, actualSize:actual.join('x'), elapsedSeconds:(Date.now()-start)/1000, requestId, usage:data.usage || null, inputs:args.image.map(p=>path.resolve(p)), output };
  await fs.writeFile(output+'.json',JSON.stringify(record,null,2),{flag:'wx'});
  console.log(JSON.stringify(record,null,2));
  if (record.actualSize !== payload.size) throw new Error('Returned dimensions differ from requested dimensions. Output saved for inspection.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
