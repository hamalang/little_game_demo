const catalog=[['🍎','水果'],['🥕','蔬菜'],['🧸','玩具'],['🍋','水果'],['🪁','玩具'],['🥦','蔬菜'],['🍓','水果'],['🧩','玩具'],['🥒','蔬菜']];
let items=[], picked=null, score=0;
const $=s=>document.querySelector(s); const itemsEl=$('#items'), binsEl=$('#bins'), notice=$('#notice');
function shuffle(a){return [...a].sort(()=>Math.random()-.5)}
function draw(){itemsEl.replaceChildren(); items.forEach((it,i)=>{const b=document.createElement('button');b.className='item';b.textContent=it[0];b.dataset.picked=picked===i;b.title=it[1];b.onclick=()=>{picked=i;notice.textContent='把 '+it[0]+' 放进“'+it[1]+'”货架。';draw()};itemsEl.append(b)});binsEl.replaceChildren();['水果','蔬菜','玩具'].forEach(name=>{const b=document.createElement('button');b.className='bin';b.textContent=name+' 货架';b.onclick=()=>place(name);binsEl.append(b)});$('#score').textContent=score;$('#left').textContent=items.length}
function place(name){if(picked===null){notice.textContent='先点选一个物件。';return}if(items[picked][1]!==name){score=Math.max(0,score-1);notice.textContent='分类不对，暂存位被占用了一次。';return}items.splice(picked,1);score+=10;picked=null;notice.textContent=items.length?'整理正确，继续保持顺序。':'房间清空！点击“重新开始”再挑战一轮。';draw()}
function start(){items=shuffle(catalog);picked=null;score=0;notice.textContent='先观察颜色和图标，再安排点击顺序。';draw()}
$('#restart').onclick=start;start();