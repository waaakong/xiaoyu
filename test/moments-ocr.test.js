import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {windowsPowerShell} from '../src/windows-powershell.js';
import {findMomentsCamera} from '../src/wechat-moments-camera.js';
import {findMomentsDiscard} from '../src/wechat-moments-ocr.js';
import {verifyMomentUiRehearsal} from '../src/wechat-moments-ui.js';

test('Windows OCR locates the four supported labels in a local fixture', {skip:process.platform!=='win32'},t=>{
  const executable=windowsPowerShell();
  const fixture=path.resolve('test/fixtures/moments-ocr-labels.png');
  let output;
  try {
    output=execFileSync(executable,['-NoProfile','-ExecutionPolicy','Bypass','-File',path.resolve('integrations/wechat/moments-ocr.ps1'),'-ImagePath',fixture],{encoding:'utf8',windowsHide:true,timeout:30000,stdio:'pipe'});
  }catch(error){
    if(String(error.stderr).includes('需要 Windows 简体中文 OCR 语言包')){t.skip('Windows Chinese OCR language pack unavailable');return;}
    throw error;
  }
  const {targets,width,height}=JSON.parse(output);
  assert.deepEqual([width,height],[600,320]);
  for(const [label,top] of [['朋友圈',36],['将此次编辑保留',80],['不保留',150],['取消',235]]){
    const found=targets.filter(box=>box.label===label);
    assert.equal(found.length,1,label);
    assert.ok(found[0].y>=top&&found[0].y<top+30,label);
  }
  assert.ok(targets.every(box=>box.label!=='发表'));
});

test('camera recognition rejects neighbor controls and ambiguous duplicates', async () => {
  const camera = '<path fill="white" d="M0 4h3l2-3h6l2 3h3v10H0z"/><circle cx="8" cy="8" r="3" fill="#454a51"/>';
  const neighbors = '<circle cx="30" cy="20" r="6" stroke="white" fill="none" stroke-width="2"/><rect x="135" y="14" width="12" height="12" rx="2" stroke="white" fill="none" stroke-width="2"/>';
  const toolbar = (...positions) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="162" height="44">' +
    '<rect width="162" height="44" fill="#454a51"/>' + neighbors +
    positions.map(x => `<g transform="translate(${x},12)">${camera}</g>`).join('') + '</svg>');
  for (const scale of [0.8, 1, 1.25]) {
    const image = await sharp(toolbar(91)).resize(Math.round(162 * scale)).png().toBuffer();
    const hit = await findMomentsCamera(image);
    assert.ok(hit && Math.abs(hit.x / scale - 99) < 2 && Math.abs(hit.y / scale - 20) < 2);
  }
  assert.equal(await findMomentsCamera(toolbar()), null);
  assert.equal(await findMomentsCamera(toolbar(66, 100)), null);
  const outline = await findMomentsCamera(path.resolve('test/fixtures/moments-camera-outline.png'));
  assert.ok(outline && Math.abs(outline.x - 99) < 2 && Math.abs(outline.y - 20) < 2);
});

test('private single-image rehearsal requires matching text, image and visibility',
  {skip: process.platform !== 'win32'}, async t => {
    const directory = await mkdtemp(path.join(tmpdir(), 'xiaoyu-rehearsal-test-'));
    const text = path.join(directory, 'text.png');
    const expected = path.join(directory, 'expected.png');
    const wrong = path.join(directory, 'wrong.png');
    try {
      await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="270" height="54"><rect width="270" height="54" fill="#222"/><text x="10" y="35" font-family="Arial" font-size="24" fill="white">HELLO 2026</text></svg>')).png().toFile(text);
      for (const [file, background] of [[expected, '#4488ff'], [wrong, '#d92336']]) {
        await sharp({create: {width: 96, height: 96, channels: 3, background}}).png().toFile(file);
      }
      const body = {text: 'HELLO 2026', media: [expected], privacy: 'private'};
      const captures = {text, media: expected, privacy: path.resolve('test/fixtures/moments-private-label.png')};
      assert.deepEqual(await verifyMomentUiRehearsal(body,captures), {
        textVerified: true, mediaVerified: true, privacyVerified: true,
        rehearsalPassed: true, submissionAttempted: false,
      });
      const detached = await verifyMomentUiRehearsal({...body,text:'小鱼朋友圈提交前演练'}, {
        ...captures,text:path.resolve('test/fixtures/moments-detached-body.png'),
      });
      assert.equal(detached.rehearsalPassed, true);
      const failed = await verifyMomentUiRehearsal({...body,text:'HELLO 2027'}, {...captures,media:wrong,privacy:text});
      assert.deepEqual(failed, {textVerified: false, mediaVerified: false, privacyVerified: false,
        rehearsalPassed: false, submissionAttempted: false});
      await assert.rejects(verifyMomentUiRehearsal({...body,publish:true},captures), /不提交/u);
    } catch (error) {
      if (String(error.stderr).includes('需要 Windows 简体中文 OCR 语言包')) {
        t.skip('Windows Chinese OCR language pack unavailable');
        return;
      }
      throw error;
    } finally {
      for (const file of [text, expected, wrong]) await rm(file, {force: true});
      await rmdir(directory);
    }
  });

test('discard recognition requires the confirmation heading and the right-hand action',
  {skip: process.platform !== 'win32'}, async t => {
    const fixture = path.resolve('test/fixtures/moments-discard-dialog.png');
    const directory = await mkdtemp(path.join(tmpdir(), 'xiaoyu-discard-test-'));
    const altered = path.join(directory, 'dialog.png');
    try {
      for (const scale of [0.8, 1, 1.25]) {
        await sharp(fixture).resize(Math.round(245 * scale)).png().toFile(altered);
        const point = await findMomentsDiscard(altered);
        assert.ok(point && Math.abs(point.x / scale - 184) < 3 && Math.abs(point.y / scale - 76) < 3);
      }
      for (const rect of [{left: 60, top: 6, width: 125, height: 23}, {left: 144, top: 59, width: 80, height: 29}]) {
        const blank = await sharp({create: {width: rect.width, height: rect.height, channels: 3, background: '#282828'}}).png().toBuffer();
        await sharp(fixture).composite([{input: blank, left: rect.left, top: rect.top}]).png().toFile(altered);
        assert.equal(await findMomentsDiscard(altered), null);
      }
    } catch (error) {
      if (String(error.stderr).includes('需要 Windows 简体中文 OCR 语言包')) {
        t.skip('Windows Chinese OCR language pack unavailable');
        return;
      }
      throw error;
    } finally {
      await rm(altered, {force: true});
      await rmdir(directory);
    }
  });
