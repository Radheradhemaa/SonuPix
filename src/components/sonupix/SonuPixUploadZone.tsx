import { useRef, useState, type DragEvent } from 'react';
import { UploadCloud, FileType2, AlertCircle, X } from 'lucide-react';

export interface SonuPixUploadZoneProps {
  onUpload: (files: File[]) => void;
  acceptedTypes?: string[];
  multiple?: boolean;
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  supportedLabel?: string;
  maxSizeMB?: number;
  className?: string;
}

export default function SonuPixUploadZone({
  onUpload,
  acceptedTypes,
  multiple = false,
  title,
  subtitle,
  buttonLabel,
  supportedLabel,
  maxSizeMB,
  className = '',
}: SonuPixUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndEmit = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const selected = Array.from(fileList);

    if (acceptedTypes && acceptedTypes.length > 0) {
      const invalid = selected.filter((file) => {
        const dotIdx = file.name.lastIndexOf('.');
        const extension = dotIdx >= 0 ? `.${file.name.slice(dotIdx + 1).toLowerCase()}` : '';
        const mime = (file.type || '').toLowerCase();
        return !acceptedTypes.some((rawType) => {
          const type = rawType.toLowerCase();
          if (type === extension || type === mime) return true;
          if (type === 'image/jpeg' && (mime === 'image/jpg' || extension === '.jpg' || extension === '.jpeg' || extension === '.jfif')) return true;
          if (type === 'image/png' && extension === '.png') return true;
          if (type === 'image/webp' && extension === '.webp') return true;
          if (type === 'image/gif' && extension === '.gif') return true;
          if (type === 'application/pdf' && extension === '.pdf') return true;
          if (type.endsWith('/*')) {
            const base = type.split('/')[0];
            if (mime.startsWith(`${base}/`)) return true;
            if (base === 'image' && /^\.(jpg|jpeg|jfif|png|webp|gif|bmp|svg|avif|heic|heif)$/i.test(extension)) return true;
            if (base === 'video' && /^\.(mp4|webm|ogg|mov)$/i.test(extension)) return true;
            if (base === 'audio' && /^\.(mp3|wav|ogg|m4a)$/i.test(extension)) return true;
          }
          return false;
        });
      });

      if (invalid.length > 0) {
        setError(`Invalid file type. Please upload: ${acceptedTypes.join(', ')}`);
        return;
      }
    }

    if (maxSizeMB && selected.some((f) => f.size > maxSizeMB * 1024 * 1024)) {
      setError(`File exceeds the ${maxSizeMB} MB limit.`);
      return;
    }

    setError(null);
    onUpload(selected);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndEmit(e.dataTransfer.files);
  };

  return (
    <div className={`w-full max-w-xl mx-auto ${className}`}>
      <div
        role="button"
        tabIndex={0}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`relative group cursor-pointer rounded-2xl border-2 border-dashed px-5 py-7 sm:px-8 sm:py-9 flex flex-col items-center justify-center text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
          isDragging
            ? 'border-accent-cyan bg-accent-cyan/10 scale-[1.01]'
            : 'border-border-hover bg-bg-secondary/45 hover:border-accent hover:bg-accent/5'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={acceptedTypes?.join(',')}
          multiple={multiple}
          onChange={(e) => validateAndEmit(e.target.files)}
        />

        <div
          className={`w-12 h-12 rounded-2xl mb-3.5 flex items-center justify-center transition-colors duration-150 ${
            isDragging
              ? 'bg-accent-cyan text-slate-950'
              : 'bg-accent/15 text-accent group-hover:bg-accent group-hover:text-white'
          }`}
        >
          <UploadCloud className="w-6 h-6" />
        </div>

        <h3 className="text-base sm:text-lg font-bold text-text-primary tracking-tight">
          {isDragging ? 'Drop your file to start' : title || (multiple ? 'Select or drop files' : 'Select or drop a file')}
        </h3>
        <p className="text-xs sm:text-sm text-text-secondary mt-1 mb-4 max-w-sm leading-relaxed">
          {subtitle || 'Drag and drop right here, or browse from your device. Files stay private in your browser.'}
        </p>

        <span className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-accent group-hover:bg-accent-hover text-white text-sm font-semibold shadow-sm shadow-accent/25 transition-colors">
          <UploadCloud className="w-4 h-4 shrink-0" />
          {buttonLabel || (multiple ? 'Choose Files' : 'Choose File')}
        </span>

        {supportedLabel && (
          <div className="mt-3.5 flex items-center gap-1.5 text-xs text-text-muted max-w-full">
            <FileType2 className="w-3.5 h-3.5 text-accent-cyan shrink-0" />
            <span className="truncate">{supportedLabel}</span>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 p-3 rounded-xl border border-error/40 bg-error/10 flex items-center gap-2.5 text-error text-xs sm:text-sm font-medium"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-md hover:bg-error/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
