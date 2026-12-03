import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  FileText,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import { deleteFileFromServer, uploadFileToServer } from '../../lib/firebase';
import { SafeImage } from './SafeImage';

export type UploadBucket =
  | 'achievements'
  | 'certificates'
  | 'events'
  | 'gallery'
  | 'reports'
  | 'projects'
  | 'profiles'
  | 'logos'
  | 'announcements';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const IMAGE_ACCEPT_EXTS = ['.png', '.jpg', '.jpeg', '.jfif', '.webp'];
const IMAGE_ACCEPT_MIMES = [
  'image/png',
  'image/x-png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFileAgainstAccept(file: File, accept: string): string | null {
  if (!file || file.size === 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'File exceeds the 10 MB size limit.';
  }

  const lowerAccept = accept.toLowerCase();
  const allowsPdf = lowerAccept.includes('pdf');
  const allowsImage = lowerAccept.includes('image/');
  const mime = (file.type || '').toLowerCase().trim();
  const extMatch = (file.name || '').toLowerCase().match(/(\.[a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  if (allowsPdf && !allowsImage) {
    const isPdf = mime === 'application/pdf' || mime === 'application/x-pdf' || ext === '.pdf';
    if (!isPdf) return 'Please select a valid PDF document (.pdf).';
    return null;
  }

  if (allowsImage && !allowsPdf) {
    const isValidImg =
      IMAGE_ACCEPT_MIMES.includes(mime) ||
      (!mime && IMAGE_ACCEPT_EXTS.includes(ext)) ||
      (mime === 'application/octet-stream' && IMAGE_ACCEPT_EXTS.includes(ext));
    if (!isValidImg) {
      return 'Only PNG, JPEG, or WebP images are supported.';
    }
    return null;
  }

  if (allowsImage && allowsPdf) {
    const isValidDoc =
      mime === 'application/pdf' ||
      mime === 'application/x-pdf' ||
      IMAGE_ACCEPT_MIMES.includes(mime) ||
      ext === '.pdf' ||
      IMAGE_ACCEPT_EXTS.includes(ext);
    if (!isValidDoc) {
      return 'Only PDF, PNG, JPEG, or WebP files are supported.';
    }
  }
  return null;
}

interface FileUploaderProps {
  bucket: UploadBucket;
  accept?: string;
  label: string;
  currentUrl?: string;
  onUploaded: (result: { url: string; fileName: string; fileSize: number }) => void;
  onClear?: () => void;
}

export function FileUploader({
  bucket,
  accept = 'image/png,image/jpeg,image/webp',
  label,
  currentUrl,
  onUploaded,
  onClear,
}: FileUploaderProps) {
  const [progress, setProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [uploadedName, setUploadedName] = useState<string>('');
  const [uploadedSize, setUploadedSize] = useState<number>(0);
  const [dragging, setDragging] = useState(false);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionUploadedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUrl) {
      setUploadedName('');
      setUploadedSize(0);
      setSuccessMsg('');
    }
  }, [currentUrl]);

  const isPdfOnly = accept.toLowerCase().includes('pdf') && !accept.toLowerCase().includes('image/');
  const allowsPdf = accept.toLowerCase().includes('pdf');
  const purpose: 'image' | 'document' = allowsPdf ? 'document' : 'image';

  const processFile = async (file: File) => {
    setError('');
    setSuccessMsg('');
    const validationErr = validateFileAgainstAccept(file, accept);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setLastFile(file);
    setUploading(true);
    setProgress(5);
    const previousUrl = currentUrl;
    try {
      const result = await uploadFileToServer(
        file,
        bucket,
        (pct) => setProgress(pct),
        purpose
      );
      sessionUploadedUrlsRef.current.add(result.url);
      if (
        previousUrl &&
        previousUrl !== result.url &&
        sessionUploadedUrlsRef.current.has(previousUrl)
      ) {
        sessionUploadedUrlsRef.current.delete(previousUrl);
        void deleteFileFromServer(previousUrl);
      }
      setUploadedName(result.fileName);
      setUploadedSize(result.fileSize);
      setSuccessMsg(`Uploaded "${result.fileName}" successfully.`);
      onUploaded(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const handleRemove = () => {
    const urlToCleanup = currentUrl;
    setUploadedName('');
    setUploadedSize(0);
    setError('');
    setSuccessMsg('');
    setLastFile(null);
    if (urlToCleanup && sessionUploadedUrlsRef.current.has(urlToCleanup)) {
      sessionUploadedUrlsRef.current.delete(urlToCleanup);
      void deleteFileFromServer(urlToCleanup);
    }
    onClear?.();
  };

  const isPdf = Boolean(
    (currentUrl && currentUrl.toLowerCase().endsWith('.pdf')) ||
      uploadedName.toLowerCase().endsWith('.pdf')
  );

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-slate-700">{label}</label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-3 transition-colors ${
          dragging ? 'border-blue-500 bg-blue-50/70' : 'border-slate-300 bg-slate-50/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <label
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg transition-colors shrink-0 ${
                uploading ? 'opacity-60 cursor-wait' : 'hover:bg-slate-50 cursor-pointer'
              }`}
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>
                {uploading
                  ? `Uploading ${progress}%`
                  : currentUrl
                  ? 'Replace File'
                  : 'Choose or Drop File'}
              </span>
              <input
                ref={inputRef}
                type="file"
                accept={accept}
                onChange={handleFileChange}
                disabled={uploading}
                className="sr-only"
              />
            </label>

            {currentUrl && !uploading && (
              <div className="flex items-center gap-2.5 min-w-0">
                {isPdf ? (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-10 h-10 rounded-md bg-red-50 border border-red-200 flex items-center justify-center shrink-0 hover:bg-red-100"
                    title="Open uploaded PDF"
                  >
                    <FileText className="w-4 h-4 text-red-600" />
                  </a>
                ) : (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-14 h-10 rounded-md overflow-hidden border border-slate-200 bg-white shrink-0"
                    title="Preview uploaded image"
                  >
                    <SafeImage
                      src={currentUrl}
                      alt={uploadedName || 'Uploaded preview'}
                      className="w-full h-full object-cover"
                    />
                  </a>
                )}
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-xs font-medium text-emerald-700 truncate max-w-[180px]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{uploadedName || 'Attached'}</span>
                  </p>
                  {uploadedSize > 0 && (
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {formatFileSize(uploadedSize)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {!currentUrl && !uploading && (
              <span className="text-[11px] text-slate-500">
                {isPdfOnly
                  ? 'PDF up to 10 MB'
                  : allowsPdf
                  ? 'PDF, PNG, JPEG, WebP · max 10 MB'
                  : 'PNG, JPEG, WebP · max 10 MB'}
              </span>
            )}
          </div>

          {(currentUrl || uploadedName) && !uploading && onClear && (
            <button
              type="button"
              onClick={handleRemove}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 px-2 py-1 rounded-md hover:bg-red-50 transition-colors"
              title="Remove attachment"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>

        {uploading && (
          <div className="mt-2.5 space-y-1">
            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              Uploading to portal storage... {progress}%
            </p>
          </div>
        )}
      </div>

      {successMsg && !uploading && !error && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{successMsg}</span>
        </p>
      )}

      {error && (
        <div className="flex items-center justify-between gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
          <p className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </p>
          {lastFile && !uploading && (
            <button
              type="button"
              onClick={() => processFile(lastFile)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface MultiImageUploaderProps {
  bucket: UploadBucket;
  label: string;
  urls: string[];
  maxImages?: number;
  onChange: (urls: string[]) => void;
}

export function MultiImageUploader({
  bucket,
  label,
  urls,
  maxImages = 10,
  onChange,
}: MultiImageUploaderProps) {
  const [dragging, setDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [currentProgress, setCurrentProgress] = useState(0);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionUploadedUrlsRef = useRef<Set<string>>(new Set());

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setError('');
    setSuccessMsg('');

    const remaining = maxImages - urls.length;
    if (remaining <= 0) {
      setError(`Maximum of ${maxImages} images allowed.`);
      return;
    }

    const batch = incoming.slice(0, remaining);
    const nextUrls = [...urls];
    let failedCount = 0;
    let uploadedCount = 0;
    let lastErrMsg = '';

    setUploadingCount(batch.length);
    for (let i = 0; i < batch.length; i += 1) {
      const file = batch[i];
      const validationErr = validateFileAgainstAccept(file, 'image/png,image/jpeg,image/webp');
      if (validationErr) {
        failedCount += 1;
        lastErrMsg = validationErr;
        continue;
      }
      setCurrentProgress(5);
      try {
        const res = await uploadFileToServer(
          file,
          bucket,
          (pct) => setCurrentProgress(pct),
          'image'
        );
        sessionUploadedUrlsRef.current.add(res.url);
        nextUrls.push(res.url);
        uploadedCount += 1;
        onChange([...nextUrls]);
      } catch (err) {
        failedCount += 1;
        lastErrMsg = err instanceof Error ? err.message : 'One or more images failed to upload.';
      } finally {
        setUploadingCount(batch.length - i - 1);
      }
    }

    if (uploadedCount > 0) {
      setSuccessMsg(`Uploaded ${uploadedCount} image${uploadedCount > 1 ? 's' : ''} successfully.`);
    }
    if (failedCount > 0) {
      setError(
        lastErrMsg || `${failedCount} file(s) could not be uploaded (check format or 10 MB limit).`
      );
    }
    setUploadingCount(0);
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await handleFiles(e.target.files);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (uploadingCount > 0) return;
    if (e.dataTransfer.files) {
      await handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-medium text-slate-700">{label}</label>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {urls.length}/{maxImages}
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-4 text-center transition-colors ${
          dragging ? 'border-blue-500 bg-blue-50/70' : 'border-slate-300 bg-slate-50/60'
        }`}
      >
        <label className="inline-flex flex-col items-center gap-1.5 cursor-pointer">
          {uploadingCount > 0 ? (
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          ) : (
            <ImageIcon className="w-5 h-5 text-slate-500" />
          )}
          <span className="text-xs font-medium text-slate-700">
            {uploadingCount > 0
              ? `Uploading remaining (${uploadingCount}) · ${currentProgress}%`
              : 'Click to select or drag & drop multiple images (PNG/JPEG/WebP, max 10 MB each)'}
          </span>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={handleInputChange}
            disabled={uploadingCount > 0 || urls.length >= maxImages}
            className="sr-only"
          />
        </label>
      </div>

      {urls.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          {urls.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 group"
            >
              <SafeImage src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  if (sessionUploadedUrlsRef.current.has(url)) {
                    sessionUploadedUrlsRef.current.delete(url);
                    void deleteFileFromServer(url);
                  }
                  onChange(urls.filter((_, i) => i !== idx));
                }}
                className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/75 text-white hover:bg-red-600 transition-colors"
                title="Remove image"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {successMsg && uploadingCount === 0 && !error && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{successMsg}</span>
        </p>
      )}

      {error && (
        <p className="flex items-center gap-1.5 text-xs text-red-600">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

