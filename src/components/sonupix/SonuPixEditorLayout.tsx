import type { ReactNode } from 'react';

export interface SonuPixEditorLayoutProps {
  toolbar?: ReactNode;
  preview: ReactNode;
  sidebar?: ReactNode;
  sidebarPosition?: 'left' | 'right';
  sidebarWidthClass?: string;
  className?: string;
}

export default function SonuPixEditorLayout({
  toolbar,
  preview,
  sidebar,
  sidebarPosition = 'right',
  sidebarWidthClass = 'lg:w-[340px] xl:w-[380px]',
  className = '',
}: SonuPixEditorLayoutProps) {
  return (
    <div className={`flex flex-col w-full bg-surface border border-border rounded-xl sm:rounded-2xl overflow-hidden ${className}`}>
      {toolbar && (
        <div className="px-2.5 py-2 sm:px-4 sm:py-2.5 border-b border-border bg-bg-secondary/50 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          {toolbar}
        </div>
      )}

      <div
        className={`flex flex-col lg:flex-row min-h-[260px] lg:min-h-[420px] ${
          sidebarPosition === 'left' ? 'lg:flex-row-reverse' : ''
        }`}
      >
        <div className="flex-1 min-w-0 min-h-[210px] max-h-[50dvh] lg:max-h-none bg-bg/80 p-2 sm:p-5 flex flex-col items-center justify-start lg:justify-center overflow-auto custom-scrollbar">
          {preview}
        </div>

        {sidebar && (
          <aside
            className={`w-full ${sidebarWidthClass} shrink-0 border-t lg:border-t-0 ${
              sidebarPosition === 'left' ? 'lg:border-r' : 'lg:border-l'
            } border-border bg-surface p-3 sm:p-5 overflow-y-auto custom-scrollbar lg:max-h-[calc(100vh-10rem)]`}
          >
            {sidebar}
          </aside>
        )}
      </div>
    </div>
  );
}
