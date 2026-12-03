import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {postTrialPacket} from '../scripts/wechat-action-trial-http.mjs';

test('trial POST preserves required header spelling and exact binary body',async()=>{
 const packet=Buffer.from([0,255,0,5,13,10]);let observed;
 const server=net.createServer(socket=>{
  let input=Buffer.alloc(0);
  socket.on('data',chunk=>{
   input=Buffer.concat([input,chunk]);const end=input.indexOf('\r\n\r\n');
   if(end<0||input.length<end+4+packet.length)return;
   observed={header:input.subarray(0,end).toString('ascii'),body:input.subarray(end+4)};
   const body=JSON.stringify({state:'submitted'});
   socket.end('HTTP/1.1 200 OK\r\nContent-Length: '+Buffer.byteLength(body)+'\r\nConnection: close\r\n\r\n'+body);
  });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const result=await postTrialPacket({port:server.address().port,token:'a'.repeat(64),route:'/submit',packet});
  assert.deepEqual(result,{http:200,ack:{state:'submitted'}});
  assert.match(observed.header,/\r\nContent-Length: 6\r\n/);
  assert.deepEqual(observed.body,packet);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('trial HTTP rejects unreviewed routes and invalid tokens before connecting',()=>{
 assert.throws(()=>postTrialPacket({port:11362,token:'a'.repeat(64),route:'/activate',packet:Buffer.alloc(1)}));
 assert.throws(()=>postTrialPacket({port:11362,token:'invalid',route:'/submit',packet:Buffer.alloc(1)}));
});
