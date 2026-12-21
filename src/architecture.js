/* One world unit is a metre. The apse and all five portals share a local
   coordinate system: the viewer approaches along -Z, and Y is up. */
window.buildCastle = function (scene, maps, time, galleries, footprint, renderer) {
  const T=THREE, {rooms,smooth}=Journey, PI=Math.PI, W=10.4
  const side=T.DoubleSide
  const halls=new T.Group(), outside=new T.Group()
  scene.add(halls,outside)
  function material(map,color=0xffffff,extra={}) {
    return new T.MeshBasicMaterial({map,color,side,...extra})
  }
  function place(parent,object,x=0,y=0,z=0,angle=0) {
    object.position.set(x,y,z);object.rotation.y=angle
    parent.add(object)
    return object
  }
  function mesh(parent,geometry,mat,...args){
    return place(parent,new T.Mesh(geometry,mat),...args)
  }
  const geo=(xyz,uv,index)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    return g
  }
  // Aggregate repeated architectural trim per material so each bay is cheap to draw.
  const runs=[]
  function batch(parent,section=0){
    parent.updateWorldMatrix(true,true)
    const inverse=parent.matrixWorld.clone().invert()
    const batches=new Map(),groups=[]
    parent.traverse(node=>{
      if(node!==parent && node.isGroup)groups.push(node)
      if(!node.isMesh || node.userData.live) return
      const g=node.geometry,m=node.material
      if(!batches.has(m))batches.set(m,{vertices:0,indices:0,nodes:[]})
      const b=batches.get(m)
      b.vertices+=g.attributes.position.count
      b.indices+=g.index?g.index.count:g.attributes.position.count
      b.nodes.push(node)
    })
    // Allocate once per material and transform directly into the final buffers.
    const transform=new T.Matrix4(),normalMatrix=new T.Matrix3()
    for(const [m,{vertices,indices,nodes}] of batches){
      // Group whole fittings by their farthest extent along the camera path.
      const ranges=[]
      if(section){
        const bounds=new T.Box3()
        for(const node of nodes){
          if(!node.geometry.boundingBox)node.geometry.computeBoundingBox()
          const far=bounds.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld).min.z
          node.userData.limit=Math.floor(far/section)*section
        }
        nodes.sort((a,b)=>b.userData.limit-a.userData.limit)
      }
      const geometry=new T.BufferGeometry()
      const positions=new Float32Array(vertices*3),uv=new Float32Array(vertices*2)
      const colors=m.vertexColors?new Float32Array(vertices*3):null
      const normals=m.userData.surface?new Float32Array(vertices*3):null
      const index=vertices<65536?new Uint16Array(indices):new Uint32Array(indices)
      let offset=0,cursor=0
      for(const node of nodes){
        const g=node.geometry,count=g.attributes.position.count
        transform.multiplyMatrices(inverse,node.matrixWorld)
        const slice=positions.subarray(offset*3,(offset+count)*3)
        slice.set(g.attributes.position.array)
        new T.BufferAttribute(slice,3).applyMatrix4(transform)
        if(m.defines?.ARCADE){
          // Retain bay-local metres for the candle pools after merging rotated walls.
          const point=new T.Vector3()
          for(let i=0;i<count;i++){
            point.fromBufferAttribute(g.attributes.position,i).applyMatrix4(node.matrix)
            uv[(offset+i)*2]=point.x
            uv[(offset+i)*2+1]=point.z
          }
        }else uv.set(g.attributes.uv.array,offset*2)
        if(colors)colors.set(g.attributes.color.array,offset*3)
        if(normals){
          if(!g.attributes.normal)g.computeVertexNormals()
          const normal=normals.subarray(offset*3,(offset+count)*3)
          normal.set(g.attributes.normal.array)
          new T.BufferAttribute(normal,3).applyNormalMatrix(normalMatrix.getNormalMatrix(transform))
        }
        if(g.index)for(const v of g.index.array)index[cursor++]=offset+v
        else for(let j=0;j<count;j++)index[cursor++]=offset+j
        if(section){
          const limit=node.userData.limit
          if(ranges.length && ranges[ranges.length-1].limit===limit)ranges[ranges.length-1].end=cursor
          else ranges.push({limit,end:cursor})
        }
        offset+=count
        node.removeFromParent()
      }
      geometry.setAttribute('position',new T.BufferAttribute(positions,3))
      geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
      if(colors)geometry.setAttribute('color',new T.BufferAttribute(colors,3))
      if(normals)geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
      geometry.setIndex(new T.BufferAttribute(index,1))
      const part=mesh(parent,geometry,m)
      if(section){
        geometry.setDrawRange(0,index.length)
        runs.push({part,ranges,hall:parent===halls})
      }
    }
    // Merged fittings no longer need individual transforms in the scene graph.
    for(let i=groups.length-1;i>=0;i--)if(!groups[i].children.length)groups[i].removeFromParent()
  }

  // Height gradients in surface space. Bound the slope at grazing angles
  // so the fine pores fade instead of sparkling during a camera move.
  const bump=`
    vec3 reliefNormal(vec3 p,vec3 n,float height){
      vec3 u=dFdx(p),v=dFdy(p);
      vec3 a=cross(v,n),b=cross(n,u);
      float jac=dot(u,a);
      vec3 slope=sign(jac)*(dFdx(height)*a+dFdy(height)*b)/max(abs(jac),.00000008);
      return normalize(n-slope/(1.+length(slope)*2.8));
    }
  `
  // Use the same oblique window light on the fittings throughout the castle.
  // Local coordinates lock the patina to each moving part, including hinges.
  function surface(kind,color,pattern=null){
    const mat=new T.ShaderMaterial({
      side,defines:{[kind]:1,...(pattern?{PRINT:1}:{})},
      uniforms:{tint:{value:new T.Color(color)},stone:{value:maps.limestone},chisel:{value:maps.vault},pattern:{value:pattern}},
      vertexShader:`
        varying vec3 world,local,N;
        #ifdef PRINT
          varying vec3 binding;
        #endif
        varying vec2 st;
        void main(){
          vec4 point=vec4(position,1.);
          vec3 direction=normal;
          #ifdef PRINT
            binding=vec3(1.);
            #ifdef USE_INSTANCING_COLOR
              binding=instanceColor;
            #endif
          #endif
          #ifdef USE_INSTANCING
            point=instanceMatrix*point;
            mat3 axes=mat3(instanceMatrix);
            direction=axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])));
          #endif
          vec4 p=modelMatrix*point;
          world=p.xyz;local=point.xyz;st=uv;
          N=normalMatrix*direction;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 world,local,N;
        #ifdef PRINT
          varying vec3 binding;
        #endif
        varying vec2 st;
        uniform vec3 tint;
        uniform sampler2D stone,pattern,chisel;
        ${bump}
        void main(){
          vec3 n=normalize(normalize(N)*mat3(viewMatrix));
          vec3 eye=normalize(cameraPosition-world);
          if(dot(eye,n)<0.)n=-n;
          vec2 q=local.xy+local.z*vec2(.631,.479);
          float fine=texture2D(stone,q*2.4).r;
          float coarse=texture2D(stone,q*.48).r;
          float grain=clamp((fine-.08)*5.5,.06,1.);
          vec3 base=tint;
          #ifdef PRINT
            vec3 pigment=texture2D(pattern,st).rgb;
            base*=binding*pigment;
          #endif
          float relief=.003*fine+.006*coarse;
          #ifdef TIMBER
            vec2 u=st;
            float vein=texture2D(stone,u*vec2(.092,.57)).r;
            vec2 knot=(u-vec2(.71,.34))*vec2(1.7,4.);
            float warp=exp(-dot(knot,knot)*3.)*.032;
            u.y+=.012*sin(8.*u.x+3.*u.y)+warp+.025*(vein-.18);
            float ring=u.y*213.+vein*12.+3.55*sin(4.*u.x+u.y*17.);
            float streak=sin(ring)*(.5+.5*sin(.28*ring));
            float pores=texture2D(stone,u*vec2(.54,12.)).r;
            float burl=texture2D(stone,u*vec2(.082,1.1)).r;
            float split=smoothstep(.89,.995,streak)*smoothstep(.12,.23,pores);
            base*=1.-.46*split;
            relief=.0012*streak+.003*burl-.002*split;
            base=mix(base,vec3(.18,.108,.055),.19*smoothstep(.27,.46,burl));
            base*=.15+.17*streak+1.03*pores+1.49*burl;
            base*=.67+1.51*vein;
          #elif defined(BRASS)
            float age=1.-smoothstep(.115,.231,coarse*.74+fine*.26);
            base=mix(base,vec3(.045,.056,.045),age*.89)*(.23+.85*grain);
            base*=.69+min(.56,grain*.74);
            float verdigris=age*smoothstep(.12,.26,fine);
            base=mix(base,vec3(.036,.074,.064),verdigris*.58);
            relief+=.007*age-.003*grain;
          #elif defined(ROCK)
            #ifdef ARCADE
              float carving=texture2D(chisel,fract(vec2(st.x,world.y)*.29)).r;
            #else
              float carving=texture2D(chisel,st).r;
            #endif
            relief+=.022*coarse+.009*carving;
            base*=mix(vec3(.61,.65,.59),vec3(1.),smoothstep(.0,.76,world.y+.58*fine));
            base+=vec3(.041,.037,.029)*smoothstep(.33,.48,fine);
            float joint=abs(fract(world.y*1.04+.16)-.5);
            float cut=mix(.23,1.,smoothstep(.001,.022+fwidth(joint),joint));
            base*=(.16+1.33*coarse+.59*grain)*(.35+min(carving*9.,1.35))*cut;
          #elif defined(LEATHER)
            float scuff=smoothstep(.24,.4,fine)*smoothstep(.07,.29,coarse);
            base=mix(base*(.74+.46*grain),vec3(.27,.12,.045),scuff*.37);
            relief+=.0027*grain;
            #ifdef PRINT
              float margin=min(st.x,1.-st.x);
              base*=.46+.54*smoothstep(0.,.21,margin);
              base*=.53+.47*smoothstep(0.,.12,min(st.y,1.-st.y));
              relief+=.0018*smoothstep(.03,.19,margin);
              relief+=.0021*pigment.r;
            #endif
          #else
            base*=.65+.55*grain;
          #endif
          n=reliefNormal(world,n,relief);
          vec3 sky=normalize(vec3(-.55,.86,-.23));
          vec3 fire=normalize(vec3(.52,.41,.78));
          float grazing=1.-clamp(dot(n,eye),0.,1.);
          float brazier=0.;
          if(world.z>0. && abs(world.x)>2.8){
            float dz=mod(48.5-world.z+3.325,6.65)-3.325;
            vec3 source=vec3(sign(world.x)*3.18-world.x,2.12-world.y,dz);
            fire=normalize(source);
            brazier=1.-smoothstep(.06,.55,dot(source,source));
          }
          vec3 light=vec3(.065,.068,.078)+vec3(.32,.39,.51)*max(0.,dot(n,sky))
                     +vec3(.48,.244,.098)*max(0.,dot(n,fire));
          // Candle bounce in the reading recess, and shadow below shelf lips.
          if(world.z< -72.8 && world.z> -83.2 && world.x>9.){
            vec3 delta=vec3(10.12-world.x,2.13-world.y,-78.+sign(world.z+78.)*3.04-world.z);
            float range2=dot(delta,delta);
            float facing=max(0.,dot(n,delta)*inversesqrt(.01+range2));
            light+=vec3(1.78,.94,.42)*(.32+.84*facing)/(.77+range2);
            float depth=world.x-13.12;
            vec3 lantern=vec3(abs(depth-5.19)-2.3,world.y-2.25,abs(world.z+78.)-1.15);
            light+=vec3(.89,.41,.12)/(.54+dot(lantern,lantern)*2.);
            light+=vec3(.14,.22,.36)*smoothstep(1.,9.,depth);
            light+=vec3(.68,.33,.105)*exp(-.89*abs(depth)-.91*abs(world.y-1.86));
            if(world.x>12.65){
              float row=fract((world.y-.17)/.64);
              light*=.44+.56*smoothstep(.035,.30,min(row,1.-row));
              light+=vec3(.44,.215,.076)*exp(-1.35*length(world.yz-vec2(1.79,-80.55)));
            }
          }
          if(world.z< -98.){
            vec2 distanceToFire=vec2(abs(world.x)-3.54,world.y-1.2);
            light+=vec3(1.28,.56,.19)/(.65+dot(distanceToFire,distanceToFire));
          }
          #ifdef ARCADE
            float x=abs(st.x);
            float gap=min(abs(x-1.82),abs(x-3.64));
            vec3 delta=vec3(gap,world.y-1.46,st.y-.39);
            float warmPool=1./(.18+dot(delta,delta)*3.7);
            float column=abs(fract(st.x/.91)-.5);
            float cavity=smoothstep(.03,.2,st.y);
            light+=vec3(1.04,.416,.094)*warmPool*(.26+.74*smoothstep(.82,1.1,world.y));
            light*=.52+.48*cavity;
            light*=1.-.59*(1.-cavity)*exp(-column*8.);
            light*=1.-.58*exp(-abs(world.y-.92)*14.);
            light*=1.-.57*exp(-abs(world.y-2.44)*11.);
            float waxFoot=length(vec2(gap,st.y-.39));
            light*=1.-.66*exp(-waxFoot*7.)*(1.-smoothstep(1.08,1.19,world.y));
          #endif
          vec3 color=base*light;
          #ifdef BRASS
            vec3 h=normalize(eye+fire);
            float sheen=pow(max(dot(h,n),0.),10.+grain*24.)*(.16+.66*grain);
            float rim=pow(max(dot(normalize(eye+sky),n),0.),16.);
            color+=base*(vec3(.91,.58,.26)*sheen+vec3(.34,.44,.58)*rim);
            color+=base*.34*grazing*grazing*grain;
            color+=brazier*vec3(.51,.119,.022)*(.25+grain)*(.065+.935*max(0.,dot(n,fire)));
            #ifdef HARDWARE
              float glint=max(0.,dot(n,normalize(eye+vec3(.13,.8,.4))));
              color+=vec3(.22,.125,.049)*(.075+.47*max(n.y,0.)+pow(glint,14.));
            #endif
            #ifdef CHASED
              float crown=smoothstep(-.042,.038,local.z);
              color*=.28+.72*crown;
              color+=vec3(.17,.092,.034)*crown*(.2+.8*max(0.,n.y));
            #endif
            color*=1.-.43*brazier*(1.-smoothstep(1.51,1.63,world.y));
          #elif defined(WAX)
            color+=vec3(.8,.36,.115)*(.025+.37*pow(clamp(st.y,0.,1.),3.));
            float drip=sin(43.*st.x+1.4*sin(18.*st.x))*.5+.5;
            color+=vec3(.088,.045,.018)*smoothstep(.93,.99,drip)*smoothstep(.48,.82,st.y);
            color*=.62+.38*smoothstep(0.,.36,st.y);
            color+=vec3(.18,.067,.019)*smoothstep(.64,.98,st.y)*grazing;
          #elif defined(LEATHER)
            color+=base*.07*grazing*grazing;
            color+=base*vec3(.17,.123,.092)*pow(max(0.,dot(n,normalize(eye+fire))),7.)*grain;
          #elif defined(TIMBER)
            color+=base*.09*pow(max(0.,dot(n,normalize(eye+sky))),7.)*(.34+grain);
          #endif
          color*=.47+.53*smoothstep(.0,.25,world.y);
          gl_FragColor=vec4(mix(color,vec3(.011,.017,.028),smoothstep(17.,66.,distance(cameraPosition,world))),1.);
          #include <colorspace_fragment>
        }`
    })
    mat.userData.surface=kind
    return mat
  }
  const metal=surface('BRASS',0x52483f)
  const gilt=surface('BRASS',0xab7845)
  const ashlar=surface('ROCK',0x505462)
  // The mountain pass is behind all of the masonry.
  const skyline=mesh(outside,new T.PlaneGeometry(505,265),material(maps.storm,0xffffff,{fog:false}),-23,101,-125)
  skyline.name='distant-skyline'
  // A single indexed mesh keeps the exterior to one additional draw call.
  function fortress(){
    const points=[],uv=[],tri=[],mode=[]
    function vertex(x,y,z,u,v,m){
      points.push(x,y,z)
      uv.push(u,v)
      mode.push(m)
    }
    function join(a,b){
      tri.push(a,a+1,b,b,a+1,b+1)
    }
    // Build the reveal instead of drawing a window over an intact wall.
    function lancets(x,z,r,a,b,y0,y1,lit){
      const dx=r*(Math.sin(b)-Math.sin(a)),dz=r*(Math.cos(b)-Math.cos(a))
      const h=y1-y0,nx=Math.sin((a+b)/2),nz=Math.cos((a+b)/2)
      const emit=(u,v,d,s,t,m)=>vertex(x+r*Math.sin(a)+u*dx+d*nx,y0+h*v,z+r*Math.cos(a)+u*dz+d*nz,s,t,m)
      const wide=Math.hypot(dx,dz)>10
      const width=wide?.68:1
      for(const mid of wide?[.22,.5,.78]:[.31,.69]){
        const left=wide?(mid<.5?0:mid-.14):mid<.5?0:.5,right=wide?(mid>.5?1:mid+.14):left+.5
        const cuts=[-1,-.87,-.52,0,.52,.87,1]
        const pane=lit && mid<.5?7:6
        let last
        for(let i=0;i<cuts.length;i++){
          const u=cuts[i],rise=Math.sqrt(1-Math.abs(u))
          const inner=mid+.099*u*width,outer=mid+.146*u*width
          const top=.64+.18*rise,foot=.16
          const k=mode.length
          const border=i===0?left:i===cuts.length-1?right:outer
          const strip=[[border,0,0],[outer,foot-.047,0],[mid+.126*u*width,foot-.027,.12],
            [inner,foot,-.33],[inner,top,-.33],[mid+.126*u*width,top+.033,.12],[outer,top+.066,0],[border,1,0]]
          for(const [j,[s,t,d]] of strip.entries()){
            emit(s,t,d,s,t,1)
            if(i&&j&&j!==4)join(last+j-1,k+j-1)
          }
          emit(inner,foot,-.33,u*.5+.5,0,pane)
          emit(inner,top,-.33,u*.5+.5,.74+.26*rise,pane)
          if(i)join(last+8,k+8)
          last=k
          if(!i||i===cuts.length-1){
            const start=mode.length
            for(const j of [0,1,2,3]){
              for(const [s,t,d] of [strip[j],strip[7-j]])emit(s,t,d,s,t,1)
              if(j)join(start+2*j-2,start+2*j)
            }
          }
        }
      }
    }
    // Duplicate the corners to unwrap each stone bay independently.
    function tower(x,z,r,profile,n=8){
      for(let j=0;j<n;j++){
        const a=2*PI*(j-.5)/n,b=a+2*PI/n
        for(let i=1;i<profile.length;i++){
          const [y0,r0]=profile[i-1],[y1,r1,m=0]=profile[i]
          if(m===2 && r>2 && z>-18 && (j===0||z>-10&&n>4&&(j===1||j===n-1)&&x*(j===1?1:-1)<20)){
            lancets(x,z,r*r0,a,b,y0,y1,j===0 || j===(x<0?1:n-1))
            continue
          }
          if(m===9 && r>1.64 && Math.cos((a+b)*.5)>.15){
            // Pair of raised shafts flanking a deep blind arch on the pier face.
            let previous
            for(const [u,d] of [[0,0],[.13,0],[.2,.115],[.27,0],[.34,-.09],[.66,-.09],[.73,0],[.8,.115],[.87,0],[1,0]]){
              const k=mode.length
              for(const [y,w,v] of [[y0,r0,0],[y1,r1,1]]){
                const px=r*w*((1-u)*Math.sin(a)+u*Math.sin(b))
                const pz=r*w*((1-u)*Math.cos(a)+u*Math.cos(b))
                vertex(x+px+d*Math.sin((a+b)/2),y,z+pz+d*Math.cos((a+b)/2),u,v,9)
              }
              if(previous!==undefined)join(previous,k)
              previous=k
            }
            continue
          }
          const k=mode.length
          for(const [y,w,v] of [[y0,r0,0],[y1,r1,1]]){
            vertex(x+w*r*Math.sin(a),y,z+w*r*Math.cos(a),0,v,m)
            vertex(x+w*r*Math.sin(b),y,z+w*r*Math.cos(b),1,v,m)
          }
          if(r1===0)tri.push(k,k+1,k+2)
          else join(k,k+2)
          // Folded flashing follows the hips of the large slate roofs.
          if(m===3 && r>4 && Math.cos(a)>.1 && r1>.01){
            const start=mode.length
            for(const [y,w,v] of [[y0,r0,0],[y1,r1,1]]){
              for(const [d,f] of [[-.105,-.115],[0,.105],[.105,-.115]]){
                vertex(x+(r*w+f)*Math.sin(a)+d*Math.cos(a),y,
                  z+(r*w+f)*Math.cos(a)-d*Math.sin(a),0,v,3)
              }
            }
            join(start,start+3)
            join(start+1,start+4)
          }
        }
      }
    }
    function turret(x,z,r,h,spire,style='spire'){
      const square=style==='keep',bastion=style==='bastion'
      const n=square?4:bastion?12:8
      const cornice=h*(bastion?.48:square?.51:.57)
      const floor=z<-10?15:-7
      const crown=bastion?
        [[h-1.6,.94,2],[h-.64,1.04],[h-.47,1.09],[h-.24,1.09],[h,1.05],[h+1.12,1.05],[h+1.18,.92],[h+.25,.92],[h+.25,0]]:
        [[h-1,.94,2],[h-.72,1.04],[h-.46,1.04],[h-.39,.99],[h,1.07],
         [h+.25,1.07],[h+.42,.94],[h+.46,1.08],[h+spire*.12,square?.89:.72,3],
         [h+spire*.3,square?.73:.47,3],[h+spire*.76,square?.23:.145,3],
         [h+spire*.78,square?.24:.16],[h+spire,.001,3]]
      tower(x,z,r,[[floor,1.08],[floor+1.5,1.08],[cornice-1.1,1,11],
        [cornice-.44,1.045],[cornice-.28,1.07],[cornice,1.07],[cornice+.25,.94],...crown],n)
      // Stone corbels carry the projecting eaves above the recessed bays.
      if(r>4 && !bastion && z>=-15){
        for(let j=-1;j<=1;j++){
          const a=j*2*PI/n
          if(square&&j!==0 || x*j>20 || z<=-15&&j!==0)continue
          for(const offset of [-.65,-.22,.22,.65]){
            const u=r*Math.sin(PI/n)*offset, d=r*Math.cos(PI/n)
            tower(x+d*Math.sin(a)+u*Math.cos(a),z+d*Math.cos(a)-u*Math.sin(a),.31,
              [[h-1.42,.34],[h-.88,1.04],[h-.54,1.22]],4)
          }
        }
      }
      if(square){
        for(const offset of [-3.6,0,3.6]){
          const cap=h+(offset===0?4.7:3.2)
          tower(x+offset,z+r*.61,1.05,[[h+.15,1],[cap-.4,.77,8],[cap,.94],[cap+2.7,.01,3]],4)
        }
        for(const offset of [-1.72,1.72]){
          tower(x+offset,z+r*.68,.28,[[floor,1.5],[cornice,1.2],[cornice+.5,.89],[h-.5,.82],[h,.96],[h+1,.01,3]],4)
        }
      }
      if(bastion){
        for(let j=0;j<24;j++){
          const a=j*PI/12
          if(Math.cos(a)<-.45)continue
          const worn=h+2.25-.17*Math.sin(j*5.73)**2
          if(j===2||j===19){
            tower(x+r*Math.sin(a),z+r*Math.cos(a),r*.094,[[h+.9,1],[h+1.41,.89],[h+1.53,0]],4)
            continue
          }
          tower(x+r*Math.sin(a),z+r*Math.cos(a),r*.094,
            [[h+.9,1],[worn,1],[worn+.12,1.1],[worn+.25,0]],4)
        }
        tower(x-1,z-1,r*.61,[[h,1],[h+3.1,1],[h+3.42,1.06],[h+4.4,.74,3],[h+spire,.04,3]])
      }
      for(let j=0;j<n;j++){
        const a=(j+.5)*2*PI/n
        const large=square||bastion&&j%3===0
        if(bastion&&!large&&Math.cos(a)<0)continue
        const top=h+(large?3.7:j%2?.56:1.75)
        const tip=top+spire*(large?.81:j%2?.28:.49)
        const rear=Math.cos(a)<-.3 || r<2 || z<-17
        const base=rear?[[h-.5,.9]]:[[floor,1.62],[cornice-.88,1.21,9],[cornice,1.38],[cornice+.7,.96]]
        const roof=rear?[[top,.7],[tip,.001,3]]:bastion&&!large?[[h-.4,.81],[h,1.06],[h+.56,.98],[h+.61,0]]:
          [[top-1,.77,9],[top-.7,1.02],[top-.46,1.02],[top,.69],[top+spire*.1,.38,3],[tip,.001,3]]
        tower(x+r*Math.sin(a),z+r*Math.cos(a),r*(large?.174:.12),[...base,...roof],large?6:4)
      }
    }
    function wall(x0,x1,z0,z1,base,height,m){
      const k=mode.length
      for(const v of [0,1]){
        vertex(x0,base+height*v,z0,0,v,m)
        vertex(x1,base+height*v,z1,1,v,m)
      }
      join(k,k+2)
    }
    for(const s of [-1,1]){
      // Tapered stone viaduct on each flank, with a projecting coping.
      for(let j=0;j<=20;j++){
        const t=j/20,x=s*(28+t*64),z=1-t*15
        const rise=17.9-4.6*t
        const soffit=rise-2.7-17*(1-Math.sqrt(1-(2*t-1)**2))
        const k=mode.length
        for(const [y,d] of [[soffit,-2],[soffit,.2],[soffit+.42,.36],[soffit+.67,0],[rise-.37,0],[rise-.22,.42],[rise,.42],[rise,-2]])
          vertex(x,y,z+d,t,(y-soffit)/(rise-soffit),10)
        if(j)for(let i=0;i<7;i++)join(k-8+i,k+i)
      }
      for(let i=0;i<9;i++){
        const t=i/8
        tower(s*(28+64*t),1-15*t,.24,[[17.8-4.6*t,1],[18.7-4.6*t,1],[20.2-4.6*t,.01,3]],4)
      }
      // Forward gatehouses flank the portal. Offset the heights so their
      // eaves cross the rear towers at different points during the approach.
      const h=s<0?26.4:21.7
      const drum=[[-7,1.22],[.8,1.22],[1.8,1.05],[2.25,1.09],[2.6,1.03],
        [h-9.6,1,11],[h-9.48,1.032],[h-9.28,1.032],[h-9.1,1],
        [h-7,.99,0],[h-6.82,1.07],[h-6.55,1.07],[h-6.38,1],
        [h-1,1,s<0?12:13],[h-.48,1.13],[h-.24,1.13],[h,1.06],[h+.25,1.16]]
      if(s<0){
        drum.push([h+1.17,.92,3],[h+2.6,.79,3],[h+6.46,.53,3],[h+6.6,.55],
          [h+10,.25,3],[h+10.21,.26],[h+14.4,.005,3])
      }else{
        drum.push([h+.92,1.14],[h+.96,.93],[h+.38,.93],[h+.38,0])
        for(let i=0;i<16;i++){
          const a=i*PI/8
          tower(12.7+4.74*Math.sin(a),7.8+4.74*Math.cos(a),.63,
            [[h+.71,1],[h+1.97,.94],[h+2.09,0]],4)
        }
      }
      tower(s*12.7,7.8,4.52,drum,10)
      for(let j=-2;j<=2;j++){
        const a=(j+.5)*PI/5
        tower(s*12.7+4.4*Math.sin(a),7.8+4.4*Math.cos(a),.34,
          [[-2,1.35],[h-7,1.05,9],[h-6.6,1.5],[h-.84,.93,9],[h-.5,1.5],[h+.35,1.24],[h+2.6,.01,3]],5)
      }
      // A lower fortified drum carries a narrower watch gallery and
      // an oversailing slate roof. The tiers project real shadows.
      const eave=s<0?19.1:27.6
      const height=s<0?12.4:15.8
      const drumRadius=s<0?4.7:5.25
      const axis=s*22.2
      const faceZ=s<0?13.5:11.5
      tower(axis,faceZ,drumRadius,[[-8,1.25],[1,1.19],[2.5,1.04],[3,1.1],[3.3,1.04],
        [eave-7.6,1,11],[eave-7.18,1.064],[eave-7,1.064],[eave-6.8,.89],
        [eave-1.6,.88,s<0?13:12],[eave-.85,1.01],[eave-.65,1.02],[eave-.26,.96],
        [eave,1.13],[eave+.21,1.13],[eave+1.21,.88,3],[eave+height*.29,.65,3],
        [eave+height*.30,.683],[eave+height*.32,.64,3],[eave+height*.68,.28,3],
        [eave+height*.7,.3],[eave+height,.006,3]],8)
      for(let j=-1;j<=1;j++){
        const angle=j*PI/4
        const flank=drumRadius*.87
        tower(axis+Math.sin(angle)*flank,faceZ+Math.cos(angle)*flank,.64,
          [[eave-.1,1.27],[eave+.32,1.14],[eave+1.74,1,8],[eave+1.86,1.27],[eave+3.45,.01,3]],4)
      }
      // Stone curtains tie both towers back into the enceinte.
      for(let j=0;j<3;j++){
        const u=j/3,v=(j+1)/3
        wall(s*(14+6*u),s*(14+6*v),5+8*u,5+8*v,-5,21-2*u,11)
      }
      if(s<0){
        turret(-15.6,-3.3,7.3,39,22)
        turret(-29.1,-3.2,9.3,22,12,'bastion')
        turret(-12.5,-19,7,44,17)
      }else{
        turret(16.2,-4.4,10.1,35.6,21,'keep')
        turret(29.3,-7,8.3,33,23)
        turret(10.3,-20,6.7,46,16)
      }
      for(let j=0;j<4;j++){
        const x=12+j*5
        wall(s*x,s*(x+5),-2-j,-3-j,-7,24,1)
        wall(s*x,s*(x+5),-2-j,-3-j,17,7,2)
      }
      wall(s*5.2,s*13,0,-1.8,-6,16.4,0)
      wall(s*6,s*13,0,-1.8,10.4,15,0)
      turret(s*6.45,-.88,1.13,31.8,11.4)
    }
    wall(-6,6,0,0,10.4,15,4)
    for(const s of [-1,1]){
      const k=mode.length
      vertex(0,25.4,0,.5,0,4)
      vertex(s*6,25.4,0,.5+s*.5,0,4)
      vertex(0,31.7,0,.5,1,4)
      tri.push(k,k+1,k+2)
      for(const [x,y,z] of [[6,24.3,.14],[6,24.61,.62],[6,25,.35],[6,25.18,.88],[6,25.62,.76],[6,25.84,-.3]]){
        vertex(s*x,y,z,0,0,0)
        vertex(0,y+6.46,z,1,1,0)
        if(mode.length>k+5)join(mode.length-4,mode.length-2)
      }
    }
    turret(0,-15,12.4,48,17)
    for(const s of [-1,1]){
      // Stair turrets tie the gable to the high central keep.
      tower(s*4.86,-2.16,1.32,[[25,1.12],[33,.98,9],[33.5,1.14],[34,.86],
        [42,.77,9],[42.4,.98],[42.8,.94],[44,.67,3],[53,.01,3]],6)
      tower(s*3.2,-6.14,1.08,[[43,1],[47,.89,9],[47.4,1.15],[48,.78,3],[54,.02,3]],5)
    }
    // Projecting archivolts around a deeply set rose.
    const centre=19.4
    function ring(cx,cy,r,profile,steps){
      let prev
      for(let i=0;i<=steps;i++){
        const a=i*2*PI/steps,k=mode.length
        for(const [j,[w,z]] of profile.entries()){
          const dx=Math.cos(a)*w*r,dy=Math.sin(a)*w*r
          vertex(cx+dx,cy+dy,z,.5+dx/r*.5,.5+dy/r*.5,0)
          if(i&&j)join(prev+j-1,k+j-1)
        }
        prev=k
      }
    }
    // Trefoil and recessed stone bands above the rose window.
    for(const [x,y] of [[-.85,25.23],[.85,25.23],[0,26.69]])
      ring(x,y,.94,[[.68,.04],[.74,.4],[.86,.52],[1,.02]],16)
    ring(0,25.72,2.1,[[.86,.03],[.89,.27],[.96,.29],[1,.02]],24)
    ring(0,centre,4,[[.74,.07],[.75,.52],[.79,.65],[.82,.48],[.85,.56],[.87,.88],[.93,.98],[.98,.65],[1,.02]],36)
    wall(-3.04,3.04,.05,.05,centre-3.04,6.08,5)
    for(let i=0;i<12;i++){
      const a=i*PI/6
      ring(2.31*Math.cos(a),centre+2.31*Math.sin(a),.62,[[.78,.09],[.86,.34],[1,.14]],9)
    }
    ring(0,centre,1.65,[[.88,.08],[.92,.38],[1,.12]],32)
    const body=tieredGeometry(points,uv,tri,[38,27,17,10,-Infinity])
    body.setAttribute('section',new T.Float32BufferAttribute(mode,1))
    // The keep and moon never move. Render their depth map once at startup.
    const sun=new T.Vector3(.84,.5,.055).normalize()
    const toLight=new T.Matrix4()
    let shadow=null
    if(renderer){
      const light=new T.OrthographicCamera(-43,43,48,-48,1,135)
      const target=new T.Vector3(0,25,-2)
      light.position.copy(target).addScaledVector(sun,68)
      light.lookAt(target)
      light.updateMatrixWorld()
      toLight.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
      const size=innerWidth<700?512:1024
      const depth=new T.WebGLRenderTarget(size,size,{format:renderer.capabilities.isWebGL2?T.RedFormat:T.RGBAFormat})
      const pass=new T.Scene()
      pass.background=new T.Color(0)
      const matte=new T.MeshDepthMaterial({side,blending:T.NoBlending})
      mesh(pass,body,matte)
      mesh(pass,porchGeometry,matte)
      const previous=renderer.getRenderTarget()
      renderer.setRenderTarget(depth)
      renderer.render(pass,light)
      renderer.setRenderTarget(previous)
      matte.dispose()
      shadow=depth.texture
    }
    const finish=new T.ShaderMaterial({
      side,uniforms:{orders:{value:maps.orders},sun:{value:sun},toLight:{value:toLight},shadow:{value:shadow},stone:{value:maps.limestone},glass:{value:maps.lancet},detail:{value:maps.ashlar},slate:{value:maps.slate},recess:{value:maps.recess}},
      vertexShader:`
        attribute float section;
        varying vec3 p;
        varying vec3 panel;
        void main(){
          p=position;panel=vec3(uv,section);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 p,panel;
        uniform sampler2D stone,glass,detail,slate,recess,shadow,orders;
        uniform vec3 sun;
        uniform mat4 toLight;
        ${bump}
        void main(){
          float kind=panel.z;
          vec2 st=panel.xy;
          if(kind>9.5 && kind<10.5)st.x=fract(st.x*14.);
          if(kind>11.5)st.y=st.y*.50+step(12.5,kind)*.50;
          if(kind>3.5 && kind<4.5)st=vec2(.5+p.x/12.,(p.y-10.4)/21.3);
          vec3 face=normalize(cross(dFdx(p),dFdy(p)));

          bool roof=kind>2.5 && kind<3.5;
          // Project onto the tangent of each bay so oblique faces keep their stone scale.
          vec2 tangent=vec2(face.z,-face.x);
          // On slate, measure distance along the slope so courses retain
          // their physical height as the roof changes pitch.
          vec2 q=vec2(dot(p.xz,tangent),p.y)/max(length(tangent),.08);
          vec2 course=vec2(q.x,p.y)*vec2(.197,.212);
          course.x+=.31*floor(course.y);
          float field=kind>11.5?1.:kind>9.5?0.:3.;
          vec2 orderUV=vec2(.25*field+.006+.238*st.x,.008+.984*st.y);
          vec3 block=kind>8.5?texture2D(orders,orderUV).rgb:roof?texture2D(slate,q*vec2(.205,.246)).rgb:texture2D(detail,course).rgb;
          float grit=texture2D(stone,(p.xy+p.z*vec2(.73,.18))*.45).r;
          float ambient=texture2D(recess,(p.xy+vec2(46.,3.))/vec2(92.,69.)).r;
          float mortar=1.-smoothstep(.021,.071,block.g);
          float relief=(roof?.065:kind>8.5?.092:.15)*sqrt(block.g)+.026*grit;
          if(kind<2.5 || (kind>3.5 && kind<4.5))relief-=.032*mortar;
          vec3 n=reliefNormal(p,face,relief);
          vec3 lightUV=(toLight*vec4(p+face*.14,1.)).xyz*.5+.5;
          float blocker=texture2D(shadow,lightUV.xy).r;
          float shade=smoothstep(.002,.015,blocker+lightUV.z-1.);
          float edge=max(0.,dot(n,sun))*(1.-.84*shade);
          float ao=.31+.69*smoothstep(.01,.17,min(st.x,1.-st.x));
          float sky=.26+.74*max(0.,n.y+.34*n.z);
          float stain=.41+.61*ambient+.14*smoothstep(.04,.32,grit);
          float exposure=.58+.42*smoothstep(3.,32.,p.y);
          vec3 diffuse=vec3(.44,.55,.72)*(.49*sky)*exposure+vec3(.64,.81,1.)*edge*1.35;
          vec3 col=(block*.86+grit*.055)*diffuse*stain;
          if(kind<2.5 || (kind>3.5 && kind<4.5) || kind>8.5){
            float weather=texture2D(stone,vec2(dot(p.xz,tangent)*.16,p.y*.031)).r;
            // Water collects below ledges and darkens sheltered stone.
            float damp=1.-smoothstep(.07,.24,weather+.18*grit+.08*ambient);
            float crust=smoothstep(.21,.41,grit+.34*weather)*max(0.,n.y+.28);
            col*=mix(vec3(1.13),vec3(.53,.61,.52),damp)*(1.-.42*mortar);
            col+=vec3(.038,.041,.028)*crust*(.19+edge);
          }
          if(kind>.5 && kind<2.5){
            float sill=smoothstep(.0,.11,st.y)*(1.-smoothstep(.87,1.,st.y));
            col*=ao*(.31+.69*sill);
          }else if(roof){
            float ridge=smoothstep(.476,.50,abs(st.x-.5));
            float lip=abs(fract(q.y*3.936+.04*grit)-.5);
            float overlap=mix(.51,1.,smoothstep(.0,.135,lip+fwidth(q.y)));
            vec3 eye=normalize(cameraPosition-p);
            float spec=pow(max(0.,dot(n,normalize(sun+eye))),18.);
            float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
            float sheen=(spec*.22+fresnel*.026)*(1.-shade*.92);
            float wet=mix(.63,1.21,smoothstep(.016,.23,grit));
            float slateValue=max(.018,block.g*1.35-.044);
            col=vec3(.36,.52,.71)*(slateValue*overlap*(.18+.41*edge)*wet+(.009+.017*edge)*ridge+sheen*(.15+grit));
          }else if(kind>3.5 && kind<4.5){
            col*=.17+.83*smoothstep(3.,4.7,length(p.xy-vec2(0.,19.4)));
            col*=.4+.6*smoothstep(0.,1.4,5.9-abs(p.x));
            vec2 lobes=vec2(abs(p.x),p.y-25.23);
            float trefoil=min(length(lobes-vec2(.85,0.)),length(lobes-vec2(0.,1.46)));
            col*=.12+.88*smoothstep(.57,.84,trefoil);
          }else if(kind>8.5){
            col*=.53+.39*smoothstep(.01,.14,min(st.x,1.-st.x));
            float lit=smoothstep(.026,.146,block.r-block.b*1.45);
            if(kind>11.5){
              float rooms=.24+.76*step(.38,fract(floor(p.x*.43)*.67+floor(p.y*.34)*.63));
              col+=lit*vec3(.86,.251,.038)*rooms;
            }
            if(kind>9.5 && kind<10.5)col*=.54+.46*smoothstep(.01,.12,min(st.x,1.-st.x));
          }else if(kind>7.5){
            float niche=abs(st.x-.5)*3.9+pow(max(0.,st.y-.6)*3.6,2.);
            col*=.16+.84*smoothstep(.86,1.,niche+step(st.y,.16));
          }else if(kind>5.5){
            vec3 lead=texture2D(glass,st).rgb;
            float heat=(.22+1.-smoothstep(.07,.84,st.y))*(.48+.85*grit);
            col=lead.g*(vec3(.009,.019,.033)+step(6.5,kind)*vec3(.88,.249,.041)*heat);
          }else if(kind>4.5){
            vec2 d=st*2.-1.;
            float r=length(d),a=atan(d.y,d.x);
            float spoke=smoothstep(.04,.12,abs(sin(a*12.))*r);
            vec2 pane=vec2(.5+.43*cos(a*12.),r);
            float glow=texture2D(glass,pane).g;
            col=vec3(.004,.006,.009)+vec3(.43,.11,.025)*glow*spoke*(1.-smoothstep(.85,1.,r));
          }
          if(kind<4.5||kind>7.5){
            col*=.36+.69*ambient;
            vec3 lamp=vec3(abs(p.x)-3.18,p.y-2.4,p.z-1.95);
            col+=vec3(.95,.27,.055)*block.r*2.2/(1.+dot(lamp,lamp)*.36);
          }
          col*=.58+.42*smoothstep(0.,1.4,abs(abs(p.x)-7.7));
          float fog=smoothstep(-2.,42.,-p.z)*.51+.068*smoothstep(24.,51.,p.y)+.27*(1.-smoothstep(-2.,11.,p.y));
          vec3 air=mix(vec3(.036,.054,.084),vec3(.142,.208,.282),smoothstep(-10.,35.,p.x));
          // Trace the cloud break across the right edges and high roofline.
          float rim=pow(1.-abs(face.z),3.)*max(face.x,0.)*smoothstep(10.,28.,p.y);
          rim*=mix(.12,.82,smoothstep(.04,.31,grit))*(roof?.29:1.);
          col+=vec3(.099,.15,.22)*rim*(1.-shade*.89);
          gl_FragColor=vec4(mix(col,air,fog),1.);
          #include <colorspace_fragment>
        }`
    })
    mesh(outside,body,finish).name='fortress'
  }
  function tieredGeometry(points,uv,tri,levels){
    // Order the upper tiers first. When a whole tier leaves the frustum
    // we can skip its indices without splitting the mesh or its shadow pass.
    const tiers=levels.map(y=>({y,ids:[],box:new T.Box3()}))
    const corner=new T.Vector3()
    for(let i=0;i<tri.length;i+=3){
      const y=Math.min(points[3*tri[i]+1],points[3*tri[i+1]+1],points[3*tri[i+2]+1])
      const tier=tiers.find(t=>y>=t.y)
      for(let j=i;j<i+3;j++){
        tier.ids.push(tri[j])
        tier.box.expandByPoint(corner.fromArray(points,tri[j]*3))
      }
    }
    const body=geo(points,uv,tiers.flatMap(t=>t.ids))
    for(const tier of tiers){
      tier.count=tier.ids.length
      delete tier.ids
    }
    exterior.push({geometry:body,tiers})
    return body
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  function trimKeep(camera){
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const {geometry,tiers} of exterior){
      let start=0
      for(const tier of tiers){
        if(frustum.intersectsBox(tier.box))break
        start+=tier.count
      }
      geometry.setDrawRange(start,geometry.index.count-start)
    }
  }
  const exterior=[]
  const porchGeometry=entrancePorch()
  fortress()
  // Continuous stone portal. Each row terminates at the measured intrados,
  // then turns back towards the door instead of spanning the opening.
  function entrancePorch(){
    const points=[],uv=[],tri=[],zones=[]
    function surfaceGrid(zone,rows,cols,sample){
      const base=zones.length
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const [x,y,z,u,v]=sample(i,j)
        const k=zones.length
        points.push(x,y,z)
        uv.push(u,v)
        zones.push(zone)
        if(i&&j)tri.push(k-cols-1,k-cols,k,k,k-1,k-cols-1)
      }
    }
    const bell=(x,w)=>Math.exp(-(x*x)/(w*w))
    // Half-width in the relief map, from spring line to apex.
    const opening=[.297,.296,.294,.291,.286,.279,.271,.26,.249,.235,.22,.203,.183,.161,.135,.106,.073,.035,0]
    const rows=[0,.17,.28,.3,.31,.32,.335,.35,.37,.395,.42,.433,.445,.45]
    for(let i=3;i<opening.length;i++)rows.push(.4+.025*i)
    rows.push(.86,.875,.89,.905,.92,.935,.95,.965,.98,1)
    function radius(v){
      const t=Math.max(0,(v-.4)*40),i=Math.floor(t)
      return i>=18?0:opening[i]+(opening[i+1]-opening[i])*(t-i)
    }
    for(const s of [-1,1]){
      const coords=(v,u)=>{
        const inner=radius(v)
        const offset=(inner/.297)*(-.008)
        const left=.5+offset+s*inner
        const a=left+u*(.5+s*.5-left)
        const x=s*11.8*(inner+(.5-inner)*u)
        const y=v*11.65
        const d=Math.abs(a-left)
        const capital=smooth(.3,.34,v)*(1-smooth(.44,.48,v))
        const shaft=bell(d-.067,.039+capital*.032)
        const arch=bell(d-.072,.077)*(1-smooth(.83,.99,v))
        const boss=bell(x,.59)*bell(v-.934,.069)
        const wing=bell(x,1.82)*bell(v-.927,.046)
        const z=1.28+.58*(1-smooth(.12,.176,d))*(1-smooth(.84,.9,v))
          +(.5+.38*capital)*shaft*(1-smooth(.43,.5,v))+.51*arch*smooth(.42,.51,v)
          +1.31*boss+.56*wing+.17*bell(v-.446,.012)*(1-smooth(.115,.18,d))
        return [x,y,z-.18*smooth(.965,1,v)*(1-bell(x,1.07)),a,v]
      }
      surfaceGrid(0,rows.length,33,(i,j)=>coords(rows[j],i/32))
      surfaceGrid(1,rows.length,3,(i,j)=>{
        const v=rows[j],[x,y,z]=coords(v,0)
        return [x*(.96+.02*i),y*(.974+.013*i),i===0?-.22:i===1?z-.18:z,0,v]
      })
      // Deep plinth, recessed statue, projecting hood and a narrow pinnacle.
      const niche=[[0,.006,1.15],[.94,.104,1.3],[1.35,.15,1.53],[1.56,.19,1.91],
        [1.73,.207,1.93],[1.89,.23,1.8],[2.12,.25,1.53],[2.37,.28,1.42],
        [3.8,.46,1.4],[5.48,.65,1.37],[6.02,.715,1.42],[6.37,.75,1.58],
        [6.8,.81,1.75],[7.35,.88,1.54],[8.35,.994,1.42]]
      surfaceGrid(2,niche.length,25,(i,j)=>{
        const [y,v,z]=niche[j],d=i/12-1
        const frame=bell(Math.abs(d)-.88,.085)
        const figure=(.38*bell(d,.46)+.39*bell(d,.22)*bell(v-.705,.056))*bell(v-.51,.258)
        return [s*(6.99+1.15*d),y,z+frame*.24+figure,.625+s*d*.121,v]
      })
      const pier=[[0,1.78],[.6,2.1],[.98,2.15],[1.2,1.84],[1.75,1.96],[2,1.68],
        [8.31,1.69],[8.54,2.06],[8.75,2.16],[9.24,2.04],[9.46,2.21],[9.6,1.85],
        [14.72,1.22],[15,1.58],[15.4,1.61],[15.7,1.2],[19.9,.45]]
      surfaceGrid(3,pier.length,17,(i,j)=>{
        const [y,z]=pier[j],a=i/16
        const w=1-smooth(14,20,y)*.75
        const x=8.93+(.5-a)*1.57*w
        const flute=.13*Math.cos(a*8*PI)
        return [s*x,y,z+flute-3.1*(2*a-1)**12,.755+.24*a,y<9.6?y/9.6:(y-9.6)/10.3]
      })
      // A projecting gable caps the portal and returns into the rose wall.
      const cap=[[0,-.2],[0,1.31],[.05,1.48],[.18,1.55],[.23,1.31],
        [.36,1.49],[.47,1.63],[.55,1.6],[.67,1.29],[.7,-.3]]
      surfaceGrid(1,cap.length,17,(i,j)=>{
        const x=i*.51, [d,z]=cap[j]
        return [s*x,14.18-.48*x+d,z,0,0]
      })
      surfaceGrid(1,2,17,(i,j)=>{
        const x=i*.51
        return [s*x,j?14.21-.48*x:Math.min(11.65,14.18-.48*x),1.26,0,0]
      })
      surfaceGrid(1,4,5,(i,j)=>[s*(5.78+i*.85),[0,8.35,11.65,17][j],[.82,.82,.22,-.9][j],0,0])
    }
    const stone=new T.ShaderMaterial({
      side,uniforms:{orders:{value:maps.orders},archivolt:{value:maps.archivolt},ashlar:{value:maps.ashlar},recess:{value:maps.recess}},
      vertexShader:`
        attribute float zone;
        varying vec3 p,panel;
        void main(){
          p=position;panel=vec3(uv,zone);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 p,panel;
        uniform sampler2D orders,archivolt,ashlar,recess;
        ${bump}
        void main(){
          vec3 face=normalize(cross(dFdx(p),dFdy(p)));
          vec2 uv=panel.xy;
          vec3 rock=texture2D(ashlar,(p.xy+vec2(.72,.19)*p.z)*.18).rgb;
          vec3 base=panel.z<.5?texture2D(archivolt,uv).rgb:panel.z<1.5?rock:texture2D(orders,uv).rgb;
          if(panel.z<.5){
            float outer=smoothstep(3.2,5.25,abs(p.x));
            float blend=max(outer*smoothstep(8.15,10.45,p.y),smoothstep(10.85,11.65,p.y)*smoothstep(.48,1.,abs(p.x)));
            base=mix(base,rock,blend);
          }
          float height=sqrt(base.g);
          vec3 n=reliefNormal(p,face,.113*height+.016*rock.g);
          float ambient=texture2D(recess,(p.xy+vec2(46.,3.))/vec2(92.,69.)).r;
          vec3 light=vec3(abs(p.x)-3.24,p.y-3.83,p.z-1.54);
          vec3 fire=vec3(abs(p.x)-3.18,p.y-2.37,p.z-8.6);
          float warm=(.21+max(0.,dot(n,-normalize(light))))/(1.+dot(light,light));
          float bounce=(.18+max(0.,dot(n,-normalize(fire))))/(2.+dot(fire,fire));
          float moon=max(0.,dot(n,normalize(vec3(.78,.48,.41))));
          vec3 sky=vec3(.39,.55,.81)*(.21+.74*moon+.14*max(0.,n.y));
          vec3 stone=mix(vec3(base.g),base,.46)*(.81+.65*rock.g);
          vec3 col=stone*(sky+vec3(1.,.345,.077)*(warm*4.8+bounce*5.7));
          if(panel.z<.5){
            col*=1.-.6*smoothstep(4.65,5.87,abs(p.x))-.35*smoothstep(10.9,11.65,p.y);
            col+=stone*vec3(.26,.26,.28)*smoothstep(8.7,11.65,p.y)*(1.-smoothstep(.41,2.4,abs(p.x)));
          }
          col*=.36+.72*ambient;
          col*=.59+.41*smoothstep(-.2,1.85,p.z);
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`
    })
    const porch=tieredGeometry(points,uv,tri,[14,10,8,6,4,-Infinity])
    porch.setAttribute('zone',new T.Float32BufferAttribute(zones,1))
    mesh(outside,porch,stone).name='entrance-porch'
    return porch
  }
  const updateFire=buildBridge(outside,maps,time,mesh,batch,metal,gilt,bump)
  const {bay,glazing}=window.buildWindows(maps,bump)
  const wall=glazing()
  const front=new T.ShaderMaterial({
    side,uniforms:{gate:{value:maps.gate},plate:{value:maps.ashlar}},
    vertexShader:`
      varying vec2 tex;
      varying vec3 world;
      void main(){
        tex=uv;world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${bump}
      uniform sampler2D gate,plate;
      varying vec2 tex;
      varying vec3 world;
      void main(){
        vec2 cup=(vec2(abs(tex.x-.5),tex.y)-vec2(.319,.39))*vec2(29.,14.);
        float mask=1.-smoothstep(.63,1.,length(cup));
        vec2 stoneUV=vec2(tex.x,.284+.6*(tex.y-.34));
        vec3 closeup=mix(texture2D(gate,tex).rgb,texture2D(gate,stoneUV).rgb*.71,mask)*vec3(.62,.67,.76);
        vec3 n=reliefNormal(world,normalize(cross(dFdx(world),dFdy(world))),.043*sqrt(closeup.r));
        #ifdef INTERIOR
          float side=sign(world.x);
          float dz=mod(world.z,10.4)-5.2;
          vec3 lamp=vec3(side*4.26-world.x,4.05-world.y,sign(dz)*3.32-dz);
          float recess=smoothstep(4.65,5.2,abs(world.x));
          closeup*=1.-.39*recess;
        #else
          vec3 lamp=vec3(sign(world.x)*3.32,4.05,.94)-world;
        #endif
        float diffuse=max(dot(n,normalize(lamp)),0.);
        closeup*=.64+.54*max(0.,dot(n,normalize(vec3(-.53,.77,.36))));
        closeup+=closeup*vec3(1.,.47,.14)*diffuse*1.7/(1.+dot(lamp,lamp));
        #ifndef INTERIOR
          vec3 mortar=texture2D(plate,world.xy*.185).rgb;
          float edge=abs(world.x)/4.92+pow(max(0.,world.y-5.)/5.15,2.);
          closeup*=vec3(.81,.89,.98)*(1.-.64*smoothstep(.64,.91,edge));
          closeup=mix(closeup,mortar*vec3(.075,.11,.15),smoothstep(.92,1.,edge));
        #endif
        gl_FragColor=vec4(closeup,1.);
        #include <colorspace_fragment>
      }`
  })
  const facade=new T.ShaderMaterial({
    side,uniforms:{gate:{value:maps.gate}},defines:{INTERIOR:1},
    vertexShader:front.vertexShader,fragmentShader:front.fragmentShader
  })
  const leafMat=new T.ShaderMaterial({
    side,uniforms:{gate:{value:maps.gate},grainMap:{value:maps.limestone}},
    vertexShader:`
      varying vec3 v;
      varying vec2 st;
      varying float faceDepth;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;st=uv;faceDepth=position.z;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D gate,grainMap;
      varying vec3 v;
      varying vec2 st;
      varying float faceDepth;
      ${bump}
      void main(){
        float seam=abs(st.x-.5);
        vec2 panel=vec2(seam,st.y)*10.4;
        vec2 handle=panel-vec2(.093,.251)*10.4;
        // Replace the entire printed knocker and escutcheon on both sides of the door.
        float zone=min(length(handle-vec2(0.,-.038))/.337,length((handle-vec2(0.,.354))*vec2(.95,1.03))/.36);
        float bare=1.-smoothstep(1.,1.42,zone);
        float grain=texture2D(grainMap,panel*vec2(3.7,.36)).r;
        float fibre=sin(245.*panel.x+grain*7.+sin(5.*panel.y));
        vec2 plank=abs(fract(panel*vec2(4.13,.81))-.5);
        vec3 oak=texture2D(gate,vec2(.547,.209)+plank*vec2(.022,.092)).rgb;
        oak*=.86+1.21*grain+.083*fibre;
        vec3 carving=mix(texture2D(gate,st).rgb,oak,bare);
        float joint=abs(fract(panel.x/.242)-.5)*.242;
        float bevel=smoothstep(.001,.011+fwidth(joint),joint);
        float ridge=sqrt(carving.r)+.085*(grain-.15)+.12*bevel;
        vec3 n=reliefNormal(v,normalize(cross(dFdx(v),dFdy(v))),ridge*.058);
        vec3 eye=normalize(cameraPosition-v);
        vec3 source=normalize(vec3(sign(st.x-.5)*.77,.23,.64));
        if(v.z< -5.){
          float dz=mod(v.z,10.4)-5.2;
          source=normalize(vec3(sign(v.x)*4.26-v.x,4.05-v.y,sign(dz)*3.32-dz));
        }
        float metal=smoothstep(.009,.087,carving.r-carving.b);
        float shine=pow(max(0.,dot(n,normalize(eye+source))),14.);
        vec3 col=carving*(.5+.43*abs(dot(n,eye)))*vec3(.86,.81,.79);
        col+=metal*vec3(.12,.058,.014)*shine;
        col*=mix(.49+.51*bevel,1.,metal);
        float edge=min(.179-seam,.722-st.y-.67*seam);
        col*=(.48+.52*smoothstep(0.,.035,edge))*(.69+.44*max(0.,dot(n,source)));
        col*=.48+.52*smoothstep(.0,.004,seam);
        float mount=length((handle-vec2(0.,.218))*vec2(1.,.84));
        col*=1.-.51*(1.-smoothstep(.13,.295,mount))*step(-.1,faceDepth);
        col*=.59+.41*smoothstep(.0,.067,st.y);
        col+=vec3(.049,.074,.105)*metal*pow(1.-abs(dot(n,eye)),3.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  const vaultPaint=material(maps.vault,0x808898,{vertexColors:true})
  const ceiling=material(maps.vault,0x757b8b)
  const warm=new T.ShaderMaterial({
    side,uniforms:{time},
    vertexShader:`
      uniform float time;
      varying vec2 st;
      void main(){
        st=uv;
        vec3 p=position;
        float phase=dot(position,vec3(11.,3.,27.));
        float height=uv.y*uv.y;
        float sway=sin(phase+time*6.)+.36*sin(phase*1.57+time*9.);
        p.x+=.012*height*sway;
        if(uv.x>1.5){
          p.x+=.034*height*sway;
          p.y+=.068*height*sin(phase+time*7.);
          p.z+=.024*height*cos(phase-time*4.);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      void main(){
        vec3 c=mix(vec3(1.,.88,.47),vec3(1.,.32,.036),st.y*st.y);
        c+=vec3(.16,.18,.27)*exp(-abs(st.y-.3)*8.);
        gl_FragColor=vec4(mix(vec3(.16,.13,.24),c,smoothstep(.0,.23,st.y)),1.);
        #include <colorspace_fragment>
      }`
  })
  const gradient=document.createElement('canvas')
  gradient.width=128;gradient.height=256
  const painter=gradient.getContext('2d')
  const waxColor=painter.createLinearGradient(0,0,0,256)
  for(const [p,c] of [[0,'#ffdea3'],[.09,'#f1a94b'],[.2,'#ac6937'],[.52,'#613c25'],[1,'#291810']])waxColor.addColorStop(p,c)
  painter.fillStyle=waxColor
  painter.fillRect(0,0,128,256)
  const grain=painter.createLinearGradient(0,0,128,0)
  for(const [p,c] of [[0,'#0008'],[.25,'#0000'],[.5,'#0008'],[.76,'#0000'],[1,'#0008']])grain.addColorStop(p,c)
  painter.fillStyle=grain
  painter.fillRect(0,0,128,256)
  const waxMap=new T.CanvasTexture(gradient)
  waxMap.colorSpace=T.SRGBColorSpace
  const wax=surface("WAX",0xf5c38d,waxMap)
  const moving=[]
  const lightData=[]
  function light(group,x,y,z,size,intensity=1){
    const v=new T.Vector3(x,y,z)
    group.localToWorld(v)
    lightData.push([v,size,intensity])
  }

  // The outer face pivots behind the reveal so the inside edges part immediately.
  const reveal=.79,halfLeaf=.179*W
  // Sweep a rounded, undercut moulding along the original ornamental curves.
  function mouldings(stone=false){
    const xyz=[],uv=[],tri=[]
    function strand(points,r,base,crest){
      const section=stone?[[-1,base],[0,crest],[1,base]]:[[-1,base],[-.83,crest-r],[0,crest],[.83,crest-r],[1,base]]
      const first=xyz.length/3,stride=section.length
      for(let j=0;j<points.length;j++){
        const a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)]
        const tip=!stone&&points.length>7?smooth(0,2,Math.min(j,points.length-1-j)):1
        const dx=b.x-a.x,dy=b.y-a.y,k=r*(.15+.85*tip)/Math.hypot(dx,dy)
        for(let i=0;i<stride;i++){
          const [u,z]=section[i],n=first+j*stride+i
          xyz.push(points[j].x-u*dy*k,points[j].y+u*dx*k,z>0?z*tip:z)
          uv.push((u+1)/2,j*.13)
          if(j&&i)tri.push(n-stride-1,n-1,n,n-stride-1,n,n-stride)
        }
      }
    }
    return {strand,finish(){
      const g=geo(xyz,uv,tri)
      g.computeVertexNormals()
      return g
    }}
  }
  // Coordinates refer to the right leaf in a 2000px square projection of the gate.
  // Mirror the same casting about the centre seam for the opposite leaf of each pair.
  function doorScrolls(){
    const casting=mouldings()
    function trace(sign,r,...coords){
      const curve=[]
      for(let i=0;i<coords.length;i+=2){
        const x=sign<0?372-coords[i]:coords[i]
        curve.push(new T.Vector2((x-358)*W/2000,(1460-coords[i+1])*W/2000))
      }
      const points=curve.length===2?curve:new T.SplineCurve(curve).getPoints(3*(curve.length-1))
      casting.strand(points,.78*r,-.09,.012+r*.85)
    }
    // Trefoil head, central mullion and the cross rails.
    trace(1,.035,39,496,46,435,78,376,134,316,186,283,240,317,299,379,329,442,336,496)
    trace(1,.023,34,210,44,174,73,145,104,133,141,144,174,185,184,236,173,270,143,293,106,279,73,287,42,270,34,235)
    trace(1,.022,105,263,105,180)
    trace(1,.024,37,647,336,647)
    trace(1,.031,34,1417,340,1417)
    trace(1,.024,186,320,186,732)
    trace(1,.022,186,1030,186,1413)
    for(const s of [-1,1]){
      trace(s,.021,186,485,170,431,136,405,109,392,82,406,56,432,43,493)
      trace(s,.019,110,570,110,490,80,455,76,426,86,405,109,392)
      trace(s,.019,110,502,111,468,135,449,158,451,173,476)
      trace(s,.022,39,524,39,599,49,628,81,646,133,642,166,625,183,593)
      trace(s,.019,39,576,43,542,55,519,74,516,81,531,73,541,63,536)
      trace(s,.026,186,723,173,746,117,788,80,807,55,799,53,775,65,759,80,765,79,776)
      trace(s,.024,186,710,162,670,127,651,97,646)
      trace(s,.024,139,772,100,811,78,854,69,929,69,1019,69,1072,92,1108)
      trace(s,.021,74,904,57,890,44,898,43,918,64,930,87,929)
      trace(s,.026,186,1243,174,1191,144,1142,99,1117,60,1107,39,1083)
      trace(s,.022,186,1284,166,1234,136,1215,110,1240,108,1344)
      trace(s,.022,43,1268,44,1180,59,1148,96,1125,132,1130,165,1161)
      trace(s,.022,41,1306,55,1287,73,1287,74,1305,56,1307,43,1331,53,1375,78,1402,111,1406,147,1399,175,1375,185,1329)
      trace(s,.017,185,1172,158,1146,151,1120,168,1110,185,1123)
      for(const [x,y] of [[186,586],[186,701],[186,1087],[186,353],[186,883]]){
        trace(s,.019,x,y+23,x-9,y+4,x-23,y-6,x-33,y-4)
        trace(s,.017,x,y+5,x-6,y-19,x-14,y-26)
      }
    }
    return casting.finish()
  }
  const scrollwork=doorScrolls()
  const chased=surface('BRASS',0xe2a85c)
  chased.defines.CHASED=1
  const blockArm=new T.BoxGeometry(.079,.094,.64)
  const brazier=new T.LatheGeometry([[.043,-.39],[.077,-.33],[.067,-.22],[.148,-.16],[.159,-.11],
    [.135,-.09],[.19,.04],[.213,.052],[.212,.082],[.174,.078],[.1,-.12],[0,-.12]]
    .map(([r,y])=>new T.Vector2(r,y)),12)
  const tongue=new T.LatheGeometry([[.04,0],[.092,.086],[.068,.183],[.039,.27],[.024,.33],[0,.48]]
    .map(([r,y])=>new T.Vector2(r,y)),7)
  // Mark torch vertices in the unused U channel so they can batch with candle flames.
  const flameUV=tongue.attributes.uv
  for(let i=0;i<flameUV.count;i++)flameUV.setX(i,2+flameUV.getX(i))
  function sconce(parent,s){
    const cup=place(parent,new T.Group(),s*3.32,3.99,.63)
    mesh(cup,blockArm,metal,0,-.27,-.31)
    mesh(cup,brazier,metal)
    for(let j=0;j<7;j++){
      const a=PI*(j/6-.5)
      const bar=mesh(cup,new T.CylinderGeometry(.009,.021,.37,5,1,true),gilt,.184*Math.sin(a),.006,.184*Math.cos(a))
      bar.rotation.order='YXZ'
      bar.rotation.set(.38,a,0)
    }
    for(const j of [-1,0,1]){
      const fire=mesh(cup,tongue,warm,j*.076,-.031,.04*j)
      fire.rotation.z=-.26*j
      fire.scale.y=j===0?1:.68+s*j*.12
    }
    light(cup,0,.19,.04,3.7,.86)
    light(cup,0,.17,.04,.75,1.14)
  }
  // A fluted, eight-lobed mounting plate, turned around the axis of the spindle.
  const plate=new T.LatheGeometry([[.001,-.08],[.178,-.08],[.178,.017],[.155,.042],
    [.133,.029],[.097,.067],[.074,.056],[.064,.09],[.001,.09]]
    .map(([r,h])=>new T.Vector2(r,h)),32)
  const pp=plate.attributes.position
  for(let i=0;i<pp.count;i++){
    const x=pp.getX(i),z=pp.getZ(i)
    const petals=1+.26*Math.cos(8*Math.atan2(x,z))*smooth(.07,.165,Math.hypot(x,z))
    pp.setXYZ(i,x*petals,pp.getY(i),z*petals*1.19)
  }
  plate.computeVertexNormals()
  const hardware=surface('BRASS',0xe0a355)
  hardware.defines.HARDWARE=1
  const pull=new T.TorusGeometry(.229,.036,8,36)
  const rivet=new T.IcosahedronGeometry(.021,0)
  const sleeve=new T.CylinderGeometry(.044,.044,.056,8,1,true)
  function knocker(hinge,s){
    const fitting=place(hinge,new T.Group(),-s*.086*W,.251*W,0)
    const hub=.229
    mesh(fitting,new T.OctahedronGeometry(.073).scale(1,2.85,.8),hardware,0,hub+.234,.032)
    mesh(fitting,plate,hardware,0,hub).rotation.x=PI/2
    for(let i=0;i<8;i++){
      const a=i*PI/4
      mesh(fitting,rivet,metal,.17*Math.cos(a),hub+.20*Math.sin(a),.033)
    }
    // The ends of the horizontal pin seat in two lugs behind the ring.
    for(const sign of [-1,1]){
      mesh(fitting,new T.BoxGeometry(.046,.084,.128),metal,sign*.088,hub,.093)
      mesh(fitting,rivet,hardware,sign*.088,hub,.158)
    }
    mesh(fitting,new T.CylinderGeometry(.033,.033,.238,12),hardware,0,hub,.14).rotation.z=PI/2
    mesh(fitting,pull,hardware,0,0,.14)
    for(const a of [0,PI/2,PI,1.5*PI]){
      mesh(fitting,sleeve,metal,hub*Math.cos(a),hub*Math.sin(a),.14).rotation.z=a
    }
  }
  function door(parent, start, entrance=false){
    const hinges=[]
    for(const s of [-1,1]){
      // Parameterise the pointed arch so stone and door share a single cut line.
      const edge=[]
      for(let j=0;j<=32;j++){
        let u=j/32
        edge.push([s*(.179*(1-(1-u)**2)),.722-.226*u-.061*u*u])
      }
      edge.push([s*.179,0])
      // Loft from the exact door cut to the rectangular boundary. Both
      // edges stay fixed so the swinging leaf never grazes the archivolt.
      const cols=entrance?32:20,rows=entrance?56:44
      const stone=new T.PlaneGeometry(1,1,cols,rows)
      const ridge=(d,r)=>Math.exp(-(d*d)/(r*r))
      for(let j=0;j<=rows;j++){
        const [ix,iy]=j<=32?edge[j]:[s*.179,.435*(rows-j)/(rows-32)]
        const ox=.5*Math.min(j/16,1)
        const oy=j>32?iy:1-.565*Math.max(0,j/16-1)
        for(let i=0;i<=cols;i++){
          const k=j*(cols+1)+i,u=i/cols
          const x=Math.abs(ix)*(1-u)+ox*u,y=iy*(1-u)+oy*u
          const bead=.31*ridge(u-.067,.043)+.18*ridge(u-.235,.05)
          const pier=.26*ridge(x-.33,.028)+.19*ridge(x-.389,.012)
          const saints=.54*ridge(x-.429,.037)*(ridge(y-.61,.152)+ridge(y-.21,.132))
            +.33*ridge(x-.234,.021)*ridge(Math.sin((y-.24)*12.56),.81)
          const z=(bead+saints+pier)*smooth(0,.06,u)*(1-smooth(.86,1,u))
          stone.attributes.position.setXYZ(k,s*x*W,y*W,z*(entrance?1.15:.94))
          stone.attributes.uv.setXY(k,.5+s*x,y)
        }
      }
      mesh(parent,stone,entrance?front:facade)
      const pivot=s*.179
      const hinge=place(parent,new T.Group(),pivot*W,0,-reveal)
      // A solid perimeter encloses the inset timber and raised rails on each leaf.
      const divisions=16,levels=44,thickness=.21
      const face=new T.PlaneGeometry(1,1,divisions,levels)
      const back=new T.ShapeGeometry(new T.Shape([...edge,[0,0]].map(([x,y])=>new T.Vector2((x-pivot)*W,y*W))))
      const bp=back.attributes.position
      for(let i=0;i<bp.count;i++)back.attributes.uv.setXY(i,.5+pivot+bp.getX(i)/W,bp.getY(i)/W)
      const rim=[],rimUV=[],indices=[]
      function border(x,y){
        const k=rim.length/3
        rim.push(x,y,0,x,y,-thickness)
        rimUV.push(0,k*.09,1,k*.09)
        if(k)indices.push(k-2,k-1,k,k,k-1,k+1)
      }
      for(let j=0;j<=levels;j++){
        const [width,height]=j<=32?edge[j]:[pivot,.435*(levels-j)/(levels-32)]
        border((width-pivot)*W,height*W)
        for(let i=0;i<=divisions;i++){
          const k=j*(divisions+1)+i,x=width*i/divisions
          const margin=Math.min(Math.abs(x),Math.abs(width-x),height)*W
          const rail=ridge(Math.abs(x)-.091,.009)+ridge(height-.26,.011)
          const depth=-.086*smooth(.085,.22,margin)*(1-Math.min(1,rail))
          face.attributes.position.setXYZ(k,(x-pivot)*W,height*W,depth)
          face.attributes.uv.setXY(k,.5+x,height)
        }
      }
      border(-pivot*W,0)
      border(-pivot*W,edge[0][1]*W)
      mesh(hinge,face,leafMat)
      mesh(hinge,back,leafMat,0,0,-thickness)
      mesh(hinge,geo(rim,rimUV,indices),metal)

      // Raised brass stiles catch light at grazing angles without extra draw calls.
      for(const distance of [.065,1.76]){
        const height=distance<1?7.32:5.19
        mesh(hinge,new T.CylinderGeometry(.028,.035,height,8),hardware,s*distance-pivot*W,height/2,.008)
      }
      knocker(hinge,s)
      batch(hinge)
      for(const child of hinge.children)child.userData.live=true
      const trim=mesh(hinge,scrollwork,chased)
      trim.scale.x=s
      trim.userData.live=true
      hinges.push({hinge,s,trim})
      // Depth at the jamb and behind the archivolt.
      const pts=[],uv=[],tri=[]
      for(let i=0;i<edge.length;i++){
        const [x,y]=edge[i]
        pts.push(x*W,y*W,0,x*W,y*W,-reveal)
        uv.push(i*.07,0,i*.07,.3)
        const n=i*2
        if(i)tri.push(n-2,n-1,n,n,n-1,n+1)
      }
      mesh(parent,geo(pts,uv,tri),ashlar)
      sconce(parent,s)
    }
    moving.push({hinges,start,entrance})
  }
  const gate=place(scene,new T.Group())
  door(gate,0,true)
  batch(gate)
  // Allow for the studs and leave air behind the entire swept volume.
  const grille=place(gate,new T.Group(),0,0,-(reveal+halfLeaf+.51))
  for(let i=-5;i<=5;i++){
    const x=i*.333
    mesh(grille,new T.BoxGeometry(.059,8,.083),metal,x,6.42)
    const point=mesh(grille,new T.ConeGeometry(.099,.35,4),gilt,x,2.27)
    point.rotation.z=PI
    for(const y of [2.62,3.82,5.02,6.22]){
      mesh(grille,new T.OctahedronGeometry(.074),gilt,x,y,.06)
    }
  }
  for(const y of [2.62,3.82,5.02,6.22]){
    mesh(grille,new T.BoxGeometry(3.72,.076,.06),metal,0,y,.041)
  }
  batch(grille)
  const shine=new T.ShaderMaterial({
    uniforms:{opening:{value:0}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float opening;
      void main(){
        float dist=smoothstep(8.,49.,cameraPosition.z);
        vec2 q=vec2((p.x-.5)*2.,p.y*1.35);
        float b=pow(1.-min(length(q),1.),3.);
        vec3 col=vec3(1.,.51,.165)*(b+.03)*dist;
        float veil=exp(-abs(q.x)*4.)*opening*(1.-smoothstep(.2,1.05,q.y));
        col+=vec3(.091,.128,.194)*veil;
        gl_FragColor=vec4(col*1.5,b*.22*dist+veil*.55);
        #include <colorspace_fragment>
      }`
  })
  mesh(outside,new T.PlaneGeometry(10.36,9),shine,0,4.5,.06)
  // Stone columns made of fluted shafts, stacked plinths and capitals.
  function column(parent,x,z){
    const base=place(parent,new T.Group(),x,0,z)
    const pos=base.getWorldPosition(new T.Vector3())
    footprint(pos.x,pos.z,1.65,'#00ff00')
    mesh(base,new T.CylinderGeometry(.36,.43,9,10),ashlar,0,4.5)
    for(let i=0;i<12;i++){
      const a=i*PI/6
      mesh(base,new T.CylinderGeometry(.067,.09,7.3,9,1,true),ashlar,.405*Math.cos(a),4.15,.405*Math.sin(a))
    }
    for(const [y,r,h] of [[.22,.68,.44],[.5,.57,.17],[.68,.54,.12],[2.25,.51,.08],[6.75,.49,.09],[7,.54,.24],[7.27,.64,.21],[7.48,.67,.1]]){
      mesh(base,new T.CylinderGeometry(r,r*1.04,h,16),h<.13?gilt:ashlar,0,y)
      mesh(base,new T.TorusGeometry(r,.025,4,16),metal,0,y+h*.48).rotation.x=PI/2
    }
  }
  // Pool of wax, scalloped rim and a dark wick below a tapered flame.
  const flameShape=new T.LatheGeometry([[0,0],[.017,.019],[.02,.043],[.014,.072],[0,.134]].map(([r,y])=>new T.Vector2(r,y)),7)
  // One of each pair of triangles at either pole has zero area.
  const flameIndex=flameShape.index.array
  const hull=[]
  for(let i=0;i<flameIndex.length;i+=3){
    const a=flameIndex[i],b=flameIndex[i+1],c=flameIndex[i+2]
    const radii=[a,b,c].map(j=>j%5)
    if(radii.filter(j=>j===0||j===4).length<2)hull.push(a,b,c)
  }
  flameShape.setIndex(hull)
  const wickShape=new T.CylinderGeometry(.004,.005,.043,4,1,true)
  const waxShape=new T.CylinderGeometry(1,1.06,1,9,1)
  // The bottom of a taper always sits on stone or in a holder.
  waxShape.setIndex(Array.from(waxShape.index.array.slice(0,waxShape.groups[2].start)))
  waxShape.clearGroups()
  const waxPos=waxShape.attributes.position
  for(let j=0;j<waxPos.count;j++){
    const u=waxPos.getX(j),w=waxPos.getZ(j)
    if(waxPos.getY(j)>.49)waxPos.setY(j,.47+.033*Math.sin(u*6+w*3)+.019*w)
  }
  waxShape.computeVertexNormals()
  function taper(parent,x,y,z,h,r,phase){
    const body=mesh(parent,waxShape,wax,x,y+h*.5,z,phase)
    body.scale.set(r,h,r)
    mesh(parent,wickShape,metal,x,y+h,z)
    const flame=mesh(parent,flameShape,warm,x,y+h+.009,z)
    flame.rotation.z=Math.sin(phase*3.2)*.13
    flame.scale.y=.87+.19*Math.sin(phase)
    light(parent,x,y+h+.064,z,.73,1.13)
  }
  // The bottom 2.69 m of the photograph contained painted candles.
  // A blind arcade replaces that strip, with a real ledge and individual tapers.
  const arcade=mouldings(true)
  for(let j=-5;j<=5;j++){
    const x=j*.91
    for(const s of [-1,1]){
      const curve=new T.QuadraticBezierCurve(
        new T.Vector2(x+s*.41,1.92),new T.Vector2(x+s*.38,2.27),new T.Vector2(x,2.48))
      arcade.strand(curve.getPoints(4),.062,.015,.24)
      const cusp=new T.QuadraticBezierCurve(
        new T.Vector2(x+s*.36,1.99),new T.Vector2(x+s*.08,2.04),new T.Vector2(x+s*.115,2.35))
      arcade.strand(cusp.getPoints(3),.029,.014,.17)
    }
  }
  const arcStone=arcade.finish()
  const arcadeFinish=surface('ROCK',0x68605b)
  arcadeFinish.defines.ARCADE=1
  const block=new T.BoxGeometry()
  const shaft=new T.CylinderGeometry(.065,.082,.86,6,1,true)
  const ledgeHeight=1.07
  // Stagger the joints and bevel only the visible faces of the plinth blocks.
  function plinth(){
    const xyz=[],uv=[],tri=[]
    for(let row=0;row<2;row++){
      const y=.204+.326*row
      for(let j=0;j<9+row;j++){
        const left=Math.max(-5.2,(j-4.5-.5*row)*W/9)
        const right=Math.min(5.2,(j-3.5-.5*row)*W/9)
        const front=.345+.029*Math.sin(j*9+row)
        const start=xyz.length/3
        for(const bevel of [false,true]){
          const inset=bevel ? .033 : .004
          for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
            xyz.push((u?right:left)+(u?-inset:inset),y+v*.326+(v?-inset:inset),bevel?front:.274)
            uv.push(u,v)
          }
        }
        for(let i=0;i<4;i++){
          const a=start+i,b=start+(i+1)%4
          tri.push(a,b,b+4,a,b+4,a+4)
        }
        tri.push(start+4,start+5,start+6,start+4,start+6,start+7)
      }
    }
    const blocks=geo(xyz,uv,tri)
    blocks.computeVertexNormals()
    return blocks
  }
  const masonry=plinth()
  // Stone pendants lie inside the blind recess, clear of its stepped edges.
  const canopy=mouldings(true)
  for(const s of [-1,1]){
    const x=s*3.5
    for(const side of [-1,1]){
      const pendant=new T.SplineCurve([[0,5.2],[.32,6.24],[.35,7.41],[.17,8.52],[.32,9.16],[0,10.31]]
        .map(([u,y])=>new T.Vector2(x+side*u,y)))
      canopy.strand(pendant.getPoints(18),.059,-.345,-.046)
    }
    for(const [y,r,back,crest] of [[7.21,.227,-.345,.03],[9.13,.18,-.345,.03]]){
      const flower=Array.from({length:25},(_,i)=>{
        const a=PI*i/12,d=r*(1+.23*Math.cos(4*a))
        return new T.Vector2(x+d*Math.cos(a),y+d*Math.sin(a))
      })
      canopy.strand(flower,.044,back,crest)
    }
  }
  for(const s of [-1,1]){
    for(const offset of [0,.116]){
      const rib=new T.QuadraticBezierCurve(new T.Vector2(s*(2.22+offset),8.67),
        new T.Vector2(s*(2.22+offset),11.98),new T.Vector2(0,13.61+offset))
      canopy.strand(rib.getPoints(17),offset ? .054 : .093,.17,offset ? .334 : .408)
    }
  }
  // The ribs meet the lead lines between the twelve petals.
  for(let i=0;i<12;i++){
    const a=PI*(i+.5)/6
    const radial=r=>new T.Vector2(r*Math.cos(a),11.32+r*Math.sin(a))
    canopy.strand([radial(.195),radial(1.256)],.024,.048,.149)
  }
  canopy.strand(Array.from({length:25},(_,i)=>{
    const a=PI*i/12
    return new T.Vector2(.208*Math.cos(a),11.32+.208*Math.sin(a))
  }),.035,.048,.156)
  const niches=canopy.finish()
  const colonette=new T.LatheGeometry([[.15,0],[.165,.14],[.111,.21],[.089,4.17],
    [.139,4.26],[.16,4.38],[.152,4.44]].map(([r,h])=>new T.Vector2(r,h)),7)
  function stonework(g){
    mesh(g,masonry,arcadeFinish)
    mesh(g,niches,ashlar)
    for(const s of [-1,1]){
      for(const x of [2.71,4.29])mesh(g,colonette,ashlar,s*x,4.81,.285)
      mesh(g,colonette,ashlar,s*2.22,2.64,.283).scale.y=1.36
      for(const [y,w,h,d] of [[4.79,1.89,.136,.31],[4.665,1.74,.118,.226],[4.56,1.57,.093,.164]]){
        mesh(g,block,ashlar,s*3.5,y,.16+d*.5).scale.set(w,h,d)
      }
    }
    function course(y,h,depth,m=arcadeFinish){
      mesh(g,block,m,0,y,depth/2-.48).scale.set(W,h,depth)
    }
    course(1.335,2.67,.51)
    course(.44,.88,.746)
    course(.115,.23,.98)
    course(.875,.14,.93)
    course(1,.14,1.13)
    course(.953,.032,1.15,metal)
    course(2.565,.17,.94)
    course(2.68,.073,1.04)
    mesh(g,arcStone,arcadeFinish)
    for(let j=0;j<12;j++){
      const x=(j-5.5)*.91
      mesh(g,shaft,arcadeFinish,x,1.5,.17)
      mesh(g,block,arcadeFinish,x,1.93,.16).scale.set(.191,.102,.22)
      mesh(g,block,metal,x,1.87,.16).scale.set(.164,.036,.18)
    }
    for(const s of [-1,1]){
      for(const x of [1.82,3.64]){
        const phase=g.position.z*.7+g.position.x*.4+x*11+s
        for(let j=-1;j<=1;j++){
          const a=phase+j*2.4
          taper(g,s*x+.174*j,ledgeHeight,.39+.076*Math.sin(a),.32+.16*Math.cos(a),.053+.008*Math.cos(2*a),a)
        }
        light(g,s*x,1.48,.49,1.91,.25)
      }
    }
  }
  function candles(parent,x,z,count,spread=1){
    const centre=parent.localToWorld(new T.Vector3(x,0,z))
    if(centre.y<.01)footprint(centre.x,centre.z,1.47,'#e00000')
    for(let i=0;i<count;i++){
      const a=2.39996*i+x+z*.5
      const radius=.445*Math.sqrt(i/count)*spread
      const h=(.16+.54*Math.abs(Math.sin(135.8*i+x+z*.42))**3)*(.55+.45*spread)
      const px=x+Math.cos(a)*radius,pz=z+Math.sin(a)*radius*.81
      if(centre.y<.01){
        const base=parent.localToWorld(new T.Vector3(px,0,pz))
        footprint(base.x,base.z,.15,'#00ff00')
      }
      taper(parent,px,0,pz,h,.042+.013*Math.sin(4*a),a)
    }
    light(parent,x,.32,z,2.65*spread,.19)
  }
  const stem=new T.LatheGeometry([[.31,.008],[.325,.038],[.309,.076],
    [.237,.115],[.178,.142],[.119,.188],[.082,.262],[.062,.461],
    [.044,1.223],[.072,1.284],[.142,1.342],[.145,1.374],[.122,1.426],
    [.046,1.49],[.021,1.511]].map(([r,y])=>new T.Vector2(r,y)),16)
  const cup=new T.LatheGeometry([[.024,-.046],[.058,-.021],[.089,.006],
    [.094,.032],[.078,.037],[.037,.019]].map(([r,y])=>new T.Vector2(r,y)),12)
  function candelabrum(parent,x,z){
    const stand=place(parent,new T.Group(),x,0,z)
    const pos=stand.getWorldPosition(new T.Vector3())
    if(pos.y<.01){
      footprint(pos.x,pos.z,.68,'#00ff00')
      footprint(pos.x,pos.z,.4,'#00ff00')
      footprint(pos.x,pos.z,2.3,'#880000')
    }
    mesh(stand,stem,gilt)
    for(const y of [.39,.99,1.21]){
      mesh(stand,new T.SphereGeometry(.087,10,5).scale(1,.77,1),metal,0,y)
      mesh(stand,new T.TorusGeometry(.091,.012,4,12),gilt,0,y).rotation.x=PI/2
    }
    for(let k=0;k<5;k++){
      const a=k*PI*.4
      const foot=mesh(stand,new T.SphereGeometry(.084,8,4),metal,.275*Math.cos(a),.056,.275*Math.sin(a),-a)
      foot.scale.set(1.43,.66,.75)
    }
    for(let n=-2;n<=2;n++){
      const reach=n*.182, level=2.08-.16*Math.abs(n)
      const arc=new T.CubicBezierCurve3(new T.Vector3(0,1.42,0),
        new T.Vector3(0,1.63,0),new T.Vector3(reach,1.39,0),new T.Vector3(reach,level,0))
      mesh(stand,new T.TubeGeometry(arc,9,.024,6,false),gilt)
      mesh(stand,cup,gilt,reach,level)
      const height=.22+.11*Math.cos(n*2.4+x)
      mesh(stand,new T.TorusGeometry(.091,.008,4,12),metal,reach,level+.035).rotation.x=PI/2
      taper(stand,reach,level+.027,0,height,.041,x+n)
      if(n){
        const scroll=mesh(stand,new T.TorusGeometry(.068,.011,5,14,PI*1.72),gilt,reach*.78,level-.16)
        scroll.rotation.z=n>0?PI*.72:PI*1.53
      }
    }
    light(stand,0,2,0,3,.47)
  }
  function rib(parent,z,span=W){
    for(const s of [-1,1]){
      const path=new T.QuadraticBezierCurve3(
        new T.Vector3(s*(span/2-.16),7.2,z),
        new T.Vector3(s*(span/2-.56),11.47,z),
        new T.Vector3(0,13.43,z))
      for(const dz of [0,.23,-.23]){
        mesh(parent,new T.TubeGeometry(path,12,dz===0?.26:.12,6,false),dz?gilt:ashlar,0,0,dz)
      }
    }
  }
  function vault(parent,cz){
    const g=new T.PlaneGeometry(W,W,12,12)
    g.rotateX(PI/2)
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)/5.2,z=pos.getZ(i)/5.2
      pos.setY(i,14.4-3.6*(x*z)**2-.58*(x*x+z*z))
    }
    const tones=[]
    for(let i=0;i<pos.count;i++){
      const rim=Math.max(Math.abs(pos.getX(i)),Math.abs(pos.getZ(i)))/5.2
      const k=1.-.45*rim**3
      tones.push(.93*k,.98*k,k)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
    mesh(parent,g,vaultPaint,0,0,cz)
  }
  const libraryBay=new T.PlaneGeometry(W,14.2,24,42)
  const shelves=libraryBay.attributes.position
  for(let i=0;i<shelves.count;i++){
    const x=Math.abs(shelves.getX(i)),y=shelves.getY(i)+7.1
    const jamb=Math.exp(-(((x-2.36)/.28)**2))
    const niche=smooth(1.8,2.7,x)
    shelves.setZ(i,.16*niche+.21*jamb+.105*niche*Math.cos(y*5.3))
  }
  const libraryWall=material(maps.library,0xffe4c3)
  function windowBay(parent,x,z,angle,mat=wall) {
    const g=place(parent,new T.Group(),x,0,z,angle)
    if(mat===libraryWall)return mesh(g,libraryBay,mat,0,7.1)
    mesh(g,bay,mat)
    stonework(g)
  }
  // Leaded wheel window at the far end of the stacks. The frame stands out from the glass.
  function roseWindow(room){
    const wheel=place(room,new T.Group(),0,2.54,-20.54)
    const stained=new T.ShaderMaterial({
      uniforms:{stone:{value:maps.limestone}},
      vertexShader:`
        varying vec2 xy;
        void main(){
          xy=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D stone;
        varying vec2 xy;
        void main(){
          float r=length(xy),a=atan(xy.y,xy.x+.0001);
          float ray=abs(sin(6.*a));
          float petal=length(vec2(r-.58,ray*.32));
          float join=min(abs(petal-.27),min(abs(r-.255),abs(r-.89)));
          float glass=smoothstep(.008,.014+fwidth(join),join)*smoothstep(.03,.12,ray+.8*(1.-smoothstep(.1,.28,r)));
          float grain=texture2D(stone,xy*1.35).r;
          vec3 pane=mix(vec3(.018,.067,.22),vec3(.39,.69,.95),1.-smoothstep(.03,.3,petal));
          if(r<.22||r>.89) pane=vec3(.74,.36,.085);
          float spoke=.5+.5*cos(a*12.);
          float halo=abs(r-.704-.112*spoke);
          pane=mix(pane,vec3(.58,.28,.083),1.-smoothstep(.008,.051,halo));
          pane*=.55+.45*smoothstep(.0,.042,abs(r-.15-.041*cos(a*6.)));
          pane*=.72+.28*abs(sin(18.*a+r*24.));
          pane+=vec3(.46,.19,.024)*(1.-smoothstep(.0,.09,r));
          if(abs(r-.31)<.045) pane=vec3(.49,.035,.054);
          gl_FragColor=vec4(pane*glass*(.66+grain*1.24)+vec3(.02,.027,.049),1.);
          #include <colorspace_fragment>
        }`
    })
    mesh(wheel,new T.CircleGeometry(1.51,64),stained)
    for(const [r,w,m] of [[1.57,.11,ashlar],[1.43,.032,gilt],[.38,.038,metal],[.32,.019,gilt]]){
      mesh(wheel,new T.TorusGeometry(r,w,6,48),m,0,0,.068)
    }
    for(let i=0;i<12;i++){
      const angle=i*PI/6
      const bar=mesh(wheel,new T.CylinderGeometry(.019,.032,1.06,6),metal,.9*Math.cos(angle),.9*Math.sin(angle),.059)
      bar.rotation.z=angle-PI/2
    }
  }
  let flames,throne,nearSeat,farSeat,chapels=[]
  halls.visible=false
  function buildInterior(){
    buildNave({windowBay,halls,maps,mesh,place,light,W,rooms,door,vault,candles,bump})
    chapels=rooms.map((room,i)=>{
      const g=place(scene,new T.Group(),-room.side*W/2,0,room.z,room.side*PI/2)
      const glass=i===3?libraryWall:glazing([0xffae80,0x9cceff,0x91abff][i])
      for(let bay=0;bay<2;bay++){
        const z=-(bay+.5)*W
        vault(g,z)
        rib(g,-bay*W)
        for(const s of [-1,1]){
          windowBay(g,s*W/2,z,-s*PI/2,glass)
          column(g,s*5.08,-bay*W)
          candles(g,s*4.35,z+1,8)
          candles(g,s*4.25,-bay*W-.82,7)
        }
      }
      windowBay(g,0,-2*W,0,glass)
      for(const s of [-1,1]) {
        candelabrum(g,s*(i===3?3.04:3.98),i===3?-4.92:-10.47)
        column(g,s*4.75,-W*2+.24)
        candles(g,s*2.7,-W*2+1,12)
        candles(g,s*3.55,-W*1.23,12)
      }
      if(i===3){
        roseWindow(g)
        for(const s of [-1,1]){
          candles(g,s*.88,-18.42,5,.56)
          for(const z of [-10.81,-15.41]){
            const bracket=place(g,new T.Group(),s*1.15,1.89,z)
            mesh(bracket,new T.CylinderGeometry(.144,.048,.135,10),gilt)
            mesh(bracket,new T.BoxGeometry(.27,.05,.05),metal,s*.115,-.039)
            taper(bracket,0,.066,0,.262,.049,z)
          }
        }
        for(const foot of [-.324,.324]){
          const p=g.localToWorld(new T.Vector3(3.19+foot,0,-6.55))
          footprint(p.x,p.z,.24,'#00e400')
        }
      }
      batch(g)
      galleries.push(i===3 ? buildBook(g,maps,batch,surface,gilt) : buildGallery(g,maps,time,i,surface,gilt,batch,bump))
      return g
    })

    // The apse opens into a wider chamber. Relief follows the throne, the
    // stairs and the two statues so they separate from the far rose window.
    const apse=place(halls,new T.Group(),0,0,-9*W)
    rib(apse,0)
    for(const s of [-1,1]){
      candelabrum(apse,s*3.34,-5.45)
      column(apse,s*5.09,0)
      windowBay(apse,s*10.4,0,0)
      candles(apse,s*4.24,.82,13)
      for(let i=0;i<2;i++)windowBay(apse,s*14.6,-W*(.5+i),-s*PI/2)
    }
    mesh(apse,new T.PlaneGeometry(31,20),ceiling,0,17.6,-9).rotation.x=PI/2
    // Perspective-carved relief. Reproject the window, carved seat, upholstery,
    // arm rests and statues at different depths from the final centreline.
    // Concentrate vertices on the throne and its carved mouldings.
    const apseGeo=new T.PlaneGeometry(29.8,13.68,224,148)
    const inside=(r,w,v)=>1-smooth(r,r+w,v)
    const pos=apseGeo.attributes.position,uv=apseGeo.attributes.uv
    for(let i=0;i<pos.count;i++){
      const u=2*uv.getX(i)-1
      const signed=14.9*(.31*u+.69*u*u*u)
      const x=Math.abs(signed),y=pos.getY(i)+6.84
      uv.setX(i,.5+signed/29.8)
      const back=inside(1.26,.94,x)*inside(9.66,1.78,y)
      const arm=inside(.34,.18,Math.abs(x-1.83))*inside(4.21,.33,y)
      // The carved feet terminate on the landing, behind the top riser.
      const lion=arm*(3.63+.4*smooth(1.93,2.75,y)+.25*inside(.24,.18,Math.hypot(x-1.95,y-4.02)))
      const bulge=inside(.13,.17,Math.abs(y-3.43))*(1-.27*x*x)
      const cushion=(3.74+.33*bulge)*inside(1.27,.17,x)*inside(3.57,.24,y)
      const spire=inside(.17,.16,Math.abs(x-2.92))*inside(6.21,1.02,y)
      const flute=inside(.10,.13,Math.abs(x-1.16))*inside(7.24,.83,y)
      const pad=inside(.75,.12,x)*smooth(3.56,3.85,y)*inside(6.24,.49,y)
      const tuft=Math.abs(Math.sin(signed*10.+y*5.8)*Math.sin(signed*10.-y*5.8))
      const velvet=pad*(.17*tuft-.09)
      const moulding=.15*inside(.068,.052,Math.abs(y-3.07))*inside(1.42,.16,x)
      const wings=inside(.88,1.72,Math.abs(x-10.72))
      const robe=inside(.52,.8,Math.abs(x-10.72))*smooth(3.5,5,y)*inside(10.1,1.2,y)
      const angels=wings*(.85+.15*robe)+.024*robe*Math.cos(13*x+.37*y)
      const recess=inside(4.4,2.6,x)*smooth(4,7,y)*(1-back)
      const relief=Math.max(2.26*back+velvet+flute*.42,lion,cushion,2.68*spire,4.35*angels)-2.1*recess+moulding
      const scale=1-relief/13.5
      pos.setXYZ(i,signed*scale,(y-3.04+Math.max(0,y-11.8)*2.4)*scale+3.04-6.84,relief)
      uv.setY(i,.185+.815*uv.getY(i))
    }
    // Both meshes sample the same carved surface. Change resolution during a room visit.
    nearSeat=apseGeo
    farSeat=new T.PlaneGeometry(29.8,13.68,56,37)
    for(let i=0;i<farSeat.attributes.position.count;i++){
      const k=4*(i%57)+900*Math.floor(i/57)
      farSeat.attributes.position.setXYZ(i,pos.getX(k),pos.getY(k),pos.getZ(k))
      farSeat.attributes.uv.setXY(i,uv.getX(k),uv.getY(k))
    }
    const throneFinish=new T.ShaderMaterial({
      side,uniforms:{carving:{value:maps.throne},grain:{value:maps.limestone},time},
      vertexShader:`
        varying vec2 st;
        varying vec3 p;
        void main(){
          st=uv;
          vec4 world=modelMatrix*vec4(position,1.);
          p=world.xyz;
          gl_Position=projectionMatrix*viewMatrix*world;
        }`,
      fragmentShader:`
        varying vec2 st;
        varying vec3 p;
        uniform sampler2D carving,grain;
        uniform float time;
        ${bump}
        void main(){
          vec3 color=texture2D(carving,st).rgb;
          // Colour the existing panes, preserving the dark leading and stone tracery.
          vec2 rose=(st-vec2(.5,.817))*vec2(8.07,5.45);
          float radius=length(rose);
          float paneLight=smoothstep(.11,.43,color.b)*(1.-smoothstep(.91,1.,radius));
          float petal=.5+.5*cos(12.*atan(rose.y,rose.x+.00001));
          vec3 sapphire=mix(vec3(.21,.39,.88),vec3(.39,.78,1.21),petal);
          float gold=1.-smoothstep(.08,.29,abs(radius-.55-.125*petal));
          vec3 pigment=mix(sapphire,vec3(1.25,.76,.29),max(gold,1.-smoothstep(.13,.31,radius)));
          color*=mix(vec3(1.),pigment,paneLight*.89);
          color+=vec3(.033,.053,.105)*exp(-2.*radius*radius)*smoothstep(.047,.27,color.b);
          float seat=1.-smoothstep(.083,.128,abs(st.x-.5));
          float velvet=seat*smoothstep(.019,.082,color.r-color.b);
          float textureGrain=texture2D(grain,st*vec2(39.,21.)).r;
          vec3 n=normalize(cross(dFdx(p),dFdy(p)));
          n=reliefNormal(p,n,.016*sqrt(color.g)+.003*textureGrain);
          vec3 eye=normalize(cameraPosition-p);
          float rim=1.-clamp(dot(eye,n),0.,1.);
          float glint=pow(max(0.,dot(n,normalize(eye+vec3(-.36,.94,.19)))),16.);
          float silver=(1.-velvet)*smoothstep(.023,.19,color.b);
          color+=vec3(.11,.125,.15)*glint*silver*seat*(.66+textureGrain);
          color+=vec3(.031,.006,.009)*velvet*rim;
          vec3 key=normalize(vec3(.61,.74,.38));
          float cloth=clamp(dot(n,key),0.,1.);
          color*=1.+velvet*(.52*(textureGrain-.16)+.46*(cloth-.42));
          color+=vec3(.082,.019,.023)*velvet*rim*rim*(.32+cloth);
          color*=1.-.36*seat*exp(-abs(p.y-3.06)*13.);
          float lamp=exp(-.7*length(vec2(abs(p.x)-2.79,p.y-4.07)));
          color+=color*vec3(.39,.14,.036)*lamp*(.87+.13*sin(time*4.2+p.x));
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`
    })
    throne=mesh(apse,apseGeo,throneFinish,0,6.84,-14.5)
    throne.userData.live=true

    // One continuous profile per step. Cap and riser never share a face.
    const rise=.234,run=.45,first=-6.94
    const pools=[]
    for(let i=0;i<9;i+=2){
      const y=rise*(i+1),z=first-run*i
      const x=3.79-.09*i
      pools.push(new T.Vector3(x,y,z-.245))
      for(const s of [-1,1]){
        const cluster=place(apse,new T.Group(),s*x,y,z-.245)
        candles(cluster,0,0,5,.47)
      }
    }
    // Evaluate the same five mirrored sources on both sides of every fold.
    function stairMaterial(cloth){
      return new T.ShaderMaterial({
        side,defines:cloth?{CARPET:1}:{},
        uniforms:{stone:{value:maps.limestone},rug:{value:maps.runner},pools:{value:pools}},
        vertexShader:`
          varying vec3 p;
          varying vec2 st;
          void main(){
            p=position;st=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          uniform sampler2D stone,rug;
          uniform vec3 pools[5];
          ${bump}
          varying vec3 p;
          varying vec2 st;
          void main(){
            vec3 n=normalize(cross(dFdx(p),dFdy(p)));
            vec3 q=vec3(abs(p.x),p.y,p.z+93.6);
            #ifndef CARPET
              vec2 cut=vec2(p.x,p.y-p.z*.82);
              float vein=texture2D(stone,cut*vec2(.17,.42)).r;
              float grit=texture2D(stone,cut*.93).r;
              float pits=texture2D(stone,cut*3.74).r;
              float strata=texture2D(stone,cut*vec2(.075,.48)+vein*.024).r;
              n=reliefNormal(p,n,.047*vein+.019*grit+.004*pits);
            #endif
            float sky=max(0.,dot(n,normalize(vec3(.14,.93,.25))));
            float warm=0.,contact=0.;
            for(int i=0;i<5;i++){
              vec3 delta=pools[i]-q;
              contact+=max(n.y,0.)*exp(-dot(delta,delta)*19.);
              delta.y+=.39;
              float l2=dot(delta,delta);
              float cosine=dot(vec3(n.x*sign(p.x),n.yz),delta)*inversesqrt(l2+.001);
              warm+=(.12+.88*max(0.,cosine))/(.28+l2*1.65);
            }
            vec3 light=vec3(.26,.31,.42)*(.34+.69*sky)+vec3(.75,.32,.105)*warm;
            light*=1.-.69*min(contact,1.);
            #ifdef CARPET
              vec3 color=texture2D(rug,st).rgb*vec3(.92,.72,.74);
              color*=1.-.79*smoothstep(10.45,10.95,-q.z);
              float hem=abs(q.x-1.29);
              float stitch=abs(fract(st.y*17.)-.5)*.22+hem;
              float filigree=1.-smoothstep(.008,.021+fwidth(stitch),abs(stitch-.109));
              float piping=1.-smoothstep(.005,.014+fwidth(hem),abs(hem-.135));
              color+=vec3(.34,.175,.058)*(.59*filigree+piping);
              color*=.83+.24*smoothstep(.0,.1,abs(n.y));
              float fold=abs(fract((st.y*4.8+.234)/.684)-.5);
              color*=.87+.16*smoothstep(.024,.11,fold);
              color*=light*1.25;
            #else
              // Continuous, weathered limestone. The carving follows the
              // height above each tread rather than a tiled world-space grid.
              float fleck=clamp((grit-.173)*4.8,-.32,.46);
              float relief=clamp((vein-.17)*4.+fleck,-.42,.65);
              float h=st.y+.019*fleck;
              float under=smoothstep(.014,.074,h)*(1.-smoothstep(.126,.164,h));
              float lip=smoothstep(.177,.218,h);
              // Recessed pairs of lancets with a honed rim on the front face.
              float span=abs(fract((p.x+.014*fleck)*4.1)-.5);
              float arc=h-.138+.053*span+.246*span*span;
              float line=max(arc,span-.427);
              float aa=max(.004,fwidth(arc)*.67);
              float recess=(1.-smoothstep(-aa,aa,line))*smoothstep(.006,.045,h);
              float edge=1.-smoothstep(.004,.01+aa,abs(line-.011));
              float face=abs(n.z)*smoothstep(.008,.034,h)*(1.-smoothstep(.14,.17,h));
              float worn=smoothstep(.075,.248,strata+.037*fleck);
              float mould=.47+.32*under+.75*lip+face*(edge*.32-recess*.29)*worn;
              mould*=.70+.37*worn+.23*relief;
              mould*=1.-.26*smoothstep(.23,.46,strata)*smoothstep(.64,.96,abs(n.y));
              mould+=.18*lip*smoothstep(.18,.32,grit);
              float baseShade=1.-.78*smoothstep(10.45,10.95,-q.z)*(1.-smoothstep(1.51,2.09,q.x));
              vec3 chalk=mix(vec3(.71,.78,.86),vec3(1.,.84,.65),clamp(.48+relief,.0,1.));
              mould*=.58+.42*smoothstep(1.58,1.76,q.x);
              vec3 color=light*chalk*(.087+.09*relief+.067*fleck+.154*pits)*mould*baseShade;
            #endif
            gl_FragColor=vec4(color,1.);
            #include <colorspace_fragment>
          }`
      })
    }
    const marble=stairMaterial(false),runner=stairMaterial(true)
    for(let i=0;i<9;i++){
      const y=rise*(i+1),z=first-i*run,w=8.8-.18*i,d=i===8?3.3:run
      const profile=new T.Shape()
      profile.moveTo(0,0)
      for(const [a,b] of [[0,y-.094],[.009,y-.08],[.009,y-.062],[-.017,y-.048],[-.026,y-.03],[-.023,y-.018],[-.009,y-.006],[.016,y],[d,y],[d,0]])profile.lineTo(a,b)
      const step=new T.ExtrudeGeometry(profile,{depth:w,steps:72,bevelEnabled:false})
      const {position,uv}=step.attributes
      for(let j=0;j<position.count;j++){
        const along=position.getZ(j),v=position.getY(j),a=position.getX(j)
        const exposed=smooth(1.57,1.83,Math.abs(along-w/2))*(1-smooth(.04,.19,a))*smooth(y-.075,y,v)
        const chip=exposed*(.5+.5*Math.sin(27.3*along+i*43.1)*Math.cos(6.4*along-i))**3
        position.setXYZ(j,a+.019*chip,v-.013*chip,along)
        uv.setXY(j,i,v-y+rise)
      }
      mesh(apse,step,marble,-w/2,0,z,PI/2)
      const fold=new T.PlaneGeometry(3.2,run+rise,1,4)
      const {position:p,uv:st}=fold.attributes
      for(let j=0;j<10;j++){
        const row=Math.floor(j/2)
        p.setXYZ(j,p.getX(j),[y+.008,y+.008,y-.008,y-.04,y-rise+.008][row],
          z+[-d+.04,.008,.034,.04,.04][row])
        st.setY(j,(i*(run+rise)+[d,.04,.007,-.025,-rise][row])/4.8)
      }
      mesh(apse,fold,runner)
      const rod=mesh(apse,new T.CylinderGeometry(.012,.012,3.29,12),gilt,0,y-rise+.024,z+.061)
      rod.rotation.z=PI/2
      for(const s of [-1,1]){
        const boss=mesh(apse,new T.OctahedronGeometry(.049),gilt,s*1.66,y-rise+.052,z+.062)
        boss.scale.x=1.48
        mesh(apse,new T.TorusGeometry(.058,.009,5,14),gilt,s*1.66,y-rise+.062,z+.054)
      }
    }
    // Low carved stringers carry the procession of pinnacles up the stair.
    for(const s of [-1,1]){
      const rail=place(apse,new T.Group())
      const path=[]
      for(let i=0;i<9;i+=2){
        const x=s*(4.38-.09*i),y=rise*(i+1),z=first-run*i-.22
        const post=place(rail,new T.Group(),x,0,z)
        const tall=i===0||i===8
        const cap=tall?.69:.4
        for(const [at,r1,r2,h,m] of [
          [y*.5,.242,.258,y,ashlar],[y+.034,.267,.282,.068,ashlar],
          [y+.11,.18,.25,.085,ashlar],[y+cap*.5+.06,.145,.176,cap-.12,ashlar],
          [y+cap-.053,.188,.159,.07,metal],[y+cap,.215,.193,.058,ashlar],
          [y+cap+.082,.144,.216,.11,ashlar],[y+cap+.142,.131,.147,.022,gilt]
        ])mesh(post,new T.CylinderGeometry(r1,r2,h,8),m,0,at)
        const tip=tall?.7:.32
        mesh(post,new T.ConeGeometry(.138,tip,8),ashlar,0,y+cap+.15+tip/2)
        for(let k=0;k<4;k++){
          const a=k*PI/2,x=.145*Math.cos(a),z=.145*Math.sin(a)
          mesh(post,new T.CylinderGeometry(.025,.039,cap-.09,7),metal,x,y+cap*.5+.054,z)
          mesh(post,new T.ConeGeometry(.038,.147,6),gilt,x,y+cap+.126,z)
        }
        mesh(post,new T.OctahedronGeometry(.047),gilt,0,y+cap+.15+tip)
        path.push(new T.Vector3(x,y+.28,z))
      }
      for(let j=1;j<path.length;j++){
        const a=path[j-1],b=path[j]
        for(const [dy,r,m] of [[0,.095,ashlar],[.083,.031,metal],[-.12,.042,ashlar]]){
          const lift=new T.Vector3(0,dy,0)
          mesh(rail,new T.TubeGeometry(new T.LineCurve3(a.clone().add(lift),b.clone().add(lift)),1,r,8,false),m)
        }
        for(const f of [.36,.64]){
          const p=a.clone().lerp(b,f)
          mesh(rail,new T.CylinderGeometry(.052,.082,p.y-.12,8),ashlar,p.x,(p.y-.12)/2,p.z)
        }
      }
    }
    for(const s of [-1,1]){
      const pier=place(apse,new T.Group(),s*7.65,0,-7.88)
      column(pier,0,0)
      for(let i=-1;i<=1;i++){
        const h=i===0?2.4:1.4
        mesh(pier,new T.ConeGeometry(.22,h,8),gilt,i*.38,7.56+h*.5)
      }
      const altar=place(apse,new T.Group(),s*2.87,9*rise,-11.32)
      candelabrum(altar,0,0)
    }
    for(const s of [-1,1]){
      for(let i=0;i<5;i++){
        candles(apse,s*(4.4+i*.52),-4.1-i*1.55,9)
      }
    }
    batch(halls,W)
    Regalia.install(halls,chapels,rooms,maps,mesh,batch,gilt)

    // Billboards are clipped by their edges rather than by a single point
    // at the flame centre. Pull the halo slightly forward of its wick.
    const lights=new T.BufferGeometry()
    const centres=[],corners=[],indices=[]
    for(const [p,size,power] of lightData){
      const first=centres.length/3
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        centres.push(p.x,p.y,p.z);corners.push(x,y,size,power)
      }
      indices.push(first,first+1,first+2,first,first+2,first+3)
    }
    lights.setAttribute('position',new T.Float32BufferAttribute(centres,3))
    lights.setAttribute('halo',new T.Float32BufferAttribute(corners,4))
    lights.setIndex(indices)
    const lightMat=new T.ShaderMaterial({
      uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        uniform float time;
        attribute vec4 halo;
        varying vec2 st;
        varying float strength;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          float d=-p.z;
          st=halo.xy;
          p.xyz*=1.-min(.12,halo.z*.09)/max(d,1.);
          p.xy+=st*halo.z*.53;
          gl_Position=projectionMatrix*p;
          float flicker=sin(time*7.+position.x*16.)*.06+sin(time*13.+position.z)*.04;
          strength=halo.w*(.9+flicker)*smoothstep(.2,2.,d)*(1.-smoothstep(21.,58.,d));
        }`,
      fragmentShader:`
        varying vec2 st;
        varying float strength;
        void main(){
          float r=dot(st,st);
          float glow=exp(-r*10.)*.19+exp(-r*56.)*.46;
          gl_FragColor=vec4(1.,.45,.16,strength*glow);
        }`
    })
    flames=new T.Mesh(lights,lightMat)
    flames.visible=false
    scene.add(flames)
  }
  return {buildInterior,update}
  function update(t,z,x,camera){
    if(t<2.43&&camera)trimKeep(camera)
    if(t<2.43)updateFire(z)
    shine.uniforms.opening.value=smooth(1.45,1.92,t)*(1-smooth(1.92,2.39,t))
    outside.visible=t<2.43
    // Beyond the jamb the camera faces the room until it crosses back.
    halls.visible=t>1.3 && Math.abs(x)<W/2+.6
    if(throne)throne.geometry=t<rooms[2].start+.42?farSeat:nearSeat
    for(const {part,ranges,hall} of runs){
      if(!(hall?halls:outside).visible)continue
      // Retain neighbouring bays throughout the side turns, including wide screens.
      const rear=z+(hall && t<18.07?2*W:0)
      let start=0
      for(const range of ranges){
        if(range.limit<=rear)break
        start=range.end
      }
      part.visible=start<part.geometry.index.count
      part.geometry.setDrawRange(start,part.geometry.index.count-start)
    }
    gate.visible=t<3.15
    grille.position.y=5.3*smooth(1.51,2.24,t)
    if(flames)flames.visible=t>1.3
    chapels.forEach((g,i)=>g.visible=Math.abs(t-rooms[i].start-.42)<1.53)
    for(const {hinges,start,entrance} of moving){
      let swing=entrance?smooth(1.46,2.25,t):
        smooth(start-1.03,start-.46,t)*(1-smooth(start+1.30,start+1.87,t))
      for(const {hinge,s,trim} of hinges){
        const fade=entrance?smooth(19,26,z):smooth(1.94,2.25,Math.abs(t-start-.42))
        trim.visible=fade<1
        trim.scale.z=1-.36*fade
        trim.position.z=-.119*fade
        hinge.rotation.y=-s*swing*1.53
        hinge.visible=entrance||t<start+2.6
      }
    }
  }
}
