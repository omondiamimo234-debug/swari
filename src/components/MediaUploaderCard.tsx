import React, { useState } from 'react';
import { FileUploaderRegular, OutputCollectionState } from '@uploadcare/react-uploader';
import '@uploadcare/react-uploader/core.css';
import {
  Check,
  Copy,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
  UserCircle2,
} from 'lucide-react';
import { UploadedMediaRecord } from '../types/sportsbook';

export const UPLOADCARE_PUBKEY = '0cb3023fcdd7f6ea1e92';
export const UPLOADCARE_CDN_BASE = 'https://48uir294af.ucarecd.net';

export interface UploadcareDraftEntry {
  uuid: string;
  cdnUrl: string;
  previewUrl: string;
  adaptiveVideoUrl: string;
  name: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  isVideo: boolean;
}

interface MediaUploaderCardProps {
  isLoggedIn: boolean;
  darkMode: boolean;
  files: UploadedMediaRecord[];
  avatarUuid: string | null;
  loading?: boolean;
  onSaveUploads: (entries: UploadcareDraftEntry[]) => Promise<{ ok: boolean; error?: string }>;
  onSetAvatar: (uuid: string | null) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUpload: (uuid: string) => Promise<{ ok: boolean; error?: string }>;
  onLogin: () => void;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MediaUploaderCard: React.FC<MediaUploaderCardProps> = ({
  isLoggedIn,
  darkMode,
  files,
  avatarUuid,
  loading = false,
  onSaveUploads,
  onSetAvatar,
  onDeleteUpload,
  onLogin,
}) => {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);
  const [copiedUuid, setCopiedUuid] = useState<string | null>(null);

  const handleUploadSuccess = (state: OutputCollectionState<'success'>) => {
    const mapped: UploadcareDraftEntry[] = state.successEntries
      .filter((entry) => Boolean(entry.uuid))
      .map((entry) => {
        const cleanUuid = entry.uuid.toLowerCase();
        const mime = entry.mimeType || 'application/octet-stream';
        const isVideo = mime.startsWith('video/');
        const isImage = Boolean(entry.isImage || mime.startsWith('image/'));
        return {
          uuid: cleanUuid,
          cdnUrl: entry.cdnUrl || `${UPLOADCARE_CDN_BASE}/${cleanUuid}/`,
          previewUrl: `${UPLOADCARE_CDN_BASE}/${cleanUuid}/-/preview/1000x1000/`,
          adaptiveVideoUrl: `${UPLOADCARE_CDN_BASE}/${cleanUuid}/adaptive_video/`,
          name: entry.name || `file-${cleanUuid.slice(0, 8)}`,
          mimeType: mime,
          size: Number(entry.size) || 0,
          isImage,
          isVideo,
        };
      });

    if (mapped.length === 0) return;

    setNotice(null);
    setSaving(true);
    void onSaveUploads(mapped)
      .then((res) => {
        if (res.ok) {
          setNotice({
            type: 'ok',
            text:
              mapped.length === 1
                ? `Saved ${mapped[0].name} (UUID ${mapped[0].uuid.slice(0, 8)}…) to your account.`
                : `Saved ${mapped.length} uploaded files to your account.`,
          });
        } else {
          setNotice({ type: 'err', text: res.error || 'Could not save uploaded file reference.' });
        }
      })
      .finally(() => setSaving(false));
  };

  const handleCopyUrl = async (file: UploadedMediaRecord) => {
    const targetUrl = file.isVideo ? (file.cdnUrl || file.adaptiveVideoUrl) : file.previewUrl;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(targetUrl).catch(() => {});
    }
    setCopiedUuid(file.uuid);
    window.setTimeout(() => {
      setCopiedUuid((cur) => (cur === file.uuid ? null : cur));
    }, 2000);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Profile Photo &amp; Verification Media
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload an avatar, ID document, or highlight clip. Stored permanently in your account database.
            </p>
          </div>
        </div>

        <div className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          {files.length} {files.length === 1 ? 'file saved' : 'files saved'}
        </div>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded-lg text-xs font-medium ${
            notice.type === 'err'
              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {isLoggedIn ? (
        <div className="flex flex-wrap items-center gap-3">
          <FileUploaderRegular
            pubkey={UPLOADCARE_PUBKEY}
            sourceList="local, url, camera, dropbox"
            classNameUploader={darkMode ? 'uc-dark' : 'uc-light'}
            onCommonUploadSuccess={handleUploadSuccess}
          />
          {saving && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Saving file UUID reference...
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Sign in to upload media files and save your profile photo.
          </span>
          <button
            type="button"
            onClick={onLogin}
            className="min-h-[44px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            Sign In to Upload
          </button>
        </div>
      )}

      {loading && files.length === 0 ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading saved media...</span>
        </div>
      ) : files.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {files.map((file) => {
            const isAvatar = avatarUuid === file.uuid;
            const isBusy = busyUuid === file.uuid;
            return (
              <div
                key={file.uuid}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 flex flex-col gap-2.5"
              >
                {file.isImage ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-contain rounded-lg bg-slate-950"
                  />
                ) : file.isVideo ? (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-44 object-contain rounded-lg bg-slate-950"
                  >
                    <source src={file.cdnUrl || file.adaptiveVideoUrl} />
                  </video>
                ) : (
                  <a
                    href={file.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full h-36 rounded-lg bg-slate-200/60 dark:bg-slate-800 flex flex-col items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-emerald-500"
                  >
                    <FileText className="w-7 h-7" />
                    <span className="text-[11px] font-medium">Open File Preview</span>
                  </a>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {file.isImage ? (
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : file.isVideo ? (
                      <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{file.name}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{file.uuid.slice(0, 8)}…</span>
                    <span>{formatFileSize(file.size)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  {file.isImage && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setBusyUuid(file.uuid);
                        void onSetAvatar(isAvatar ? null : file.uuid).finally(() => setBusyUuid(null));
                      }}
                      className={`flex-1 min-h-[38px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer flex items-center justify-center gap-1 border transition-colors ${
                        isAvatar
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                      }`}
                    >
                      <UserCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAvatar ? 'Profile Photo' : 'Use Photo'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(file)}
                    aria-label={`Copy CDN URL for ${file.name}`}
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer inline-flex items-center gap-1"
                  >
                    {copiedUuid === file.uuid ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUuid === file.uuid ? 'Copied' : 'URL'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label={`Delete ${file.name}`}
                    onClick={() => {
                      setBusyUuid(file.uuid);
                      void onDeleteUpload(file.uuid).finally(() => setBusyUuid(null));
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-rose-500 hover:bg-rose-500/10 cursor-pointer flex items-center justify-center"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
