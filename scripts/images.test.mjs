import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {validateSize,parseKey,pngSize,options,main} from './images.mjs';
test('stable landscape and portrait; explicit 4K opt-in',()=>{
  assert.deepEqual(validateSize('2560x1440',false),[2560,1440]);
  assert.deepEqual(validateSize('1440x2560',false),[1440,2560]);
  assert.throws(()=>validateSize('3840x2160',false));
  assert.deepEqual(validateSize('3840x2160',true),[3840,2160]);
  for(const size of ['3841x2160','3840x3840','16x16','0x1440','3840x1024']) assert.throws(()=>validateSize(size,true));
});
test('credential parsing rejects duplicate and malformed values without echoing them',()=>{
  assert.equal(parseKey('OPENAI_API_KEY="sk-fakeTestValue"\r\n'),'sk-fakeTestValue');
  assert.throws(()=>parseKey('OPENAI_API_KEY=bad'),/Invalid key format/);
  assert.throws(()=>parseKey('OPENAI_API_KEY=sk-a\nOPENAI_API_KEY=sk-b'),/exactly one/);
});
test('read PNG dimensions and reject non-PNG responses',()=>{
  const b=Buffer.alloc(24); Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(2560,16);b.writeUInt32BE(1440,20);
  assert.deepEqual(pngSize(b),[2560,1440]);assert.throws(()=>pngSize(Buffer.from('error')));
});
test('multiple edit inputs and flags parse; unknown flags fail',()=>{
  assert.deepEqual(options(['edit','--image','a.png','--image','b.png','--experimental']).image,['a.png','b.png']);
  assert.throws(()=>options(['generate','--apikey','secret']));
});
test('generation and edit bind project, save exact PNG, reject overwrites and do not retry',async()=>{
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),'sunburst-test-'));
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  try {
    console.log = ()=>{};
    await fs.writeFile(path.join(temp,'profile.json'),JSON.stringify({project:'proj_TEST'}));
    await fs.writeFile(path.join(temp,'.env.local'),'OPENAI_API_KEY=sk-fakeTestValue');
    const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(2560,16);png.writeUInt32BE(1440,20);
    const calls=[];
    globalThis.fetch=async(url,init)=>{
      calls.push(url);
      assert.equal(init.headers['OpenAI-Project'],'proj_TEST');
      assert.equal(init.headers.Authorization,'Bearer sk-fakeTestValue');
      if(url.endsWith('/models')) return new Response(JSON.stringify({data:[{id:'gpt-image-2.5-sunburst'},{id:'gpt-image-2.6-sunburst'}]}));
      assert.equal(init.body instanceof FormData ? init.body.get('model') : JSON.parse(init.body).model,'gpt-image-2.6-sunburst');
      if(url.endsWith('/edits')) {
        assert.ok(init.body instanceof FormData);
        assert.equal(init.body.get('size'),'2560x1440');
        assert.equal(init.body.getAll('image[]').length,1);
      } else assert.equal(JSON.parse(init.body).quality,'max');
      return new Response(JSON.stringify({data:[{b64_json:png.toString('base64')}],usage:{output_tokens:1}}),{headers:{'x-request-id':'req_TEST'}});
    };
    const output=path.join(temp,'generated.png');
    await main(['generate','--home',temp,'--prompt','test','--out',output]);
    assert.deepEqual(await fs.readFile(output),png);
    assert.equal(JSON.parse(await fs.readFile(output+'.json','utf8')).actualSize,'2560x1440');
    assert.equal(JSON.parse(await fs.readFile(output+'.json','utf8')).model,'gpt-image-2.6-sunburst');
    const before=calls.length;
    await assert.rejects(main(['generate','--home',temp,'--prompt','test','--out',output]),/overwrite/);
    assert.equal(calls.length,before);
    await main(['edit','--home',temp,'--prompt','dusk','--image',output,'--out',path.join(temp,'edited.png')]);
    let paid=0;
    globalThis.fetch=async(url,init)=>{
      if(url.endsWith('/models')) return new Response(JSON.stringify({data:[{id:'gpt-image-2.5-sunburst'}]}));
      assert.equal(JSON.parse(init.body).model,'gpt-image-2.5-sunburst');
      paid++;throw new Error('transport interrupted');
    };
    await assert.rejects(main(['generate','--home',temp,'--prompt','test','--out',path.join(temp,'failed.png')]),/No automatic retry/);
    assert.equal(paid,1);
  } finally {
    globalThis.fetch=originalFetch;console.log=originalLog;
    if(path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('sunburst-test-')) await fs.rm(temp,{recursive:true,force:true});
  }
});
