/* An illustrative reconstruction from two overhead recordings. Distances and
   heights are in drawing units. Nothing here represents surveyed XYZ data. */
(function (root) {
'use strict';
const mint='#45f7ce', blue='#64bcff', gold='#ffc65c';
const copy=[
  [
    ['同一段路，两张图都看得见','路边停着几辆车，遮住了部分路缘，周围的点云也很模糊。相邻两图重叠 50%，黄色区域里能看到同一个白箭头。','Two images share a stretch of road','Parked vehicles obscure the curb and scatter the returns. The tiles overlap by 50%. Look for the same white arrow in both yellow bands.'],
    ['各自识别，画出了两条线','模型每次只看一张图。路缘模糊的地方，图 A 沿外缘画，图 B 选了更靠里的线。两图叠回去，白箭头重合了，边界却错开了。','Two predictions for one curb','The model sees one image at a time. A traces the outer curb. B picks a line farther in. When the images overlap, the arrows match but the contours do not.'],
    ['让图 B 接着图 A 画','新算法把图 A 的边界与图 B 的左边框交会的位置标成黄点。把这两个点的坐标和图 B 一起给视觉语言模型（VLM），它就有了起点。','Give B a starting point','The two yellow points mark where A’s accepted contours cross the edge of B. The VLM receives those coordinates together with image B and continues the contours.'],
    ['先检查接缝，再传给下一张图','回看白箭头旁的那段路缘，两次预测接成了一条线。系统还会检查端点与轮廓形状，确认后再把结果传下去。','Check the seam before moving on','Look beside the same arrow. The two predictions form a single contour. The system checks endpoints and shape before passing the result on.']
  ],[
    ['同一位置有两层路','黄框从左下角开始扫描，白点标出图框上的交点。已经识别的边界保持不动，每一窗只续画新出现的部分。','Two roads at the same location','Scanning starts in the lower left. White dots mark intersections with the window. Existing contours stay in place as each window adds only the new segments.'],
    ['窗口没动，路面换了','看桥下的纵向道路。同一个黄框先识别桥面，再识别地面。系统比较重叠区的采样高程，筛选能提供交点的同层邻图。','Same window, different surfaces','At the crossing, the same window reads the deck first, then the road beneath it. Elevation samples in the overlap identify neighbors on the same surface.'],
    ['只从同层边界接着画','俯视时，桥面和地面的边界在图内交叉。传给模型的是同层轮廓与图框的交点。沿着白点看，桥下的道路会独立向上延伸。','Continue on the same surface','The deck and ground cross in projection. Prompts come from contours on the matching surface at the tile edge. The road below continues north on its own.'],
    ['旋转轮廓，看清上下层','从侧面看，双向高架跨过地面主路，沿缓坡接入右侧路网。两层共用同一套序列识别方法，交叉处的边界各自连续。','Rotate the contours to see the separation','The two-way bridge clears the road below and descends gradually to the right. Both levels use the same sequence model and stay distinct at the crossing.']
  ]
];
// Recorded input windows, in playback order. A location can appear twice.
// Each prompt carries its contour ID as well as its observed screen position.
// 0–3 are the western, northeast, southeast and inner edges, 4–5 the deck.
const scans=[
  [  7,326,345,0,[[0,423,530],[2,433,530]]],
  [ 18,419,345,0,[[0,423,530],[2,433,530]]],
  [ 29,512,345,0,[[3,512,366.9],[2,512,394.3]]],
  [ 40,326,252,1,[[5,326,344.5],[4,326,365.2]]],
  [ 51,326,252,0,[[0,451.5,437],[2,460.2,437]]],
  [ 64,419,252,1,[[5,419,333.4],[4,419,354]]],
  [ 76,419,252,0,[[0,451.4,437],[2,460.2,437]]],
  [ 89,512,252,0,[[3,512,270.4],[4,512,343.2],[3,512,366.9],[2,512,394.3]]],
  [102,326,159,0,[[0,472.2,344.5],[3,491.9,344.6]]],
  [114,419,159,1,[[5,419,333.4],[4,512,343.3],[0,472.2,344.5],[4,501.8,344.6]]],
  [124,419,159,0,[[3,491.8,344.3],[0,472.2,344.5]]],
  [139,512,159,0,[[0,512,195],[3,512,270.4],[4,512,343.1],[2,675,344.6],[3,639.2,344.8]]],
  [152,326, 66,0,[[0,490.5,252]]],
  [164,419, 66,0,[[0,490.5,252],[1,539.1,252]]],
  [177,512, 66,0,[[0,512,195],[1,539.3,252]]]
].map(([start,x,y,deck,pins])=>({start,x,y,deck,pins}));
const frameAt=t=>7+(t-4)*7.2;
function scanIndex(t){
  const frame=frameAt(t);
  if(frame>=187)return scans.length;
  let i=0;
  while(i<scans.length&&scans[i].start<=frame)i++;
  return i-1;
}
const scanTime=i=>4+((scans[i+1]?.start??187)-7.7)/7.2;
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
  // Build the elevated deck as one continuous two-way cross section.
  function bridge(path,height){
    const edges=[[],[]],dy=-.119;
    let prev;
    path.forEach(([x,y,z],i)=>{
      const pos=(s,h=0,l=0)=>[x+l,y+s+dy*l,Math.max(-.04,(l?height(x+480+l):z)+h)];
      const lo=pos(10.32),hi=pos(-10.32);
      edges[0].push(pos(10.32,.52));edges[1].push(pos(-10.32,.52));
      if(prev)masks.push([prev[0],prev[1],hi,lo]);
      prev=[lo,hi];
      for(let j=-10.27;j<10.27;j+=.413){
        const u=j+random()*.4;
        grain(...pos(u,noise()*.19,noise()*.49),[114,141,159],.47+random()*.55,.97,2);
      }
      for(const s of [-1,1]){
        grain(...pos(s*.32,.15),[236,227,189],1,1.1,2);
        if(i%23<10)grain(...pos(s*5.36,.17),white,.94,1.04,2);
        grain(...pos(s*9.82,.13),silver,1,1,2);
        grain(...pos(s*10.32,.56),white,.87,1,2);
        const rail=1.45*(1-smooth(x,19,32));
        if(i%8===0&&rail>0)stroke(pos(s*10.32),pos(s*10.32,rail),silver,.35,1,2);
        grain(...pos(s*10.32,rail),steel,.98,1,2);
        // Near the landing the parapet becomes a short retaining wall.
        for(let h=0;h<(x>=20?z:2.15);h+=.33)
          grain(...pos(s*10.31,-h),h<1?silver:concrete,.95,1,2);
        if(z>3)grain(...pos(s*6.4,-2.1),steel,.87,.95,2);
      }
      if(i%103===37&&i<410)lamp(pos(-10.24),0,1,2);
      if(i===100||i===298||i===214)car(pos,i===214?-7.6:7.6,2);
    });
    return edges;
  }
  // Rasterize the road footprint once, including any islands. A junction
  // does not contain the two superimposed edges of separate road strips.
  const trace=coords=>curve(coords.map(([x,y,z=.54])=>[x,y,z]));
  function scan(rings,stride,fn){
    let lo=Infinity,hi=-Infinity;
    const segments=[];
    for(const ring of rings){
      let a=ring.at(-1);
      for(const b of ring){
        if(b[1]!==a[1])segments.push(a[1]<b[1]?[a,b]:[b,a]);
        lo=Math.min(lo,b[1]);hi=Math.max(hi,b[1]);a=b;
      }
    }
    segments.sort((a,b)=>a[0][1]-b[0][1]);
    let index=0,active=[];
    for(let y=lo+.03;y<hi;y+=stride){
      while(index<segments.length&&segments[index][0][1]<=y)active.push(segments[index++]);
      active=active.filter(pair=>pair[1][1]>y);
      const limits=active.map(([a,b])=>mix(a[0],b[0],(y-a[1])/(b[1]-a[1]))).sort((a,b)=>a-b);
      for(let j=1;j<limits.length;j+=2){
        const start=limits[j-1],end=limits[j];
        for(let x=start+random()*stride;x<end;x+=stride)
          fn(x+noise()*stride*.88,y+noise()*stride*.91,Math.min(x-start,end-x));
      }
    }
  }
  // Missing returns are coherent patches in world coordinates. The observation
  // stays fixed when switching between the two inference results.
  const spots=[[148,-16,21,5],[177,-16,17,5],[213,-17,22,9],[235,-17,25,8.4],[249,-16,14,7],[272,-17,23,4],
    [120,17,15,3.6],[169,15,12,6],[203,17,19,5],[249,16,31,4],[307,17,11,4]];
  function loss(x,y){
    if(scene||Math.abs(y)>34)return 0;
    let v=0;
    for(const [u,w,a,b] of spots){
      const dx=(x-u)/a,dy=(y-w)/b;
      v=Math.max(v,1-dx*dx-dy*dy);
    }
    return clamp(v*1.54);
  }
  function surface(rings){
    scan(rings,.415,(x,y,d)=>{
      const edge=scene?d:Math.min(d,Math.abs(Math.abs(y)-17));
      const fade=loss(x,y);
      const bands=.07*Math.sin(y*1.23+x*.022)+.06*Math.sin(x*.51+y*.14);
      const missing=fade*(.79+.15*Math.cos(1.2*x))+.05+.13*clamp(1-edge/2.1);
      if(random()<missing)return;
      const z=noise()*(.13+fade*1.65)+.04*Math.sin(.35*x);
      const intensity=(.44+random()*.58+bands)*(.96-fade*.46);
      const jitter=fade*fade;
      grain(x+jitter*noise()*3.8,y+jitter*noise()*5.6,z,[99,118,133],intensity,.94,1);
      if(random()<.022)grain(x,y,z+.09,steel,.86,.8,1);
    });
  }
  function kerb(path){
    let s=0;
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i],[px,py]=path[i-1],d=Math.hypot(x-px,y-py);
      if(!d)continue;
      s+=d;
      const dx=(y-py)/d,dy=(px-x)/d;
      const obscure=loss(x,y);
      const weak=obscure*.84+.12+.16*Math.sin(s*.32)+.13*Math.sin(.18*s);
      if(random()>weak&&obscure<.97){
        grain(x+noise()*.39,y+noise()*.39,.31+noise()*.34,silver,.88,1.07,1);
        grain(x+noise()*.28,y+noise()*.28,.1,white,.74,.9,1);
      }
      const spread=(1+1.2*Math.sin(.13*s)**2)*(1.3+6.7*obscure);
      for(let j=0;j<5;j++){
        if(random()<obscure*.8)continue;
        const r=noise()*spread;
        grain(x+r*dx+noise()*.35,y+r*dy+noise()*.32,random()**3*(1.6+obscure),
          random()<.14?silver:concrete,.54+random()*.5,.83,1);
      }
    }
  }
  function paint(path,tone=white,period=0,lit=0,width=.26,brightness=.86){
    let s=0;
    for(let i=1;i<path.length;i++){
      const [x,y,z]=path[i],a=path[i-1],dx=x-a[0],dy=y-a[1],len=Math.hypot(dx,dy);
      s+=len;
      if(!len||period&&s%period>=lit||random()<.045+.94*loss(x,y))continue;
      const t=width/len;
      for(const j of [-.5,.5])
        grain(x+dy*t*j+noise()*.12,y-dx*t*j+noise()*.12,z,tone,brightness,.99,1);
    }
  }
  function vehicle([x,y],angle){
    const c=Math.cos(angle),s=Math.sin(angle);
    car((u,z,t)=>[x+c*t-s*u,y+s*t+c*u,z],0,1);
  }
  function verge(x,y,w=3,h=4){
    for(let i=0;i<115;i++){
      const a=tau*random(),r=w*Math.sqrt(random());
      grain(x+Math.cos(a)*r,y+Math.sin(a)*r,random()**2*h*(1-r/w*.49),random()<.17?silver:[76,116,122],.92,.83,1);
    }
  }
  if(!scene){
    // Seven observed edge fragments delimit a single branching footprint.
    const prior=[
      trace([[0,-17],[23,-17.4],[46,-17],[55,-19],[63,-23],[72,-32],[95,-65],[119,-98],[136,-124]]),
      trace([[0,17],[13,17],[20,17.8],[25,20],[26,25.5],[17,40],[1,67],[-18,96],[-32,116]]),
      trace([[158,-124],[135,-91],[112,-58],[92,-30],[89,-25],[90,-21],[94,-18.3],[105,-17.5],[135,-17.8],[168,-16.7],[202,-17]]),
      trace([[-10,116],[9,87],[27,61],[46,36],[57,24],[66,19],[79,17],[115,17.1],[135,16.65],[166,17.35],[202,17]])
    ];
    const predicted=[
      trace([[202,-17],[231,-17.55],[260,-17.6],[290,-17.4],[311,-17.8],[336,-17.8],[364,-17.2],[414,-17.65]]),
      trace([[202,17],[233,16.9],[263,17],[300,16.6],[314,17.1],[320,19.5],[323,24],[324,34],[324,60],[324.4,91],[324.4,123]]),
      trace([[340.2,123],[340,70],[340.3,36],[340.7,27],[343,21.5],[348,18.1],[359,16.8],[382,16.5],[414,16.8]])
    ];
    const [nw,sw,ne,se]=prior,[north,west,east]=predicted;
    surface([[...nw,...ne,...north,...east.slice().reverse(),...west.slice().reverse(),...se.slice().reverse(),...sw.slice().reverse()]]);
    [...prior,...predicted].forEach(kerb);
    const cross=(x,y,dx,dy,w)=>{
      for(let k=-w+1;k<w;k+=2.32)for(let v=0;v<1;v+=.4)
        stroke([x+dy*(k+v),y-dx*(k+v),.22],[x+dy*(k+v)+dx*4.2,y-dx*(k+v)+dy*4.2,.22],silver,.32,.95,1);
    };
    for(const x of [18,99,306,351])cross(x,0,1,0,15.4);
    cross(332,28,0,1,7.6);
    const fork=y=>60-y*.7;
    for(const y of [-34,33])cross(fork(y),y,-.573,.819,8.4);
    for(const [a,b] of [[0,17],[105,305],[357,414]]){
      for(const d of [-10.5,-5.3,-.32,.32,5.3,10.5]){
        const mid=Math.abs(d)<1;
        paint(trace([[a,d,.16],[b,d-.33,.16]]),mid?[220,211,184]:white,mid?0:12,4.6,.22,.89);
      }
    }
    for(const [a,b] of [[-124,-37],[41,116]])paint(trace([[fork(a),a,.2],[fork(b),b,.2]]),white,9,4);
    paint(trace([[332,36,.2],[332,123,.2]]),white,9,4);
    for(const x of [11,114,171,285,366,404])for(const side of [-1,1]){
      const y=side*8.25;
      stroke([x,y,.2],[x+side*6,y,.2],white,.26,1.22,1);
      for(const s of [-1,1])stroke([x+side*3.7,y+s*1.1,.2],[x+side*6,y,.2],white,.24,1.25,1);
    }
    // Uneven returns, stopped cars, shadows and objects near the curb.
    for(const [cx,cy,a] of [[128,-15,.05],[147,15.6,-.15],[185,-15.2,0],[218,15.4,-.09],[270,-15.6,0],[293,15.5,-.2],[394,-14,0],[246,13,.06],[326,70,1.55],[24,60,2.19]])vehicle([cx,cy],a);
    // Place the cause of the occlusion in the same world coordinates as
    // the returns. Roof, glazing and body stay registered in both crops.
    function parked(x,y,a,L,W,H,body,van=false){
      const c=Math.cos(a),s=Math.sin(a);
      const sample=(u,v,z,tint,k=1)=>{
        const j=noise()*.13,h=noise()*.14;
        grain(x+c*u-s*v+j,y+s*u+c*v+h,z+noise()*.14,tint,k,1.03,1);
      };
      for(let u=-L/2;u<L/2;u+=.24){
        const t=u/L+.5, glass=van?t>.14&&t<.23:(t>.16&&t<.32||t>.73&&t<.86);
        const roof=van?H*(.49+.51*smooth(t,.11,.23)):H*(.48+.52*smooth(t,.14,.34)*(1-smooth(t,.73,.9)));
        for(let v=-W*.5;v<W*.5;v+=.23){
          if(random()<.06)continue;
          const side=Math.abs(v)>.395*W;
          const tint=side||t<.04||t>.96?steel:glass?[64,93,120]:body;
          sample(u,v,roof-(side?.25:0),tint,van&&t>.26&&Math.sin(u*4)>.5?.75:1.02);
        }
        for(const side of [-1,1])for(let z=.25;z<roof;z+=.27){
          sample(u,side*W*.5,z,z>H*.53&&(!van||t<.27)?[55,89,121]:body,.73);
        }
      }
      for(const side of [-1,1])for(let v=-W*.5;v<W*.5;v+=.3)
        for(let z=.3;z<H*(side===1&&van?.94:.46);z+=.32)sample(side*L*.5,v,z,body,.76);
    }
    parked(205.5,-14.6,-.07,8.6,3.7,2.8,[156,193,218]);
    parked(218.2,-14.4,.025,12.9,4.45,4.8,[230,237,241],true);
    parked(242.4,-14.9,-.095,9.4,3.65,2.95,[183,210,225]);
    // Diffuse, fragmented reflections outside the vehicle silhouettes.
    for(let k=0;k<940;k++){
      const x=194+random()*73,y=-18.1+noise()*12+1.6*Math.sin(x*.26);
      if(random()<.58&&x>209&&x<249)continue;
      grain(x,y,random()**2*3.4,steel,.21+random()*.36,.78+random()*.39,1);
    }
    for(const [x,y] of [[174,19],[181,20],[144,-20],[153,-19],[237,21],[249,21],[278,-19],[295,-21],[122,20],[198,-18]]){
      for(let i=0;i<3;i++)verge(x+i*3.2,y+noise()*4,2+random()*4,2+random()*5);
    }
    for(const sign of [-1,1])for(let x=6;x<409;x+=2+random()*9){
      const y=sign*(19+random()*9);
      if(sign===-1&&x>199&&x<258)continue;
      if(Math.abs(x-fork(y))<17||sign===1&&Math.abs(x-332)<18)continue;
      if(random()<.64)verge(x,y,2+random()*4,2+random()*5);
      if(random()<.16)grove(x,y+sign*4,7+random()*10);
      if(random()<.1)lamp([x,y,0],0,-sign,1);
    }
    for(let y=-114;y<111;y+=5+random()*7)if(Math.abs(y)>31){
      for(const d of [-1,1]){
        const x=fork(y)+d*(13+random()*5);
        verge(x,y,2+random()*2);
        if(y>0)verge(332+d*(10+random()*3),y);
        if(random()<.3)grove(x+d*4,y,6+random()*7);
      }
    }
    // Earlier predictions traced from the recorded example. Several tiles
    // describe the same curb twice, at different lateral offsets.
    const older=[
      ['#23d5e8',nw],['#42c7c8',sw],['#34d7bf',trace([[-10,116],[12,82],[46,36],[61,21],[76,17],[111,17.7]])],
      ['#f3a0c4',trace([[158,-124],[114,-59],[94,-33],[89,-24],[94,-18.3],[104,-17.7]])],
      ['#71ecb4',trace([[91,-29],[89,-22],[92,-14],[99,-12.3],[124,-12.1]])],
      ['#37deed',trace([[96,-17.2],[119,-17.1],[156,-17.8]])],
      ['#b48aff',trace([[127,-11.9],[164,-12.2],[228,-12.6],[306,-12.9]])],
      ['#6ab2ff',trace([[246,-18.6],[306,-18.9],[380,-18.8],[414,-18.5]])],
      ['#63b7ff',trace([[96,11.9],[137,11.3],[209,10.7],[247,10.2]])],
      ['#6889ff',trace([[129,17.3],[172,16.7],[222,16.3]])],
      ['#ce80ff',trace([[223,15.1],[274,14.9],[311,15],[319,17],[323,22],[324,46],[324,123]])],
      ['#79deec',east]
    ];
    // Follow just one curb through two overlapping input windows. Keep
    // the original, busier example for the full-context comparison.
    const edgeA=[...ne.filter(p=>p[1]>=-19&&p[0]>=96),...north.filter(p=>p[0]<=308)];
    const edgeB=trace([[202,-10.6],[230,-10.9],[254,-11.5],[277,-12.8],[302,-16.3],[325,-17.6],[364,-17.2],[414,-17.6]]);
    paths.push(prior,predicted,older,edgeA,edgeB);

  }else{
    // Plan coordinates are registered to the same raster as the recognition windows.
    // Retain the existing lane, vegetation and pavement model in its local coordinates.
    const world=([x,y,z=.52])=>[x-480,y-334,z];
    const ref=(x,y,z=.52)=>world([326+x*.326,76+y*.33,z]);
    const route=knots=>trace(knots.map(p=>ref(...p)));
    const measured=pts=>trace(pts.map(world));
    const landing=(512-326)/.326,axis=x=>(355-.119*.326*x-76)/.33;
    const left=measured([[537.5,66],[536.5,84],[535,102],[531.5,120],[522.5,156],
      [511.7,195],[504.5,222],[500.5,232],[490.5,252],[480.5,270],[475.5,282],
      [471,301],[469.5,316],[472.2,345],[471.5,361],[469.5,381],[467.5,394],
      [461.5,410],[451.5,437],[440,465],[430,490],[426.5,510],[423,530]]);
    const northeast=measured([[557,66],[556,84],[554.5,102],[551,120],[542,156],[532,195],
      [526.5,222],[531,240],[539.2,252],[558,270],[581,292],[597,303],
      [615,307.5],[639,307],[675,303.5],[697,301]]);
    const southeast=measured([[433,530],[436,510],[439,496],[449,465],[460.2,437],[468.5,425],
      [485.5,410],[503.5,401],[511.7,394.3],[530,383],[550,382.5],[601,385.5],
      [630,387],[644,386],[653,376],[665,357],[675,345],[690,332.5],[697,329]]);
    const inside=measured([[512,322.546],[530,315],[545,309],[551,301],[552.5,292],[550.5,282],
      [540.5,270],[527.5,265],[511.7,270.4],[502.5,282],[494.5,301],[490,319],
      [491.9,344.5],[493.5,356],[497,363],[511.7,367],[530,367.5],[550,364.5],
      [565,365.5],[580,368.5],[600,371.5],[627,372.5],[639,367],[642,354],
      [639,344.6],[630,336],[615,334],[580,336],[565,337.5],[512,343.186]]);
    const ground=[left,northeast,southeast,inside];
    surface([[...left,...southeast,...northeast.slice().reverse()],inside]);
    ground.forEach(kerb);
    // All three painted gores sit on the ground. Lane markings stop at
    // merge openings instead of continuing across the adjoining road.
    const gore=pts=>{
      const corners=pts.map(([x,y])=>ref(x,y,.16));
      scan([corners],.29,(x,y)=>{
        const light=(x+y+360)%2.7<1.33;
        grain(x,y,.19,light?white:steel,light ? .97 : .6,1,1);
      });
      for(let i=0;i<3;i++)stroke(corners[i],corners[(i+1)%3],white,.26,1,1);
    };
    gore([[579,473],[545,553],[614,535]]);
    gore([[732,652],[714,709],[787,701]]);
    gore([[975,779],[1063,770],[998,849]]);
    const lane=(pts,dashed=false,tone=white,br=.83)=>paint(route(pts.map(([x,y])=>[x,y,.2])),tone,dashed?10:0,3.8,.21,br);
    const divider=[[670,-28],[661,65],[643,155],[614,267],[581,390],[550,478],[511,552],
      [479,618],[465,681],[468,738],[477,830],[477,898],[457,982],[416,1086],[381,1168],
      [334,1260],[313,1330],[313,1375]];
    lane(divider,true,white,.94);
    lane([[1041,819],[1001,881],[969,910],[947,919],[869,916],[782,913],[728,909]],true,silver,.74);
    lane([[786,731],[900,720],[1040,703],[1142,693]],true,silver,.9);
    lane([[1063,741],[1142,732]],true,silver,.9);
    lane([[landing,axis(landing)],[766,755],[897,741],[1023,727],[1142,714]],false,[229,218,184]);
    lane([[544,917],[589,914],[658,910],[728,909]],true,silver);
    lane([[677,562],[725,608],[764,650],[815,686]],true,silver);
    for(const path of ground){
      for(let i=6;i<path.length;i+=11+Math.floor(random()*15)){
        const [x,y]=path[i];
        if(random()<.72)verge(x+noise()*2,y+noise()*2,.72+random()*1.36,.5+random()*1.4);
      }
    }
    for(const p of [[523,466],[442,626],[433,792],[421,968],[605,211],[679,989],[923,962],
      [341,1120],[969,677],[1124,670],[575,852],[667,657],[936,852],[836,880],[563,666],
      [668,523],[711,562],[1069,835],[1017,906]]){
      const [x,y]=ref(...p);
      for(let j=0;j<4;j++)verge(x+noise()*8,y+noise()*6,1.7+random()*2.6,3+random()*4);
    }
    for(const [x,y] of [[598,690],[644,666],[673,844],[830,843],[894,842],[414,631],[392,938],
      [753,564],[993,656],[329,1112],[1067,889],[378,929],[664,977],[630,159],[557,304]]){
      const [u,v]=ref(x,y);
      for(let j=0;j<3;j++)grove(u+noise()*12,v+noise()*8,6+random()*7);
    }
    for(const [x,y,a] of [[643,85,1.8],[527,485,2],[454,851,1.5],[399,1092,2],[610,907,0],[776,662,.7],[888,721,-.1],[1036,713,-.1]]){
      vehicle(ref(x,y),a);
    }
    for(const [x,y] of [[571,312],[430,681],[426,930],[993,684],[791,936],[720,589],[693,80],[1121,678]]){
      lamp(ref(x,y,0),1,0,1);
    }
    // A constant grade over the full span, then a parabolic runout
    // along the eastern approach. The tangent reaches zero at grade.
    const height=u=>{
      const end=674,transition=540,grade=.064;
      const runout=end-transition;
      return grade*(u<transition?transition-u+runout/2:Math.max(0,end-u)**2/(2*runout));
    };
    // At the abutment the deck passes its grade to the approach, while
    // the north–south road beneath the span stays at its original level.
    const terrain=(u,v)=>height(u)*smooth(u,493,512)*smooth(v,238,322)*(1-smooth(v,344,367));
    for(let k=0;k<raw.length;k+=5)raw[k+2]+=terrain(raw[k]+480,raw[k+1]+334);
    for(const path of ground)for(const p of path)p[2]+=terrain(p[0]+480,p[1]+334);
    const deck=u=>world([u,355-.119*(u-326),height(u)]);
    const high=bridge(linear(491,t=>deck(mix(326,512,t))),height);
    for(const x of [339,378,417,456])pier(...deck(x),.118,.993,10.32);
    const edges=[...ground,...high];
    // Divide each contour at the seams from the recording. Each entry
    // gives the window that first adds this interval and its end in plan.
    // A later window can prompt at an existing edge without retracing it.
    const stages=[
      [[14,522,159],[10,511.7,195],[9,490.5,252],[5,472.2,345],[1]],
      [[14,541,159],[10,539.2,252],[6,605,306],[8]],
      [[1,511.7,394.3],[2,605,386],[3,675,345],[8]],
      [[6,511.7,270.4],[5,491.9,344.5],[2,605,372],[3,639,344.6],[8,605,334],[6]],
      [[4]],[[4]]
    ];
    // One reveal time per segment. This also makes seeking deterministic:
    // the rendered line depends only on the playhead, not the playback history.
    const contours=edges.map((path,id)=>{
      const arrival=new Float32Array(path.length-1);
      let first=0;
      stages[id].forEach(([step,u,v],j,list)=>{
        let last=path.length-1;
        if(u!==undefined){
          let best=Infinity;
          for(let k=first+1;k<path.length;k++){
            const d=(path[k][0]+480-u)**2+(path[k][1]+334-v)**2;
            if(d<best){last=k;best=d}
          }
        }
        // Advance from the endpoint that is already on screen. At a new
        // branch, use its input side in the source scan.
        // Both ends of the inner curve meet the already drawn bridge.
        const leftReady=j>0?list[j-1][0]<step:id===3;
        const rightReady=j+1<list.length?list[j+1][0]<step:id===3;
        const reverse=!leftReady&&(rightReady||id===0);
        for(let k=first;k<last;k++){
          const progress=(reverse?last-k:k-first+1)/(last-first);
          arrival[k]=step-1+progress;
        }
        first=last;
      });
      return {path,arrival,elevated:id>=4};
    });
    const tiles=scans.map(({x,y,deck,pins})=>{
      const zAt=(u,v,isDeck)=>.52+(isDeck?height(u):terrain(u,v));
      const anchors=pins.map(([id,u,v])=>world([u,v,zAt(u,v,id>=4)]));
      const right=Math.min(x+186,697),bottom=y+186-(y>=252?1:0);
      const rim=(u,v)=>world([u,v,zAt(u,v,deck)]);
      const border=v=>linear(48,t=>rim(mix(x,right,t),v));
      const box=[...border(y),...border(bottom).reverse()];
      return {anchors,box};
    });
    paths.push(ground,high,tiles,contours);
  }
  return {data:new Float32Array(raw),color:new Uint32Array(colors),masks,paths};
}
// Camera tracks use an orthographic orbit so that a plan view and a side view
// are projections of the same points. Never flatten or reorder the two levels.
function camera(scene,time){
  // [time, target X, target Y, target Z, yaw, elevation, horizontal span]
  const keys=scene?[
    [0,26,-23,7,.176,.421,398],[2.25,26,-23,7,.176,.421,398],
    // Pan during the next window's initial flash. A paused last tile
    // in each row must still show both the bottom edge and its prompts.
    [4,32,104,0,0,Math.PI/2,441],[8.58,32,104,0,0,Math.PI/2,441],
    [9.16,32,11,0,0,Math.PI/2,441],[17.19,32,11,0,0,Math.PI/2,441],
    [17.77,32,-82,0,0,Math.PI/2,441],[24.13,32,-82,0,0,Math.PI/2,441],
    [24.71,32,-175,0,0,Math.PI/2,441],[29,32,-175,0,0,Math.PI/2,441],
    [30,32,-36,4,0,Math.PI/2,758],[30.4,32,-36,4,0,Math.PI/2,758],
    [31.9,32,-23,6,-.14,.53,478],[33.6,25,-20,6,.19,.255,409],
    [34.35,25,-20,6,.19,.255,409],[36,30,-28,7,.125,.398,428]
  ]:[
    [0,228,-6,1,-.18,.84,151],[1.85,228,-6,1,-.18,.84,151],
    [4,255,0,0,0,Math.PI/2,388],[14.55,255,0,0,0,Math.PI/2,388],
    [16.5,230,-6,0,0,Math.PI/2,141],[20.8,230,-6,0,0,Math.PI/2,141],
    [23,242,-2,0,0,1.38,212],[27.5,303,9,1,-.17,1.0,227],
    [30,303,9,1,-.17,1.0,227],[33.6,206,0,1,-.21,.91,439],[36,206,0,1,-.21,.91,439]
  ];
  const j=keys.findIndex(a=>a[0]>=time), b=keys[Math.max(1,j)],a=keys[Math.max(0,j-1)];
  return a.slice(1).map((v,k)=>mix(v,b[k+1],smooth(time,a[0],b[0])));
}
const models=[];
function renderer(canvas,scene,offline=false){
  const ctx=canvas.getContext('2d',{alpha:false});
  const {data,color,masks,paths}=models[scene]||(models[scene]=buildModel(scene));
  let frame,pixels,depth,back,deckMask;
  return (time,settings={})=>{
    const w=canvas.width,h=canvas.height;
    if(!w||!h)return;
    const [ox,oy,oz,yaw,alt,span]=settings.pose||camera(scene,time);
    const unit=offline?w/935:Math.max(.8,Math.min(1.62,w/500)*settings.dpr**.53);
    const mode=settings.mode??0;
    const index=scene?scanIndex(time):-1;
    const current=mode===0&&settings.trace!==false&&scans[index];
    const underlay=current&&!current.deck;
    const contoursOnly=scene&&!mode&&settings.trace!==false&&!settings.pose&&time>=30;
    const maskDeck=scene&&mode!==2&&!underlay&&!contoursOnly;
    const planFocus=smooth(time,2.25,4)*(1-smooth(time,30.4,31.9));
    const focus=settings.pose?Number(alt===Math.PI/2):planFocus;
    const scale=Math.min(w,h*(scene?mix(1.75,1.373,focus):2.36))/span;
    const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(alt),sb=Math.sin(alt);
    const ax=scale*ca,bx=-scale*sa,ay=scale*sa*sb,by=scale*ca*sb,cy=-scale*cb;
    const cx=w*.5-ox*ax-oy*bx, center=h*.5-ox*ay-oy*by-oz*cy;
    const project=([x,y,z=0])=>[cx+x*ax+y*bx,center+x*ay+y*by+z*cy,(sa*x+ca*y)*cb+z*sb];
    if(!frame||frame.width!==w||frame.height!==h){
      frame=ctx.createImageData(w,h);pixels=new Uint32Array(frame.data.buffer);
      back=new Uint32Array(pixels.length);depth=new Float32Array(pixels.length);
      if(scene)deckMask=new Uint8Array(pixels.length);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const g=Math.max(0,1-Math.hypot((x/w-.52)*1.38,(y/h-.44)*1.4));
        back[y*w+x]=0xff000000|((30+28*g)<<16)|((16+21*g)<<8)|(6+8*g);
      }
    }
    pixels.set(back);depth.fill(-10000);
    // Deck depth pre-pass. A continuous surface occludes the lower roadway
    // even through gaps in the sample cloud. In a side view it leaves headroom.
    if(maskDeck){
      deckMask.fill(0);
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
            deckMask[i]=1;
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
    for(let i=0,n=0;!contoursOnly&&i<data.length;i+=5,n++){
      const group=data[i+4];
      if(mode===1&&group!==2||(mode===2||underlay)&&group===2)continue;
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
        const [x,y]=project(p);
        if(occluded&&x>=0&&x<w&&y>=0&&y<h&&deckMask[Math.floor(y)*w+Math.floor(x)]){start=true;continue}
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
      const half=points.length/2;
      const corners=[points[0],points[half-1],points[half],points.at(-1)];
      for(let i=0;i<4;i++){
        const near=j=>corners[i].map((v,k)=>mix(v,corners[(i+j)%4][k],.062));
        line([near(3),corners[i],near(1)],gold,1.9,opacity);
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
        const [prior,predicted,older,edgeA,edgeB]=paths;
        const cyan='#42e4f3',violet='#cb9bff',ice='#f2f7ff';
        const lesson=!settings.pose&&time>=4&&time<=14.55;
        const rA=smooth(time,8.55,9.9),rB=smooth(time,9.65,11.05);
        const opening=smooth(time,5.3,7.15)*(1-smooth(time,12.55,14.35));
        // A common painted arrow is a fixed registration landmark. It is
        // drawn in road coordinates; it never moves relative to the asphalt.
        function landmark(){
          const arrow=[[221,6.7],[231,6.7],[230,4.7],[237,8.1],[230,11.5],[231,9.5],[221,9.5]];
          ctx.save();ctx.beginPath();
          for(const [x,y] of arrow){
            const p=project([x,y,.28]);ctx.lineTo(p[0],p[1]);
          }
          ctx.closePath();ctx.strokeStyle='#0b1a27bd';ctx.lineWidth=1.1*unit;ctx.stroke();
          ctx.fillStyle=ice;ctx.fill();ctx.restore();
        }
        function chip(x,y,str,color,opacity=1,anchor='center'){
          ctx.save();ctx.globalAlpha=clamp(opacity);
          ctx.font='600 '+font+'px "Helvetica Neue","Hiragino Sans GB","PingFang SC",sans-serif';
          const width=ctx.measureText(str).width+1.34*font;
          const left=clamp(x-(anchor==='center'?width/2:anchor==='right'?width:0),4,w-width-4);
          ctx.beginPath();ctx.roundRect(left,y-font*.91,width,font*1.82,.43*font);
          ctx.fillStyle='#081628f8';ctx.fill();ctx.strokeStyle=color+'80';ctx.lineWidth=unit*.9;ctx.stroke();
          ctx.fillStyle=color;ctx.textBaseline='middle';ctx.fillText(str,left+font*.67,y+font*.025);ctx.restore();
        }
        function traces(a,b,alpha=1){
          if(a>0)line(edgeA.slice(0,Math.ceil(a*edgeA.length)),cyan,2.25,alpha);
          if(b>0)line(edgeB.slice(Math.floor((1-b)*edgeB.length)),violet,2.25,alpha);
        }
        if(lesson){
          // Both crops read the very same pixels from the orthographic
          // projection. Only the sheets move, never a predicted contour.
          const outline=smooth(time,4,5)*(1-smooth(time,14.32,14.55));
          const px=x=>Math.round(project([x,0,0])[0]);
          const x0=px(96),l=px(202),r=px(308),x1=px(414);
          const mid=Math.round(h/2);
          // Leave room for the camera controls above A and below B.
          const dpr=settings.dpr;
          const inset=offline||x0>200*dpr?0:Math.min(.21*h,(w<=410*dpr?53:61)*dpr);
          const hh=Math.floor(Math.min(38*scale,h*.177,Math.max(23*scale,(mid-inset-font*1.58)/2)));
          const travel=Math.round(Math.min((h*.5-hh)*.8,hh+font*1.93,Math.max(hh+font*1.2,mid-hh-inset))*opening);
          const common=(X,Y,W,H)=>{
            ctx.fillStyle='#ffcf5c19';ctx.fillRect(X,Y,W,H);
            ctx.globalAlpha=outline;
            ctx.setLineDash([unit*3,unit*2.65]);ctx.strokeStyle=gold;ctx.lineWidth=unit;
            ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(X,Y+H);
            ctx.moveTo(X+W,Y);ctx.lineTo(X+W,Y+H);ctx.stroke();
          };
          if(travel>0){
            ctx.fillStyle='rgba(6,16,30,'+opening+')';ctx.fillRect(0,0,w,h);
            for(const [x,end,d] of [[x0,r,-travel],[l,x1,travel]]){
              ctx.putImageData(frame,0,d,x,mid-hh,end-x,2*hh);
            }
          }
          const lifted=opening>.47;
          const titleOpacity=outline*smooth(time,4.2,4.92);
          function windowFrame(X,end,d,color,isA){
            const top=mid-hh+d;
            ctx.save();
            ctx.beginPath();ctx.rect(X,top,end-X,hh*2);ctx.clip();ctx.translate(0,d);
            landmark();
            if(isA)traces(rA,0);else traces(0,rB);
            ctx.restore();
            ctx.save();ctx.globalAlpha=outline;
            ctx.strokeStyle=color;ctx.lineWidth=unit*1.3;
            ctx.strokeRect(X,top,end-X,hh*2);
            common(l,top,r-l,hh*2);
            ctx.restore();
            if(labels){
              const tagX=isA?X:end;
              const tagY=d+mid;
              const textA=en?(time<9?'Image A':'A · Outer edge'):(time<9?'图 A':'A  沿外缘');
              const textB=en?(time<10?'Image B':'B · Inside'):(time<10?'图 B':'B  偏向内侧');
              if(lifted){
                chip(isA?end+font*.86:X-font*.86,tagY,isA?textA:textB,color,titleOpacity*smooth(opening,.47,.88),isA?'left':'right');
              }
              if(opening<1)chip(tagX,isA?top-font*1.29:top+hh*2+font*1.29,isA?'A':'B',color,titleOpacity*(1-smooth(opening,.12,.48)),isA?'left':'right');
            }
          }
          windowFrame(x0,r,-travel,cyan,true);
          windowFrame(l,x1,travel,violet,false);
          if(labels){
            const gap=travel-hh;
            if(gap>0){
              ctx.save();ctx.setLineDash([unit*2.4,unit*2.8]);
              ctx.strokeStyle='#ffd37498';ctx.lineWidth=unit*.9;
              for(const x of [l,r]){ctx.beginPath();ctx.moveTo(x,mid-gap);ctx.lineTo(x,mid+gap);ctx.stroke()}
              ctx.restore();
              if(gap>font*.8)chip((l+r)/2,mid,en?'Same stretch':'同一段路',gold,smooth(gap,font*.8,font*1.24));
            }
            if(time<5.85)chip((l+r)/2,mid-hh-font*1.29,en?'50% overlap':'重叠 50%',gold,titleOpacity*(1-smooth(time,5.15,5.8)));
          }
        }else{
          landmark();
          if(time<9){
            const k=settings.pose?1:smooth(time,.15,.75)*(1-smooth(time,3.3,4));
            const ring=linear(80,u=>[227+30*Math.cos(tau*u),-15.2+7.2*Math.sin(tau*u),.65]);
            line(ring,gold,1.22,k,true);
            if(k>.36&&labels)tag([227,-22.4,.6],en?'Vehicles obscure curb':'车辆遮挡',gold,-1.3,-3.8);
          }else if(time<18){
            if(settings.pose){
              // Manual comparison retains the surrounding predictions.
              older.forEach(([color,p],i)=>{
                if(i<6||i>7)line(p,color,1.42,.62);
              });
            }
            traces(1,1);
            if(labels){
              const [a,b]=[project([229,-17.5,.52]),project([229,-10.9,.52])];
              const size=Math.min(4*unit,Math.hypot(a[0]-b[0],a[1]-b[1])*.3);
              ctx.save();ctx.strokeStyle=ice;ctx.lineWidth=unit*1.1;
              ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2));ctx.stroke();
              for(const [p,color] of [[a,cyan],[b,violet]]){
                ctx.beginPath();ctx.arc(p[0],p[1],size,0,tau);
                ctx.fillStyle=color;ctx.fill();ctx.stroke();
              }
              ctx.restore();
              tag([225,-17.5,.52],en?'A · Outer edge':'A  沿外缘',cyan,-2.7,-3.2);
              tag([234,-11,.52],en?'B · Inside':'B  偏向内侧',violet,2.9,4.65);
            }
          }else{
            const clear=smooth(time,18.05,19.25);
            if(clear<1)traces(1,1,1-clear);
            tile([[202,-106,1],[414,-106,1],[414,106,1],[202,106,1]],smooth(time,18.6,19.6)*(1-smooth(time,28,30.2)));
            prior.forEach(p=>line(p,mint,2.01,smooth(time,18,18.85)));
            const progress=smooth(time,21.75,27.8);
            predicted.forEach((p,i)=>{
              const t=i===2?clamp((progress-.65)/.35):progress;
              const sub=p.slice(0,Math.ceil(p.length*t));
              if(!sub.length)return;
              const blend=smooth(time,28,30);
              const stroke=blend===1?mint:blend===0?blue:`rgb(${100-31*blend} ${188+59*blend} ${255-49*blend})`;
              line(sub,stroke,2.07);
              if(t<1)pin(sub.at(-1),2.6,blue);
            });
            if(time>19.08&&time<29.3){
              for(const s of [-1,1])pin([202,s*17,.52],4+.4*Math.sin(time*2.6));
              if(labels&&time<24.4)tag([202,-17,.52],en?'A → B  ·  Prompts':'A → B  交点提示',gold,1.9,-3.16);
            }
            if(labels&&time>=25&&time<30.5)tag([324,38,.52],time<28?(en?'Prediction':'B 接着画'):(en?'Accepted':'通过校验'),time<28?blue:mint,-2.6,2.8);
            if(labels&&time>=31)tag([229,-17.5,.52],en?'One contour':'同一条边界',mint,1.4,-3.7);
          }
        }
      }else{
        const [ground,high,tiles,contours]=paths;
        const ink='#f8fcff';
        if(current){
          const {anchors,box}=tiles[index];
          const age=frameAt(time)-current.start;
          const end=(scans[index+1]?.start??187)-current.start;
          const playhead=index+smooth(age,5,end-1);
          tile(box,.91);
          // Merge adjacent visible segments before stroking. Old and new
          // portions share a vertex and a single stroke, including at a seam.
          for(const {path,arrival,elevated} of contours){
            let i=0;
            while(i<arrival.length){
              while(i<arrival.length&&arrival[i]>playhead)i++;
              const start=i;
              while(i<arrival.length&&arrival[i]<=playhead)i++;
              if(start<i)line(path.slice(start,i+1),mint,1.8,underlay&&elevated ? .42 : 1,false,!elevated&&maskDeck);
            }
          }
          if(age>=5){
            for(const p of anchors)pin(p,clamp(2.9*scale/unit,2.05,3.05),ink);
          }
        }else if(mode||time>=29){
          if(mode!==1)ground.forEach(p=>line(p,mint,1.8,1,false,maskDeck));
          if(mode!==2)high.forEach(p=>line(p,mint,1.8));
          if(labels){
            if(mode===2)tag([-8,18,1],en?'Ground road':'地面道路',ink,-2.4,-2.85);
            if(mode===1)tag(high[1][303],en?'Two-way deck':'双向高架',ink,1.75,-3.4);
            if(!mode&&time>=31.65){
              tag(high[1][306],en?'Elevated span':'双向高架',ink,-1.65,-3.6);
              tag([-11,56,.52],en?'Ground road':'地面道路',ink,2.2,3.3);
            }
          }
        }
      }
    }
    ctx.restore();
  };
}
const api={copy,camera,scans,scanIndex,scanTime,renderer,offline:(canvas,scene)=>renderer(canvas,scene,true)};
if(typeof module!=='undefined')module.exports=api;
else root.CloudDemo=api;
})(typeof window==='undefined'?globalThis:window);

if(typeof window!=='undefined')window.CloudDemo.mount=function(openMedia){
  'use strict';
  const {renderer,copy,camera,scans,scanIndex,scanTime}=window.CloudDemo;
  const q=s=>document.querySelector(s),buttons=s=>Array.from(document.querySelectorAll(s));
  const holder=q('#cloud'),shell=q('#cloud-shell'),canvas=q('#cloud-map');
  const dialog=q('#cloud-dialog'),viewer=q('#viewer'),enlarge=q('#cloud-enlarge');
  const why=q('#cloud-why'),play=q('#cloud-play'),range=q('#cloud-range'),speed=q('#cloud-speed');
  const layers=q('.cloud-layers:not(.cloud-compare)'),trace=q('#cloud-trace'),compare=buttons('[data-result]');
  const scenes=buttons('[data-scene]'),angles=buttons('[data-angle]'),levels=buttons('[data-layer]');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let scene=+(location.hash==='#overpass'),time=0,playing=!reduced,en=false;
  let visible=false,drawId=0,last=0,rendered=-1,dpr=1,rate=1;
  let pose=null,mode=0,view='orbit',show=true;
  const t=(zh,eng)=>en?eng:zh;
  const inspector=q('#scan-inspector'),back=q('#scan-back'),forward=q('#scan-forward');
  const step=()=>Math.min(3,Math.floor(time/9));
  const clock=n=>'00:'+String(Math.floor(n)).padStart(2,'0');
  const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  const paint=[];
  const views=[
    ['查看点云输入','隐藏预测边界，观察路面标线和路缘在点云中的形状。打开「标注」即可对照预测结果。','Inspect the input','Study the markings and curbs in the point cloud. Turn on Overlays to compare the predictions.'],
    ['高架 · 双向通行','桥面的两条边界贯穿交叉区域。下方的弯道不能为这条序列提供交点提示。','Upper deck','The two bridge contours continue across the span. The curved road below cannot supply prompts for this sequence.'],
    ['地面 · 两处回转弯','右侧两个回转弯、纵向主路与高架落地点以东的道路都在同一层。','Ground · Return bends','Both bends, the vertical road and the eastern approach are all at ground level.']
  ];
  function draw(){
    const idx=step();
    inspector.hidden=!scene||!show||!!mode;
    if(!inspector.hidden){
      const i=scanIndex(time),scan=scans[i];
      back.disabled=i<0;forward.disabled=i>=scans.length;
      const kind=scan?.deck?t('桥面','Deck'):t('地面','Ground');
      const label=scan?String(i+1).padStart(2,'0')+' / '+scans.length+' · '+kind
        :i<0?t('点云输入','Input'):t('分层结果','Result');
      set(q('#scan-name'),label);
    }
    const input=!scene&&idx===0&&!!pose;
    const key=idx+4*mode+(show?0:16)+(input?32:0);
    const selected=mode;
    if(key!==rendered){
      const [zh,note,eng,detail]=!show?views[0]:input?
        ['这段路缘看不清','黄圈内的车辆挡住了路缘，路边点云稀疏。切换到「旧结果」看两次识别的分歧，或点「重看错位过程」看两张图分别怎样画线。','A gap in the curb','Parked cars hide the curb in the yellow ring. Choose Before to see the conflicting contours, or Replay split to follow both images.']:
        mode>0?views[mode]:copy[scene][idx];
      levels.forEach(b=>press(b,+b.dataset.layer===selected));
      compare.forEach((b,i)=>press(b,show&&i===(idx===0?0:idx===1?1:2)));
      set(q('.cloud-title h3'),t(zh,eng));
      set(q('.cloud-reading p'),t(note,detail));
      set(q('#cloud-step'),(idx+1)+' / 4');
      q('#cloud-prev').disabled=idx===0;
      q('#cloud-next').disabled=idx===3;
      canvas.setAttribute('aria-label',t(zh,eng)+' · '+t(note,detail));
      rendered=key;
    }
    if(visible||paint.length){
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
    layers.hidden=!scene;why.hidden=!!scene;
    scenes.forEach((b,i)=>press(b,i===scene));
    q('.cloud-compare').hidden=!!scene;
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
    if(scene&&v==='side'){time=33.6;mode=0;show=true}
    pose=camera(scene,time);playing=false;view=v;
    if(v==='side')pose=scene?camera(1,33.6):[202,0,3,-.23,.24,385];
    if(v==='plan'){
      pose=scene?(scans[scanIndex(time)]&&!mode?camera(1,time):[32,-36,6,0,Math.PI/2,755]):[204,0,0,0,Math.PI/2,454];
      if(scene)pose[4]=Math.PI/2;
      if(scene&&mode===2)pose=[76,-36,0,0,Math.PI/2,720];
      if(scene&&mode===1)pose=[-64,0,4,0,Math.PI/2,290];
    }
    if(v==='orbit'){
      pose=camera(scene,0);
      if(scene&&mode===2)pose=[83,-17,0,-.12,1,310];
      if(scene&&mode===1)pose=[-64,0,5,-.31,.59,282];
    }
    sync();
  });
  levels.forEach(b=>b.onclick=()=>{
    playing=false;mode=+b.dataset.layer;show=true;
    if(view==='plan')pose=mode===2?[76,-36,0,0,Math.PI/2,720]:mode===1?[-64,0,4,0,Math.PI/2,290]:[32,-36,6,0,Math.PI/2,755];
    else if(view==='side')pose=camera(1,33.6);
    else if(mode===1)pose=[-64,0,5,-.31,.59,282];
    else pose=mode===2?[83,-17,0,-.12,1,310]:camera(1,0);
    if(!mode)time=36;
    sync();
  });
  compare.forEach((b,i)=>b.onclick=()=>{
    // Compare precisely the same area, even after a manual orbit or zoom.
    if(!pose)pose=[209,0,1,-.055,1.32,361];
    time=[6,15,35][i];playing=false;show=true;mode=0;sync();
  });
  why.onclick=()=>{
    reset();time=3.55;playing=true;sync();
    if(dialog.open)dialog.scrollTop=0;
    else if(canvas.getBoundingClientRect().top<80)holder.scrollIntoView({block:'start',behavior:'instant'});
  };
  trace.onclick=()=>{playing=false;show=!show;sync()};
  q('#cloud-home').onclick=()=>{reset();sync()};
  q('#cloud-in').onclick=()=>zoom(.8);
  q('#cloud-out').onclick=()=>zoom(1.25);
  function skip(to){
    reset();time=Math.max(0,Math.min(36,to));playing=false;sync();
  }
  const walk=dir=>{
    const n=scanIndex(time)+dir;
    skip(n<0?0:n>=scans.length?33.6:scanTime(n));
  };
  back.onclick=()=>walk(-1);
  forward.onclick=()=>walk(1);
  const keyframe=i=>scene?[2,12,20.8,33.6][i]:[7.6,17,23.5,35][i];
  q('#cloud-prev').onclick=()=>skip(keyframe(step()-1));
  q('#cloud-next').onclick=()=>skip(keyframe(step()+1));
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
    visible=entry.isIntersecting&&entry.intersectionRatio>=.45;measure();sync();
  },{threshold:[0,.45]}).observe(canvas);
  new MutationObserver(sync).observe(viewer,{attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',sync);
  return {localize(value){
    en=value;rendered=-1;
    buttons('#cloud-shell button[aria-label]').forEach(b=>b.title=b.getAttribute('aria-label'));
    sync();
  }};
};
