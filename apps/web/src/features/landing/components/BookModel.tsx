"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import type { Scene01State } from "@/animations/timelines";

interface BookModelProps {
  sceneStateRef: MutableRefObject<Scene01State>;
  reducedMotion: boolean;
}

/**
 * Authentic silver-grey linen cover texture matching the physical Reamora hardcover.
 */
function createReamoraCoverTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 1440;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const baseGrad = ctx.createLinearGradient(0, 0, width, height);
    baseGrad.addColorStop(0, "#d2d8de");
    baseGrad.addColorStop(0.5, "#c5ccd4");
    baseGrad.addColorStop(1, "#b6bfc9");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // Woven linen threads
    ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.fillStyle = "rgba(23, 33, 60, 0.045)";
    for (let x = 0; x < width; x += 3) {
      ctx.fillRect(x, 0, 1, height);
    }

    // Physical spine hinge groove on left side of front cover
    const hingeGrad = ctx.createLinearGradient(44, 0, 78, 0);
    hingeGrad.addColorStop(0, "rgba(16, 24, 45, 0.22)");
    hingeGrad.addColorStop(0.45, "rgba(16, 24, 45, 0.06)");
    hingeGrad.addColorStop(1, "rgba(255, 255, 255, 0.14)");
    ctx.fillStyle = hingeGrad;
    ctx.fillRect(44, 0, 34, height);

    // Official Ivory Cream (#F5EBD0) book-and-star emblem
    ctx.save();
    const logoScale = 4.6;
    const logoX = width / 2 - (36 * logoScale) / 2 + 10;
    const logoY = 390;
    ctx.translate(logoX, logoY);
    ctx.scale(logoScale, logoScale);
    ctx.fillStyle = "#F5EBD0";

    ctx.fill(
      new Path2D(
        "M18 1.5L19.6 5.6L24 6L20.6 8.8L21.7 13L18 10.6L14.3 13L15.4 8.8L12 6L16.4 5.6L18 1.5Z"
      )
    );
    ctx.fill(
      new Path2D(
        "M4.5 14.5C9.5 13.8 14.2 15.2 17.2 18.2V28.5C13.8 25.8 9.2 24.8 4.5 25.4V14.5Z"
      )
    );
    ctx.fill(
      new Path2D(
        "M31.5 14.5C26.5 13.8 21.8 15.2 18.8 18.2V28.5C22.2 25.8 26.8 24.8 31.5 25.4V14.5Z"
      )
    );
    ctx.restore();

    // Midnight Navy (#17213C) "Reamora" serif title
    ctx.fillStyle = "#17213C";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 132px Georgia, "Times New Roman", serif';
    ctx.fillText("Reamora", width / 2 + 10, 635);

    // Designer credit
    ctx.font = '500 31px Georgia, "Times New Roman", serif';
    ctx.fillText("Designed by Hemant Wadhwa  •  Tathagat Aryan", width / 2 + 10, 1275);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createLinenPlainTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#c6cdd5";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let y = 0; y < size; y += 3) {
      ctx.fillRect(0, y, size, 1);
    }
    ctx.fillStyle = "rgba(23, 33, 60, 0.045)";
    for (let x = 0; x < size; x += 3) {
      ctx.fillRect(x, 0, 1, size);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createLinenBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#9b9b9b";
    for (let y = 0; y < size; y += 2) {
      ctx.fillRect(0, y, size, 1);
    }
    ctx.fillStyle = "#686868";
    for (let x = 0; x < size; x += 2) {
      ctx.fillRect(x, 0, 1, size);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 8);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Stacked paper-edge striations for realistic fore-edge, head, and tail thickness.
 */
function createPageEdgesTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f2e7cc";
    ctx.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? "rgba(23, 33, 60, 0.08)" : "rgba(255, 255, 255, 0.28)";
      ctx.fillRect(x, 0, 1, 512);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Warm ivory paper surface with subtle spine-gutter shading and editorial print.
 */
function createOpenPageTexture(side: "left" | "right"): THREE.CanvasTexture {
  const w = 512;
  const h = 720;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Paper base
    ctx.fillStyle = "#f5ebd0";
    ctx.fillRect(0, 0, w, h);

    // Subtle gutter shadow near the binding spine
    const gutterGrad =
      side === "right"
        ? ctx.createLinearGradient(0, 0, 68, 0)
        : ctx.createLinearGradient(w - 68, 0, w, 0);
    if (side === "right") {
      gutterGrad.addColorStop(0, "rgba(23, 33, 60, 0.22)");
      gutterGrad.addColorStop(1, "rgba(23, 33, 60, 0)");
      ctx.fillStyle = gutterGrad;
      ctx.fillRect(0, 0, 68, h);
    } else {
      gutterGrad.addColorStop(0, "rgba(23, 33, 60, 0)");
      gutterGrad.addColorStop(1, "rgba(23, 33, 60, 0.22)");
      ctx.fillStyle = gutterGrad;
      ctx.fillRect(w - 68, 0, 68, h);
    }

    // Editorial typography inside the open book
    ctx.fillStyle = "rgba(23, 33, 60, 0.78)";
    ctx.textAlign = "center";
    if (side === "left") {
      ctx.font = 'italic 500 22px Georgia, "Times New Roman", serif';
      ctx.fillText("REAMORA", w / 2, 130);
      ctx.fillStyle = "rgba(23, 33, 60, 0.45)";
      ctx.fillRect(w / 2 - 28, 152, 56, 1.5);
      ctx.fillStyle = "rgba(23, 33, 60, 0.68)";
      ctx.font = '400 17px Georgia, "Times New Roman", serif';
      ctx.fillText("Every great journey", w / 2, 330);
      ctx.fillText("begins with a story.", w / 2, 360);
    } else {
      ctx.font = '600 16px Georgia, "Times New Roman", serif';
      ctx.fillText("PROLOGUE", w / 2, 130);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(23, 33, 60, 0.62)";
      ctx.font = '400 15px Georgia, "Times New Roman", serif';
      const lines = [
        "Listen to the quiet cadence",
        "of pages turning in the dark,",
        "where words become worlds",
        "and every voice remembers",
        "the story you are living.",
      ];
      lines.forEach((line, idx) => {
        ctx.fillText(line, 84, 230 + idx * 34);
      });
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const testCanvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (testCanvas.getContext("webgl2") || testCanvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

/**
 * Photorealistic 3D hardcover Reamora book:
 * - Starts completely closed with rounded spine, cover overhang, and visible page edges
 * - Front cover physically hinges around the left spine from right to left on scroll
 * - Curved turning pages bend naturally with vertex deformation
 */
export function BookModel({ sceneStateRef, reducedMotion }: BookModelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(
    () => typeof window !== "undefined" && !supportsWebGL()
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglUnavailable) return;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x10182d, 0.022);

    const camera = new THREE.PerspectiveCamera(isMobile ? 40 : 34, width / height, 0.1, 100);
    const baseCameraZ = isMobile ? 7.6 : isTablet ? 6.4 : 5.5;
    camera.position.set(0.28, 0.15, baseCameraZ);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobile,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglUnavailable(true));
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Realistic studio lighting
    const ambientLight = new THREE.AmbientLight(0xd9dde0, 1.25);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(3.5, 4.2, 5.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9dde0, 0.72);
    fillLight.position.set(-4.0, 1.5, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x8d7aa5, 0.45);
    rimLight.position.set(-3.2, 2.8, -3.5);
    scene.add(rimLight);

    const innerPageLight = new THREE.PointLight(0xf5ebd0, 0.15, 7.5, 1.7);
    innerPageLight.position.set(0, 0.1, 0.9);
    scene.add(innerPageLight);

    const frontCoverTex = track(createReamoraCoverTexture());
    const plainClothTex = track(createLinenPlainTexture());
    const linenBumpTex = track(createLinenBumpTexture());
    const pageEdgesTex = track(createPageEdgesTexture());
    const leftPageTex = track(createOpenPageTexture("left"));
    const rightPageTex = track(createOpenPageTexture("right"));

    const coverWidth = 1.66;
    const coverHeight = 2.34;
    const coverThickness = 0.062;
    const pageBlockDepth = 0.28;
    const pageWidth = coverWidth - 0.07;
    const pageHeight = coverHeight - 0.11;

    const clothMat = track(
      new THREE.MeshStandardMaterial({
        map: plainClothTex,
        bumpMap: linenBumpTex,
        bumpScale: 0.008,
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    const frontFaceMat = track(
      new THREE.MeshStandardMaterial({
        map: frontCoverTex,
        bumpMap: linenBumpTex,
        bumpScale: 0.008,
        roughness: 0.84,
        metalness: 0.04,
      })
    );
    const endpaperMat = track(
      new THREE.MeshStandardMaterial({
        map: leftPageTex,
        roughness: 0.86,
        metalness: 0.0,
      })
    );
    const pageEdgeMat = track(
      new THREE.MeshStandardMaterial({
        map: pageEdgesTex,
        roughness: 0.88,
        metalness: 0.0,
      })
    );
    const rightPageTopMat = track(
      new THREE.MeshStandardMaterial({
        map: rightPageTex,
        roughness: 0.85,
        metalness: 0.0,
      })
    );

    const bookRoot = new THREE.Group();
    const bookScale = isMobile ? 0.78 : isTablet ? 0.94 : 1.06;
    bookRoot.scale.setScalar(bookScale);
    scene.add(bookRoot);

    // 1. Back cover (stationary base, centered at x = 0 when closed)
    const backCoverGeo = track(new THREE.BoxGeometry(coverWidth, coverHeight, coverThickness));
    const backCover = new THREE.Mesh(backCoverGeo, clothMat);
    backCover.position.set(0, 0, -pageBlockDepth / 2 - coverThickness / 2);
    bookRoot.add(backCover);

    // 2. Realistic rounded spine along left edge (x = -coverWidth / 2)
    const spineRadius = (pageBlockDepth + coverThickness * 2) / 2;
    const spineGeo = track(
      new THREE.CylinderGeometry(
        spineRadius,
        spineRadius,
        coverHeight,
        24,
        1,
        false,
        Math.PI,
        Math.PI
      )
    );
    const spineMesh = new THREE.Mesh(spineGeo, clothMat);
    spineMesh.position.set(-coverWidth / 2, 0, 0);
    bookRoot.add(spineMesh);

    // 3. Page block with striated fore-edge, top, and bottom edges + printed top face
    const pageBlockGeo = track(new THREE.BoxGeometry(pageWidth, pageHeight, pageBlockDepth));
    const pageBlockMaterials = [
      pageEdgeMat,     // +X right fore-edge (visible when closed!)
      pageEdgeMat,     // -X spine edge
      pageEdgeMat,     // +Y top edge
      pageEdgeMat,     // -Y bottom edge
      rightPageTopMat, // +Z top printed page (revealed as cover opens)
      pageEdgeMat,     // -Z back
    ];
    const pageBlock = new THREE.Mesh(pageBlockGeo, pageBlockMaterials);
    pageBlock.position.set(-0.02, 0, 0);
    bookRoot.add(pageBlock);

    // 4. Front cover hinged strictly at the left spine (x = -coverWidth / 2)
    const frontHinge = new THREE.Group();
    frontHinge.position.set(-coverWidth / 2, 0, pageBlockDepth / 2 + coverThickness / 2);
    bookRoot.add(frontHinge);

    const frontCoverGeo = track(new THREE.BoxGeometry(coverWidth, coverHeight, coverThickness));
    const frontCoverMaterials = [
      clothMat,
      clothMat,
      clothMat,
      clothMat,
      frontFaceMat, // +Z outward front cover (real Reamora cover)
      endpaperMat,  // -Z inside front cover (revealed when opened)
    ];
    const frontCover = new THREE.Mesh(frontCoverGeo, frontCoverMaterials);
    frontCover.position.set(coverWidth / 2, 0, 0);
    frontHinge.add(frontCover);

    // 5. Curved turning pages (with live parabolic bend)
    const turningSheetMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf7f1e1,
        roughness: 0.85,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );
    const turningPages: Array<{
      pivot: THREE.Group;
      geo: THREE.PlaneGeometry;
      basePositions: Float32Array;
      phaseOffset: number;
    }> = [];

    for (let i = 0; i < 3; i += 1) {
      const geo = track(new THREE.PlaneGeometry(pageWidth - 0.02, pageHeight - 0.02, 16, 1));
      geo.translate((pageWidth - 0.02) / 2, 0, 0);
      const basePositions = new Float32Array(
        (geo.getAttribute("position") as THREE.BufferAttribute).array
      );
      const pivot = new THREE.Group();
      pivot.position.set(-coverWidth / 2 + 0.03, 0, pageBlockDepth / 2 + 0.002 + i * 0.003);
      pivot.visible = false;
      const mesh = new THREE.Mesh(geo, turningSheetMat);
      pivot.add(mesh);
      bookRoot.add(pivot);
      turningPages.push({ pivot, geo, basePositions, phaseOffset: i * 0.2 });
    }

    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = (now - startTime) * 0.001;
      const s = sceneStateRef.current;

      // Subtle resting float & 3D perspective angle so fore-edge & spine depth are visible when closed
      const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.85) * 0.028;
      bookRoot.position.y = floatY;

      // Center shift: closed book is centered at x = 0; as front cover opens left, shift book right so open spread stays centered
      bookRoot.position.x = THREE.MathUtils.lerp(0, coverWidth * 0.44, s.bookOpen);
      bookRoot.rotation.y = THREE.MathUtils.lerp(-0.34, -0.04, s.bookOpen);
      bookRoot.rotation.x = THREE.MathUtils.lerp(0.14, -0.22, s.bookOpen);

      // Front cover physically hinges around the left spine from 0 (closed) to -168 deg (open)
      frontHinge.rotation.y = THREE.MathUtils.lerp(0, -Math.PI * 0.93, s.bookOpen);

      // Natural curved turning pages
      for (const page of turningPages) {
        const localT = THREE.MathUtils.clamp((s.pageTurn - 0.18 - page.phaseOffset) / 0.48, 0, 1);
        page.pivot.visible = localT > 0.01 && localT < 0.99;
        if (page.pivot.visible) {
          const eased = localT * localT * (3 - 2 * localT);
          page.pivot.rotation.y = THREE.MathUtils.lerp(0, -Math.PI * 0.91, eased);

          // Apply realistic paper bend along X
          const bendStrength = Math.sin(eased * Math.PI) * 0.16;
          const pos = page.geo.getAttribute("position") as THREE.BufferAttribute;
          for (let v = 0; v < pos.count; v += 1) {
            const bx = page.basePositions[v * 3];
            const u = THREE.MathUtils.clamp(bx / (pageWidth - 0.02), 0, 1);
            pos.setZ(v, page.basePositions[v * 3 + 2] + Math.sin(u * Math.PI) * bendStrength);
          }
          pos.needsUpdate = true;
        }
      }

      // Soft warm ivory illumination inside the open pages
      innerPageLight.intensity = 0.15 + s.innerLight * 1.15;

      // Controlled camera approach
      const targetZ = THREE.MathUtils.lerp(baseCameraZ, isMobile ? 4.35 : 3.25, s.cameraProgress);
      const targetX = THREE.MathUtils.lerp(0.28, 0, s.cameraProgress);
      const targetY = THREE.MathUtils.lerp(0.15, 0.04, s.cameraProgress);
      camera.position.set(targetX, targetY, targetZ);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [sceneStateRef, reducedMotion, webglUnavailable]);

  if (webglUnavailable) {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-full w-full items-center justify-center overflow-hidden"
      >
        <div className="relative flex h-72 w-52 flex-col items-center justify-between rounded-r-md border border-[rgba(23,33,60,0.2)] bg-[#c8cfd7] px-4 py-10 text-center shadow-[0_24px_60px_rgba(16,24,45,0.45)] sm:h-84 sm:w-60">
          <div className="mt-4 flex flex-col items-center gap-2">
            <svg width="32" height="28" viewBox="0 0 36 32" fill="none" className="text-[#F5EBD0]">
              <path
                d="M18 1.5L19.6 5.6L24 6L20.6 8.8L21.7 13L18 10.6L14.3 13L15.4 8.8L12 6L16.4 5.6L18 1.5Z"
                fill="currentColor"
              />
              <path
                d="M4.5 14.5C9.5 13.8 14.2 15.2 17.2 18.2V28.5C13.8 25.8 9.2 24.8 4.5 25.4V14.5Z"
                fill="currentColor"
              />
              <path
                d="M31.5 14.5C26.5 13.8 21.8 15.2 18.8 18.2V28.5C22.2 25.8 26.8 24.8 31.5 25.4V14.5Z"
                fill="currentColor"
              />
            </svg>
            <span className="font-serif text-2xl font-bold text-[#17213C]">Reamora</span>
          </div>
          <span className="font-serif text-[9px] text-[#17213C]">
            Designed by Hemant Wadhwa • Tathagat Aryan
          </span>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} aria-hidden="true" className="h-full w-full" />;
}
