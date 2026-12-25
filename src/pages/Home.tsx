import { useOutletContext } from 'react-router-dom';
import { Image as ImageIcon, ArrowLeft, ShieldCheck, Zap, Smartphone } from 'lucide-react';
import { tools } from '../data/tools';
import SEO from '../components/SEO';
import type { LayoutOutletContext } from '../components/Layout';

export default function Home() {
  const { openSidebar } = useOutletContext<LayoutOutletContext>();

  const imageCount = tools.filter((t) => t.c === 'image').length;
  const pdfCount = tools.filter((t) => t.c === 'pdf').length;
  const pageTitle = 'SonuPix – Image, PDF & QR Studio App';
  const pageDescription = `Fast, private browser-based studio with ${imageCount} Image tools, ${pdfCount} PDF tools, and QR Code Generator. Select a tool from the menu to get started.`;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
      <SEO
        title={pageTitle}
        description={pageDescription}
        keywords="SonuPix, image tools studio, pdf tools, ai photo enhancer, qr code generator, passport photo maker, merge pdf, edit pdf"
        url="https://www.sonupix.com/"
      />

      <div className="max-w-lg w-full text-center space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-surface border border-border flex items-center justify-center mx-auto">
          <ImageIcon className="w-7 h-7 text-accent" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary">
            SonuPix Tools Studio
          </h1>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
            Pick any tool from <strong className="text-text-primary font-semibold">Image Tools</strong>, <strong className="text-text-primary font-semibold">PDF Tools</strong>, or <strong className="text-text-primary font-semibold">QR Code Generator</strong> on the left to get started.
          </p>
        </div>

        {/* Desktop directional hint */}
        <div className="hidden lg:inline-flex items-center gap-2 text-xs font-semibold text-accent">
          <ArrowLeft className="w-4 h-4" />
          <span>{imageCount} Image · {pdfCount} PDF · QR Generator ready</span>
        </div>

        {/* Mobile trigger button */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={openSidebar}
            className="btn bp gap-2 h-11 px-5 text-sm cursor-pointer"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Open Tools ({tools.length})</span>
          </button>
        </div>

        {/* Clean plain-text metadata */}
        <div className="pt-6 border-t border-border grid grid-cols-3 gap-3 text-xs text-text-muted">
          <div className="flex flex-col items-center gap-1.5">
            <Zap className="w-4 h-4 text-accent" />
            <span className="font-medium text-text-secondary">Fast</span>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-accent" />
            <span className="font-medium text-text-secondary">Private</span>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-accent" />
            <span className="font-medium text-text-secondary">App Ready</span>
          </div>
        </div>
      </div>
    </div>
  );
}
