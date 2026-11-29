# Fuentes de alimentación reguladas · Infografía

Infografía web interactiva en 3D sobre la teoría de funcionamiento, la importancia y las aplicaciones de las fuentes de alimentación reguladas.

- Curso: Electrónica Análoga (243006), Universidad Nacional Abierta y a Distancia (UNAD), ECBTI, Ingeniería Electrónica.
- Actividad: Fase 6, problema de diseño fuente de alimentación regulada y variable, punto 1.1.
- Autor: Leonardo Sánchez Montoya.

Sitio: https://thesanchezprogrameitor.github.io/infografia-fuentes-reguladas/

## Cómo está hecha

- Sitio estático, sin servidor: funciona directamente desde GitHub Pages.
- Escena 3D con [Three.js](https://threejs.org): la señal es un tubo que recorre los componentes del diseño (transformador de 120 V a 15 V rms, puente de cuatro diodos 1N4001, capacitor de 3300 µF, LM317T con disipador y la carga) y cambia de forma en cada etapa.
- Scroll con [GSAP](https://gsap.com) y ScrollTrigger, y scroll suave con [Lenis](https://github.com/darkroomengineering/lenis).
- Tipografía Geist (licencia SIL OFL), cargada desde Google Fonts.
- Respeta `prefers-reduced-motion`.

Las librerías están incluidas en `vendor/` con sus licencias.
