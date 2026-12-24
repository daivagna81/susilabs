import fs from "fs/promises";
import path from "path";
import { Pool } from "pg";
import { DEFAULT_PRICING_CONFIG, PricingConfig } from "@/config/pricing";
import { MATERIALS, MaterialSpec, MaterialSwatch } from "@/config/materials";
import { getLocalDataRoot, StoredFileMeta } from "@/lib/storage";

export type RequestStatus =
  | "new"
  | "reviewing"
  | "quoted"
  | "approved"
  | "completed"
  | "archived";

export interface SketchEnquiryRecord {
  id: string;
  referenceCode: string;
  name: string;
  replyMethod: "email" | "phone" | "whatsapp";
  contactValue: string;
  description: string;
  approximateDimensions: string;
  quantity: number;
  deadline: string;
  materialHint: string;
  file: StoredFileMeta | null;
  status: RequestStatus;
  staffNotes: string;
  adjustedPricePaise: number | null;
  createdAt: string;
  updatedAt: string;
}

export type SliceJobStatus =
  | "queued"
  | "checking_model"
  | "slicing"
  | "preparing_preview"
  | "completed"
  | "failed"
  | "cancelled";

export interface ModelTransform {
  scale: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  unitFactor: number; // 1 = mm, 10 = cm, 25.4 = inches
}

export interface SliceOptions {
  printerId: string;
  materialId: string;
  colorId: string;
  /** Multi-colour AMS mode (false = Non-AMS single colour, true = AMS multi-colour) */
  amsEnabled?: boolean;
  /** Ordered list of selected AMS colour swatch IDs when amsEnabled is true */
  amsColorIds?: string[];
  qualityId: "standard" | "fine" | "draft";
  infillPercent: number;
  supportMode: "none" | "auto" | "tree";
  quantity: number;
  transform: ModelTransform;
}

export interface SliceMetrics {
  printSeconds: number;
  totalFilamentGrams: number;
  layerCount: number;
  layerHeightMm: number;
  dimensionsMm: { x: number; y: number; z: number };
  warnings: string[];
  orcaVersion: string;
  previewAvailable: boolean;
  previewError?: string;
}

export interface PriceBreakdown {
  currency: "INR";
  pricingVersion: string;
  productionRatesConfirmed: boolean;
  requiresManualReview: boolean;
  manualReviewReason?: string;
  quantity: number;
  amsEnabled: boolean;
  amsColorCount: number;
  materialCostPaise: number;
  machineCostPaise: number;
  finishingCostPaise: number;
  amsCostPaise: number;
  unitCostPaise: number;
  setupCostPaise: number;
  totalPaise: number;
  shippingIncluded: boolean;
  taxIncluded: boolean;
  taxNote: string;
}

export interface SliceJobRecord {
  id: string;
  visitorSessionId: string;
  status: SliceJobStatus;
  file: StoredFileMeta;
  options: SliceOptions;
  metrics: SliceMetrics | null;
  pricing: PriceBreakdown | null;
  layerPreviewPath: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteRequestRecord {
  id: string;
  referenceCode: string;
  idempotencyKey: string;
  visitorSessionId: string;
  kind: "sliced_quote" | "manual_quote";
  jobId: string | null;
  file: StoredFileMeta | null;
  options: SliceOptions;
  metrics: SliceMetrics | null;
  quoteSnapshot: PriceBreakdown | null;
  customerName: string;
  customerContact: string;
  pinCode: string;
  notes: string;
  status: RequestStatus;
  staffNotes: string;
  adjustedPricePaise: number | null;
  createdAt: string;
  updatedAt: string;
}

interface LocalStoreData {
  enquiries: SketchEnquiryRecord[];
  sliceJobs: SliceJobRecord[];
  quoteRequests: QuoteRequestRecord[];
  pricingConfig: PricingConfig;
  materialColors: Record<string, MaterialSwatch[]>;
}

export function getDefaultMaterialColors(): Record<string, MaterialSwatch[]> {
  const map: Record<string, MaterialSwatch[]> = {};
  for (const mat of MATERIALS) {
    map[mat.id] = mat.swatches.map((s) => ({ ...s }));
  }
  return map;
}

let pgPool: Pool | null = null;

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPgPool(): Pool | null {
  if (!isPostgresConfigured()) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
    });
  }
  return pgPool;
}

const LOCAL_DB_FILE = path.join(getLocalDataRoot(), "studio-db.json");

async function readLocalStore(): Promise<LocalStoreData> {
  try {
    const raw = await fs.readFile(LOCAL_DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      enquiries: parsed.enquiries ?? [],
      sliceJobs: parsed.sliceJobs ?? [],
      quoteRequests: parsed.quoteRequests ?? [],
      pricingConfig: {
        ...DEFAULT_PRICING_CONFIG,
        ...(parsed.pricingConfig ?? {}),
        materialRatesPerGramPaise: {
          ...DEFAULT_PRICING_CONFIG.materialRatesPerGramPaise,
          ...(parsed.pricingConfig?.materialRatesPerGramPaise ?? {}),
        },
      },
      materialColors: {
        ...getDefaultMaterialColors(),
        ...(parsed.materialColors ?? {}),
      },
    };
  } catch {
    return {
      enquiries: [],
      sliceJobs: [],
      quoteRequests: [],
      pricingConfig: { ...DEFAULT_PRICING_CONFIG },
      materialColors: getDefaultMaterialColors(),
    };
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_DB_FILE), { recursive: true });
  const tmpPath = `${LOCAL_DB_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmpPath, LOCAL_DB_FILE);
}

// --- Sketch Enquiries ---

export async function createSketchEnquiry(
  record: SketchEnquiryRecord
): Promise<SketchEnquiryRecord> {
  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO sketch_enquiries
        (id, reference_code, name, reply_method, contact_value, description, approximate_dimensions, quantity, deadline, material_hint, file_meta, status, staff_notes, adjusted_price_paise, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        record.id,
        record.referenceCode,
        record.name,
        record.replyMethod,
        record.contactValue,
        record.description,
        record.approximateDimensions,
        record.quantity,
        record.deadline,
        record.materialHint,
        record.file ? JSON.stringify(record.file) : null,
        record.status,
        record.staffNotes,
        record.adjustedPricePaise,
        record.createdAt,
        record.updatedAt,
      ]
    );
    return record;
  }

  const db = await readLocalStore();
  db.enquiries.unshift(record);
  await writeLocalStore(db);
  return record;
}

export async function listSketchEnquiries(): Promise<SketchEnquiryRecord[]> {
  const pool = getPgPool();
  if (pool) {
    const res = await pool.query(
      `SELECT * FROM sketch_enquiries ORDER BY created_at DESC LIMIT 200`
    );
    return res.rows.map((r) => ({
      id: r.id,
      referenceCode: r.reference_code,
      name: r.name,
      replyMethod: r.reply_method,
      contactValue: r.contact_value,
      description: r.description,
      approximateDimensions: r.approximate_dimensions,
      quantity: r.quantity,
      deadline: r.deadline,
      materialHint: r.material_hint,
      file: r.file_meta,
      status: r.status,
      staffNotes: r.staff_notes,
      adjustedPricePaise: r.adjusted_price_paise,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
  const db = await readLocalStore();
  return db.enquiries;
}

export async function updateSketchEnquiry(
  id: string,
  patch: Partial<Pick<SketchEnquiryRecord, "status" | "staffNotes" | "adjustedPricePaise" | "file">>
): Promise<SketchEnquiryRecord | null> {
  const updatedAt = new Date().toISOString();
  const pool = getPgPool();
  if (pool) {
    const existing = await pool.query(`SELECT * FROM sketch_enquiries WHERE id = $1`, [id]);
    if (existing.rowCount === 0) return null;
    const row = existing.rows[0];
    const nextStatus = patch.status ?? row.status;
    const nextNotes = patch.staffNotes ?? row.staff_notes;
    const nextAdj =
      patch.adjustedPricePaise !== undefined
        ? patch.adjustedPricePaise
        : row.adjusted_price_paise;
    const nextFile = patch.file !== undefined ? patch.file : row.file_meta;
    await pool.query(
      `UPDATE sketch_enquiries SET status=$2, staff_notes=$3, adjusted_price_paise=$4, file_meta=$5, updated_at=$6 WHERE id=$1`,
      [id, nextStatus, nextNotes, nextAdj, nextFile ? JSON.stringify(nextFile) : null, updatedAt]
    );
    return {
      id: row.id,
      referenceCode: row.reference_code,
      name: row.name,
      replyMethod: row.reply_method,
      contactValue: row.contact_value,
      description: row.description,
      approximateDimensions: row.approximate_dimensions,
      quantity: row.quantity,
      deadline: row.deadline,
      materialHint: row.material_hint,
      file: nextFile,
      status: nextStatus,
      staffNotes: nextNotes,
      adjustedPricePaise: nextAdj,
      createdAt: row.created_at,
      updatedAt,
    };
  }

  const db = await readLocalStore();
  const idx = db.enquiries.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  db.enquiries[idx] = { ...db.enquiries[idx], ...patch, updatedAt };
  await writeLocalStore(db);
  return db.enquiries[idx];
}

// --- Slice Jobs ---

export async function createSliceJob(job: SliceJobRecord): Promise<SliceJobRecord> {
  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO slice_jobs
        (id, visitor_session_id, status, file_meta, options, metrics, pricing, layer_preview_path, error_message, attempts, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        job.id,
        job.visitorSessionId,
        job.status,
        JSON.stringify(job.file),
        JSON.stringify(job.options),
        job.metrics ? JSON.stringify(job.metrics) : null,
        job.pricing ? JSON.stringify(job.pricing) : null,
        job.layerPreviewPath,
        job.errorMessage,
        job.attempts,
        job.createdAt,
        job.updatedAt,
      ]
    );
    return job;
  }

  const db = await readLocalStore();
  db.sliceJobs.unshift(job);
  await writeLocalStore(db);
  return job;
}

export async function getSliceJob(id: string): Promise<SliceJobRecord | null> {
  const pool = getPgPool();
  if (pool) {
    const res = await pool.query(`SELECT * FROM slice_jobs WHERE id = $1`, [id]);
    if (res.rowCount === 0) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      visitorSessionId: r.visitor_session_id,
      status: r.status,
      file: r.file_meta,
      options: r.options,
      metrics: r.metrics,
      pricing: r.pricing,
      layerPreviewPath: r.layer_preview_path,
      errorMessage: r.error_message,
      attempts: r.attempts,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }
  const db = await readLocalStore();
  return db.sliceJobs.find((j) => j.id === id) ?? null;
}

export async function updateSliceJob(
  id: string,
  patch: Partial<
    Pick<
      SliceJobRecord,
      "status" | "metrics" | "pricing" | "layerPreviewPath" | "errorMessage" | "attempts"
    >
  >
): Promise<SliceJobRecord | null> {
  const updatedAt = new Date().toISOString();
  const pool = getPgPool();
  if (pool) {
    const existing = await getSliceJob(id);
    if (!existing) return null;
    const next = { ...existing, ...patch, updatedAt };
    await pool.query(
      `UPDATE slice_jobs SET status=$2, metrics=$3, pricing=$4, layer_preview_path=$5, error_message=$6, attempts=$7, updated_at=$8 WHERE id=$1`,
      [
        id,
        next.status,
        next.metrics ? JSON.stringify(next.metrics) : null,
        next.pricing ? JSON.stringify(next.pricing) : null,
        next.layerPreviewPath,
        next.errorMessage,
        next.attempts,
        updatedAt,
      ]
    );
    return next;
  }

  const db = await readLocalStore();
  const idx = db.sliceJobs.findIndex((j) => j.id === id);
  if (idx === -1) return null;
  db.sliceJobs[idx] = { ...db.sliceJobs[idx], ...patch, updatedAt };
  await writeLocalStore(db);
  return db.sliceJobs[idx];
}

// --- Quote Requests ---

export async function createQuoteRequest(
  req: QuoteRequestRecord
): Promise<{ record: QuoteRequestRecord; duplicate: boolean }> {
  const pool = getPgPool();
  if (pool) {
    const dup = await pool.query(
      `SELECT * FROM quote_requests WHERE idempotency_key = $1`,
      [req.idempotencyKey]
    );
    if (dup.rowCount && dup.rowCount > 0) {
      const r = dup.rows[0];
      return {
        duplicate: true,
        record: {
          id: r.id,
          referenceCode: r.reference_code,
          idempotencyKey: r.idempotency_key,
          visitorSessionId: r.visitor_session_id,
          kind: r.kind,
          jobId: r.job_id,
          file: r.file_meta,
          options: r.options,
          metrics: r.metrics,
          quoteSnapshot: r.quote_snapshot,
          customerName: r.customer_name,
          customerContact: r.customer_contact,
          pinCode: r.pin_code,
          notes: r.notes,
          status: r.status,
          staffNotes: r.staff_notes,
          adjustedPricePaise: r.adjusted_price_paise,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        },
      };
    }
    await pool.query(
      `INSERT INTO quote_requests
        (id, reference_code, idempotency_key, visitor_session_id, kind, job_id, file_meta, options, metrics, quote_snapshot, customer_name, customer_contact, pin_code, notes, status, staff_notes, adjusted_price_paise, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [
        req.id,
        req.referenceCode,
        req.idempotencyKey,
        req.visitorSessionId,
        req.kind,
        req.jobId,
        req.file ? JSON.stringify(req.file) : null,
        JSON.stringify(req.options),
        req.metrics ? JSON.stringify(req.metrics) : null,
        req.quoteSnapshot ? JSON.stringify(req.quoteSnapshot) : null,
        req.customerName,
        req.customerContact,
        req.pinCode,
        req.notes,
        req.status,
        req.staffNotes,
        req.adjustedPricePaise,
        req.createdAt,
        req.updatedAt,
      ]
    );
    return { record: req, duplicate: false };
  }

  const db = await readLocalStore();
  const existing = db.quoteRequests.find(
    (q) => q.idempotencyKey === req.idempotencyKey
  );
  if (existing) {
    return { record: existing, duplicate: true };
  }
  db.quoteRequests.unshift(req);
  await writeLocalStore(db);
  return { record: req, duplicate: false };
}

export async function listQuoteRequests(): Promise<QuoteRequestRecord[]> {
  const pool = getPgPool();
  if (pool) {
    const res = await pool.query(
      `SELECT * FROM quote_requests ORDER BY created_at DESC LIMIT 200`
    );
    return res.rows.map((r) => ({
      id: r.id,
      referenceCode: r.reference_code,
      idempotencyKey: r.idempotency_key,
      visitorSessionId: r.visitor_session_id,
      kind: r.kind,
      jobId: r.job_id,
      file: r.file_meta,
      options: r.options,
      metrics: r.metrics,
      quoteSnapshot: r.quote_snapshot,
      customerName: r.customer_name,
      customerContact: r.customer_contact,
      pinCode: r.pin_code,
      notes: r.notes,
      status: r.status,
      staffNotes: r.staff_notes,
      adjustedPricePaise: r.adjusted_price_paise,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
  const db = await readLocalStore();
  return db.quoteRequests;
}

export async function updateQuoteRequest(
  id: string,
  patch: Partial<Pick<QuoteRequestRecord, "status" | "staffNotes" | "adjustedPricePaise" | "file">>
): Promise<QuoteRequestRecord | null> {
  const updatedAt = new Date().toISOString();
  const pool = getPgPool();
  if (pool) {
    const res = await pool.query(`SELECT * FROM quote_requests WHERE id = $1`, [id]);
    if (res.rowCount === 0) return null;
    const r = res.rows[0];
    const nextStatus = patch.status ?? r.status;
    const nextNotes = patch.staffNotes ?? r.staff_notes;
    const nextAdj =
      patch.adjustedPricePaise !== undefined
        ? patch.adjustedPricePaise
        : r.adjusted_price_paise;
    const nextFile = patch.file !== undefined ? patch.file : r.file_meta;
    await pool.query(
      `UPDATE quote_requests SET status=$2, staff_notes=$3, adjusted_price_paise=$4, file_meta=$5, updated_at=$6 WHERE id=$1`,
      [id, nextStatus, nextNotes, nextAdj, nextFile ? JSON.stringify(nextFile) : null, updatedAt]
    );
    return {
      id: r.id,
      referenceCode: r.reference_code,
      idempotencyKey: r.idempotency_key,
      visitorSessionId: r.visitor_session_id,
      kind: r.kind,
      jobId: r.job_id,
      file: nextFile,
      options: r.options,
      metrics: r.metrics,
      quoteSnapshot: r.quote_snapshot,
      customerName: r.customer_name,
      customerContact: r.customer_contact,
      pinCode: r.pin_code,
      notes: r.notes,
      status: nextStatus,
      staffNotes: nextNotes,
      adjustedPricePaise: nextAdj,
      createdAt: r.created_at,
      updatedAt,
    };
  }

  const db = await readLocalStore();
  const idx = db.quoteRequests.findIndex((q) => q.id === id);
  if (idx === -1) return null;
  db.quoteRequests[idx] = { ...db.quoteRequests[idx], ...patch, updatedAt };
  await writeLocalStore(db);
  return db.quoteRequests[idx];
}

// --- Pricing Config ---

export async function getActivePricingConfig(): Promise<PricingConfig> {
  const pool = getPgPool();
  if (pool) {
    const res = await pool.query(
      `SELECT config_json FROM pricing_config WHERE version <> 'material-colors-v1' ORDER BY updated_at DESC LIMIT 1`
    );
    if (res.rowCount && res.rowCount > 0) {
      return { ...DEFAULT_PRICING_CONFIG, ...res.rows[0].config_json };
    }
    return { ...DEFAULT_PRICING_CONFIG };
  }
  const db = await readLocalStore();
  return db.pricingConfig;
}

export async function saveActivePricingConfig(
  config: PricingConfig
): Promise<PricingConfig> {
  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO pricing_config (version, config_json, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (version) DO UPDATE SET config_json = EXCLUDED.config_json, updated_at = EXCLUDED.updated_at`,
      [config.version, JSON.stringify(config), new Date().toISOString()]
    );
    return config;
  }
  const db = await readLocalStore();
  db.pricingConfig = config;
  await writeLocalStore(db);
  return config;
}

// --- Material Colour Inventory ---

export async function getActiveMaterialColors(): Promise<
  Record<string, MaterialSwatch[]>
> {
  const defaults = getDefaultMaterialColors();
  const pool = getPgPool();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT config_json FROM pricing_config WHERE version = 'material-colors-v1' LIMIT 1`
      );
      if (res.rowCount && res.rowCount > 0 && res.rows[0].config_json) {
        return { ...defaults, ...res.rows[0].config_json };
      }
    } catch {
      return defaults;
    }
    return defaults;
  }
  const db = await readLocalStore();
  return { ...defaults, ...(db.materialColors ?? {}) };
}

export async function saveActiveMaterialColors(
  colors: Record<string, MaterialSwatch[]>
): Promise<Record<string, MaterialSwatch[]>> {
  const merged = { ...getDefaultMaterialColors(), ...colors };
  const pool = getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO pricing_config (version, config_json, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (version) DO UPDATE SET config_json = EXCLUDED.config_json, updated_at = EXCLUDED.updated_at`,
      ["material-colors-v1", JSON.stringify(merged), new Date().toISOString()]
    );
    return merged;
  }
  const db = await readLocalStore();
  db.materialColors = merged;
  await writeLocalStore(db);
  return merged;
}

export async function getMaterialsWithActiveColors(): Promise<MaterialSpec[]> {
  const activeMap = await getActiveMaterialColors();
  return MATERIALS.map((mat) => {
    const swatches = activeMap[mat.id] ?? mat.swatches;
    const enabled = swatches.filter((s) => s.availableInStudio);
    const hasDefault = enabled.some((s) => s.id === mat.defaultSwatchId);
    const defaultSwatchId = hasDefault
      ? mat.defaultSwatchId
      : (enabled[0]?.id ?? swatches[0]?.id ?? mat.defaultSwatchId);
    return {
      ...mat,
      swatches,
      defaultSwatchId,
    };
  });
}

export async function findStoredFileById(fileId: string): Promise<StoredFileMeta | null> {
  const enquiries = await listSketchEnquiries();
  for (const e of enquiries) {
    if (e.file?.id === fileId) return e.file;
  }
  const quotes = await listQuoteRequests();
  for (const q of quotes) {
    if (q.file?.id === fileId) return q.file;
  }
  const db = await readLocalStore();
  for (const j of db.sliceJobs) {
    if (j.file?.id === fileId) return j.file;
  }
  return null;
}
