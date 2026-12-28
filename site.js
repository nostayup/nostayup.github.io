'use strict';
const one = (query, root = document) => root.querySelector(query);
const all = (query, root = document) => Array.from(root.querySelectorAll(query));
const menu = one('#menu'), nav = one('#nav'), links = all('#nav a');
const sections = links.map(link => one(link.hash));
const language = one('#language');
let english = false;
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
  hero: {
    title:['立交点云示意','Illustration of a multilayer interchange'],
    note:['这张 AI 生成的示意图用青绿色标出高架道路，用蓝色标出下层道路。项目实测画面见效果演示。','In this AI-generated illustration, mint lines trace the elevated roadway and blue lines trace the road below. The demos show project footage.'],
    image:'hero.webp'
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
function openMedia(name, rotation=0) {
  const item=media[name];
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
    video.setAttribute('aria-label',t(...item.title));
    stage.append(video);
    viewer.showModal();
    video.play().catch(()=>{ /* Native controls remain available. */ });
  } else {
    angle=rotation;
    still=new Image();
    still.alt=t(...item.note);
    still.onload=redraw;
    still.src=item.image;
    stage.append(still);
    viewer.showModal();
    setZoom(1);
  }
}
all('[data-open]').forEach(btn=>{btn.onclick=()=>openMedia(btn.dataset.open);});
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

const steps=all('[data-step]'), visual=one('#visual'), figure=one('#method-image');
const compact=matchMedia('(max-width:720px)');
const examples=[['height','flyover'],['handoff','overlap'],['intersection','intersection','intersection','intersection']];
let step=0, option=0;
function placeVisual() {
  const destination=compact.matches ? steps[step].closest('.step') : one('.method-layout');
  if (visual.parentNode!==destination) destination.append(visual);
}
function updateImage() {
  const name=examples[step][option], item=media[name];
  const rotation=step===2 ? -90*option : 0;
  if(figure.getAttribute('src')!==item.image) figure.src=item.image;
  figure.alt=t(...item.note);
  figure.style.transform='rotate('+rotation+'deg) scale('+(rotation%180===0?1:.83)+')';
  one('#inspect').onclick=()=>openMedia(name,rotation);
  all('#visual-actions button').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===option)));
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
    const button=document.createElement('button');
    button.textContent=step===2 ? i*90+'°' : t(...media[name].title);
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
compact.addEventListener('change',placeVisual);
window.addEventListener('resize',()=>{markSection();redraw();if(innerWidth>800)toggleMenu(false);});

const translations = [
  ...all('[data-en]').map(el=>[el,null,el.textContent,el.dataset.en]),
  ...all('[data-label]').map(el=>[el,'aria-label',el.getAttribute('aria-label'),el.dataset.label]),
  ...all('[data-alt]').map(el=>[el,'alt',el.alt,el.dataset.alt])
];
function renderLanguage() {
  document.documentElement.lang=t('zh-CN','en');
  document.title=t('道路边界感知 · Erlong Li','Road Boundary Perception · Erlong Li');
  one('span',language).textContent=t('EN','中文');
  language.title=t('English','中文');
  language.setAttribute('aria-label',t('Switch to English','切换到中文'));
  translations.forEach(([el,attribute,zh,en])=>{
    if(attribute) el.setAttribute(attribute,t(zh,en));
    else el.textContent=t(zh,en);
  });
  renderMethod(); markSection();
}
language.onclick=()=>{
  const active=sections.find(s=>s.id===one('[aria-current]',nav)?.hash.slice(1));
  const anchor=active?.getBoundingClientRect().top;
  english=!english;
  try{localStorage.setItem('portfolio-language',t('zh','en'));}catch{}
  renderLanguage();
  if(active && active!==sections[0]) window.scrollBy({top:active.getBoundingClientRect().top-anchor,behavior:'instant'});
};
try{english=localStorage.getItem('portfolio-language')==='en';}catch{}
renderLanguage();
