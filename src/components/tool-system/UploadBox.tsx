import { SonuPixUploadZone } from '../sonupix';

interface UploadBoxProps {
  onUpload: (file: File | File[]) => void;
  acceptedTypes?: string[];
  multiple?: boolean;
}

export default function UploadBox({ onUpload, acceptedTypes, multiple = false }: UploadBoxProps) {
  const formatSupportedLabel = () => {
    if (!acceptedTypes || acceptedTypes.length === 0) return 'All files supported';
    const mapped = acceptedTypes.map((t) => {
      const lower = t.toLowerCase();
      if (lower === 'image/*') return 'Images (JPG, PNG, WebP)';
      if (lower === 'application/pdf' || lower === '.pdf') return 'PDF';
      if (lower === 'image/svg+xml' || lower === '.svg') return 'SVG';
      if (lower === 'image/jpeg') return 'JPG';
      if (lower === 'image/png') return 'PNG';
      if (lower === 'image/webp') return 'WebP';
      return t.replace(/^\./, '').toUpperCase();
    });
    return `Supports: ${Array.from(new Set(mapped)).join(', ')}`;
  };

  return (
    <SonuPixUploadZone
      acceptedTypes={acceptedTypes}
      multiple={multiple}
      supportedLabel={formatSupportedLabel()}
      onUpload={(files) => onUpload(multiple ? files : files[0])}
    />
  );
}
