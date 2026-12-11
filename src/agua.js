// Tudo o que deixa o mar vivo e continua leve para placas de vídeo integradas:
// - mar do modo leve: duas camadas de ondas andando em direções diferentes e manchas de cor;
// - faixa de costa: água rasa turquesa e espuma de ondas chegando na praia;
// - rastro de espuma atrás dos navios.
// Um único relógio (tempoAgua) anima tudo de uma vez.

import * as THREE from 'three';

export const tempoAgua = { value: 0 };

/** Mar do modo leve: material padrão (luz, sombra, névoa e reflexo do céu) com ondas animadas. */
export function materialMarLeve(normais, ambiente) {
  const m = new THREE.MeshStandardMaterial({
    color: 0x08527c, roughness: 0.14, metalness: 0.02,
    normalMap: normais, normalScale: new THREE.Vector2(0.62, 0.62),
    envMap: ambiente, envMapIntensity: 0.7,
  });
  // o shader chega aqui com os "#include" ainda fechados: o trecho das normais é aberto e trocado
  const ORIGINAL = 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;';
  if (!THREE.ShaderChunk.normal_fragment_maps.includes(ORIGINAL)) console.warn('Mar: trecho de normais mudou no three.js; ondas sem animação.');
  const normaisAnimadas = THREE.ShaderChunk.normal_fragment_maps.replace(ORIGINAL, /* glsl */`
        // duas camadas de ondas, em escalas e direções diferentes: o padrão não se repete e o mar se mexe
        vec3 ondaA = texture2D( normalMap, vNormalMapUv + vec2( uTempo * 0.016, uTempo * 0.009 ) ).xyz * 2.0 - 1.0;
        vec3 ondaB = texture2D( normalMap, vNormalMapUv * 0.41 + vec2( - uTempo * 0.0075, uTempo * 0.011 ) ).xyz * 2.0 - 1.0;
        vec3 mapN = normalize( vec3( ondaA.xy + ondaB.xy, ondaA.z * ondaB.z ) );`);
  m.onBeforeCompile = (s) => {
    s.uniforms.uTempo = tempoAgua;
    s.fragmentShader = `uniform float uTempo;\n${s.fragmentShader}`
      .replace('#include <normal_fragment_maps>', normaisAnimadas)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        // manchas grandes que passeiam devagar: o mar não fica de uma cor só
        float mancha = texture2D( normalMap, vNormalMapUv * 0.047 + vec2( uTempo * 0.0015, uTempo * 0.001 ) ).g;
        diffuseColor.rgb *= 0.78 + 0.44 * mancha;`);
  };
  m.customProgramCacheKey = () => 'mar-leve';
  return m;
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
