export default function SpendlyLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="spendly-mark"
    >
      <defs>
        <linearGradient
          id="spendlyBadgeGrad"
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#064e3b" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#spendlyBadgeGrad)" />
      <path
        d="M42 22.5C42 18.91 37.97 16 32.5 16C26.7 16 22.5 19.1 22.5 23.2C22.5 27.6 26.8 29.4 32.4 30.8C37.8 32.1 42 33.8 42 38.8C42 43.3 37.6 46.5 31.8 46.5C26 46.5 21.8 43.4 21.5 39.2"
        stroke="#ffffff"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <circle cx="46" cy="18" r="4.5" fill="#34d399" />
    </svg>
  );
}
