import {useRef,useEffect} from 'react';
export function OctopusScene({img,onEnd}:{img:HTMLImageElement;onEnd:()=>void}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    let frame=0;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d', {willReadFrequently:true})!;
      const w = 960, h = 540;
      ctx.drawImage(img,0,0,w,h);
      const original = ctx.getImageData(0,0,w,h);
      const pixels = original.data;
      const output = ctx.getImageData(0,0,w,h);
      const dst = output.data;
      const clamp = (n:number) => Math.min(1, Math.max(0,n));
      const smooth = (n:number) => {const u=clamp(n); return u*u*(3-2*u)};
      const points:number[] = [];

        // Keep the eye, crab and surrounding reef in their original colours.
        ctx.clearRect(0,0,w,h);
        ctx.save();
        ctx.scale(2,2);
        ctx.fill(new Path2D('M130 85 C131 46 192 47 209 91 Q223 87 223 119 Q236 146 249 114 C263 94 231 87 257 78 C274 74 275 99 261 95 Q269 81 256 88 Q274 131 236 142 C260 146 266 94 296 104 Q308 107 308 128 Q335 122 326 139 Q320 146 300 135 Q299 105 282 120 Q260 148 250 151 Q257 175 291 164 C317 157 329 201 300 198 Q287 195 302 181 Q298 195 307 186 Q311 170 285 180 Q257 190 233 166 Q225 163 222 183 L207 212 Q207 227 225 217 Q211 218 219 207 C235 197 244 231 211 232 Q184 231 197 188 Q200 164 188 176 Q173 215 143 199 Q118 184 123 208 Q136 216 131 202 Q151 219 127 220 C100 216 112 168 148 185 Q168 196 173 165 Q111 192 117 128 Q115 110 106 122 Q116 121 110 129 C88 132 102 95 122 110 Q134 116 129 146 Q152 157 176 127 L170 122 Q134 119 130 85 Z'));
        ctx.globalCompositeOperation='destination-out';
        ctx.beginPath();ctx.ellipse(191,109,7,8,0,0,7);ctx.fill();
        ctx.restore();
        const mask=ctx.getImageData(0,0,w,h).data;
        for(let i=0;i<mask.length;i+=4){
          if(!mask[i+3]) continue;
          const x=i/4%w, y=Math.floor(i/4/w);
          const rock=4*((290+y%40)*w+650+x%58);
          const light=.3*pixels[i]+.55*pixels[i+1]+.15*pixels[i+2];
          const grain=(pixels[rock+1]-110)*.52+10*Math.sin(x*.42+Math.sin(y*.33));
          const level=light*.82+grain+12;
          points.push(i, (x-165)/780 + .04*Math.sin(y*.12),level+9,level+3,level-19);
        }
      const start=performance.now();
      let last=-100;
      function draw(now:number){
        if(now-start>=4600){onEnd();return;}
        frame=requestAnimationFrame(draw);
        if(now-last<40)return;
        last=now;
        const t=(now-start)/4600;
        const progress=smooth(t/.72)*(1-smooth((t-.86)/.14));
        for(let k=0;k<points.length;k+=5){
          const i=points[k];

            const amount=smooth((progress-points[k+1])/.32);
            for(let c=0;c<3;c++)dst[i+c]=pixels[i+c]+amount*(points[k+2+c]-pixels[i+c]);

        }
        ctx.putImageData(output,0,0);
        ctx.strokeStyle='rgba(225,255,255,.65)';
        for(let b=0;b<10;b++){
          const phase=(t+b*.31)%1;
          ctx.globalAlpha=Math.sin(phase*Math.PI);
          ctx.beginPath();
          ctx.arc(455+Math.sin(b*32+phase*6)*34,295-phase*270,2+b%5,0,7);
          ctx.stroke();
        }
        ctx.globalAlpha=1;
      }
      draw(start);
    return ()=>cancelAnimationFrame(frame);
  },[img,onEnd]);
  return <canvas ref={ref} width={960} height={540} className="absolute inset-0 h-full w-full object-cover"/>;
}
