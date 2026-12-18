// Tudo o que deixa o mar vivo e continua leve para placas de vídeo integradas:
// - mar com a receita da água clássica do three.js (Water.js), mas sem o espelho que redesenha o mundo a cada quadro;
// - faixa de costa: água rasa turquesa e espuma de ondas chegando na praia;
// - rastro de espuma atrás dos navios.
// Um único relógio (tempoAgua) anima tudo de uma vez.

import * as THREE from 'three';

export const tempoAgua = { value: 0 };

/**
 * Mar: a mesma receita da água clássica do three.js (quatro camadas de ondas, cor, brilho do sol,
 * sombras e reflexo do céu nas bordas), mas o reflexo vem de um "retrato" do céu feito uma vez só,
 * em vez de um espelho que desenha o mundo inteiro de novo a cada quadro. Fica quase igual e custa
 * uma fração.
 * normais: textura de ondas; dirSol: direção do sol; ceu: retrato do céu (textura cúbica).
 */
export function criarMar({ normais, dirSol, ceu, cor = 0x0e74a3, tamanho = 1.6 }) {
  const material = new THREE.ShaderMaterial({
    name: 'Mar',
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
      normalSampler: { value: null },
      ceuSampler: { value: null },
      size: { value: tamanho },
      sunColor: { value: new THREE.Color(0xffffff) },
      sunDirection: { value: new THREE.Vector3() },
      eye: { value: new THREE.Vector3() },
      waterColor: { value: new THREE.Color(cor) },
    }]),
    vertexShader: /* glsl */`
      varying vec4 worldPosition;
      #include <common>
      #include <fog_pars_vertex>
      #include <shadowmap_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        worldPosition = modelMatrix * vec4( position, 1.0 );
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
        #include <shadowmap_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTempo;
      uniform float size;
      uniform sampler2D normalSampler;
      uniform samplerCube ceuSampler;
      uniform vec3 sunColor;
      uniform vec3 sunDirection;
      uniform vec3 eye;
      uniform vec3 waterColor;
      varying vec4 worldPosition;

      // quatro camadas de ondas em escalas e rumos diferentes (como na água clássica do three.js)
      vec4 getNoise( vec2 uv ) {
        float time = uTempo * 0.6;
        vec2 uv0 = ( uv / 103.0 ) + vec2( time / 17.0, time / 29.0 );
        vec2 uv1 = uv / 107.0 - vec2( time / -19.0, time / 31.0 );
        vec2 uv2 = uv / vec2( 8907.0, 9803.0 ) + vec2( time / 101.0, time / 97.0 );
        vec2 uv3 = uv / vec2( 1091.0, 1027.0 ) - vec2( time / 109.0, time / -113.0 );
        vec4 noise = texture2D( normalSampler, uv0 ) + texture2D( normalSampler, uv1 ) +
          texture2D( normalSampler, uv2 ) + texture2D( normalSampler, uv3 );
        return noise * 0.5 - 1.0;
      }

      void sunLight( const vec3 surfaceNormal, const vec3 eyeDirection, float shiny, float spec, float diffuse, inout vec3 diffuseColor, inout vec3 specularColor ) {
        vec3 reflection = normalize( reflect( -sunDirection, surfaceNormal ) );
        float direction = max( 0.0, dot( eyeDirection, reflection ) );
        specularColor += pow( direction, shiny ) * sunColor * spec;
        diffuseColor += max( dot( sunDirection, surfaceNormal ), 0.0 ) * sunColor * diffuse;
      }

      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>

      void main() {
        #include <logdepthbuf_fragment>
        vec4 noise = getNoise( worldPosition.xz * size );
        // ondas mais deitadas que na água clássica: menos facetas viradas para o céu, menos pontos brancos
        vec3 surfaceNormal = normalize( noise.xzy * vec3( 0.8, 1.0, 0.8 ) );
        vec3 diffuseLight = vec3( 0.0 );
        vec3 specularLight = vec3( 0.0 );
        vec3 eyeDirection = normalize( eye - worldPosition.xyz );
        // brilho do sol fraco e concentrado: só um rastro discreto, sem traços brancos espalhados
        sunLight( surfaceNormal, eyeDirection, 160.0, 0.45, 0.5, diffuseLight, specularLight );
        // reflexo: o céu do retrato, na direção em que a onda reflete o olhar, puxado para a cor do mar
        vec3 direcao = reflect( -eyeDirection, surfaceNormal );
        direcao.y = abs( direcao.y );
        vec3 reflectionSample = mix( textureCube( ceuSampler, direcao ).rgb, waterColor, 0.35 );
        float theta = max( dot( eyeDirection, surfaceNormal ), 0.0 );
        float rf0 = 0.02;
        // reflexo pela metade e com teto: o mar não vira espelho branco do céu
        float reflectance = min( ( rf0 + ( 1.0 - rf0 ) * pow( ( 1.0 - theta ), 5.0 ) ) * 0.5, 0.35 );
        vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;
        // sombra de navio e guindaste escurece a água, mas sem virar mancha preta
        float sombra = mix( 0.45, 1.0, getShadowMask() );
        vec3 albedo = mix( ( sunColor * diffuseLight * 0.05 + scatter ) * sombra, reflectionSample + specularLight * sombra, reflectance );
        gl_FragColor = vec4( albedo, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    lights: true,
    fog: true,
  });
  material.uniforms.uTempo = tempoAgua;
  material.uniforms.normalSampler.value = normais;
  material.uniforms.ceuSampler.value = ceu;
  material.uniforms.sunDirection.value.copy(dirSol);
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), material);
  mar.onBeforeRender = (r, s, camera) => { material.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld); };
  return mar;
}

/** Tira um retrato do céu (só o que já está na cena: céu e luzes) para o reflexo do mar. */
export function retratoDoCeu(renderer, cena, tamanho = 64) {
  const alvo = new THREE.WebGLCubeRenderTarget(tamanho, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(1, 10000, alvo).update(renderer, cena);
  return alvo.texture;
}

const RASO = new THREE.Color('#3fd0c4');

let materialCostaUnico = null;
/** Água rasa e espuma de ondas chegando na praia (a geometria vem de anelDeCosta). */
export function materialCosta() {
  if (materialCostaUnico) return materialCostaUnico;
  materialCostaUnico = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRaso: { value: RASO } }]),
    vertexShader: /* glsl */`
      attribute float aDist;
      varying float vDist;
      varying vec2 vXZ;
      #include <fog_pars_vertex>
      void main() {
        vDist = aDist;
        vec4 noMundo = modelMatrix * vec4( position, 1.0 );
        vXZ = noMundo.xz;
        vec4 mvPosition = viewMatrix * noMundo;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTempo;
      uniform vec3 uRaso;
      varying float vDist;
      varying vec2 vXZ;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float d = vDist; // 0 = linha da praia, 1 = mar aberto
        float variacao = sin( vXZ.x * 0.043 + vXZ.y * 0.029 ) * 0.7 + sin( vXZ.x * 0.13 - vXZ.y * 0.11 ) * 0.3;
        // água rasa: turquesa perto da praia, some no mar aberto
        float raso = pow( 1.0 - d, 1.7 ) * 0.5;
        // ondas: faixas que andam do mar para a praia e ficam mais brancas ao chegar
        float w = fract( d * 4.5 + uTempo * 0.16 + variacao * 0.35 );
        float faixa = smoothstep( 0.0, 0.05, w ) * ( 1.0 - smoothstep( 0.05, 0.4, w ) );
        float quebra = 0.55 + 0.45 * sin( vXZ.x * 0.21 + vXZ.y * 0.17 + uTempo * 0.4 );
        float ondas = faixa * quebra * ( 1.0 - smoothstep( 0.12, 0.8, d ) ) * 0.75;
        // espuma batendo na areia, pulsando
        float costa = ( 1.0 - smoothstep( 0.02, 0.09, d ) ) * ( 0.65 + 0.35 * sin( uTempo * 1.1 + variacao * 4.0 ) );
        float espuma = clamp( ondas + costa, 0.0, 1.0 );
        vec3 cor = mix( uRaso, vec3( 1.0 ), espuma );
        gl_FragColor = vec4( cor, clamp( raso + espuma * 0.8, 0.0, 0.92 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: true,
  });
  materialCostaUnico.uniforms.uTempo = tempoAgua;
  return materialCostaUnico;
}

/**
 * Faixa de `largura` em volta do contorno [[x, z], ...]: começa na praia (aDist = 0) e vai até o mar aberto (aDist = 1).
 * `deslocar(pontos, d)` empurra o contorno para dentro (d > 0) ou para fora (d < 0).
 */
export function anelDeCosta(pontos, largura, deslocar) {
  const dentro = deslocar(pontos, 0.5);
  const fora = deslocar(pontos, -largura);
  const n = pontos.length;
  const pos = new Float32Array(n * 6);
  const dist = new Float32Array(n * 2);
  const idx = [];
  for (let i = 0; i < n; i++) {
    pos.set([dentro[i][0], 0, dentro[i][1], fora[i][0], 0, fora[i][1]], i * 6);
    dist[i * 2] = 0;
    dist[i * 2 + 1] = 1;
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aDist', new THREE.BufferAttribute(dist, 1));
  g.setIndex(idx);
  return g;
}

let rastroGeo = null, rastroMat = null;
/** Rastro de espuma atrás de um navio de `comprimento` (frente no +Z). Fica na linha d'água. */
export function rastroDeNavio(comprimento) {
  if (!rastroGeo) {
    // u: de um lado ao outro; v: 0 na popa, 1 no fim do rastro
    rastroGeo = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    rastroMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: /* glsl */`
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uTempo;
        varying vec2 vUv;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          float v = vUv.y;                 // 0 na popa, 1 no fim
          float x = ( vUv.x - 0.5 ) * 2.0; // -1..1
          float largura = 0.3 + 0.7 * v; // o rastro abre em "V"
          float ax = abs( x ) / largura;
          if ( ax > 1.0 ) discard;
          float some = 1.0 - smoothstep( 0.3, 1.0, v );
          float centro = ( 1.0 - smoothstep( 0.0, 0.6, ax ) ) * ( 1.0 - smoothstep( 0.05, 0.85, v ) );
          float bracos = smoothstep( 0.72, 0.9, ax ) * ( 1.0 - smoothstep( 0.9, 1.0, ax ) );
          float riscos = 0.55 + 0.45 * sin( v * 46.0 - uTempo * 5.0 + x * 4.0 ) * sin( v * 17.0 - uTempo * 2.3 - x * 3.0 );
          float a = ( centro + bracos * 0.75 ) * riscos * some * smoothstep( 0.0, 0.04, v );
          gl_FragColor = vec4( vec3( 1.0 ), clamp( a * 1.15, 0.0, 0.95 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false, // espuma branca de verdade, mesmo com a água clara
      fog: true,
    });
    rastroMat.uniforms.uTempo = tempoAgua;
  }
  const m = new THREE.Mesh(rastroGeo, rastroMat);
  m.scale.set(comprimento * 0.55, 1, comprimento * 2.2);
  m.position.set(0, 0.18, -comprimento * 0.38);
  m.renderOrder = 2;
  m.userData.naoMesclar = true;
  return m;
}
