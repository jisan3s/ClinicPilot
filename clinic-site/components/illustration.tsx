export function Illustration() {
  return (
    <svg
      viewBox="0 0 540 470"
      role="img"
      aria-labelledby="clinic-illustration-title"
      className="illustration"
    >
      <title id="clinic-illustration-title">
        Illustration of a bright dental room with a mint chair and a leafy plant
      </title>
      <defs>
        <linearGradient id="room" x2="1" y2="1">
          <stop stopColor="#e2f4ec" />
          <stop offset="1" stopColor="#c4e7dd" />
        </linearGradient>
      </defs>
      <rect x="12" y="12" width="516" height="446" rx="160" fill="url(#room)" />
      <path d="M75 363h390" stroke="#8fbcac" strokeWidth="2" />
      <rect x="112" y="78" width="170" height="190" rx="75" fill="#fafffc" />
      <path d="M197 78v190m-85-95h170" stroke="#c3e0d3" strokeWidth="7" />
      <path
        d="M280 343v43m-40 0h80"
        stroke="#355e53"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="m204 238 37 70h106"
        fill="none"
        stroke="#2b7161"
        strokeWidth="42"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m204 235 37 66h106"
        fill="none"
        stroke="#83bfa7"
        strokeWidth="27"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M345 238h-65m-15-80 88-40v-48"
        fill="none"
        stroke="#355e53"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <ellipse
        cx="259"
        cy="163"
        rx="26"
        ry="13"
        fill="#fff"
        stroke="#355e53"
        strokeWidth="7"
      />
      <path d="M405 335v-95" stroke="#355e53" strokeWidth="5" />
      <path
        d="M405 284c-48 0-48-45-48-45 45 0 48 45 48 45m0-15c45 0 45-58 45-58-44 5-45 58-45 58m0-25c-35-6-29-49-29-49 34 7 29 49 29 49"
        fill="#619a73"
      />
      <path d="m377 328 8 37h40l8-37" fill="#fff" />
      <circle cx="139" cy="344" r="24" fill="#f6cf7c" />
      <path
        d="m130 344 6 6 12-13"
        fill="none"
        stroke="#355e53"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
