// ISAAC-64: local BigInt translation of Bob Jenkins public-domain algorithm.
// Reference: https://www.burtleburtle.net/bob/c/isaac64.c
const M=(1n<<64n)-1n,U=x=>x&M;
export function snsKeystream(seed,size){
 if(typeof seed!=='string'||!/^\d{1,20}$/.test(seed)||BigInt(seed)>((1n<<64n)-1n)||!Number.isInteger(size)||size<0||size>5*1024*1024)throw Error('朋友圈图片解密参数无效');
 const fill=false,reverse=true,little=false;
 const mm=Array(256).fill(0n),rr=Array(256).fill(fill?BigInt(seed):0n);rr[0]=BigInt(seed);let a=0n,b=0n,c=0n,v=Array(8).fill(0x9e3779b97f4a7c13n);
 function mix(){let[a,b,c,d,e,f,g,h]=v;a=U(a-e);f^=h>>9n;h=U(h+a);b=U(b-f);g=U(g^(a<<9n));a=U(a+b);c=U(c-g);h^=b>>23n;b=U(b+c);d=U(d-h);a=U(a^(c<<15n));c=U(c+d);e=U(e-a);b^=d>>14n;d=U(d+e);f=U(f-b);c=U(c^(e<<20n));e=U(e+f);g=U(g-c);d^=f>>17n;f=U(f+g);h=U(h-d);e=U(e^(g<<14n));g=U(g+h);v=[a,b,c,d,e,f,g,h];}
 for(let i=0;i<4;i++)mix();for(const source of [rr,mm])for(let i=0;i<256;i+=8){v=v.map((x,j)=>U(x+source[i+j]));mix();for(let j=0;j<8;j++)mm[i+j]=v[j];}
 const out=Buffer.alloc(Math.ceil(size/8)*8);let pos=0;
 while(pos<out.length){b=U(b+(++c));for(let i=0;i<256;i++){const x=mm[i];switch(i%4){case 0:a=U(~(a^(a<<21n)));break;case 1:a^=a>>5n;break;case 2:a=U(a^(a<<12n));break;case 3:a^=a>>33n;break;}a=U(a+mm[(i+128)&255]);const y=U(mm[Number((x>>3n)&255n)]+a+b);mm[i]=y;b=U(mm[Number((y>>11n)&255n)]+x);rr[i]=b;}for(let j=0;j<256&&pos<out.length;j++,pos+=8){const x=rr[reverse?255-j:j];little?out.writeBigUInt64LE(x,pos):out.writeBigUInt64BE(x,pos);}}
 return out.subarray(0,size);
}
