export interface StudentRecord {
  id: string;
  name: string;
  className: string;
  score: number;
  correct: number;
  total: number;
  maxCombo: number;
  achievement: string;
  victory: boolean;
  timeText: string;
  playedAt: string;
}

export interface DriveFileMeta {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface DriveRecordsState {
  folder: DriveFileMeta | null;
  file: DriveFileMeta | null;
  records: StudentRecord[];
}

export class DriveUnauthorizedError extends Error {
  constructor(message = 'Phiên đăng nhập Google Drive đã hết hạn. Vui lòng đăng nhập lại.') {
    super(message);
    this.name = 'DriveUnauthorizedError';
  }
}

export const DRIVE_FOLDER_NAME = 'Đua Đà Điểu - Ngữ Văn 6';
export const DRIVE_FILE_NAME = 'Ho_So_Diem_Ngu_Van_6_Bai_4.csv';
const APP_TAG_KEY = 'app';
const APP_TAG_VAL = 'dua-da-dieu-nv6-b4';
const TYPE_TAG_KEY = 'type';
const TYPE_TAG_VAL = 'student-records-csv';

const CSV_HEADERS = [
  'ID',
  'Họ và tên',
  'Lớp',
  'Số điểm',
  'Câu đúng',
  'Tổng câu',
  'Combo Max',
  'Thành tích',
  'Về đích',
  'Thời gian',
  'Ngày lưu',
];

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeRecordsToCsv(records: StudentRecord[]): string {
  const rows = [
    CSV_HEADERS.map(escapeCsvCell).join(','),
    ...records.map((r) =>
      [
        r.id,
        r.name,
        r.className,
        r.score,
        r.correct,
        r.total,
        r.maxCombo,
        r.achievement,
        r.victory ? 'Đạt đích' : 'Chưa về đích',
        r.timeText,
        r.playedAt,
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];
  return '\uFEFF' + rows.join('\r\n');
}

function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return rows;
}

export function parseCsvToRecords(csvText: string): StudentRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) return [];

  const records: StudentRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 4) continue;
    const score = Number(cols[3]);
    const correct = Number(cols[4]);
    const total = Number(cols[5]);
    const maxCombo = Number(cols[6]);
    records.push({
      id: cols[0] || `rec_${i}_${Date.now()}`,
      name: (cols[1] || 'Học sinh').trim(),
      className: (cols[2] || 'Chưa ghi lớp').trim(),
      score: Number.isFinite(score) ? score : 0,
      correct: Number.isFinite(correct) ? correct : 0,
      total: Number.isFinite(total) ? total : 0,
      maxCombo: Number.isFinite(maxCombo) ? maxCombo : 0,
      achievement: (cols[7] || 'Hoàn thành lượt chơi').trim(),
      victory: (cols[8] || '').includes('Đạt đích') || cols[8] === 'true',
      timeText: (cols[9] || '00:00').trim(),
      playedAt: (cols[10] || '').trim(),
    });
  }
  return records;
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new DriveUnauthorizedError();
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Lỗi Google Drive (${res.status}): ${detail || res.statusText}`);
  }
  return res;
}

async function findFolder(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(
    `trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='${APP_TAG_KEY}' and value='${APP_TAG_VAL}' }`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`,
    accessToken
  );
  const data = await res.json();
  return data.files?.[0] ?? null;
}

async function findRecordsFile(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(
    `trashed = false and appProperties has { key='${APP_TAG_KEY}' and value='${APP_TAG_VAL}' } and appProperties has { key='${TYPE_TAG_KEY}' and value='${TYPE_TAG_VAL}' }`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`,
    accessToken
  );
  const data = await res.json();
  return data.files?.[0] ?? null;
}

async function createFolder(accessToken: string): Promise<DriveFileMeta> {
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink,modifiedTime',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        appProperties: {
          [APP_TAG_KEY]: APP_TAG_VAL,
          [TYPE_TAG_KEY]: 'folder',
        },
      }),
    }
  );
  return res.json();
}

export async function fetchDriveRecords(accessToken: string): Promise<DriveRecordsState> {
  const [folder, file] = await Promise.all([
    findFolder(accessToken),
    findRecordsFile(accessToken),
  ]);

  if (!file) {
    return { folder, file: null, records: [] };
  }

  const contentRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    accessToken
  );
  const csvText = await contentRes.text();
  const records = parseCsvToRecords(csvText);

  return { folder, file, records };
}

export async function saveAllRecordsToDrive(
  accessToken: string,
  records: StudentRecord[],
  existingFolder: DriveFileMeta | null,
  existingFile: DriveFileMeta | null
): Promise<DriveRecordsState> {
  const csvContent = serializeRecordsToCsv(records);

  if (existingFile) {
    const res = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        existingFile.id
      )}?uploadType=media&fields=id,name,webViewLink,modifiedTime`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        body: csvContent,
      }
    );
    const updatedFile: DriveFileMeta = await res.json();
    return { folder: existingFolder, file: updatedFile, records };
  }

  const folder = existingFolder ?? (await findFolder(accessToken)) ?? (await createFolder(accessToken));

  const metadata = {
    name: DRIVE_FILE_NAME,
    mimeType: 'text/csv',
    parents: [folder.id],
    description: 'Hồ sơ lưu tên, lớp, số điểm và thành tích học sinh từ trò chơi Đua Đà Điểu Ngữ văn 6.',
    appProperties: {
      [APP_TAG_KEY]: APP_TAG_VAL,
      [TYPE_TAG_KEY]: TYPE_TAG_VAL,
    },
  };

  const boundary = '-------dua_da_dieu_drive_boundary_' + Date.now();
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/csv; charset=utf-8\r\n\r\n` +
    `${csvContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,modifiedTime',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  const createdFile: DriveFileMeta = await res.json();
  return { folder, file: createdFile, records };
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
