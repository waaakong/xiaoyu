import http from 'node:http';

// The reviewed native trial server requires this exact header spelling.
// Unlike fetch/undici, node:http preserves the supplied header casing.
export function postTrialPacket({port,token,route,packet}){
 if(!Number.isInteger(port)||port<1024||port>65535||!/^[a-f0-9]{64}$/.test(token)||!['/voice','/send-at','/submit'].includes(route)||!Buffer.isBuffer(packet)||packet.length>40000)throw Error('Invalid finite trial request');
 return new Promise((resolve,reject)=>{
  const request=http.request({hostname:'127.0.0.1',port,path:route,method:'POST',timeout:12000,
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','Content-Length':packet.length,Connection:'close'}},response=>{
    const chunks=[];let size=0;
    response.on('data',chunk=>{size+=chunk.length;if(size>16384)response.destroy(Error('Trial response too large'));else chunks.push(chunk);});
    response.on('error',reject);
    response.on('end',()=>{try{resolve({http:response.statusCode,ack:JSON.parse(Buffer.concat(chunks).toString('utf8'))});}catch(error){reject(error);}});
   });
  request.on('error',reject);request.on('timeout',()=>request.destroy(Error('Trial result unknown; do not repeat')));request.end(packet);
 });
}
