export interface SonuPixLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { iconW: 'w-7 h-5.5', text: 'text-[17px]' },
  md: { iconW: 'w-7.5 h-6 sm:w-9.5 sm:h-7.5', text: 'text-[18px] sm:text-[22px]' },
  lg: { iconW: 'w-9 h-7 sm:w-11 sm:h-8.5', text: 'text-[21px] sm:text-[25px]' },
};

export default function SonuPixLogo({ size = 'md', className = '' }: SonuPixLogoProps) {
  const { iconW, text } = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 bg-transparent ${className}`}>
      {/* Original SonuPix Camera-S mark — transparent background, violet shutter dot */}
      <svg
        viewBox="0 0 64 46"
        className={`${iconW} shrink-0`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M19 9.5H23.2L26.2 4.5H37.8L40.8 9.5H50.5C55.47 9.5 59.5 13.53 59.5 18.5V33C59.5 37.97 55.47 42 50.5 42H13.5C8.53 42 4.5 37.97 4.5 33V18.5C4.5 13.53 8.53 9.5 13.5 9.5H19Z"
          className="stroke-[#0B1F4B] dark:stroke-[#F8FAFC]"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <text
          x="30"
          y="33.5"
          textAnchor="middle"
          fontSize="26"
          fontWeight="900"
          fontFamily="'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif"
          className="fill-[#0B1F4B] dark:fill-[#F8FAFC]"
        >
          S
        </text>
        <circle
          cx="48.5"
          cy="19"
          r="3.6"
          className="fill-[#7C3AED] dark:fill-[#8B5CF6]"
        />
      </svg>

      {/* Original SonuPix wordmark — transparent background, violet Pix */}
      <span
        className={`${text} font-extrabold tracking-[-0.03em] leading-none font-heading`}
      >
        <span className="text-[#0B1F4B] dark:text-[#F8FAFC]">Sonu</span>
        <span className="text-[#7C3AED] dark:text-[#8B5CF6]">Pix</span>
      </span>
    </span>
  );
}
