'use strict';
const one = (query, root = document) => root.querySelector(query);
const all = (query, root = document) => Array.from(root.querySelectorAll(query));
const menu = one('#menu'), nav = one('#nav'), links = all('#nav a[href^="#"]');
const isCase=document.body.classList.contains('case');
if (!isCase && ['#method','#sequence','#walkthrough','#demos','#design','#retry','#training','#prompt'].includes(location.hash)) {
  location.replace('vlm.html' + location.search + location.hash);
}
const sections = links.map(link => one(link.hash));
const language = one('#language');
let english = false;
try {english=localStorage.getItem('portfolio-language')==='en';} catch {}
const t = (zh, en) => english ? en : zh;

function toggleMenu(show) {
  nav.classList.toggle('open', show);
  menu.setAttribute('aria-expanded', String(show));
}
menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false); menu.focus();
  }
});
function markSection() {
  const current = Math.ceil(window.scrollY + innerHeight) >= document.documentElement.scrollHeight - 3
    ? sections.at(-1)
    : sections.filter(section => section.getBoundingClientRect().top <= Math.max(innerHeight * .34, 100)).at(-1) || sections[0];
  for (const link of links) {
    if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', markSection, {passive:true});

const projects=window.portfolioProjects || [];
let field, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
function motionState(){
  const btn=one('#motion');
  const label=paused?t('播放粒子动画','Play particle animation'):t('暂停粒子动画','Pause particle animation');
  btn.setAttribute('aria-label',label);btn.title=label;
  one('use',btn).setAttribute('href',paused?'#play':'#pause');
}
if (!isCase && window.startField) {
  const canvas=one('#field');
  try {
    field=window.startField(canvas);
    if(canvas.dataset.rendered) {
      one('#motion').hidden=false;
      one('#motion').onclick=()=>{paused=!paused;paused?field.pause():field.play();motionState()};
    }
  }catch{ /* The static frame remains visible when WebGL is unavailable. */ }
}
function renderProjects(){
  const list=one('#catalog'); list.replaceChildren();
  const demo=projects.find(p=>p.walkthrough);
  one('#featured-demo').hidden=!demo;
  if(demo)one('#featured-demo').href=demo.architecture||demo.walkthrough;
  for(const project of projects){
    const card=document.createElement('article');
    card.className='project';
    card.id=project.id;
    card.innerHTML='<a class="cover" tabindex="-1" aria-hidden="true"><img loading="lazy" alt=""><span class="watch"><svg><use href="#play"/></svg></span></a>'+
      '<div class="project-info"><div class="byline"><span></span><time></time></div><h3><a></a></h3><p></p><div class="tags"></div><div class="work-links"></div></div>';
    const cover=one('.cover',card);
    cover.href=project.architecture||project.walkthrough||project.page;
    one('.watch',cover).hidden=!project.walkthrough;
    const img=one('img',card);
    img.src=project.cover;img.alt=t(...project.alt);
    one('.byline span',card).textContent=project.category;
    one('time',card).textContent=project.date;
    const title=one('h3 a',card);
    title.textContent=t(...project.name);title.href=project.page;
    one('p',card).textContent=t(...project.summary);
    for(const tag of project.tags){
      const item=document.createElement('span');item.textContent=t(...tag);one('.tags',card).append(item);
    }
    const links=one('.work-links',card);
    function link(href,name,icon){
      const a=document.createElement('a');a.href=href;
      a.innerHTML='<svg><use href="#'+icon+'"/></svg>';
      a.append(document.createTextNode(name));links.append(a);
    }
    link(project.page,t('项目详解','Case study'),'layers');
    if(project.walkthrough)link(project.walkthrough,t('播放流程','Walkthrough'),'play');
    list.append(card);
  }
}

const media = {
  junction: {
    title:['遮挡路段的边界衔接','Tracing past an occlusion'],
    note:['先看路口右侧断开的线段。黄色方框逐块向右移动，模型以相邻图块传来的交点为提示，沿着路缘继续描线。','Look for the gap to the right of the junction. As the yellow window moves, the model uses points passed from the previous tile to keep tracing the curb.'],
    video:'junction.mp4', poster:'junction.jpg'
  },
  ramp: {
    title:['立交匝道的分层推理','Separating a ramp from the main road'],
    note:['注意直行主路和弯曲匝道交叉的位置。相邻图块逐步补全轮廓，最后隐藏点云，单独查看各层的边界线。','Watch where the through road crosses the curved ramp. The system traces the two levels tile by tile, then hides the point cloud to show the contours.'],
    video:'ramp.mp4', poster:'ramp.jpg'
  },
  april:{
    title:['整幅路网的矢量边界','Vector boundaries for a full map tile'],
    note:['放大路口，沿边界检查断点和错位。图中展示的是项目早期版本的提取结果。','Zoom into a junction to inspect gaps and misalignments. These contours come from an early version of the project.'],
    image:'april.webp'
  },
  height:{
    title:['分层视图','Separate levels'],image:'height.webp',
    note:['蓝框覆盖上层道路，黄框覆盖下层道路。两组图块在平面上相交，但高度不同。','Blue tiles follow the upper road and yellow tiles the lower road. Their footprints overlap at different elevations.']
  },
  flyover:{
    title:['俯视投影','Top-down view'],image:'flyover.webp',
    note:['黄色区域横跨两层道路。仅凭平面上的交叉关系，无法确定路面是否相连。','The yellow region covers both roads. The crossing in this view alone cannot establish a connection.']
  },
  overlap:{
    title:['重叠区域','Overlapping area'],image:'overlap.webp',
    note:['黄色方框是待推理图块，左侧已识别的两条边界线延伸到方框内。','The yellow square marks the next tile. Two contours from the left extend into the overlap.']
  },
  handoff:{
    title:['交点提示','Prompt points'],image:'handoff.webp',
    note:['两个橙色交点告诉模型从哪里接着画。模型根据当前图像决定边界如何转弯。','The orange dots tell the model where to pick up the contour. The current tile determines where it bends.']
  },
  intersection:{
    title:['旋转视角示意','Rotation preview'],image:'intersection.webp',
    note:['这里用同一张项目图演示四种输入方向。实际推理会将各方向的预测结果转回原坐标系再比较。','These four orientations use the same project image. At inference time, the four predictions are mapped back to the original coordinates for comparison.']
  }
};

const viewer = one('#viewer'), stage = one('#stage'), controls = one('.zoom-controls');
const less = one('#less'), more = one('#more'), reset = one('#reset');
let zoom = 1, x = 0, y = 0, angle = 0, still;
let fingers = new Map(), gesture;
function redraw() {
  if (!still) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  const ratio = still.naturalWidth / still.naturalHeight || 1;
  const r = angle % 180 === 0 ? ratio : 1 / ratio;
  const shownW = Math.min(w, h*r), shownH = shownW/r;
  const fit = angle % 180 === 0 ? 1 : shownH / Math.min(w, h*ratio);
  const limitX = Math.max(0, (shownW*zoom - w)/2);
  const limitY = Math.max(0, (shownH*zoom - h)/2);
  x = Math.max(-limitX, Math.min(x,limitX));
  y = Math.max(-limitY, Math.min(y,limitY));
  still.style.transform = 'translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+zoom*fit+')';
  stage.style.cursor = zoom > 1 ? 'grab' : 'zoom-in';
  reset.textContent = Math.round(zoom*100)+'%';
  less.disabled = zoom <= 1; more.disabled = zoom >= 5;
}
function setZoom(value) {
  zoom = Math.max(1, Math.min(value, 5));
  if (zoom === 1) x = y = 0;
  redraw();
}
if(viewer){
less.onclick = () => setZoom(zoom/1.5);
more.onclick = () => setZoom(zoom*1.5);
reset.onclick = () => setZoom(1);
function beginGesture() {
  const [a,b] = fingers.values();
  gesture = a && {x, y, zoom, startX:a.clientX, startY:a.clientY, distance:b ? Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY) : 0};
}
stage.onpointerdown = event => {
  if (!still) return;
  stage.setPointerCapture(event.pointerId);
  fingers.set(event.pointerId,event);
  beginGesture();
};
stage.onpointermove = event => {
  if (!gesture || !fingers.has(event.pointerId)) return;
  fingers.set(event.pointerId, event);
  const [a,b] = fingers.values();
  if (b && gesture.distance) setZoom(gesture.zoom * Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY) / gesture.distance);
  else {
    x = gesture.x + a.clientX - gesture.startX;
    y = gesture.y + a.clientY - gesture.startY;
    redraw();
  }
};
stage.onpointerup = stage.onpointercancel = event => {
  if (gesture && fingers.size === 1 && zoom === 1 && event.type === 'pointerup' && event.pointerType === 'mouse' && Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)<4) setZoom(2);
  fingers.delete(event.pointerId); beginGesture();
};
stage.addEventListener('wheel', event => {
  if (still) {event.preventDefault();setZoom(zoom*Math.exp(-event.deltaY*.002));}
}, {passive:false});
}
function openMedia(name, rotation=0) {
  const item=media[name];
  viewer.classList.toggle('diagram',Boolean(architectureItems[name]));
  viewer.classList.toggle('tokens',name==='model');
  one('#viewer-title').textContent=t(...item.title);
  one('#caption').textContent=t(...item.note);
  controls.hidden = !!item.video;
  stage.classList.toggle('still',!!item.image);
  stage.replaceChildren();
  if (item.video) {
    stage.style.cursor='auto';
    const video=document.createElement('video');
    video.src=item.video;
    video.poster=item.poster;
    video.controls=true; video.playsInline=true; video.muted=true;
    video.defaultPlaybackRate=.5;video.playbackRate=.5;
    video.setAttribute('aria-label',t(...item.title));
    stage.append(video);
    viewer.showModal();
    video.play().catch(()=>{ /* Native controls remain available. */ });
  } else {
    angle=rotation;
    still=new Image();
    still.alt=t(...item.note);
    const loaded=still;
    still.onload=()=>{
      if(still!==loaded)return;
      if(!item.focus){redraw();return}
      const [cx,cy,w,h]=item.focus;
      const unit=Math.min(stage.clientWidth/774,stage.clientHeight/624);
      zoom=Math.max(1,Math.min(5,stage.clientWidth/(w*unit),stage.clientHeight/(h*unit)));
      x=(374-cx)*unit*zoom;y=(405-cy)*unit*zoom;
      redraw();
    };
    still.src=item.image;
    stage.append(still);
    viewer.showModal();
    setZoom(1);
  }
}
all('[data-open]').forEach(btn=>{btn.onclick=()=>openMedia(btn.dataset.open);});
if(viewer){
one('#dismiss').onclick=()=>viewer.close();
viewer.addEventListener('click',event=>{
  if(event.target!==viewer) return;
  const box=viewer.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom) viewer.close();
});
viewer.onclose=()=>{
  one('video',stage)?.pause();
  still=null; stage.replaceChildren(); fingers.clear(); gesture=null;
};

}
const architectureItems = {
  architecture: {
    title:['序列化推理架构','Sequential inference architecture'],
    note:['输入交点与输出端点用相同颜色标记。右侧回路传递已采纳的结果，底部是二阶段修复设计。','Matching colors link input points to output endpoints. The right loop passes accepted results forward. The lower branch shows the proposed second-stage repair.']
  },
  adjacency: {
    focus:[411,182,397,90], title:['01　从高程到邻接关系','01　Building the queue'],
    note:['扫描周围的八个方向，在重叠区用数字高程模型（DEM）比较路面高度。俯视图中交叉的两层道路由此分开。','Sample the digital elevation model (DEM) in overlaps with the eight surrounding positions. This separates vertically distinct surfaces that cross in a top-down view.']
  },
  model: {
    title:['02　两组提示，两条序列','02　Two prompts, two sequences'],
    note:['灰色代表图像，红色代表任务指令。两种黄色分别标记交点，绿色表示后续生成的坐标。图示强调端点对应关系，实际输出还包含线段间的连接信息。','Gray marks the image and red the instruction. Two shades of yellow trace each prompt to a contour endpoint. Green marks generated coordinates. The output also carries links between segments.']
  },
  selection: {
    focus:[412,535,403,154],title:['03　候选筛选与回写','03　Selection and feedback'],
    note:['模型置信度是候选信息之一。实际选择还要比较轮廓有效性、形状一致性与面积，并逐点检查接缝。','Model confidence accompanies the candidates. Geometry, shape agreement and area guide selection. Each prompt is also checked against the predicted endpoints.']
  },
  repair: {
    focus:[411,666,400,97],title:['04　二阶段修复设计','04　Proposed second-stage repair'],
    note:['图中保留了批量修复的设计。当前推理已支持撤回邻图裁剪，并在满足条件时去掉坐标提示重试。','This branch describes the batch repair design. Current inference supports rollback and conditional retries without point prompts.']
  }
};
for(const item of Object.values(architectureItems)){
  Object.defineProperty(item,'image',{get(){return item===architectureItems.model?t('tokens.svg','tokens-en.svg'):t('architecture.svg','architecture-en.svg')}});
}
Object.assign(media,architectureItems);
const diagram=one('#architecture');
const cloud=isCase&&window.CloudDemo?window.CloudDemo.mount(openMedia):null;
let part=0;

// A small synthetic polygon illustrates how segment links work.
const exampleBoundary = [
  {id:0,type:1,geometry:[[32,84],[100,42],[196,34],[308,66]],next_id:2},
  {id:2,type:2,geometry:[[308,66],[308,132]],next_id:1},
  {id:1,type:1,geometry:[[308,132],[196,104],[120,110],[32,148]],next_id:3},
  {id:3,type:2,geometry:[[32,148],[32,84]],next_id:0}
];
const coords=points=>points.map(p=>p.join(',')).join(' ');
const pickSegment=i=>{part=i;renderSequence()};
if(isCase){
  const chain=one('#order');
  exampleBoundary.forEach((seg,i)=>{
    const b=document.createElement('button');
    b.textContent='id '+seg.id;
    b.onclick=()=>pickSegment(i);
    chain.append(b);
    chain.insertAdjacentHTML('beforeend','<span aria-hidden="true">'+(i===3?'↩':'→')+'</span>');
  });
}
function renderSequence(){
  const seg=exampleBoundary[part];
  const next=exampleBoundary.findIndex(item=>item.id===seg.next_id);
  all('#order button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===part)));
  one('#seq-name').textContent=t('当前段','Segment')+'  '+seg.id+'  →  '+seg.next_id;
  const outline=exampleBoundary.flatMap(b=>b.geometry);
  const dots=seg.geometry.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4.6" fill="'+(i===0?'#ffbc42':'white')+'" stroke="#1855ed" stroke-width="2.4"/>').join('');
  const names=[[0,167,20],[2,323,102],[1,173,130],[3,17,119]].map(([id,x,y])=>'<text x="'+x+'" y="'+y+'" fill="'+(seg.id===id?'#1855ed':'#495d79')+'" font-size="12" font-weight="600" text-anchor="middle">'+id+'</text>').join('');
  one('#segments').innerHTML='<polygon fill="#e6efffaf" stroke="#96aac8" stroke-width="2" points="'+coords(outline)+'"/><polyline fill="none" stroke="#1855ed" stroke-width="4" points="'+coords(seg.geometry)+'"/>'+dots+names;
  const lines=['{','  "id": '+seg.id+',  "type": '+seg.type+',','  "geometry": ['];
  seg.geometry.forEach((p,i)=>{if(i%2===0)lines.push('    '+seg.geometry.slice(i,i+2).map(([a,b])=>'['+a+', '+b+']').join(', ')+(i+2<seg.geometry.length?',':''))});
  lines.push('  ],','  "next_id": '+seg.next_id,'}');
  one('#code-example').textContent=lines.join('\n');
  const jump=one('#next-segment');
  jump.textContent=next?t('沿 next_id 查看下一段','Follow next_id')+'  →  '+seg.next_id:t('闭环，回到第 0 段 ↩','Close loop at segment 0 ↩');
  jump.onclick=()=>pickSegment(next);
}

const steps=all('[data-step]'), visual=one('#visual'), figure=one('#method-image');
const compact=matchMedia('(max-width:720px)');
const examples=[['handoff','overlap'],['original','shifted'],Array(4).fill('intersection'),['rollback']];
const pipeline=isCase ? window.startPipeline() : null;
let step=0, option=0;
function placeVisual() {
  const destination=compact.matches ? steps[step].closest('.step') : one('.method-layout');
  if (visual.parentNode!==destination) destination.append(visual);
}
function updateImage() {
  const name=examples[step][option], item=media[name];
  const demo=one('#training-demo');
  const illustration=step===1||step===3;
  demo.hidden=!illustration;figure.hidden=illustration;one('#inspect').hidden=illustration;
  all('#visual-actions button').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===option)));
  if(illustration){
    const ctx=demo.getContext('2d');ctx.setTransform(demo.width/700,0,0,demo.height/376,0,0);
    if(step===1) {
      InferenceArt.training(ctx,option!==0,english);
      demo.setAttribute('aria-label',option?t('提示变为 P′，目标序列起点同步变更','Prompt and first output point shift together'):t('提示点和目标序列起点同为 P','Prompt P matches the first output point'));
    }else{
      InferenceArt.frame(ctx,{},4,.83,true,english);
      demo.setAttribute('aria-label',t('上侧端点与提示点不匹配','The upper endpoint misses its prompt'));
    }
    return;
  }
  const rotation=step===2 ? -90*option : 0;
  if(figure.getAttribute('src')!==item.image) figure.src=item.image;
  figure.alt=t(...item.note);
  figure.style.transform='rotate('+rotation+'deg) scale('+(rotation%180===0?1:.83)+')';
  one('#inspect').onclick=()=>openMedia(name,rotation);
}
function renderMethod() {
  steps.forEach((button,i)=>{
    button.setAttribute('aria-expanded',String(i===step));
    one('#explain-'+i).hidden=i!==step;
    one('svg:last-child use', button).setAttribute('href',i===step?'#minus':'#plus');
  });
  placeVisual();
  const row=one('#visual-actions');
  row.replaceChildren();
  examples[step].forEach((name,i)=>{
    if(step===3){
      const link=document.createElement('a');
      link.href='#retry';link.className='demo-link';
      link.textContent=t('播放异常回退流程','Watch a retry');row.append(link);return;
    }
    const button=document.createElement('button');
    button.textContent=step===2 ? i*90+'°' : step===1 ? (i?t('扰动后','Shifted'):t('原始标注','Original')) : t(...media[name].title);
    button.onclick=()=>{option=i;updateImage();};
    row.append(button);
  });
  updateImage();
}
steps.forEach((button,i)=>{
  button.onclick=()=>{
    if (step===i) return;
    step=i; option=0; renderMethod();
    if (compact.matches && (button.getBoundingClientRect().top<72 || button.getBoundingClientRect().top>innerHeight*.35)) {
      button.scrollIntoView({block:'start'});
    }
  };
});
if(isCase)compact.addEventListener('change',placeVisual);
function openDecision(){
  const id=location.hash.slice(1);
  const n=steps.findIndex(btn=>btn.closest('.step').id===id);
  if(n<0)return;
  step=n;option=0;renderMethod();
  requestAnimationFrame(()=>steps[n].scrollIntoView({block:'start',behavior:'instant'}));
}
if(isCase)window.addEventListener('hashchange',openDecision);
window.addEventListener('resize',()=>{markSection();redraw();if(innerWidth>800)toggleMenu(false);});

const translations = [
  ...all('[data-en]').map(el=>[el,null,el.textContent,el.dataset.en]),
  ...all('[data-label]').map(el=>[el,'aria-label',el.getAttribute('aria-label'),el.dataset.label]),
  ...all('[data-alt]').map(el=>[el,'alt',el.alt,el.dataset.alt])
];
function renderLanguage() {
  document.documentElement.lang=t('zh-CN','en');
  document.title=isCase?t('VLM 跨图序列化识别 · Erlong Li','Sequential recognition with VLMs · Erlong Li'):t('Erlong Li · 多模态算法与推理系统','Erlong Li · Multimodal AI & Inference Systems');
  one('span',language).textContent=t('EN','中文');
  language.title=t('English','中文');
  language.setAttribute('aria-label',t('Switch to English','切换到中文'));
  translations.forEach(([el,attribute,zh,en])=>{
    if(attribute) el.setAttribute(attribute,t(zh,en));
    else el.textContent=t(zh,en);
  });
  if(isCase){
    const url=media.architecture.image;
    if(diagram.getAttribute('src')!==url)diagram.src=url;
    cloud?.localize(english);
    renderSequence();renderMethod();pipeline.localize(english);
  }
  else {renderProjects();motionState();}
  markSection();
}
language.onclick=()=>{
  const active=sections.find(s=>s.id===one('[aria-current]',nav)?.hash.slice(1));
  const anchor=active?.getBoundingClientRect().top;
  english=!english;
  try{localStorage.setItem('portfolio-language',t('zh','en'));}catch{}
  renderLanguage();
  if(active && active!==sections[0]) window.scrollBy({top:active.getBoundingClientRect().top-anchor,behavior:'instant'});
};
renderLanguage();
if(isCase)openDecision();

// The same visibility choice applies to loss and to confidence density.
if(isCase && one('#experiment')){
  const plot=one('#experiment'),switches=all('[data-series]');
  const showSeries=(b,on)=>{
    b.setAttribute('aria-pressed',String(on));
    plot.classList.toggle('off-'+b.dataset.series,!on);
  };
  switches.forEach((b,i)=>b.onclick=()=>{
    const shown=b.getAttribute('aria-pressed')==='true';
    showSeries(b,!shown);
    if(shown)showSeries(switches[1-i],true);
  });
  const states=all('[data-risk]'),model=one('#risk-model'),notes=all('.risk-reading>div');
  states.forEach((b,i)=>b.onclick=()=>{
    model.dataset.view=i;
    states.forEach((control,j)=>{
      control.setAttribute('aria-pressed',String(i===j));
      notes[j].hidden=i!==j;
    });
  });
}

// Keep A fixed in tile coordinates. B slides by (1 − overlap) × W.
// The shape is illustrative, independent of the two measured plots below.
if(isCase && one('#principle')){
  const buttons=all('[data-overlap]'),captions=all('[data-case]');
  const move=(node,x,y=0)=>node.setAttribute('transform','translate('+x+' '+y+')');
  const curve=x=>120-44*Math.sin((x-120)/72);
  const segment=(a,b)=>{
    let path='M'+a+' '+curve(a);
    for(let x=a+4;x<b;x+=4)path+='L'+x+' '+curve(x);
    return path+'L'+b+' '+curve(b);
  };
  let offset=120,animation=0;
  function drawOverlap(x){
    offset=x;
    move(one('#ratio-layout'),128-x/2,34);
    move(one('#tile-b'),x);
    move(one('#ratio-p'),x,curve(x));
    one('#overlap-field').setAttribute('width',240+x);
    one('#trace-a').setAttribute('d',segment(0,x));
    one('#trace-b').setAttribute('d',segment(x,x+240));
    one('#trace-shadow').setAttribute('d',segment(0,x+240));
    one('#overlap-rule').setAttribute('d','M'+x+' 248V257H240V248');
    one('#overlap-width').setAttribute('x',(x+240)/2);
  }
  buttons.forEach(btn=>btn.onclick=()=>{
    const choice=btn.dataset.overlap;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    captions.forEach(c=>c.hidden=c.dataset.case!==choice);
    const from=offset,to=240*(1-Number(choice)/100);
    const start=performance.now();
    cancelAnimationFrame(animation);
    one('#overlap-width').textContent=({25:'W / 4',50:'W / 2',75:'3W / 4'})[choice];
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||to===from)return drawOverlap(to);
    const slide=now=>{
      const t=Math.max(0,Math.min(1,(now-start)/440));
      drawOverlap(from+(to-from)*t*t*(3-2*t));
      if(t<1)animation=requestAnimationFrame(slide);
    };
    animation=requestAnimationFrame(slide);
  });
  drawOverlap(offset);
}
