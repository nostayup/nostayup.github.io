/* An illustrative reconstruction from two overhead recordings. Distances and
   heights are in drawing units. Nothing here represents surveyed XYZ data. */
(function (root) {
'use strict';
const mint='#45f7ce', blue='#64bcff', gold='#ffc65c';
const copy=[
  [
    ['从左侧路口开始','青绿色是邻图中已经采纳的边界。沿着主路向右看，下一张图里还没有轮廓。','Start at the first junction','The green contours have been accepted in the previous tile. The road continues to the right into an untraced tile.'],
    ['把轮廓压缩成两个交点','当前图块的左边与两条边界相交。把这两个黄点换算为图内坐标，作为 VLM 的提示。','Pass two coordinates','The left edge of the new tile cuts both contours. Convert the two yellow points into local coordinates for the VLM.'],
    ['沿交点生成坐标序列','模型结合图像和交点，依次输出浅蓝色的边界坐标。在右侧路口，下沿顺着路缘转入支路。','Decode the next contour','Given the image and point prompts, the VLM generates ordered coordinates in blue. The lower edge turns into the side road.'],
    ['校验后再传给下一张图','把预测映射回同一坐标系，检查端点衔接和轮廓形状。通过校验的边界变为青绿色，可以继续传递。','Check the seam','Map the prediction back into shared coordinates and check the endpoints and contour. Accepted lines turn green and can guide the next tile.']
  ],[
    ['俯视时，两层轮廓重叠','从上方看，两条路在同一处交叉。只比较平面坐标，会把不同高度的轮廓误当成邻接关系。','An ambiguous crossing','The roads overlap in a top view. Comparing just the image coordinates could pass a prompt between different levels.'],
    ['用高程筛选邻图','镜头转到侧面。比较图块重叠区的高程，区分上层桥面和下层路面，排除跨层提示。','Filter neighbors by height','The side view reveals the gap. Elevation in the overlap separates the bridge deck from the road below and rules out cross-level prompts.'],
    ['只传递同层交点','黄色交点来自上层邻图。沿着青绿色桥面边界继续生成，桥下的蓝色边界独立保留。','Keep prompts on one level','The yellow points come from an adjacent tile on the bridge. Continue the green contours while keeping the blue road below independent.'],
    ['两层各自贯通','上层边界从桥面跨过，下层边界从桥下穿过。两组序列在交叉处保持独立，匝道只在实际汇入处相接。','Two independent contours','Each sequence continues through the crossing on its own level. The ramps meet the roads only at their merge points.']
  ]
];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function smooth(n,a,b){const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t;
const tau=2*Math.PI;
function curve(pts){
  // Catmull–Rom spline, sampled at a nearly constant spatial interval.
  const path=[];
  for(let i=0;i<pts.length-1;i++){
    const a=pts[i-1]||pts[i], b=pts[i], c=pts[i+1], d=pts[i+2]||c;
    const count=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/.55);
    for(let j=0;j<count;j++){
      const t=j/count;
      path.push(b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))));
    }
  }
  path.push(pts[pts.length-1]);
  return path;
}
function linear(n,fn){return Array.from({length:n+1},(_,i)=>fn(i/n))}
function buildModel(scene){
  let seed=1478;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const noise=()=>random()-.5;
  const raw=[], colors=[], masks=[], paths=[];
  function point(x,y,z,r,g,b,size=1,group=0){
    raw.push(x,y,z,size,group);
    colors.push(0xff000000|(Math.min(b,255)<<16)|(Math.min(g,255)<<8)|Math.min(r,255));
  }
  const white=[227,240,255], silver=[164,191,214], concrete=[84,109,134], steel=[116,149,183];
  function grain(x,y,z,c,m=1,d=1,group=0){
    const v=m*(.52+random()*.74);
    point(x,y,z,c[0]*v,c[1]*v,c[2]*v,d,group);
  }
  function stroke(a,b,c=white,delta=.28,size=1,group=0){
    const len=Math.hypot(...a.map((v,k)=>v-b[k]))/delta;
    for(let i=0;i<len;i++){
      const t=i/len;
      grain(mix(a[0],b[0],t)+noise()*.12,mix(a[1],b[1],t)+noise()*.12,mix(a[2],b[2],t)+noise()*.1,c,1,size,group);
    }
  }
  function grove(x,y,h=10){
    const r=h*(.26+random()*.15);
    stroke([x,y,.1],[x,y,h*.74],concrete,.24);
    for(let i=0;i<h*14;i++){
      const a=random()*tau, z=noise()*2, s=r*(.35+random()*.72)*Math.sqrt(1-z*z), co=Math.cos(a);
      grain(x+co*s,y+Math.sin(a)*s,h*.72+r*z*1.17,[77,145,161],.86+z*.34-co*.18,.87);
    }
    for(let i=0;i<35;i++)grain(x+noise()*r*3,y+noise()*r*3,random()*.8,[40,84,111],.9,.7);
  }
  function lamp([x,y,z],dx,dy,group){
    const top=[x,y,z+9], bulb=[x+dx*3.1,y+dy*3.1,z+9.6];
    stroke([x,y,z],top,silver,.28,.95,group);
    stroke(top,bulb,steel,.25,.9,group);
    stroke(bulb,[bulb[0]+dx,bulb[1]+dy,bulb[2]],white,.16,1.36,group);
  }
  function pier(x,y,z,dx,dy,width){
    // Deck supports carry a cap beam and two vertical columns.
    for(const sign of [-1,1]){
      const u=x+sign*dx*width*.53, v=y+sign*dy*width*.53;
      for(let h=.1;h<z-1.9;h+=.42)for(let j=0;j<17;j++){
        const a=tau*(j+random())/17, d=1.7+.8*smooth(h,z-6,z-2);
        grain(u+d*Math.cos(a),v+d*Math.sin(a),h,steel,.87-.34*Math.cos(a),1,2);
      }
    }
    for(let h=z-3.8;h<z-1.6;h+=.38)for(const s of [-1,1])
      stroke([x-dx*width*.88-dy*s*1.6,y-dy*width*.88+dx*s*1.6,h],
        [x+dx*width*.88-dy*s*1.6,y+dy*width*.88+dx*s*1.6,h],silver,.33,1,2);
  }
  function car(pos,side,group){
    const tone=random()<.6?white:[104,155,194];
    for(let i=-3.65;i<=3.65;i+=.34){
      const top=.9+1.4*smooth(3.5-Math.abs(i-.38),0,1.7);
      for(let j=-1.53;j<=1.54;j+=.32){
        const windscreen=top>1.2&&top<2.17;
        grain(...pos(side+j,top,i),windscreen?concrete:tone,.96,1.04,group);
      }
      for(const j of [-1.61,1.61])for(let h=.32;h<top;h+=.32)grain(...pos(side+j,h,i),h>1.5?concrete:tone,.76,1,group);
    }
  }
  // Geometry is shared by asphalt returns, lane paint, rails and output contours.
  function road(path,width,lanes,opts={}){
    const group=opts.group||0, edges=[[],[]];
    let distance=0,nextPost=0,nextLight=12,nextCar=39,prev;
    path.forEach(([x,y,z=0],i)=>{
      const a=path[i-1]||path[0], b=path[i+1]||path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const ux=(b[0]-a[0])/len,uy=(b[1]-a[1])/len;
      const pos=(s,h=0,l=0)=>[x+s*uy+l*ux,y-s*ux+l*uy,z+h];
      if(i)distance+=Math.hypot(x-a[0],y-a[1]);
      const l=pos(-width),r=pos(width),clear=opts.clear?.(x,y)||false;
      edges[0].push(pos(-width,.65));edges[1].push(pos(width,.65));
      if(prev&&group===2)masks.push([prev[0],prev[1],r,l]);
      prev=[l,r];
      const wall=group===2 && z>1;
      for(let j=-width;j<width;j+=.49){
        const u=j+random()*.48;
        const v=.34+random()*.62+.15*Math.cos(u/width*lanes*tau)+.09*Math.sin(distance*.66);
        const p=pos(u,noise()*.19,noise()*.54);
        grain(...p,group===2?[120,151,169]:[103,124,152],v,.97,group);
        if(random()<.042)grain(...p,silver,.92,.86,group);
      }
      if(!clear){
        for(let j=1;j<lanes;j++){
          const center=lanes%2===0&&j===lanes/2&&lanes>=4;
          if(center||distance%11<4.85){
            const u=width*(j*2/lanes-1);
            for(const d of center?[-.39,.39]:[0])grain(...pos(u+d,.17),center?[236,222,175]:white,1,1.22,group);
          }
        }
        for(const s of [-1,1]){
          if(opts.open?.(x,y,s))continue;
          grain(...pos(s*(width-1),.16),white,.92,1.12,group);
          grain(...pos(s*width,.6),silver,1,1.15,group);
          if(!opts.ramp){
            grain(...pos(s*width,1.72),silver,1.06,1,group);
            if(distance>nextPost)stroke(pos(s*width),pos(s*width,1.8),silver,.38,1,group);
          }
          if(wall){
            for(let h=0;h<Math.min(2.75,z);h+=.38)grain(...pos(s*width,-h),h<1?silver:concrete,1,1,2);
            for(const d of [-.6,.6])grain(...pos(width*d,-2.62),steel,.87,.95,2);
          }else if(!opts.ramp){
            for(let j=0;j<3;j++)grain(...pos(s*(width+random()*4),random()**3*1.5,noise()),concrete,.8,.78,group);
          }
        }
        if(distance>nextLight&&!opts.ramp){
          const sign=(i%2===0)?1:-1;
          lamp(pos(sign*width),-uy*sign,ux*sign,group);nextLight=distance+41;
        }
        if(distance>nextCar&&!opts.ramp){
          car(pos,(Math.floor(random()*lanes)+.5)*width*2/lanes-width,group);nextCar=distance+43+random()*30;
        }
      }
      if(distance>nextPost)nextPost+=3.9;
    });
    return edges;
  }
  if(scene===0){
    // The fork, long run and T-junction follow the first recording.
    const fork=y=>60-y*.70, main=17, next=332;
    road(linear(820,t=>[t*414,0,0]),main,6,{clear:x=>Math.abs(x-60)<32||Math.abs(x-next)<18});
    road(linear(546,t=>[fork(t*240-124),t*240-124,0]),9,2,{clear:(x,y)=>Math.abs(y)<24});
    road(linear(227,t=>[next,13+110*t,0]),8,2,{clear:(x,y)=>y<24});
    const cross=(x,y,dx,dy,w)=>{
      for(let k=-w+1;k<w;k+=2.12)for(let v=0;v<1;v+=.32)
        stroke([x+dy*(k+v),y-dx*(k+v),.22],[x+dy*(k+v)+dx*4.4,y-dx*(k+v)+dy*4.4,.22],white,.32,1.02);
    };
    for(const x of [22,93,309,350])cross(x,0,1,0,main-1);
    cross(next,25,0,1,7.6);
    for(const y of [-30,29])cross(fork(y),y,-.573,.819,8.4);
    for(const x of [17,108,183,282,357,404]){
      for(const side of [-1,1]){
        const y=side*8.4;
        stroke([x,y,.2],[x+side*6,y,.2],white,.26,1.22);
        for(const s of [-1,1])stroke([x+side*3.7,y+s*1.1,.2],[x+side*6,y,.2],white,.24,1.25);
      }
    }
    for(let x=8;x<416;x+=8+random()*7){
      for(const s of [-1,1]){
        const y=s*(25+random()*12);
        if(Math.abs(x-fork(y))>22&&(s<0||Math.abs(x-next)>21))grove(x,y,7+random()*10);
      }
    }
    for(let y=-104;y<110;y+=13)if(Math.abs(y)>38){
      for(const d of [-1,1]){
        grove(fork(y)+d*21,y,9+random()*6);
        if(y>0)grove(next+d*18,y,8+random()*6);
      }
    }
    const trace=coords=>curve(coords.map(([x,y])=>[x,y,1.35]));
    const prior=[
      trace([[0,-17],[29,-17],[49,-17],[58,-20],[70,-30],[110,-87],[136,-124]]),
      trace([[0,17],[15,17],[23,19],[25,26],[12,53],[-32,116]]),
      trace([[158,-124],[115,-63],[90,-27],[88,-21],[94,-17],[127,-17],[177,-17],[202,-17]]),
      trace([[-10,116],[14,82],[46,36],[57,23],[66,18],[78,17],[127,17],[177,17],[202,17]])
    ];
    const predicted=[
      trace([[202,-17],[286,-17],[334,-17],[414,-17]]),
      trace([[202,17],[255,17],[298,17],[315,18],[322,22],[324,33],[324,84],[324,123]]),
      trace([[340,123],[340,66],[340,32],[342,23],[349,18],[369,17],[414,17]])
    ];
    paths.push(prior,predicted);
  }else{
    // Reference crossing near (482, 337). Both alignments are continuous.
    // The through road spans the bend. Ramps touch the deck only off-span.
    const grade=x=>22-19*smooth(Math.abs(x),78,217);
    const top=x=>[x,-.111*x,grade(x)];
    const bottom=curve([[65,-228,0],[57,-186,0],[41,-127,0],[31,-104,0],[17,-78,0],[4,-53,0],[-1,-31,0],[0,0,0],[1,27,0],[-5,54,0],[-19,88,0],[-33,124,0],[-50,175,0]]);
    const low=road(bottom,11,4,{group:1,open:(x,y,s)=>s===1&&((y>25&&y<88)||(y< -62&&y> -132))});
    const high=road(linear(820,t=>top(-184+t*410)),11,4,{group:2});
    for(const x of [-145,-105,-65,-26,27,67,107,147,188]){
      pier(...top(x),.11,.994,11);
    }
    const link=knots=>{
      const p=curve(knots);
      return road(p,6.4,2,{group:3,ramp:true});
    };
    const joins=[
      ...link([[38,-118,0],[39,-92,1],[54,-78,3],[76,-61,6],[104,-41,9],[124,-32,11],[157,-28,grade(157)],[203,-25,grade(203)]]),
      ...link([[17,-67,0],[37,-80,2],[55,-77,3],[72,-62,6],[75,-44,11],[63,-29,16],[37,-16,21],[18,-8,22]]),
      ...link([[-12,85,0],[4,64,.5],[28,49,2],[55,40,3],[104,45,6],[145,47,7],[166,36,8],[189,3,grade(189)],[215,-17,grade(215)]]),
      ...link([[3,18,0],[12,34,1],[32,37,2],[56,35,3],[109,34,6],[141,35,7],[154,26,10],[151,10,13],[131,-3,grade(131)],[97,-6,grade(97)]])
    ];
    for(const [x,y,z] of [[93,44,5.5],[144,47,7],[147,33,8],[93,-49,8],[76,-45,11],[124,-32,11],[63,-29,16]]){
      for(let d=-1.3;d<=1.4;d+=.36)for(let j=-1;j<=1;j+=2)
        stroke([x+d,y+1.3*j,0],[x+d,y+1.3*j,z-.3],concrete,.24);
    }
    for(let i=0;i<124;i++){
      const x=random()*390-175,y=random()*250-131;
      if((x< -38||x>95)&&(Math.abs(y+.111*x)>26)&&(x<0||Math.abs(y)>70))
        grove(x,y,6+random()*11);
    }
    for(let y=-170;y<143;y+=9.5){
      if(Math.abs(y)<28)continue;
      const p=bottom.find(p=>p[1]>=y);
      grove(p[0]-18-random()*6,y,6+random()*8);
      if(Math.abs(y)>115)grove(p[0]+20+noise()*5,y,9+random()*5);
    }
    for(let x=-170;x< -29;x+=10){
      for(const s of [-1,1])grove(x,-.111*x+s*(17+random()*6),5+random()*7);
    }
    paths.push(low,high,joins);
  }
  return {data:new Float32Array(raw),color:new Uint32Array(colors),masks,paths};
}
// Camera tracks use an orthographic orbit so that a plan view and a side view
// are projections of the same points. Never flatten or reorder the two levels.
function camera(scene,time){
  // [time, target X, target Y, target Z, yaw, elevation, horizontal span]
  const keys=scene?[
    [0,18,0,9,-.48,.47,323],[3,19,0,9,-.48,.47,323],
    [8,20,-1,7,0,1.57,333],[9,20,-1,7,0,1.57,333],
    [15,2,0,11,-.22,.182,224],[18,2,0,11,-.22,.182,224],
    [23,0,0,13,-.47,.38,204],[27,27,0,13,-.47,.38,236],
    [34,36,0,9,-.50,.54,360],[36,36,0,9,-.50,.54,360]
  ]:[
    [0,191,-1,1,-.39,.76,441],[3,191,-1,1,-.39,.76,441],
    [8,138,0,1,-.27,.91,324],[9,138,0,1,-.27,.91,324],
    [14,224,0,1,-.13,1.07,268],[18,224,0,1,-.13,1.07,268],
    [23,277,4,1,-.21,.93,253],[27,324,14,1,-.24,.80,238],
    [30,309,11,1,-.24,.80,270],[35,204,0,1,-.37,.76,452],[36,204,0,1,-.37,.76,452]
  ];
  const j=keys.findIndex(a=>a[0]>=time), b=keys[Math.max(1,j)],a=keys[Math.max(0,j-1)];
  return a.slice(1).map((v,k)=>mix(v,b[k+1],smooth(time,a[0],b[0])));
}
const models=[];
function renderer(canvas,scene,offline=false){
  const ctx=canvas.getContext('2d',{alpha:false});
  const {data,color,masks,paths}=models[scene]||(models[scene]=buildModel(scene));
  let frame,pixels,depth,back;
  return (time,settings={})=>{
    const w=canvas.width,h=canvas.height;
    if(!w||!h)return;
    const [ox,oy,oz,yaw,alt,span]=settings.pose||camera(scene,time);
    const scale=Math.min(w,h*(scene?2.32:2.36))/span;
    const unit=offline?w/935:Math.max(.8,Math.min(1.62,w/500)*settings.dpr**.53);
    const mode=settings.mode||0; // 0 both, 1 deck, 2 underneath
    const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(alt),sb=Math.sin(alt);
    const ax=scale*ca,bx=-scale*sa,ay=scale*sa*sb,by=scale*ca*sb,cy=-scale*cb;
    const cx=w*.5-ox*ax-oy*bx, center=h*.5-ox*ay-oy*by-oz*cy;
    const project=([x,y,z=0])=>[cx+x*ax+y*bx,center+x*ay+y*by+z*cy,(sa*x+ca*y)*cb+z*sb];
    if(!frame||frame.width!==w||frame.height!==h){
      frame=ctx.createImageData(w,h);pixels=new Uint32Array(frame.data.buffer);
      back=new Uint32Array(pixels.length);depth=new Float32Array(pixels.length);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const g=Math.max(0,1-Math.hypot((x/w-.52)*1.38,(y/h-.44)*1.4));
        back[y*w+x]=0xff000000|((30+28*g)<<16)|((16+21*g)<<8)|(6+8*g);
      }
    }
    pixels.set(back);depth.fill(-10000);
    // Deck depth pre-pass. A continuous surface occludes the lower roadway
    // even through gaps in the sample cloud. In a side view it leaves headroom.
    if(scene&&mode!==2){
      for(const quad of masks){
        const a=project(quad[0]),b=project(quad[1]),c=project(quad[3]);
        const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1];
        const det=ux*vy-vx*uy;
        if(Math.abs(det)<.00001)continue;
        const steps=Math.max(1,Math.ceil(Math.max(Math.abs(vx),Math.abs(vy))*1.75));
        const along=Math.ceil(Math.max(Math.abs(ux),Math.abs(uy))*1.5);
        for(let j=0;j<=steps;j++){
          const t=j/steps,X=a[0]+t*vx,Y=a[1]+t*vy,Z=a[2]+t*(c[2]-a[2]);
          for(let k=0;k<=along;k++){
            const s=k/along,x=Math.floor(X+s*ux),y=Math.floor(Y+s*uy);
            if(x<0||x>=w||y<0||y>=h)continue;
            const i=y*w+x;
            depth[i]=Math.max(depth[i],Z+s*(b[2]-a[2])-1.2);
            pixels[i]=0xff372617;
          }
        }
      }
    }
    // Sparse survey grid below the roads, drawn in world space.
    for(let X=-460;X<=800;X+=5)for(let Y=-420;Y<=420;Y+=5){
      const x=Math.floor(cx+X*ax+Y*bx),y=Math.floor(center+X*ay+Y*by-2*cy);
      if(x<1||y<1||x>=w-1||y>=h-1)continue;
      const i=y*w+x;
      if(depth[i]>-9999)continue;
      if(X%25===0&&Y%25===0) pixels[i]=pixels[i+1]=pixels[i+w]=0xff4b3420;
      else if(X%25===0||Y%25===0)pixels[i]=0xff38291b;
    }
    const dot=clamp(scale*.51,1.03,Math.min(4.4,unit*2.5));
    const tmpA=sa*cb,tmpB=ca*cb;
    for(let i=0,n=0;i<data.length;i+=5,n++){
      const group=data[i+4];
      if(mode===1&&group!==2||mode===2&&group!==1)continue;
      const X=data[i],Y=data[i+1],Z=data[i+2];
      const x=cx+X*ax+Y*bx,y=center+X*ay+Y*by+Z*cy;
      if(x<3||y<3||x>=w-4||y>=h-4)continue;
      const size=data[i+3]*dot;
      const z=tmpA*X+tmpB*Y+sb*Z, rgb=color[n];
      const radius=size*.5;
      const x0=Math.round(x-radius),x1=Math.round(x+radius),y0=Math.round(y-radius),y1=Math.round(y+radius);
      for(let row=y0;row<y1;row++){
        const edge=size>3&&(row===y0||row===y1-1)?1:0;
        for(let j=row*w+x0+edge,end=row*w+x1-edge;j<end;j++)if(z>=depth[j]){
          depth[j]=z;pixels[j]=rgb;
        }
      }
    }
    ctx.putImageData(frame,0,0);
    ctx.save();
    const font=offline?24:Math.max(settings.dpr*Math.min(15,11+w/settings.dpr/430),unit*10);
    ctx.lineJoin=ctx.lineCap='round';
    function line(points,tint,width,alpha=1,dashed=false,occluded=false){
      if(points.length<2||alpha<=0)return;
      ctx.save();
      ctx.beginPath();let start=true;
      for(const p of points){
        const [x,y,z]=project(p);
        if(occluded&&depth[Math.floor(y)*w+Math.floor(x)]>z+4){start=true;continue}
        if(start){ctx.moveTo(x,y);start=false}else ctx.lineTo(x,y);
      }
      ctx.globalAlpha=alpha;
      if(dashed)ctx.setLineDash([unit*4.5,unit*3.8]);
      if(width>1&&!dashed){
        ctx.lineWidth=unit*(width+1.4);ctx.strokeStyle='#0419258a';ctx.stroke();
      }
      ctx.strokeStyle=tint;ctx.lineWidth=unit*width;ctx.stroke();ctx.restore();
    }
    function pin(p,r,tint=gold){
      const [x,y]=project(p);
      ctx.save();ctx.fillStyle=tint;
      ctx.beginPath();ctx.arc(x,y,r*unit*2.2,0,tau);ctx.globalAlpha=.17;ctx.fill();
      ctx.beginPath();ctx.arc(x,y,r*unit,0,tau);ctx.globalAlpha=1;ctx.fill();
      ctx.strokeStyle='white';ctx.lineWidth=unit*1.15;ctx.stroke();ctx.restore();
    }
    function tile(points,opacity){
      if(opacity<.01)return;
      ctx.save();ctx.globalAlpha=opacity;
      ctx.beginPath();for(const p of points){const [x,y]=project(p);ctx.lineTo(x,y)}
      ctx.fillStyle='#ffc65c16';ctx.fill();ctx.restore();
      line([...points,points[0]],gold,1,opacity*.8,true);
      for(let i=0;i<4;i++){
        const near=j=>points[i].map((v,k)=>mix(v,points[(i+j)%4][k],.062));
        line([near(3),points[i],near(1)],gold,1.9,opacity);
      }
    }
    function tag(p,title,tint,dx,dy){
      const [x,y]=project(p);
      if(x<0||x>w||y<0||y>h)return;
      ctx.save();ctx.font='600 '+font+'px "Helvetica Neue","Hiragino Sans GB","PingFang SC",sans-serif';
      const tw=ctx.measureText(title).width+font*1.5,th=font*1.92;
      const pad=font*.9;
      let u=clamp(x+dx*font-(dx<0?tw:0),pad,w-tw-pad);
      let v=clamp(y+dy*font-th/2,pad,h-th-pad);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u+(dx<0?tw:0),v+th*.5);
      ctx.strokeStyle=tint;ctx.lineWidth=.9*unit;ctx.stroke();
      ctx.beginPath();ctx.roundRect(u,v,tw,th,.42*font);
      ctx.fillStyle='#061222ee';ctx.fill();ctx.strokeStyle=tint+'77';ctx.stroke();
      ctx.fillStyle=tint;ctx.textBaseline='middle';ctx.fillText(title,u+font*.75,v+th*.525);
      ctx.restore();
    }
    const en=settings.en,labels=settings.labels!==false;
    if(settings.trace!==false){
      if(!scene){
        const [prior,predicted]=paths;
        const alpha=smooth(time,6,9)*(1-smooth(time,30,33));
        tile([[202,-106,1],[414,-106,1],[414,106,1],[202,106,1]],alpha);
        prior.forEach(p=>line(p,mint,1.86));
        const progress=smooth(time,18,26.6);
        predicted.forEach((p,i)=>{
          const t=i===2?clamp((progress-.69)/.31):progress;
          const sub=p.slice(0,Math.ceil(p.length*t));
          if(sub.length){
            line(sub,blue,2.12);
            if(time>28)line(sub,mint,2.12,smooth(time,28,30));
            if(t>0&&t<1)pin(sub.at(-1),2.8,blue);
          }
        });
        if(time<33){
          for(const s of [-1,1])pin([202,s*17,1.35],4.15+.42*Math.sin(time*2.6));
          if(labels&&time<21)tag([202,-17,1.35],en?(time<9?'Tile edge':'Point prompts'):(time<9?'图块交界':'交点提示'),gold,1.85,-4.0);
        }
        if(labels&&time>=23&&time<32)tag([324,41,1.35],time<28?(en?'Prediction':'生成边界'):(en?'Accepted':'通过校验'),time<28?blue:mint,-2.6,2.7);
      }else{
        const [low,high,joins]=paths;
        const showPrompts=time>=18&&time<27;
        if(mode!==1){
          low.forEach(p=>line(p,blue,2,1,false,mode===0));
          if(mode===0)joins.forEach(p=>line(p,'#8dacc9',1,.72,false,true));
        }
        const seam=296;
        if(mode!==2){
          for(const p of high){
            if(!showPrompts)line(p,mint,2.1);
            else{
              line(p,mint,1.06,.6,true);
              const stop=Math.round(mix(seam,p.length-1,smooth(time,19,26.25)));
              line(p.slice(0,stop+1),mint,2.1);
              pin(p[seam],4.05+.36*Math.sin(time*2.6));
            }
          }
          if(showPrompts)line(high.map(p=>p[seam]),gold,1.1,.95,true);
        }
        if(labels){
          if(mode!==2)tag(high[1][445],en?'Upper deck':'上层桥面',mint,1.6,-3.25);
          if(mode!==1)tag(low[0].find(p=>p[1]>=38),en?'Lower road':'下层道路',blue,4.55,3.05);
        }
      }
    }
    ctx.restore();
  };
}
const api={copy,camera,renderer,offline:(canvas,scene)=>renderer(canvas,scene,true)};
if(typeof module!=='undefined')module.exports=api;
else root.CloudDemo=api;
})(typeof window==='undefined'?globalThis:window);

if(typeof window!=='undefined')window.CloudDemo.mount=function(openMedia){
  'use strict';
  const {renderer,copy,camera}=window.CloudDemo;
  const q=s=>document.querySelector(s),buttons=s=>Array.from(document.querySelectorAll(s));
  const holder=q('#cloud'),shell=q('#cloud-shell'),canvas=q('#cloud-map');
  const dialog=q('#cloud-dialog'),viewer=q('#viewer'),enlarge=q('#cloud-enlarge');
  const play=q('#cloud-play'),range=q('#cloud-range'),speed=q('#cloud-speed');
  const layers=q('.cloud-layers'),trace=q('#cloud-trace');
  const scenes=buttons('[data-scene]'),angles=buttons('[data-angle]'),levels=buttons('[data-layer]');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let scene=+(location.hash==='#overpass'),time=0,playing=!reduced,en=false;
  let visible=false,drawId=0,last=0,rendered=-1,dpr=1,rate=1;
  let pose=null,mode=0,view='orbit',show=true;
  const t=(zh,eng)=>en?eng:zh;
  const step=()=>Math.min(3,Math.floor(time/9));
  const clock=n=>'00:'+String(Math.floor(n)).padStart(2,'0');
  const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  const paint=[];
  const views=[
    ['查看点云输入','隐藏预测边界，观察路面标线和路缘在点云中的形状。打开「边界线」即可对照预测结果。','Inspect the input','Study the markings and curbs in the point cloud. Turn on Contours to compare the predictions.'],
    ['上层 · 直行桥面','桥面的两条边界贯穿交叉区域。下方的弯道不能为这条序列提供交点提示。','Upper deck','The two bridge contours continue across the span. The curved road below cannot supply prompts for this sequence.'],
    ['下层 · 桥下弯道','移开桥面后，可以看到弯道从交叉区域连续穿过。它的边界在这一层独立生成。','Lower road','With the deck hidden, the curve runs continuously through the crossing. Its contours are traced independently.']
  ];
  function draw(){
    const idx=step();
    const key=idx+4*mode+(show?0:12);
    if(key!==rendered){
      const [zh,note,eng,detail]=!show?views[0]:mode?views[mode]:copy[scene][idx];
      set(q('.cloud-title h3'),t(zh,eng));
      set(q('.cloud-reading p'),t(note,detail));
      set(q('#cloud-step'),(idx+1)+' / 4');
      q('#cloud-prev').disabled=idx===0;
      q('#cloud-next').disabled=idx===3;
      canvas.setAttribute('aria-label',t(zh,eng)+' · '+t(note,detail));
      rendered=key;
    }
    if(visible){
      if(!paint[scene])paint[scene]=renderer(canvas,scene);
      paint[scene](time,{dpr,en,mode,trace:show,pose});
    }
    range.value=String(time);
    range.style.setProperty('--progress',(time/36*100)+'%');
    set(q('#cloud-time'),clock(time)+' / 00:36');
  }
  function tick(now){
    if(!last)last=now;
    const dt=now-last;
    if(dt>=32){
      time=Math.min(36,time+Math.min(dt,160)*rate/1000);
      last=now;
      if(time>=36){playing=false;sync();return}
      draw();
    }
    drawId=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(drawId);last=0;
    layers.hidden=!scene;
    scenes.forEach((b,i)=>press(b,i===scene));
    levels.forEach((b,i)=>press(b,i===mode));
    angles.forEach(b=>press(b,b.dataset.angle===view));
    press(trace,show);
    const label=playing?t('暂停三维演示','Pause 3D demo'):time>=36?t('重新播放三维演示','Replay 3D demo'):t('播放三维演示','Play 3D demo');
    play.setAttribute('aria-label',label);play.title=label;
    play.querySelector('use').setAttribute('href',playing?'#pause':time>=36?'#repeat':'#play');
    enlarge.querySelector('use').setAttribute('href',dialog.open?'#close':'#expand');
    set(enlarge.querySelector('span'),dialog.open?t('关闭','Close'):t('放大演示','Expand 3D'));
    draw();
    if(visible&&playing&&!document.hidden&&!viewer.open)drawId=requestAnimationFrame(tick);
  }
  function measure(){
    const {width,height}=canvas.getBoundingClientRect();
    if(!width||!height)return;
    dpr=Math.min(Math.max(1.6,window.devicePixelRatio||1),2.5,2450/width,1550/height,Math.sqrt(2800000/(width*height)));
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;draw();
    }
  }
  function reset(){
    pose=null;view='orbit';mode=0;show=true;
  }
  function select(i){
    scene=i;time=0;rendered=-1;playing=!reduced;
    reset();sync();
  }
  scenes.forEach((b,i)=>b.onclick=()=>{
    select(i);
    if(location.protocol!=='file:')history.replaceState(null,'',i?'#overpass':'#cloud');
  });
  window.addEventListener('hashchange',()=>{
    if(location.hash==='#overpass'||location.hash==='#cloud')select(+(location.hash==='#overpass'));
  });
  function manual(){
    playing=false;
    if(!pose)pose=camera(scene,time);
    return pose;
  }
  function zoom(f){
    const p=manual();
    p[5]=Math.max(85,Math.min(740,p[5]*f));sync();
  }
  function orbit(dx,dy){
    const p=manual();view='orbit';
    p[3]+=dx*.007;p[4]=Math.min(Math.PI/2,Math.max(.07,p[4]+dy*.006));
    sync();
  }
  angles.forEach(b=>b.onclick=()=>{
    const v=b.dataset.angle;
    if(scene&&v==='plan')time=8;
    if(scene&&v==='side')time=16;
    pose=camera(scene,time);playing=false;view=v;
    if(v==='side')pose=scene?camera(1,16):[202,0,3,-.23,.24,385];
    if(v==='plan')pose=scene?[22,0,6,0,Math.PI/2,395]:[204,0,0,0,Math.PI/2,454];
    if(v==='orbit'){if(scene)time=0;pose=camera(scene,0)}
    sync();
  });
  levels.forEach((b,i)=>b.onclick=()=>{playing=false;mode=i;sync()});
  trace.onclick=()=>{playing=false;show=!show;sync()};
  q('#cloud-home').onclick=()=>{reset();sync()};
  q('#cloud-in').onclick=()=>zoom(.8);
  q('#cloud-out').onclick=()=>zoom(1.25);
  function skip(to){
    reset();time=Math.max(0,Math.min(36,to));playing=false;sync();
  }
  q('#cloud-prev').onclick=()=>skip((step()-1)*9+6.5);
  q('#cloud-next').onclick=()=>skip((step()+1)*9+6.5);
  play.onclick=()=>{
    if(!playing){if(time>=36)time=0;reset()}
    playing=!playing;sync();
  };
  range.oninput=()=>skip(+range.value);
  speed.onclick=()=>{
    rate=rate===1 ? .5 : rate===.5 ? .25 : 1;set(speed,rate+'×');
  };
  const touch=new Map();
  function distance(){
    const [p,r]=touch.values();return Math.hypot(r[0]-p[0],r[1]-p[1]);
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);touch.set(e.pointerId,[e.clientX,e.clientY]);
  };
  canvas.onpointermove=e=>{
    const p=touch.get(e.pointerId);
    if(!p)return;
    const pinch=touch.size===2?distance():0;
    touch.set(e.pointerId,[e.clientX,e.clientY]);
    if(pinch)zoom(pinch/Math.max(2,distance()));
    else if(touch.size===1)orbit(e.clientX-p[0],e.clientY-p[1]);
  };
  canvas.onlostpointercapture=e=>touch.delete(e.pointerId);
  canvas.addEventListener('wheel',e=>{
    if(dialog.open||e.ctrlKey){
      e.preventDefault();zoom(Math.exp(e.deltaY*.002));
    }
  },{passive:false});
  canvas.onkeydown=e=>{
    if(e.key===' ')play.click();
    else if(['-','+','='].includes(e.key))zoom(e.key==='-'?1.25:.8);
    else if(e.key==='Home')q('#cloud-home').click();
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')orbit(e.key==='ArrowLeft'?-15:15,0);
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')orbit(0,e.key==='ArrowUp'?15:-15);
    else return;
    e.preventDefault();
  };
  q('#cloud-original').onclick=()=>openMedia(scene?'ramp':'junction');
  enlarge.onclick=()=>{
    if(dialog.open){dialog.close();return}
    holder.style.minHeight=holder.offsetHeight+'px';
    dialog.append(shell);dialog.showModal();dialog.scrollTop=0;measure();sync();
  };
  dialog.addEventListener('click',e=>{if(e.target===dialog&&
      (e.clientX<dialog.offsetLeft||e.clientX>dialog.offsetLeft+dialog.offsetWidth||
       e.clientY<dialog.offsetTop||e.clientY>dialog.offsetTop+dialog.offsetHeight))dialog.close()});
  dialog.addEventListener('close',()=>{
    holder.append(shell);holder.style.minHeight='';measure();sync();enlarge.focus({preventScroll:true});
  });
  new ResizeObserver(measure).observe(canvas);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting&&entry.intersectionRatio>.12;measure();sync();
  },{threshold:[0,.13]}).observe(canvas);
  new MutationObserver(sync).observe(viewer,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',sync);
  return {localize(value){
    en=value;rendered=-1;
    buttons('#cloud-shell button[aria-label]').forEach(b=>b.title=b.getAttribute('aria-label'));
    sync();
  }};
};
