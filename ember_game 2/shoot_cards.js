const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1850,height:1000}});
await p.goto('file://'+process.cwd()+'/board.html');await p.waitForTimeout(800);
fs.mkdirSync('cards',{recursive:true});
const n=await p.evaluate(()=>document.querySelectorAll('.card').length);
for(let i=1;i<=n;i++){await p.locator('#c'+i).screenshot({path:`cards/${String(i).padStart(2,'0')}.png`});}
console.log(n);await b.close();})();
