const { chromium } = require('playwright'); const { spawn } = require('child_process');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--allow-file-access-from-files']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+process.cwd()+'/viz.html');await p.waitForFunction(()=>ready,null,{timeout:30000});
const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-i','track.mp3','-map','0:v','-map','1:a',
 '-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart','flashmuz_bop.mp4'],{stdio:['pipe','inherit','inherit']});
const N=Math.round(60.1*30); const t0=Date.now();
for(let i=0;i<N;i++){const d=await p.evaluate(t=>{renderFrame(t);return document.getElementById('c').toDataURL('image/jpeg',0.92)},i/30);
 const ok=ff.stdin.write(Buffer.from(d.split(',')[1],'base64')); if(!ok) await new Promise(r=>ff.stdin.once('drain',r));
 if(i%300==0) console.log('frame',i,Math.round((Date.now()-t0)/1000)+'s');}
ff.stdin.end(); await new Promise(r=>ff.on('close',r)); await b.close(); console.log('done',Math.round((Date.now()-t0)/1000)+'s');})();
