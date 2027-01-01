import { get, put } from '@vercel/blob';

const BLOB_PATH = 'reading-progress.json';

interface ProgressPayload {
  completedDays: string[];
  checkInDates: string[];
  updatedAt: number;
}

const EMPTY_PROGRESS: ProgressPayload = {
  completedDays: [],
  checkInDates: [],
  updatedAt: 0,
};

function sanitizeList(arr: unknown, pattern: RegExp): string[] {
  if (!Array.isArray(arr)) return [];
  const out = new Set<string>();
  for (const item of arr) {
    if (typeof item === 'string' && pattern.test(item)) {
      out.add(item);
    }
  }
  return Array.from(out).sort();
}

const DAY_ID_RE = /^day-\d{1,4}$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

async function readCloudProgress(): Promise<ProgressPayload> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return EMPTY_PROGRESS;
  }
  try {
    const result = await get(BLOB_PATH, {
      access: 'private',
      useCache: false,
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return EMPTY_PROGRESS;
    }
    const raw = await new Response(result.stream).text();
    const parsed = JSON.parse(raw) as Partial<ProgressPayload>;
    return {
      completedDays: sanitizeList(parsed.completedDays, DAY_ID_RE),
      checkInDates: sanitizeList(parsed.checkInDates, DATE_KEY_RE),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch (err) {
    // BlobNotFoundError on first-ever read is expected
    const msg = err instanceof Error ? err.message : String(err);
    if (/not\s*found|404|no\s*such/i.test(msg)) {
      return EMPTY_PROGRESS;
    }
    console.error('[api/progress] read error:', err);
    return EMPTY_PROGRESS;
  }
}

export async function GET(): Promise<Response> {
  const data = await readCloudProgress();
  return Response.json(data, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return Response.json(
      { error: 'Cloud storage not configured', ...EMPTY_PROGRESS },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: Partial<ProgressPayload> = {};
  try {
    body = (await request.json()) as Partial<ProgressPayload>;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const incomingDays = sanitizeList(body.completedDays, DAY_ID_RE);
  const incomingDates = sanitizeList(body.checkInDates, DATE_KEY_RE);

  // Union-merge with existing cloud progress so multiple devices never overwrite each other
  const existing = await readCloudProgress();
  const merged: ProgressPayload = {
    completedDays: Array.from(new Set([...existing.completedDays, ...incomingDays])).sort(),
    checkInDates: Array.from(new Set([...existing.checkInDates, ...incomingDates])).sort(),
    updatedAt: Date.now(),
  };

  try {
    await put(BLOB_PATH, JSON.stringify(merged), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  } catch (err) {
    console.error('[api/progress] write error:', err);
    return Response.json(
      { error: 'Failed to save progress' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(merged, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
