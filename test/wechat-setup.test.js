import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveWeChatStep,clientSwitchPlan} from '../ui/wechat-setup.js';

test('connected WeChat does not reopen at the detection step',()=>{
  assert.equal(resolveWeChatStep({connected:true,stored:'0'}),4);
  assert.equal(resolveWeChatStep({connected:true,running:true,stored:'0'}),4);
  assert.equal(resolveWeChatStep({connected:true,stored:null}),4);
  assert.equal(resolveWeChatStep({running:true,connected:false,stored:'0'}),4);
});

test('unconnected WeChat still starts at detection',()=>{
  assert.equal(resolveWeChatStep({connected:false,running:false,stored:null}),0);
  assert.equal(resolveWeChatStep({connected:false,running:false,stored:'0'}),0);
  assert.equal(resolveWeChatStep({connected:false,running:false,stored:'3'}),3);
});

test('connected WeChat always opens the operating step',()=>{
  assert.equal(resolveWeChatStep({connected:true,stored:'1'}),4);
  assert.equal(resolveWeChatStep({connected:true,stored:'3'}),4);
  assert.equal(resolveWeChatStep({connected:true,stored:'x'}),4);
});

test('switching client while running stops WeChat first',()=>{
  assert.deepEqual(clientSwitchPlan({running:true,current:'C:/Weixin/Weixin.exe',target:'D:/Weixin/Weixin.exe'}),['stop','use-system']);
  assert.deepEqual(clientSwitchPlan({running:false,current:'C:/Weixin/Weixin.exe',target:'D:/Weixin/Weixin.exe'}),['use-system']);
});

test('selecting the current client does not stop WeChat',()=>{
  assert.deepEqual(clientSwitchPlan({running:true,current:'C:/Weixin/Weixin.exe',target:'C:/Weixin/Weixin.exe'}),['keep']);
  assert.deepEqual(clientSwitchPlan({running:true,current:'C:/Weixin/Weixin.exe',target:'c:/weixin/weixin.exe'}),['keep']);
});
