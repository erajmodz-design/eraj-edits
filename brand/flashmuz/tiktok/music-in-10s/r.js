const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+process.cwd()+'/tt.html');await p.waitForTimeout(700);
for(let i=0;i<5;i++){await (await p.$('#s'+i)).screenshot({path:`slide-${i+1}.png`});}
await b.close();})();
