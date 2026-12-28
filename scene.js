// The same deterministic frames can be played in the browser or rendered offline.
(function(root) {
  const W=700,H=376, mint='#008765', blue='#1b56dd', white='#142544', muted='#405778', amber='#ae4c00';
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
  const pi=Math.PI;
  function tools(ctx,english){
    const tr=(a,b)=>english?b:a;
    function label(str,x,y,sz=19,col=white,weight=500,align='center',mono=false) {
      ctx.fillStyle=col;ctx.textAlign=align;ctx.textBaseline='middle';
      ctx.font=weight+' '+sz+'px '+(mono?'Menlo, monospace':'"Helvetica Neue","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif');
      ctx.fillText(str,x,y);
    }
    function box(x,y,w,h,fill,stroke,r=9,width=1.4) {
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
    }
    function line(path,col,width=2,end=1,dashed=false) {
      ctx.save();ctx.strokeStyle=col;ctx.lineWidth=width;
      if(dashed)ctx.setLineDash([6,7]);
      ctx.beginPath();ctx.moveTo(...path[0]);
      const count=(path.length-1)*clamp(end);
      for(let i=0;i<count;i++){
        const a=path[i],b=path[i+1],k=clamp(count-i);
        ctx.lineTo(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k);
      }
      ctx.stroke();ctx.restore();
    }
    function dot(x,y,r,col,glow=0) {
      ctx.save();ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=glow;
      ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill();ctx.restore()
    }
    function ring(x,y,k,col) {
      ctx.save();ctx.globalAlpha=.95*(1-k);
      ctx.beginPath();ctx.strokeStyle=col;ctx.lineWidth=2;ctx.arc(x,y,9+20*k,0,2*pi);ctx.stroke();ctx.restore()
    }
    function chip(str,x,y,w,col=mint,size=18) {
      box(x-w/2,y-19,w,38,'#fffffff7',col+'66',7);
      label(str,x,y+1,size,col,500)
    }
    function trail(points,time,col){
      const p=(time%1)*(points.length-1),i=Math.floor(p),k=p-i;
      const x=points[i][0]*(1-k)+points[i+1][0]*k,y=points[i][1]*(1-k)+points[i+1][1]*k;
      dot(x,y,4,col,14)
    }
    function grid(){
      ctx.fillStyle='#fbfdff';ctx.fillRect(0,0,W,H);
      ctx.fillStyle='#e3eaf7';
      for(let i=14;i<W;i+=23)for(let j=14;j<H;j+=23)ctx.fillRect(i,j,1.5,1.5)
    }
    function image(img,x,y,w,h,sw=1,sh=1){
      if(!img || !img.width || img.complete===false)return;
      ctx.drawImage(img,0,0,img.width*sw,img.height*sh,x,y,w,h)
    }
    return {tr,label,box,line,dot,ring,chip,trail,grid,image};
  }

  function frame(ctx,assets,step,p,failure,english) {
    ctx.save();
    const {tr,label,box,line,dot,ring,chip,trail,grid,image}=tools(ctx,english);
    ctx.lineCap='round';ctx.lineJoin='round';grid();
    if(step===0){
      const reveal=ease(p*3.3), focus=ease(p*2.5-.65);
      image(assets.flyover,24,59,235,235);
      box(24,59,235,235,null,'#304354');
      ctx.save();ctx.globalAlpha=.35+.65*reveal;
      box(298,50,389,265,'#fff',null,0);image(assets.height,298,50,389,265);
      ctx.restore();
      const y=68+218*(p*1.6%1);
      const sweep=ctx.createLinearGradient(0,y-42,0,y);
      sweep.addColorStop(0,'#57f2ce00');sweep.addColorStop(1,'#57f2ce44');
      ctx.fillStyle=sweep;ctx.fillRect(28,Math.max(62,y-42),226,Math.min(42,y-62));
      line([[28,y],[254,y]],mint,1.6);
      for(let j=0;j<4;j++){for(let i=0;i<5;i++){
        const x=60+i*34,sy=106+j*23;
        if(y>=sy)dot(x,sy,2.3,blue,4)
      }}
      line([[264,176],[308,176]],'#385169',1.8);
      trail([[264,176],[308,176]],p*4,mint);
      label(tr('俯视投影','Top-down view'),142,331,20);
      label(tr('按高程区分邻图','Elevation groups'),498,331,20);
      ctx.save();ctx.globalAlpha=focus;
      [[455,148,blue],[549,268,amber]].forEach(([x,y,c])=>{ring(x,y,(p*3)%1,c);dot(x,y,5,c,13)});
      ctx.restore();
    }else if(step===1){
      image(assets.handoff,0,44,700,439);
      box(0,0,W,44,'#f5f8fe',null,0);
      const cut=356*700/973;
      ctx.fillStyle='#39e9bc14';ctx.fillRect(cut,44,W-cut,H-44);
      label(tr('已识别区域','Prior tile'),126,23,18,muted);
      label(tr('当前图块','Current tile'),472,23,18,mint);
      line([[cut,44],[cut,H]],mint,2,ease(p*4+.12),true);
      [76,166].forEach((v,i)=>{
        const y=44+v*700/973;
        const t=ease(p*5-i*.52-.3);
        if(t<=0)return;
        dot(cut,y,9*t,'white',0);dot(cut,y,6*t,'#ff9716',10);
        ring(cut,y,(p*3+i*.35)%1,'#ffc856');
        const path=[[cut+10,y],[cut+43+i*14,y],[348+i*28,207+i*31],[410+i*28,260+i*45],[456,260+i*45]];
        line(path,'#ffb954',1.7,t,true);
        if(t>.96){trail(path,p*2,amber);chip(i?'P₂  (x₂, y₂)':'P₁  (x₁, y₁)',536,260+i*45,150,amber,20)}
      });
      label(tr('图块边界','Tile edge'),cut-18,346,17,'#63ffde',500,'right');
    }else if(step===2){
      const im=english?assets.tokensEN:assets.tokens;
      if(im){
        ctx.save();
        ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
        ctx.drawImage(im,0,0,W,H);
        ctx.scale(W/403,H/217);ctx.translate(-211,-232);
        const focus=(x,y,w,h,c,from,to)=>{
          const opacity=ease((p-from)*20)*ease((to-p)*20);
          if(opacity<=0)return;
          ctx.save();ctx.globalAlpha=opacity;
          box(x,y,w,h,c+'19',c,4,1.6);
          ctx.restore()
        };
        focus(261,275,151,23,'#245ddd',-.05,.22);
        focus(432,275,55,23,'#b76800',.13,.36);
        [0,1].forEach(i=>{
          const begin=.28+.31*i, finish=i===0?.62:1.1;
          focus(433+i*31,275,23,23,'#b76800',begin,finish);
          focus(282+i*101,361,74,22,'#148150',begin,finish);
          for(let j=0;j<4;j++){
            const z=begin+.03+.055*j;
            focus(285+i*101+j*16.7,364,16,17,'#1456bf',z,z+.13)
          }
        });
        ctx.restore();
      } else {
        label(tr('图像 + 指令 + 交点','Image + instruction + points'),350,104,25);
        label('Vision-Language Model',350,187,28,blue);
        label('P₁ → [q₁, q₂, …]      P₂ → [r₁, r₂, …]',350,274,22)
      }
    }else if(step===3){
      const phase=ease(3*p-.7);
      [0,1,2,3].forEach(i=>{
        const cx=102+165*i;
        label((i*90)+'°',cx,38,20,muted,500,'center',true);
        ctx.save();ctx.translate(cx,130);ctx.rotate(-(1-phase)*pi*i/2);
        image(assets.intersection,-69,-58,138,116);
        box(-69,-58,138,116,null,phase>.8?mint+'99':'#34526a',4);
        ctx.restore();
        const path=[[cx,207],[cx,223],[350,256],[350,270]];
        line(path,'#415569',1.5);
        if(p<.7)trail(path,p*1.4,blue);
      });
      box(170,269,360,84,'#f0f5ff','#264553');
      for(let i=0;i<4;i++){
        const dy=[-2,2,0,-1][i],dis=14*Math.sin(i+2)*(1-phase);
        const c=[[189,326+dis],[234,310+dy],[293,290+dis],[369,296+dy],[436,316+dis],[510,313+dy]];
        line(c,[blue,mint,'#51c6be','#668ed6'][i],1.6);
      }
      label(tr('对齐坐标','Align'),scoreX(0),308,17,blue);
      label(tr('比较形状','Compare'),scoreX(1),308,17,mint);
      function scoreX(i){return i?612:88}
    }else{
      const color=failure?amber:mint;
      const a=[[21,189],[68,180],[128,160],[202,132],[275,124],[320,124]],
            b=[[21,276],[68,261],[128,238],[202,207],[275,198],[320,198]];
      const edge=320,appear=ease(p*3.8),draw=ease(p*3.2+.25);
      ctx.fillStyle='#e7f0fe88';ctx.fillRect(0,0,edge,H);
      line([[edge,51],[edge,298]],'#89a8b2',1.5,1,true);
      label(tr('邻图','Prior tile'),150,38,19,muted);
      label(tr('当前图块','Current tile'),508,38,19,white);
      [a,b].forEach((path,i)=>{
        const y=path.at(-1)[1], off=failure&&!i?-45:0;
        line(path,blue,4);dot(edge,y,7,amber,12);
        const out=[[edge,y+off],[362,y+off*.93],[435,y+off*.8+9],[520,y+40+off*.6],[605,y+55],[677,y+55]];
        line(out,(failure&&!i)?amber:mint,4,draw);
        out.slice(1).forEach(([xx,yy],j)=>{if(draw*5>j+1-.05)dot(xx,yy,4,white)});
        if(off){
          line([[edge,79],[edge,124]],amber,2,appear,true);dot(edge,79,6,amber,10);
          line([[311,92],[329,110]],amber,2,appear);line([[311,110],[329,92]],amber,2,appear)
        }else ring(edge,y,(p*3)%1,mint)
      });
      const retry=[[564,246],[564,284],[139,284],[139,252]];
      line(retry,color+'66',1.5,ease(p*3-.69),true);
      if(p>.38)trail(retry,(p-.38)*1.6,color);
      chip(failure?tr('撤回裁剪 · 无提示重试','Roll back · Retry without points'):tr('采纳轮廓 · 传给下一张图','Accept · Pass to the next tile'),350,331,english?355:266,color,20)
    }
    ctx.restore();
  }
  function training(ctx,shift,english) {
    ctx.save();const {tr,label,line,dot,box,grid}=tools(ctx,english);grid();
    const x=296, y=shift?155:112;
    const pair=shift?'P′':'P';
    label(tr('输入提示','Prompt'),42,48,19,muted,500,'left');
    label(tr('目标序列','Target sequence'),42,318,19,muted,500,'left');
    line([[x,29],[x,264]],'#93aebb',2,1,true);
    const path=[[x,112],[391,153],[472,166],[544,157],[657,64]];
    line(path,'#97a8bf',2.5,1,true);
    line([[x,y],...path.slice(1)],mint,4);
    if(shift)dot(x,112,5,'#8aa0bb');
    dot(x,y,9,amber,16);
    label(pair,x-30,y,24,amber);
    path.slice(1).forEach(([xx,yy],i)=>{dot(xx,yy,6,mint);label('Q'+(i+1),xx,yy+30,18,muted)});
    label(shift?'(x, y + Δy)':'(x, y)',198,48,20,amber,500,'center',true);
    [pair,'Q1','Q2','Q3','Q4'].forEach((s,i)=>{box(280+i*75,296,62,44,i?'#e6f9f4':'#fff2d2',i?mint:amber,8);label(s,311+i*75,318,20,i?mint:amber,500,'center',true)});
    label(tr('示意图中放大了位移','Displacement exaggerated'),41,245,17,muted,400,'left');ctx.restore();
  }
  root.InferenceArt={frame,training,W,H};
})(typeof window==='undefined'?globalThis:window);
