const { GAME } = require('./js/scenes.js'); const fs=require('fs');
const S=GAME.scenes; const E={};
const add=(a,b,t)=>{const k=a+'>'+b;(E[k]=E[k]||{a,b,t:[]}).t.push(t);};
const short=(l)=>l.split(/\s{2,}/)[0].replace(/"/g,'\\"');
for(const [id,s] of Object.entries(S)){
 if(s.type==='branch') s.branch.forEach(b=>add(id,b.next,b.when?'기력 0~1':'그 외'));
 else if(s.type==='map') GAME.map.houses.forEach(h=>add(id,h.scene,h.name));
 else if(s.type==='minigame'){add(id,s.success.next,'성공(4개↑)');add(id,s.fail.next,'실패');}
 else if(s.choices) s.choices.forEach((c,i)=>{(c.outcomes||[c]).forEach(o=>add(id,o.next,(i+1)+'. '+short(c.label)));});
 else if(s.next) add(id,s.next,'계속');
}
const img=(id)=>fs.existsSync(`shots/${id}__main.png`)?`shots/thumb_${id}.png`:null;
const sh=require('child_process');
let dot='digraph G{rankdir=LR;bgcolor="#14121f";nodesep=0.5;ranksep=1.4;node[shape=plain,fontname="Noto Sans CJK KR",fontcolor="#eeeeee"];edge[fontname="Noto Sans CJK KR",fontsize=13,fontcolor="#ffd9a3",color="#8a86b2"];\n';
const files={village_map:'village_map__m0',opt_wood_game:'opt_wood_game__run'};
for(const [id,s] of Object.entries(S)){
 if(s.type==='branch'){dot+=`${id}[shape=diamond,style=filled,fillcolor="#3a3560",label="4장 끝\\n기력 0~1이면\\n쓰러진 채 발견"];\n`;continue;}
 const f=files[id]||id+'__main';
 sh.execSync(`python3 -c "from PIL import Image;Image.open('shots/${f}.png').convert('RGB').resize((480,270)).save('shots/thumb_${id}.png')"`);
 dot+=`${id}[label=<<table border="2" color="${s.type==='ending'?'#ffd9a3':'#5a5490'}" cellborder="0" cellspacing="0" cellpadding="4" bgcolor="#1d1a30"><tr><td><img src="shots/thumb_${id}.png"/></td></tr><tr><td><font point-size="15">${s.chapter}</font></td></tr></table>>];\n`;
}
for(const e of Object.values(E)){
 const t=e.t.length>3&&e.b==='village_map'?'모든 선택':e.t.join('\\n');
 dot+=`${e.a}->${e.b}[label="${t}"];\n`;
}
dot+='}';fs.writeFileSync('flow.dot',dot);
