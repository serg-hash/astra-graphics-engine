# ASTRA GRAPHICS ENGINE

Motor gráfico 3D modular optimizado para iPhone y navegadores modernos, construido con **Three.js**, **WebGPU** y respaldo automático a **WebGL 2**.

## Características
- **WebGPU + WebGL 2 Fallback** mediante `WebGPURenderer` y **TSL (Three Shading Language)**.
- **Auto 60 FPS** con Dynamic Resolution Scaling (`QualityManager`) y presets (`Low`, `Medium`, `High`, `Cinematic`).
- **Controles táctiles iPhone-first** (`TouchController`): órbita con inercia, zoom *pinch* de 2 dedos, paneo y doble toque para restablecer.
- **Iluminación avanzada y reflejos PBR** (`LightingSystem`) + **Partículas físicas relativistas** (`ParticleSystem` + `PhysicsSimulation`).
- **Exportación de vídeo** directa desde el canvas (`VideoExporter`).
- **Primera demostración (`BlackHoleScene`):** agujero negro con lente gravitacional geodésica, disco de acreción animado, *Doppler beaming*, anillo fotónico y campo estelar curvado.

## Desarrollo local
```bash
npm install
npm run dev
```

## Compilar
```bash
npm run build        # carpeta dist/
npm run build:single # archivo único dist-single/index.html
```
