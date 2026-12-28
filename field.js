/* A three-half-twist ribbon. Its edges meet with reversed coordinates. */
(() => {
  'use strict';
  const vertex = `
    precision highp float;
    attribute vec4 seed;
    uniform float t;
    uniform vec2 tilt;
    uniform vec2 view;
    uniform float pixel;
    varying vec4 pigment;
    varying float mist;
    void main() {
      float u = seed.x + t * 0.065;
      float v = seed.y;
      float row = seed.z;
      float kind = seed.w;
      float yaw = 2.34 + 0.14 * sin(t*0.19) + tilt.x * 0.083;
      float spin = 0.74 + 0.64 * sin(t*0.236) + 0.11 * sin(0.49*t) + tilt.y * 0.11;
      float a = 1.5*u + spin;
      float undulate = 0.125 + 0.024*cos(4.0*u - 0.62*t);
      float ridge = undulate * sin(3.14159265*v);
      float width = 0.66*v;
      float height = width * sin(a) + ridge * cos(a);
      float az = u + 0.40*v*sin(0.5*u) + 0.5*height;
      float r = 1.03 + width*cos(a) - ridge*sin(a) + 0.14*cos(3.0*az + yaw);
      float x0 = r*cos(az - yaw);
      float y0 = r*sin(az - yaw);
      float z0 = height + 0.45*sin(2.0*az - 0.60 + 0.13*sin(t*0.31));
      float y1 = y0*0.59 + z0*0.81;
      float z = z0*0.59 - y0*0.81;
      float x = x0*0.955 + y1*0.30;
      float y = y1*0.955 - x0*0.30;
      float density = 0.84 + 0.43*z;
      float size = 2.20;
      float sheen = pow(max(0.0,cos(3.0*u - 0.8*t + 4.0*abs(v))),12.0);
      float power = density * (row + 0.47*sheen);
      float blur = 0.0;
      if (kind == 1.0) {
        // Interlaced threads near the tips of the surface.
        size = 1.36;
        power = (0.92 + 0.50*sheen) * density;
      } else if (kind == 2.0) {
        // Separate scatter volume, moving with the base surface.
        float scatter = 0.039 + row*row * (0.29 + 0.15*cos(u*2.0 - t*0.2));
        x += scatter * sin(32.0*row + 0.2*t + v*31.7);
        y += scatter * cos(62.0*row - 0.1*t + v*81.2);
        z += scatter * cos(74.0*row + v*22.6);
        float flicker = 0.5 + 0.5*cos(u*20.0 + t*0.96 + row*31.0);
        size = 0.78 + 1.82*flicker;
        power = (0.10 + 0.56*flicker)*density * (1.0-0.30*row);
        if (row > 0.925) { size *= 3.3; power *= 0.19; blur=1.0; }
      } else if (kind == 3.0) {
        size = 35.0;
        power = density*(0.041+0.052*sheen);
        blur = 1.0;
      }
      float depth = 4.0/(4.0-z);
      float dx = 0.025 + 0.479*x*depth;
      float dy = -0.007 - 0.537*y*depth;

      // Optical density of each layer of a translucent blue surface.
      float mixx = max(0.0,min(1.0,0.59-0.48*x+0.16*y-0.21*z+0.09*sin(3.14159265*abs(v))));
      float red = 1.5-0.50*mixx;
      float green = 0.16 + 0.75*pow(mixx,1.1);
      float blue = 0.024 + 0.031*mixx;
      float diameter = size * depth * pixel;
      power *= min(1.0,diameter*diameter);
      power *= max(0.0,min(1.0,(1.0 - max(abs(dx),abs(dy)))*11.5));
      gl_Position = vec4(dx*view.x,dy*view.y,0.0,1.0);
      gl_PointSize = max(1.0,diameter);
      pigment = vec4(red,green,blue,power);
      mist = blur;
    }`;
  const fragment = `
    precision mediump float;
    varying vec4 pigment;
    varying float mist;
    void main() {
      vec2 q = gl_PointCoord*2.0-1.0;
      float d = dot(q,q);
      float strength = max(0.0,1.0-d);
      float profile = mix(min(1.0,1.35*strength),strength*strength*strength,mist);
      gl_FragColor = vec4(exp(-pigment.a * profile * pigment.rgb),1.0);
    }`;

  function seeds() {
    let seed = 923;
    const rand = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
    const particles = [];
    const tau = Math.PI*2;
    for (let i=0; i<448; i++) {
      for (let j=0; j<=112; j++) {
        const ink = (j%8===0 ? 1.26 : .61) * (.84+.32*rand());
        particles.push(tau*i/448, j/56-1, ink, 0);
        if (j%8===0 && i%4===0) particles.push(tau*i/448, j/56-1, ink, 3);
      }
    }
    for (let i=0;i<1500;i++) {
      for (const v of [.70,.93,1.015]) {
        particles.push(tau*i/1500,v,1,1,tau*i/1500,-v,1,1);
      }
    }
    for (let i=0;i<7000;i++) particles.push(rand()*tau,rand()*2.12-1.06,rand(),2);
    return new Float32Array(particles);
  }

  window.startField = canvas => {
    const gl=canvas.getContext('webgl',{
      alpha:true,depth:false,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'
    });
    const still={pause(){},play(){}};
    if(!gl) return still;
    const particles=seeds();
    let program, timeUniform, tiltUniform, scaleUniform, viewUniform;
    const compile=(type,src)=>{
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      return shader;
    };
    function init() {
      program=gl.createProgram();
      gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
      gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return false;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,particles,gl.STATIC_DRAW);
      const attr=gl.getAttribLocation(program,'seed');
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,4,gl.FLOAT,false,0,0);
      timeUniform=gl.getUniformLocation(program,'t');
      tiltUniform=gl.getUniformLocation(program,'tilt');
      scaleUniform=gl.getUniformLocation(program,'pixel');
      viewUniform=gl.getUniformLocation(program,'view');
      gl.enable(gl.BLEND);
      gl.disable(gl.DITHER);
      gl.clearColor(1,1,1,1);
      gl.blendFunc(gl.ZERO,gl.SRC_COLOR);
      return true;
    }
    if(!init()) return still;
    let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width=0,height=0,visible=true,last=0,clock=0,request=0;
    let aimX=0,aimY=0,tiltX=0,tiltY=0;
    function draw(){
      if(!width || !height || gl.isContextLost()) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(timeUniform,clock);
      gl.uniform2f(tiltUniform,tiltX,tiltY);
      gl.drawArrays(gl.POINTS,0,particles.length/4);
      canvas.dataset.rendered='true';
    }
    function frame(now){
      if(!last || now-last>=31) {
        clock+=last?Math.min(.08,(now-last)/1000):0;
        last=now;
        tiltX+=(aimX-tiltX)*.065;
        tiltY+=(aimY-tiltY)*.065;
        draw();
      }
      request=requestAnimationFrame(frame);
    }
    function sync(){
      const run=!paused&&visible&&!document.hidden&&!gl.isContextLost()&&width&&height;
      if(run&&!request){ last=0; request=requestAnimationFrame(frame); }
      if(!run&&request){ cancelAnimationFrame(request); request=0; }
    }
    function resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h){ width=height=0; sync(); return; }
      const ratio=Math.min(2.5,Math.max(1,devicePixelRatio || 1),1920/w,1400/h);
      canvas.width=width=Math.round(w*ratio);
      canvas.height=height=Math.round(h*ratio);
      const k=Math.min(width/840,height/540);
      gl.viewport(0,0,width,height);
      gl.uniform1f(scaleUniform,k);
      gl.uniform2f(viewUniform,k*840/width,k*540/height);
      draw(); sync();
    }
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault(); delete canvas.dataset.rendered; sync();
    });
    canvas.addEventListener('webglcontextrestored',()=>{ if(init()) resize(); });
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerType!=='mouse') return;
      aimX=2*e.offsetX/canvas.clientWidth-1;
      aimY=2*e.offsetY/canvas.clientHeight-1;
    });
    canvas.addEventListener('pointerleave',()=>{aimX=aimY=0});
    document.addEventListener('visibilitychange',sync);
    if('IntersectionObserver' in window) {
      const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});
      observer.observe(canvas);
    }
    if('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize',resize);
    resize();
    return {pause(){paused=true;sync()},play(){paused=false;sync()}};
  };
})();
