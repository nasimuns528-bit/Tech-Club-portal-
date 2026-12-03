import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export function isSafeUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/api/files/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/')
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type UploadBucketName =
  | 'achievements'
  | 'certificates'
  | 'events'
  | 'gallery'
  | 'reports'
  | 'projects'
  | 'profiles'
  | 'logos'
  | 'announcements';

interface UploadErrorPayload {
  error?: string;
}

class UploadHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function uploadFileToServer(
  file: File,
  bucket: UploadBucketName,
  onProgress?: (pct: number) => void,
  purpose?: 'image' | 'document'
): Promise<{ url: string; fileName: string; fileSize: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before uploading files.');
  }
  if (!file || file.size === 0) {
    throw new Error('Selected file is empty.');
  }

  // Buffer file bytes upfront so virtual/dragged files never fail mid-stream or on retry
  const fileBuffer = await file.arrayBuffer();
  const bufferedBlob = new Blob([fileBuffer], {
    type: file.type || 'application/octet-stream',
  });
  const safeOriginalName = file.name || `upload_${Date.now()}`;

  const createFormData = () => {
    const fd = new FormData();
    fd.append('bucket', bucket);
    if (purpose) {
      fd.append('purpose', purpose);
    }
    fd.append('file', bufferedBlob, safeOriginalName);
    return fd;
  };

  const sendViaXhr = (token: string) =>
    new Promise<{ url: string; fileName: string; fileSize: number }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/uploads', true);
      xhr.timeout = 120000;
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.min(95, Math.max(5, Math.round((ev.loaded / ev.total) * 100))));
        }
      };

      xhr.onload = () => {
        const raw = xhr.responseText || '';
        let parsed: UploadErrorPayload & {
          url?: string;
          fileName?: string;
          fileSize?: number;
        } = {};
        try {
          parsed = raw ? JSON.parse(raw) : {};
        } catch {
          reject(
            new UploadHttpError(
              xhr.status || 500,
              `Server returned an unexpected response (HTTP ${xhr.status || 'unknown'}).`
            )
          );
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
          if (onProgress) onProgress(100);
          resolve({
            url: parsed.url,
            fileName: parsed.fileName || safeOriginalName,
            fileSize: typeof parsed.fileSize === 'number' ? parsed.fileSize : file.size,
          });
        } else {
          reject(
            new UploadHttpError(
              xhr.status || 500,
              parsed.error || `Upload failed (HTTP ${xhr.status}).`
            )
          );
        }
      };

      xhr.onerror = () =>
        reject(new UploadHttpError(0, 'Network connection interrupted during file upload.'));
      xhr.ontimeout = () =>
        reject(new UploadHttpError(408, 'Upload timed out. Please check your connection and retry.'));
      xhr.onabort = () => reject(new UploadHttpError(0, 'Upload was cancelled.'));

      xhr.send(createFormData());
    });

  const sendViaFetch = async (token: string) => {
    if (onProgress) onProgress(50);
    const resp = await fetch('/api/uploads', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: createFormData(),
    });
    const raw = await resp.text();
    let parsed: UploadErrorPayload & {
      url?: string;
      fileName?: string;
      fileSize?: number;
    } = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      throw new UploadHttpError(
        resp.status,
        `Server returned an unexpected response (HTTP ${resp.status}).`
      );
    }
    if (!resp.ok || !parsed.url) {
      throw new UploadHttpError(resp.status, parsed.error || `Upload failed (HTTP ${resp.status}).`);
    }
    if (onProgress) onProgress(100);
    return {
      url: parsed.url,
      fileName: parsed.fileName || safeOriginalName,
      fileSize: typeof parsed.fileSize === 'number' ? parsed.fileSize : file.size,
    };
  };

  let token = await user.getIdToken();
  try {
    return await sendViaXhr(token);
  } catch (err) {
    const httpErr = err instanceof UploadHttpError ? err : null;
    // Automatically refresh Firebase ID token and fall back to fetch on 401 or XHR transport/HTTP2 glitches
    if (httpErr && (httpErr.status === 0 || httpErr.status === 401)) {
      try {
        token = await user.getIdToken(true);
        return await sendViaFetch(token);
      } catch (retryErr) {
        if (retryErr instanceof Error) {
          if (retryErr.message === 'Failed to fetch') {
            throw new Error('Unable to reach the upload server. Please refresh and try again.');
          }
          throw retryErr;
        }
        throw new Error('Upload failed after retry.');
      }
    }
    throw err instanceof Error ? err : new Error('File upload failed.');
  }
}

export async function deleteFileFromServer(fileUrl?: string | null): Promise<boolean> {
  if (!fileUrl) return false;
  const trimmed = fileUrl.trim();
  const match = trimmed.match(/^\/api\/files\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9._-]+)$/);
  if (!match) return false;
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const token = await user.getIdToken();
    const resp = await fetch(`/api/files/${match[1]}/${match[2]}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return resp.ok;
  } catch {
    return false;
  }
}
