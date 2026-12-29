import React, { useEffect, useRef } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface SelectedImageFile {
  id: string;
  file: File;
  previewUrl: string;
}

let previewSeq = 0;

export function createSelectedImageFile(file: File): SelectedImageFile {
  return {
    id: `img-${Date.now()}-${++previewSeq}`,
    file,
    previewUrl: URL.createObjectURL(file),
  };
}

interface AvatarPickerProps {
  value: SelectedImageFile | null;
  existingUrl?: string | null;
  onSelect: (file: File) => void;
  onRemove: () => void;
}

export function AvatarFilePicker({ value, existingUrl, onSelect, onRemove }: AvatarPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (value) {
        URL.revokeObjectURL(value.previewUrl);
      }
    };
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onSelect(file);
    }
    event.target.value = '';
  };

  const displayUrl = value?.previewUrl ?? existingUrl ?? null;

  return (
    <div className="flex flex-wrap items-center gap-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handleChange}
      />

      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-dashed border-slate-300 bg-slate-100">
        {displayUrl ? (
          <img
            src={displayUrl}
            alt="Avatar"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400">
            <Camera className="h-7 w-7" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={cn(
            'inline-flex min-h-[44px] items-center gap-2 rounded-control border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors',
            'hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
          )}
        >
          <Camera className="h-4 w-4 text-primary-600" />
          <span>{displayUrl ? 'Boshqa rasm tanlash' : 'Rasm tanlash'}</span>
        </button>

        {displayUrl && (
          <button
            type="button"
            onClick={onRemove}
            aria-label="Profil rasmini o‘chirish"
            className={cn(
              'inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-rose-200 bg-rose-50 px-3.5 text-sm font-semibold text-rose-700 transition-colors',
              'hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500',
            )}
          >
            <Trash2 className="h-4 w-4" />
            <span>O‘chirish</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function ReplaceImage({ select }: { select: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <input className="sr-only" ref={input} type="file" accept="image/*" aria-label="Yangi rasm tanlash"
      onChange={event => {
        const file = event.target.files?.[0];
        if (file) select(file);
        event.target.value = '';
      }} />
    <button type="button" onClick={()=>input.current?.click()}
      className="absolute inset-x-0 bottom-0 flex min-h-11 items-center justify-center bg-slate-900/75 text-sm font-semibold text-white">
      Almashtirish
    </button>
  </>;
}

interface PortfolioPickerProps {
  items: SelectedImageFile[];
  onAddFiles: (files: File[]) => void;
  onReplace?: (id: string, file: File) => void;
  order?: boolean;
  onRemove: (id: string) => void;
  maxFiles?: number;
}

export function PortfolioFilePicker({
  items,
  onAddFiles,
  onReplace,
  onRemove,
  maxFiles = 10,
  order = false,
}: PortfolioPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const camera = useRef<HTMLInputElement>(null);
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files ? Array.from(event.target.files) : [];
    if (fileList.length > 0) {
      onAddFiles(fileList);
    }
    event.target.value = '';
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={order ? 'image/jpeg,image/png,image/webp' : 'image/*'}
        aria-label="Galereyadan rasmlar tanlash"
        multiple
        className="sr-only"
        onChange={handleChange}
      />

      {order ? (
        <div className="grid grid-cols-2 gap-2">
          <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp"
            capture="environment" aria-label="Suratga olish" className="sr-only" onChange={handleChange} />
          {([[camera, Camera, 'Kamera'], [inputRef, ImagePlus, 'Galereya']] as const).map(([ref, Icon, label]) => (
            <button key={label} type="button" onClick={() => ref.current?.click()}
              disabled={items.length >= maxFiles}
              className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-dashed border-primary-300 bg-primary-50/50 text-sm font-semibold text-primary-800 hover:bg-primary-50 disabled:opacity-50">
              <Icon size={19} />{label}
            </button>
          ))}
        </div>
      ) : (
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={items.length >= maxFiles}
        className={cn(
          'flex min-h-[88px] w-full flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition-colors',
          'hover:border-primary-400 hover:bg-primary-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
          'disabled:cursor-not-allowed disabled:opacity-60',
        )}
      >
        <ImagePlus className="h-6 w-6 text-primary-600" />
        <span className="text-sm font-semibold text-slate-800">
          Galereya yoki kompyuterdan rasm tanlash
        </span>
        <span className="text-xs text-slate-500">
          JPG, PNG, WebP • Har biri 5 MB gacha ({items.length} / {maxFiles})
        </span>
      </button>
      )}

      {items.length > 0 && (
        <div className={order ? 'grid grid-cols-3 gap-2 sm:grid-cols-5' : 'grid grid-cols-2 gap-3 sm:grid-cols-3'}>
          {items.map((item) => (
            <div
              key={item.id}
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            >
              <img
                src={item.previewUrl}
                alt={item.file.name}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label={`${item.file.name} rasmini o‘chirish`}
                className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur-sm transition-colors hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              {onReplace && <ReplaceImage select={file => onReplace(item.id,file)} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
