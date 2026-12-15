"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ResolvedTheme } from "@/lib/theme";
import { GarmentLoader, type GarmentInstance } from "@/store3d/GarmentLoader";
import type { GarmentAppearance, GarmentCategoryId } from "@/store3d/catalog";

interface GarmentPreviewProps {
  category: GarmentCategoryId;
  appearance: GarmentAppearance;
  theme: ResolvedTheme;
  reducedMotion: boolean;
  /** Putar otomatis seperti meja putar; berhenti sebentar saat pembeli menyeret. */
  autoRotate?: boolean;
}

interface PreviewRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  loader: GarmentLoader;
  root: THREE.Group;
  resizeObserver: ResizeObserver;
  frameId: number;
}

export function GarmentPreview({ category, appearance, theme, reducedMotion, autoRotate = false }: GarmentPreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<PreviewRuntime | null>(null);
  const instanceRef = useRef<GarmentInstance | null>(null);
  const generationRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const spinRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 30);
    camera.position.set(0, 0.15, 3.25);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = !reducedMotion;
    controls.enablePan = false;
    controls.minDistance = 1.7;
    controls.maxDistance = 5;
    controls.autoRotateSpeed = 3;
    let resumeTimer = 0;
    controls.addEventListener("start", () => {
      window.clearTimeout(resumeTimer);
      controls.autoRotate = false;
    });
    controls.addEventListener("end", () => {
      resumeTimer = window.setTimeout(() => {
        controls.autoRotate = spinRef.current;
      }, 2500);
    });
    controls.update();

    const hemisphere = new THREE.HemisphereLight("#E4F4FF", "#7E6D58", 2.1);
    const key = new THREE.DirectionalLight("#FFE7C2", 3.2);
    key.position.set(-3, 4, 5);
    const rim = new THREE.DirectionalLight("#8FCDF3", 1.4);
    rim.position.set(4, 2, -3);
    scene.add(hemisphere, key, rim);
    const root = new THREE.Group();
    scene.add(root);

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const runtime: PreviewRuntime = {
      renderer,
      scene,
      camera,
      controls,
      loader: new GarmentLoader(),
      root,
      resizeObserver,
      frameId: 0,
    };
    runtimeRef.current = runtime;

    const tick = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
      runtime.frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      window.clearTimeout(resumeTimer);
      generationRef.current += 1;
      cancelAnimationFrame(runtime.frameId);
      resizeObserver.disconnect();
      controls.dispose();
      instanceRef.current?.dispose();
      instanceRef.current = null;
      runtime.loader.dispose();
      runtimeRef.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // The preview engine is created once; motion and theme have dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.scene.background = new THREE.Color(theme === "dark" ? "#111F33" : "#EDF4F4");
    runtime.controls.enableDamping = !reducedMotion;
    spinRef.current = autoRotate && !reducedMotion;
    runtime.controls.autoRotate = spinRef.current;
  }, [theme, reducedMotion, autoRotate]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const generation = ++generationRef.current;
    setLoading(true);
    setError(null);
    instanceRef.current?.dispose();
    instanceRef.current = null;

    void runtime.loader
      .create(category, appearance, {
        maxWidth: 1.6,
        maxHeight: 1.8,
        maxDepth: 1.1,
        allowUpscale: true,
      })
      .then((instance) => {
        if (generation !== generationRef.current || runtimeRef.current !== runtime) {
          instance.dispose();
          return;
        }
        const bounds = new THREE.Box3().setFromObject(instance.object);
        const center = bounds.getCenter(new THREE.Vector3());
        instance.object.position.sub(center);
        instanceRef.current = instance;
        runtime.root.add(instance.object);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (generation !== generationRef.current) return;
        setLoading(false);
        setError(reason instanceof Error ? reason.message : String(reason));
      });

    return () => {
      generationRef.current += 1;
    };
  }, [category, appearance]);

  return (
    <div className="garment-preview" aria-label="Pratinjau tiga dimensi produk">
      <div ref={hostRef} className="garment-preview__canvas" />
      {loading ? <p className="garment-preview__status">Menyiapkan model 3D…</p> : null}
      {!loading && error ? (
        <div className="garment-preview__status garment-preview__status--error" role="alert">
          <strong>Model belum tersedia</strong>
          <span>{error}</span>
        </div>
      ) : null}
      {!loading && !error ? <p className="garment-preview__hint">Tarik untuk memutar</p> : null}
    </div>
  );
}
