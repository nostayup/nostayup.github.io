(function(root) {
  const stages = [
    {
      short:['筛选邻图','Context'],icon:'grid',code:'Context',
      title:['哪些图可以共享上下文？','Which tiles share context?'],
      text:['先比较重叠区域的高程。桥上与桥下在俯视图里相交，系统只从共享同一路面的邻图提取线索。','A bridge can cross a road without meeting it. Elevation samples in the overlap help select tiles that share a surface.'],
      key:['输入','Input'],value:['强度图 + 高度图 + 邻图关系','Intensity + height + neighbors']
    },{
      short:['提取提示','Prompt'],icon:'node',code:'Prompt',
      title:['用交点提示轮廓起点','Use intersections as anchors'],
      text:['截取已采纳的轮廓与当前图块边缘的交点。把橙色点的坐标写入提示，后面的形状留给当前图像决定。','The orange points mark where an accepted contour meets the next tile. Their coordinates guide the start. The current image determines the rest.'],
      key:['坐标提示','Point prompt'],value:['P₁ (x₁, y₁)  ·  P₂ (x₂, y₂)','P₁ (x₁, y₁)  ·  P₂ (x₂, y₂)']
    },{
      short:['VLM 生成','Generate'],icon:'layers',code:'Generation',
      title:['把轮廓识别变成序列生成','Generate a sequence of coordinates'],
      text:['图像和指令后接两组坐标提示。黄色标记交点，绿色标记后续坐标。每组交点对应一条边界的端点，折线由有序坐标组成。','Two points follow the image and instruction. Each yellow point anchors a contour endpoint. Green tokens represent the coordinates generated for each contour.'],
      key:['输出结构示意','Output format'],value:['geometry: [[x₁, y₁], [x₂, y₂], …]','geometry: [[x₁, y₁], [x₂, y₂], …]']
    },{
      short:['四向校验','Validate'],icon:'rotate',code:'Validation',
      title:['把四次预测放回同一坐标系','Compare four predictions in one frame'],
      text:['将图像和提示同步旋转，分别识别。把结果转回原图后，比较几何有效性、形状一致性和面积，筛选候选轮廓。','Rotate the image and prompts together. Transform the four predictions back and compare validity, shape agreement and area to select a contour.'],
      key:['输入方向示意','Input orientations'],value:['0°   /   90°   /   180°   /   270°','0°   /   90°   /   180°   /   270°']
    },{
      short:['结果回传','Pass on'],icon:'node',code:'Feedback',
      title:['让下一张图接着画','Continue on the next tile'],
      text:['检查轮廓端点是否与提示点相接。通过校验后，保留本次裁剪并更新轮廓。下一张图可以从新结果中提取交点。','Check whether the output meets the prompt. Keep the neighbor crop and update the accepted contour so the next tile can take points from it.'],
      key:['状态更新','State update'],value:['保留裁剪 · 更新邻图上下文','Keep crop · Update context']
    },{
      short:['异常回退','Retry'],icon:'repeat',code:'Recovery',
      title:['接不上时，先阻断错误传播','Stop a bad prompt from spreading'],
      text:['示例中，上方轮廓偏离交点。系统撤回受影响的邻图裁剪。若满足重试条件，就移除坐标提示，用当前图像重新推理。','Here the upper line misses its prompt. The system rolls back the affected crop and, when retry conditions are met, runs the tile again without the points.'],
      key:['局部重试','Local retry'],value:['当前图像 + 指令 · 不带坐标','Image + instruction · No points']
    }
  ];
  root.inferenceStages=stages;
  if(typeof document==='undefined')return;
  root.startPipeline=function(){
    const q=s=>document.querySelector(s);
    const player=q('#player'),surface=q('#scene'), ctx=surface.getContext('2d');
    const play=q('#toggle-play'),range=q('#seek'),track=q('#nodes'),rate=q('#rate'),wrapper=q('#rail');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let position=0, playing=!reduced, failure=false, visible=false, frameId=0, prev=0, english=false, rendered=-1, speed=1,preload=true;
    const assets={}, buttons=[];
    const get=a=>a[english?1:0];
    const clock=t=>'00:'+String(Math.floor(t)).padStart(2,'0');
    const stepNow=()=>Math.min(4,Math.floor(position/5));
    const curr=i=>stages[i===4&&failure?5:i];
    function accessible(btn,label){
      btn.title=label;btn.setAttribute('aria-label',label);
    }
    function text(el,value) {if(el.textContent!==value)el.textContent=value;}
    function draw(){
      const index=stepNow(),step=curr(index),fraction=(position-index*5)/5;
      if(rendered!==index){
        rendered=index;
        q('#chapter').textContent=step.code;
        q('#insight').textContent=get(step.title);
        q('#explanation').textContent=get(step.text);
        q('#io-label').textContent=get(step.key);
        q('#io').textContent=get(step.value);
        surface.setAttribute('aria-label',get(step.title)+' · '+get(step.text));
        buttons.forEach((btn,i)=>{
          btn.classList.toggle('past',i<index);
          btn.setAttribute('aria-pressed',String(i===index));
        });
        wrapper.classList.toggle('returning',index===4);
      }
      range.value=String(position);
      range.style.setProperty('--progress',position*4+'%');
      text(q('#time'),clock(position)+' / 00:25');
      ctx.setTransform(surface.width/700,0,0,surface.height/376,0,0);
      InferenceArt.frame(ctx,assets,index,fraction,failure,english);
      track.style.setProperty('--flow',Math.min(100,(index+fraction)*25)+'%');
    }
    function tick(now) {
      frameId=0;
      if(!playing||document.hidden||!visible||preload)return;
      if(!prev)prev=now;
      if(now-prev>=1000/30-1){
        position=Math.min(25,position+Math.min(now-prev,150)*speed/1000);
        prev=now; draw();
        if(position>=25){playing=false;sync();return}
      }
      frameId=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(frameId);frameId=0;prev=0;
      const end=position>=25;
      q('#toggle-play use').setAttribute('href',playing?'#pause':end?'#repeat':'#play');
      accessible(play,get(playing?['暂停动画','Pause animation']:end?['再看一遍','Play again']:['播放动画','Play animation']));
      if(visible && playing && !preload && !document.hidden)frameId=requestAnimationFrame(tick);
      player.classList.toggle('running',!!frameId);
    }
    function seek(value,auto=false) {
      position=Math.min(25,Math.max(0,value)); playing=auto;
      draw();sync();
    }
    function populate(){
      rendered=-1;
      wrapper.classList.toggle('failure',failure);
      q('#return').textContent=get(failure?['撤回裁剪 · 移除提示后重试','Undo crop · Retry without prompts']:['下一张图复用已采纳的交点','Reuse accepted points on the next tile']);
      for(const btn of document.querySelectorAll('[data-branch]')){
        btn.setAttribute('aria-pressed',String(Boolean(+btn.dataset.branch)===failure));
      }
      buttons.forEach((btn,i)=>{
        const data=curr(i);
        btn.querySelector('span').textContent=get(data.short);
        btn.querySelector('use').setAttribute('href','#'+data.icon);
        accessible(btn,get(data.short)+' · '+get(data.title));
      });
      draw();sync();
    }
    for(let i=0;i<5;i++){
      const btn=document.createElement('button');
      btn.innerHTML='<i><svg><use/></svg></i><span></span>';
      btn.onclick=()=>seek(i*5+(i===3?0.9:i===2?2.2:3.8));
      buttons.push(btn);track.append(btn);
    }
    function branch(b,fromStart=false) {
      failure=b;populate();
      seek(fromStart?0:20,true);
    }
    for(const btn of document.querySelectorAll('[data-branch]'))btn.onclick=()=>branch(Boolean(+btn.dataset.branch));
    play.onclick=()=>seek(position>=25?0:position,!playing);
    q('#replay').onclick=()=>seek(0,true);
    rate.onclick=()=>{speed=({1:1.5,1.5:2,2:.5,.5:1})[speed];rate.textContent=speed+'×'};
    range.oninput=()=>seek(Number(range.value));
    q('#fullscreen').onclick=async()=>{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(player.classList.contains('wide'))player.classList.remove('wide');
      else{
        try{await player.requestFullscreen()}catch{player.classList.add('wide')}
      }
    };
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape')player.classList.remove('wide');
      if(e.code==='Space' && e.target===document.body && visible){e.preventDefault();play.click()}
    });
    function visit() {
      if(location.hash==='#retry'){
        q('#walkthrough').scrollIntoView({behavior:'instant'});branch(true);
      }else if(location.hash==='#walkthrough' && (!reduced||position>4)){branch(false,true)}
    }
    addEventListener('hashchange',visit);
    document.addEventListener('visibilitychange',sync);
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()},{threshold:0}).observe(surface);
    Promise.all(['height','flyover','handoff','intersection','tokens','tokensEN'].map(async name=>{
      const img=new Image();
      img.src=({tokens:'tokens.svg',tokensEN:'tokens-en.svg'})[name]||name+'.webp';
      try{await img.decode();assets[name]=img}catch{ /* keep labels legible if offline */ }
    })).then(()=>{preload=false;draw();sync()});
    if(reduced)position=3.9;
    visit();
    return {localize(en){english=en;populate()}};
  };
})(typeof window==='undefined'?globalThis:window);
