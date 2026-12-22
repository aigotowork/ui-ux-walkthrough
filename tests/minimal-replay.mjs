import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(new URL('../site/package.json', import.meta.url))('playwright-core');
const root = new URL('../', import.meta.url);
const demo = new URL('examples/minimal/', root);
const capture = process.argv.includes('--capture');
const browser = await chromium.launch({channel:'chrome'});
const server = spawn('python3', ['scripts/ux.py','atlas','--project-dir','examples/minimal','--port','0'],
  {cwd:root,stdio:['ignore','pipe','inherit']});
try {
  const lines = createInterface({input:server.stdout});
  let origin;
  for await (const line of lines) {
    if (line.includes('URL:')) { origin = line.trim().split(/\s+/).at(-1); break; }
  }
  assert.match(origin, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);
  const {ontology,traces} = await (await fetch(origin+'/api/atlas')).json();
  const frames = traces.find(t=>t.run_id==='onboarding-demo').doc.frames;
  assert.equal(frames.length,3);
  const page = await browser.newPage({ viewport:{width:1440,height:900},deviceScaleFactor:1 });
  page.setDefaultTimeout(6000);
  await page.goto(new URL('index.html',demo).href);
  if (capture) await mkdir(new URL('screens/',demo),{recursive:true});
  for (const [idx,frame] of frames.entries()) {
    if (idx===1) await page.locator('#item_grid button').first().click();
    if (idx===2) await page.locator('#meta_toggle').click();
    const scene = ontology.scenes.find(s=>s.id===frame.scene_id);
    assert.equal(scene.preview_image,frame.image_path);
    assert.match(frame.image_path,/^screens\/[\w-]+\.png$/);
    for (const component of scene.components) {
      const rect = await page.locator('#'+component.id).boundingBox();
      const measured = [rect.x/1440,rect.y/900,rect.width/1440,rect.height/900];
      assert.ok(measured.every((v,i)=>Math.abs(v-component.bbox[i])<.001), component.id);
    }
    if (capture) await page.screenshot({path:fileURLToPath(new URL(frame.image_path,demo))});
  }
  assert.ok(await page.locator('#meta_body').evaluate(el=>el.scrollHeight>el.clientHeight));
  await page.goto(origin+'/#mode=journeys&trace=onboarding-demo');
  for (const frame of frames) {
    const preview = ontology.scenes.find(s=>s.id===frame.scene_id).preview_image;
    const url = origin+'/api/image?path='+encodeURIComponent(frame.image_path);
    const sceneResponse = await page.request.get(origin+'/api/image?path='+encodeURIComponent(preview));
    assert.equal(sceneResponse.status(),200,preview);
    const res = await page.request.get(url);
    assert.equal(res.status(),200,frame.image_path);
    const size = await page.evaluate(async src=>{
      const img = new Image(); img.src=src; await img.decode();
      return `${img.naturalWidth}x${img.naturalHeight}`;
    },url);
    assert.equal(size,frame.viewport);
  }
  await page.locator('.shot-stage-wrap img[alt="F-01"]').waitFor();
  await page.route('**/api/image?*', route=>route.abort(), {times:1});
  await page.locator('[data-action="select-frame:1"]').click();
  await page.getByText('F-02 截图加载失败').waitFor();
  await page.getByRole('button',{name:'重试'}).click();
  await page.locator('img[alt="F-02"]').evaluate(el=>el.decode());
  await page.locator('[data-action="select-frame:0"]').click();
  await page.locator('[data-action="toggle-problem-frames"]').click();
  await page.locator('.shot-stage-wrap img[alt="F-03"]').evaluate(el=>el.decode());
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('.frame-chip.active').getAttribute('data-action'),'select-frame:2');
  if (process.env.SITE_SHOTS) await page.screenshot({path:process.env.SITE_SHOTS+'/filtered.png'});
  await page.getByRole('button',{name:/定位热区/}).first().click();
  const hotspot = page.locator('.hotspot-box.active[data-comp-hover="meta_body"]');
  await hotspot.waitFor();
  await hotspot.locator('..').locator('img').evaluate(el=>el.decode());
  if (process.env.SITE_SHOTS) await page.screenshot({path:process.env.SITE_SHOTS+'/hotspot.png'});
  console.log('Three captures, scene bounds, issue selection and Metadata Body verified');
} finally {
  server.kill();
  await browser.close();
}
