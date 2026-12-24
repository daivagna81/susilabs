import { describe, expect, it } from "vitest";
import { DEFAULT_PRICING_CONFIG } from "@/config/pricing";
import {
  isLocalDevHost,
  normalizeHostname,
  verifyCloudflareAccessRequest,
} from "@/lib/cloudflareAccess";
import { calculateEstimateINR, formatDuration, formatINR } from "@/lib/pricingEngine";
import {
  createBracketOverhangGeometry,
  createCalibrationCubeGeometry,
  createFoldedLampshadeGeometry,
  geometryToBinarySTL,
} from "@/lib/sampleModels";
import {
  buildMeshContourMap,
  sampleMeshContourNozzleMm,
} from "@/components/print-studio/meshSlicePaths";
import { parseSTLArrayBuffer } from "@/lib/stlParser";
import {
  detectSafeFileType,
  signFileDownloadToken,
  verifyFileDownloadToken,
} from "@/lib/storage";
import {
  createHelixShadeGeometry,
  HELIX_HEIGHT_MM,
  sampleHelixNozzlePointMm,
} from "@/components/print-studio/helixShade";
import {
  createDefaultDemoGeometry,
  DEFAULT_DEMO_HEIGHT_MM,
} from "@/components/print-studio/defaultDemoModel";
import {
  compileOrcaToolpath,
  evaluateToolpathAtProgress,
} from "@/components/print-studio/toolpathPlayer";

describe("INR Pricing Engine", () => {
  it("computes exact paise estimate and clamps to minimum order", () => {
    const cfg = { ...DEFAULT_PRICING_CONFIG, productionRatesConfirmed: true };
    // 10 g * 450 paise = 4500; 0.5 hr * 18000 = 9000; finishing = 5000 => unit = 18500
    // setup = 10000 + 1 * 18500 = 28500 < min 35000 => clamped to 35000
    const res = calculateEstimateINR({
      materialId: "pla-matte",
      totalGrams: 10,
      printSeconds: 1800,
      quantity: 1,
      config: cfg,
    });
    expect(res.unitCostPaise).toBe(18500);
    expect(res.totalPaise).toBe(35000);
    expect(res.requiresManualReview).toBe(false);
    expect(formatINR(res.totalPaise)).toContain("350.00");
  });

  it("scales quantity linearly above minimum order and routes large batches to manual review", () => {
    const cfg = { ...DEFAULT_PRICING_CONFIG, productionRatesConfirmed: true };
    const res = calculateEstimateINR({
      materialId: "petg-functional",
      totalGrams: 40,
      printSeconds: 7200, // 2h
      quantity: 12, // > threshold 10
      config: cfg,
    });
    // material: 40*550 = 22000; machine: 2*18000 = 36000; finishing: 5000 => unit 63000
    // total: 10000 + 12 * 63000 = 766000
    expect(res.unitCostPaise).toBe(63000);
    expect(res.totalPaise).toBe(766000);
    expect(res.requiresManualReview).toBe(true);
  });

  it("flags unconfirmed rates for manual review", () => {
    const cfg = { ...DEFAULT_PRICING_CONFIG, productionRatesConfirmed: false };
    const res = calculateEstimateINR({
      materialId: "pla-matte",
      totalGrams: 25,
      printSeconds: 3600,
      quantity: 1,
      config: cfg,
    });
    expect(res.requiresManualReview).toBe(true);
    expect(res.productionRatesConfirmed).toBe(false);
  });

  it("keeps pricing identical to Non-AMS even if amsEnabled is passed and respects custom INR/hour rates", () => {
    const cfg = {
      ...DEFAULT_PRICING_CONFIG,
      productionRatesConfirmed: true,
      machineRatePerHourPaise: 25000, // ₹250/hr
    };
    const nonAms = calculateEstimateINR({
      materialId: "pla-matte",
      totalGrams: 50,
      printSeconds: 7200, // 2h -> ₹500 machine time
      quantity: 1,
      amsEnabled: false,
      amsColorCount: 1,
      config: cfg,
    });
    expect(nonAms.machineCostPaise).toBe(50000);
    expect(nonAms.amsEnabled).toBe(false);
    expect(nonAms.amsCostPaise).toBe(0);

    const legacyAmsPayload = calculateEstimateINR({
      materialId: "pla-matte",
      totalGrams: 50,
      printSeconds: 7200,
      quantity: 1,
      amsEnabled: true,
      amsColorCount: 4,
      config: cfg,
    });
    expect(legacyAmsPayload.amsEnabled).toBe(false);
    expect(legacyAmsPayload.amsCostPaise).toBe(0);
    expect(legacyAmsPayload.totalPaise).toBe(nonAms.totalPaise);
  });

  it("formats durations cleanly", () => {
    expect(formatDuration(3660)).toBe("1h 1m");
    expect(formatDuration(1800)).toBe("30m");
  });
});

describe("STL Parser & Sample Geometry", () => {
  it("parses binary 20mm calibration cube accurately", () => {
    const geom = createCalibrationCubeGeometry();
    const stl = geometryToBinarySTL(geom);
    geom.dispose();

    const parsed = parseSTLArrayBuffer(stl);
    expect(parsed.format).toBe("binary");
    expect(parsed.triangleCount).toBe(12);
    expect(parsed.rawDimensionsMm).toEqual({ x: 20, y: 20, z: 20 });
    expect(parsed.suggestedUnitWarning).toBeNull();
    parsed.geometry.dispose();
  });

  it("generates and parses manifold folded lampshade sample", () => {
    const geom = createFoldedLampshadeGeometry();
    const stl = geometryToBinarySTL(geom);
    geom.dispose();

    const parsed = parseSTLArrayBuffer(stl);
    expect(parsed.triangleCount).toBeGreaterThan(1000);
    expect(parsed.rawDimensionsMm.z).toBeCloseTo(144, 0);
    parsed.geometry.dispose();
  });

  it("parses ASCII STL and flags suspiciously tiny unit scales", () => {
    const ascii = `solid tiny
facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 2 0 0
    vertex 0 2 1
  endloop
endfacet
endsolid tiny`;
    const buf = new TextEncoder().encode(ascii).buffer;
    const parsed = parseSTLArrayBuffer(buf);
    expect(parsed.format).toBe("ascii");
    expect(parsed.triangleCount).toBe(1);
    expect(parsed.suggestedUnitWarning?.reason).toBe("very_small");
    parsed.geometry.dispose();
  });

  it("rejects empty or invalid STL payloads", () => {
    expect(() => parseSTLArrayBuffer(new ArrayBuffer(0))).toThrow();
    const garbage = new TextEncoder().encode("not an stl file at all").buffer;
    expect(() => parseSTLArrayBuffer(garbage)).toThrow();
  });
});

describe("File Security & Signed Tokens", () => {
  it("validates magic bytes independently of extensions", () => {
    const fakePng = Buffer.from("MZ executable pretending to be png");
    expect(detectSafeFileType(fakePng, "sketch").valid).toBe(false);

    const validPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(detectSafeFileType(validPngHeader, "sketch").valid).toBe(true);
  });

  it("verifies signed tokens and rejects expired or mismatched IDs", () => {
    const valid = signFileDownloadToken("file-123", 60);
    expect(verifyFileDownloadToken(valid, "file-123")).toBe(true);
    expect(verifyFileDownloadToken(valid, "file-999")).toBe(false);

    const expired = signFileDownloadToken("file-123", -10);
    expect(verifyFileDownloadToken(expired, "file-123")).toBe(false);
  });
});

describe("Print Studio Helix Shade & OrcaSlicer Toolpath Playback", () => {
  it("generates a watertight spiral-fluted Helix Shade STL at 120mm height", () => {
    const geom = createHelixShadeGeometry();
    const stl = geometryToBinarySTL(geom);
    geom.dispose();

    const parsed = parseSTLArrayBuffer(stl);
    expect(parsed.format).toBe("binary");
    expect(parsed.triangleCount).toBeGreaterThan(20000);
    expect(parsed.rawDimensionsMm.z).toBeCloseTo(HELIX_HEIGHT_MM, 0);
    parsed.geometry.dispose();

    const pt = sampleHelixNozzlePointMm(0.5, 0);
    expect(pt.z).toBeCloseTo(HELIX_HEIGHT_MM * 0.5, 1);
    expect(Math.hypot(pt.x, pt.y)).toBeGreaterThan(50);
  });

  it("compiles real OrcaSlicer layers into buffered geometry with travel moves and bidirectional seeking", () => {
    const payload = {
      layerCount: 2,
      hasSupports: true,
      hasInfill: true,
      layers: [
        {
          layerNumber: 1,
          zMm: 0.2,
          segments: [
            { x1: 118, y1: 118, x2: 138, y2: 118, type: "wall" as const },
            { x1: 138, y1: 118, x2: 138, y2: 138, type: "wall" as const },
            // Disjoint infill move triggers explicit non-extruding travel step
            { x1: 122, y1: 122, x2: 134, y2: 134, type: "infill" as const },
          ],
        },
        {
          layerNumber: 2,
          zMm: 0.4,
          segments: [
            { x1: 118, y1: 118, x2: 138, y2: 138, type: "support" as const },
          ],
        },
      ],
    };

    const compiled = compileOrcaToolpath(payload, 256, 256, "#FF641E", 0.01);
    expect(compiled.layerCount).toBe(2);
    expect(compiled.steps.some((s) => !s.isExtruding)).toBe(true);

    const endPose = evaluateToolpathAtProgress(compiled, 1);
    expect(endPose.currentLayer).toBe(2);
    expect(endPose.currentZMm).toBeCloseTo(0.4, 2);
    expect(endPose.vertexCount).toBe(8); // 4 extrusion segments * 2 vertices

    // Seek backward to start
    const startPose = evaluateToolpathAtProgress(compiled, 0);
    expect(startPose.currentLayer).toBe(1);
    expect(startPose.vertexCount).toBe(0);

    compiled.dispose();
  });

  it("generates a watertight Precision Gear Hub default demo STL at 58mm height", () => {
    const geom = createDefaultDemoGeometry();
    const stl = geometryToBinarySTL(geom);
    geom.dispose();

    const parsed = parseSTLArrayBuffer(stl);
    expect(parsed.format).toBe("binary");
    expect(parsed.triangleCount).toBeGreaterThan(1000);
    expect(parsed.rawDimensionsMm.z).toBeCloseTo(58, 0);
    parsed.geometry.dispose();
  });

  it("extracts real Z-slice nozzle contours for arbitrary non-Helix STL meshes", () => {
    const geom = createBracketOverhangGeometry();
    const map = buildMeshContourMap(geom, {
      scale: 1,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      unitFactor: 1,
    });
    geom.dispose();

    expect(map.heightMm).toBeCloseTo(46, 0);
    expect(map.bands.length).toBeGreaterThan(20);

    // Mid-height pillar sits on the left side (-X), while top arm extends to +X
    const pillarPt = sampleMeshContourNozzleMm(map, 0.45, 0.25);
    expect(pillarPt.z).toBeGreaterThan(15);
    expect(pillarPt.z).toBeLessThan(30);
    expect(pillarPt.x).toBeLessThan(10);
  });
});

describe("Private Admin Subdomain & Cloudflare Access Guard", () => {
  it("normalizes hostnames with ports and forwarded chains cleanly", () => {
    expect(normalizeHostname("OPS.SusiLabs.in:443")).toBe("ops.susilabs.in");
    expect(normalizeHostname("ops.susilabs.in, 10.0.0.1")).toBe("ops.susilabs.in");
    expect(isLocalDevHost(normalizeHostname("localhost:3000"))).toBe(true);
    expect(isLocalDevHost(normalizeHostname("susilabs.in"))).toBe(false);
  });

  it("blocks requests without Cloudflare Access headers when required and enforces email allowlist", async () => {
    const missing = await verifyCloudflareAccessRequest(new Headers(), {
      required: true,
      teamDomain: "",
      audienceTag: "",
      allowedEmails: ["susilabs.global@gmail.com"],
    });
    expect(missing.ok).toBe(false);

    const wrongUser = await verifyCloudflareAccessRequest(
      new Headers({
        "cf-access-jwt-assertion": "header.payload.sig",
        "cf-access-authenticated-user-email": "stranger@example.com",
      }),
      {
        required: true,
        teamDomain: "",
        audienceTag: "",
        allowedEmails: ["susilabs.global@gmail.com"],
      }
    );
    expect(wrongUser.ok).toBe(false);

    const allowed = await verifyCloudflareAccessRequest(
      new Headers({
        "cf-access-jwt-assertion": "header.payload.sig",
        "cf-access-authenticated-user-email": "susilabs.global@gmail.com",
      }),
      {
        required: true,
        teamDomain: "",
        audienceTag: "",
        allowedEmails: ["susilabs.global@gmail.com"],
      }
    );
    expect(allowed.ok).toBe(true);
    expect(allowed.email).toBe("susilabs.global@gmail.com");
  });
});
