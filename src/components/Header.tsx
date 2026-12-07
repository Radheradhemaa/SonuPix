import React, { useEffect, useState } from "react";
import { Check, Upload } from "lucide-react";

interface HeaderProps {
  hasPhoto: boolean;
  onResetToUpload: () => void;
  onTriggerUpload: () => void;
}

const SHARE_TITLE = "SonuPix Passport Photo Maker";
const SHARE_TEXT =
  "Create official passport & visa photos in seconds with SonuPix — auto-crop, 1-second background removal, formal suits & 300–600 DPI print sheets!";

export const Header: React.FC<HeaderProps> = ({
  hasPhoto,
  onResetToUpload,
  onTriggerUpload,
}) => {
  const [shareUrl, setShareUrl] = useState("https://sonupix.app");
  const [igCopied, setIgCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.href) {
      setShareUrl(window.location.href);
    }
  }, []);

  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `${SHARE_TEXT} ${shareUrl}`
  )}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}&quote=${encodeURIComponent(SHARE_TEXT)}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    SHARE_TEXT
  )}&url=${encodeURIComponent(shareUrl)}`;

  const handleInstagramShare = async () => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: SHARE_TITLE,
          text: SHARE_TEXT,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User dismissed native share or unsupported; fall back to clipboard copy
    }

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setIgCopied(true);
        window.setTimeout(() => setIgCopied(false), 2000);
      }
    } catch {
      // Ignore clipboard permission denials
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
      <div className="max-w-6xl mx-auto px-2 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onResetToUpload}
          aria-label="SonuPix Home"
          className="inline-flex items-center shrink-0 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pix-500 rounded"
        >
          <img
            src="/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png"
            alt="SonuPix"
            className="h-8 sm:h-12 w-auto object-contain mix-blend-multiply"
          />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Social Share Icons next to New Photo button */}
          <nav
            aria-label="Share SonuPix tool"
            className="relative flex items-center gap-1 pr-1.5 border-r border-slate-200"
          >
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Share on WhatsApp"
              aria-label="Share on WhatsApp"
              className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#25D366]/12 text-[#16A34A] hover:bg-[#25D366] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366]"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current"
                aria-hidden="true"
              >
                <path d="M12.04 2a9.9 9.9 0 0 0-8.57 14.87L2 22l5.26-1.38A9.92 9.92 0 1 0 12.04 2Zm5.78 14.08c-.24.69-1.42 1.32-1.97 1.4-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.37-5.15-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38h.58c.19 0 .44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.39-.45.53-.15.15-.3.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.65-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.28.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.41Z" />
              </svg>
            </a>

            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Share on Facebook"
              aria-label="Share on Facebook"
              className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#1877F2]/12 text-[#1877F2] hover:bg-[#1877F2] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current"
                aria-hidden="true"
              >
                <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.55c0-.93.26-1.56 1.59-1.56h1.7V4.12c-.29-.04-1.3-.12-2.47-.12-2.45 0-4.12 1.49-4.12 4.23v2.37H7.44v3.2h2.76V22h3.3Z" />
              </svg>
            </a>

            <a
              href={twitterHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Share on X (Twitter)"
              aria-label="Share on Twitter"
              className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-slate-900/8 text-slate-900 hover:bg-slate-900 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current"
                aria-hidden="true"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
              </svg>
            </a>

            <button
              type="button"
              onClick={() => void handleInstagramShare()}
              title={igCopied ? "Link copied for Instagram!" : "Share on Instagram"}
              aria-label="Share on Instagram"
              className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-gradient-to-tr from-[#F58529]/15 via-[#DD2A7B]/15 to-[#8134AF]/15 text-[#DD2A7B] hover:from-[#F58529] hover:via-[#DD2A7B] hover:to-[#8134AF] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DD2A7B]"
            >
              {igCopied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-none stroke-current"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              )}
            </button>

            {igCopied && (
              <span
                role="status"
                className="absolute right-0 top-[calc(100%+6px)] px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-medium whitespace-nowrap shadow-md"
              >
                Link copied for Instagram
              </span>
            )}
          </nav>

          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] text-[11px] sm:text-xs font-medium text-white bg-pix-500 rounded-lg hover:bg-pix-600 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pix-500 focus-visible:ring-offset-1"
          >
            <Upload className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
            <span>{hasPhoto ? "New Photo" : "Upload Photo"}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
