const {chromium}=require('playwright');const {spawn}=require('child_process');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file:///home/user/montage/news/render_v2.html');await p.waitForTimeout(1500);
const dur=await p.evaluate(()=>window.META.dur),fps=30,n=Math.round(dur*fps);
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-i','-','-c:v','libx264','-crf','12','-preset','slow','-tune','animation','-pix_fmt','yuv420p','news_v2_silent.mp4']);
for(let i=0;i<n;i++){await p.evaluate(t=>window.render(t),i/fps);const buf=await p.screenshot({type:'jpeg',quality:92});ff.stdin.write(buf);}
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();console.log('frames',n);})();
