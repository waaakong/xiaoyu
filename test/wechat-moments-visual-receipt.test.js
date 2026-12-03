import test from 'node:test';
import assert from 'node:assert/strict';
import {matchOwnAlbumReceipt} from '../src/wechat-moments-visual-receipt.js';
import {matchPublishedMoment} from '../src/moments-publish.js';

const startedAt=Date.parse('2026-12-02T14:34:06+08:00');
const binding={account:'wxid_self',startedAt};
const base={source:'wechat-own-album',account:binding.account};
const before={...base,observedAt:startedAt-1700,baseline:'original',firstMatches:false};
const after={...base,observedAt:startedAt+3500,baseline:'new',firstMatches:true,detailVerified:true,
  publishedAt:Math.floor(startedAt/60000)*60000,mediaCount:0,privacy:'private'};
const request={text:'小鱼朋友圈自动发布验收',media:[],privacy:'private'};

test('the publisher verifies an exact new album receipt without inventing a remote id',()=>{
  const result=matchPublishedMoment(before,after,request,binding);
  assert.deepEqual(result,{verified:true,source:'wechat-own-album',account:'wxid_self',objectId:null,
    text:request.text,mediaCount:0,publishedAt:after.publishedAt,privacy:'private'});
});

test('old, duplicate, other-account, wrong-content and wrong-privacy album rows stay unverified',()=>{
  for(const invalid of [
    {...after,baseline:before.baseline},
    {...after,account:'wxid_other'},
    {...after,firstMatches:false},
    {...after,detailVerified:false},
    {...after,privacy:'public'},
    {...after,mediaCount:1},
    {...after,publishedAt:after.publishedAt-60000},
    {...after,observedAt:startedAt+21*60000},
  ])assert.equal(matchOwnAlbumReceipt(before,invalid,request,binding),null);
  assert.equal(matchOwnAlbumReceipt({...before,firstMatches:true},after,request,binding),null);
});

test('a visual receipt crossing Beijing midnight stays pending',()=>{
  const midnight=Date.parse('2026-12-03T00:00:00+08:00');
  const old={...before,observedAt:midnight-2000};
  const recent={...after,observedAt:midnight+2500,publishedAt:midnight};
  assert.equal(matchOwnAlbumReceipt(old,recent,request,{...binding,startedAt:midnight-1000}),null);
});
