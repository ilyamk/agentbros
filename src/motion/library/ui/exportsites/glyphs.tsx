import React from "react";

/** Glyphs drawn for icons the pages serve as pictures or sprites; 24-unit outlines, plus avatars and form marks. */
const LINES: Record<string, string> = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  people:
    "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6zM16 11a3 3 0 1 0 0-6M17 14c2.700.3 4.500 2.300 4.500 6h-3",
  jobs: "M3 8h18v11H3zM9 8V5h6v3M3 13h18",
  chat: "M4 5h16v11H10l-4 4v-4H4z",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4",
  menu: "M4 7h16M4 12h16M4 17h16",
  search: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 21 21",
  target: "M12 21a8.500 8.500 0 1 1 6-14.500M12 16.500a4.500 4.500 0 1 1 3.500-7.500M12 12l8-8M17 4v3h3",
  like: "M7 11l4-8c2 0 2.500 1.500 2 3.500L12.500 10H19c1.500 0 2 1.500 1.500 3l-1.500 5c-.5 1.500-1.500 2-3 2H7zM3 11h4v9H3z",
  call: "M6 3.500 9 4l1.500 4.500L8.500 10c1 2.500 3 4.500 5.500 5.500l1.500-2L20 15l.5 3c-.5 2-2 2.500-3.500 2.500C9.500 20 4 14.500 3.500 7 3.500 5 4 4 6 3.500z",
  slash: "M12 19a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM5 20 20 4",
  badge:
    "M12 3l2.600 2 3.300-.2 1 3.100 2.600 2L20.500 13l1 3.100-2.900 1.600-1 3-3.300-.1L12 22l-2.500-1.400-3.200.1-1-3-2.900-1.600L3.500 13l-1-3.100 2.600-2 1-3.100L9.400 5zM9 12.500l2 2 4-4.500",
  bookmark: "M6 4h12v16l-6-4-6 4z",
  rocket: "M13 15 9 11c1-4 4-7 10.500-7.500C19 10 17 13 13 15zM9 11H5l-1 4 4 1M13 15v4l-4 1-1-4",
  article: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  repost: "M7 18V7l-3 3M7 7l3 3M17 6v11l3-3M17 17l-3-3M10 5h7M14 19H7",
  heart:
    "M12 20C5 15 3 12 3 8.500 3 6 5 4 7.500 4c2 0 3.500 1 4.500 3 1-2 2.500-3 4.500-3C19 4 21 6 21 8.500c0 3.500-2 6.500-9 11.500z",
  doc: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  quality: "M5 19 19 5M12 5h7v7M5 15v4h4",
  card: "M4 5h16v14H4zM8 10h3M8 14h8",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  check: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM8 12l3 3 5-6",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
  gear: "M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200",
  chev: "M8.500 4l8 8-8 8",
  arrow: "M4 12h15M13 6l6 6-6 6",
};

export const Glyph: React.FC<{ name: string; w: number; h: number; color?: string }> = ({
  name,
  w,
  h,
  color = "#b0b3b8",
}) => {
  const svg = (children: React.ReactNode, box = "0 0 24 24") => (
    <svg width={w} height={h} viewBox={box} style={{ display: "block", overflow: "visible" }}>
      {children}
    </svg>
  );
  const line = LINES[name];
  if (line)
    return svg(
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={name === "chev" ? 2.6 : 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />,
    );
  switch (name) {
    case "avatar":
    case "avatar2":
      return svg(
        <>
          <clipPath id={`av-${name}`}>
            <circle cx={12} cy={12} r={12} />
          </clipPath>
          <g clipPath={`url(#av-${name})`}>
            <rect width={24} height={24} fill={name === "avatar" ? "#8a77d8" : "#4f9d8c"} />
            <circle cx={12} cy={9.4} r={4.2} fill="rgba(255,255,255,0.92)" />
            <path d="M3.500 24c0-6 4-8.500 8.500-8.500s8.500 2.500 8.500 8.500z" fill="rgba(255,255,255,0.92)" />
          </g>
        </>,
      );
    case "linkedin":
      return svg(
        <>
          <rect width={34} height={34} rx={2.5} fill="#fff" />
          <path
            d="M5 13h5v16H5zM7.500 5a2.900 2.900 0 1 1 0 5.800 2.900 2.900 0 0 1 0-5.800zM13 13h4.800v2.200c.7-1.300 2.300-2.600 4.800-2.600 5 0 6.400 3.300 6.400 7.600V29h-5v-7.800c0-1.900 0-4.200-2.600-4.200s-3.400 2-3.400 4.100V29h-5z"
            fill="#1b1f23"
          />
        </>,
        "0 0 34 34",
      );
    case "x":
      return svg(
        <path
          d="M18.240 2.250h3.310l-7.230 8.260 8.500 11.240h-6.660l-5.210-6.820L4.990 21.750H1.680l7.730-8.840L1.250 2.250h6.830l4.710 6.230zm-1.160 17.520h1.830L7.080 4.130H5.120z"
          fill={color}
        />,
      );
    case "more":
      return svg(
        <>
          <circle cx={12} cy={12} r={9.5} fill="none" stroke={color} strokeWidth={2} />
          {[7.5, 12, 16.5].map((cx) => (
            <circle key={cx} cx={cx} cy={12} r={1.4} fill={color} />
          ))}
        </>,
      );
    case "apps":
      return svg(
        [5, 12, 19].flatMap((cx) =>
          [5, 12, 19].map((cy) => <rect key={`${cx}-${cy}`} x={cx - 2} y={cy - 2} width={4} height={4} fill={color} />),
        ),
      );
    case "homefill":
      return svg(<path d="M12 2.500 3 10v11.500h6.500V15h5v6.500H21V10z" fill={color} />);
    case "thumb":
      return svg(<rect width={24} height={24} rx={3} fill="#dcdcdf" />);
    case "caret":
      return svg(<path d="M0 0h10L5 5z" fill={color} />, "0 0 10 5");
    case "tile":
      return svg(<rect x={1} y={3} width={22} height={18} rx={3} fill={color} />);
    case "fb":
      return svg(
        <>
          <circle cx={12} cy={12} r={12} fill="#0866ff" />
          <path
            d="M13.500 24v-9h3l.5-3.600h-3.500V9.200c0-1 .5-1.900 2-1.900h1.600V4.200S15.700 4 14.300 4c-2.900 0-4.700 1.700-4.700 4.800v2.600H6.400V15h3.200v9z"
            fill="#fff"
          />
        </>,
      );
    case "radio":
    case "radio-on":
      return svg(
        name === "radio" ? (
          <circle cx={12} cy={12} r={11.5} fill="none" stroke="rgba(255,255,255,0.9)" />
        ) : (
          <>
            <circle cx={12} cy={12} r={13} fill="none" stroke="#70b5f9" strokeWidth={2} />
            <circle cx={12} cy={12} r={8} fill="none" stroke="#7ce3b3" strokeWidth={7} />
          </>
        ),
      );
    case "checkbox":
      return svg(<rect x={0.5} y={0.5} width={23} height={23} rx={3.5} fill="none" stroke="rgba(255,255,255,0.9)" />);
    case "radio-off":
      return svg(<circle cx={12} cy={12} r={9} fill="none" stroke={color} strokeWidth={2} />);
    case "radio-blue":
      return svg(
        <>
          <circle cx={12} cy={12} r={9} fill="none" stroke={color} strokeWidth={2} />
          <circle cx={12} cy={12} r={5} fill={color} />
        </>,
      );
    case "box":
      return svg(<rect x={4.5} y={4.5} width={15} height={15} fill="none" stroke="#333" strokeWidth={1.6} />);
    case "block":
      return svg(
        <>
          <circle cx={12} cy={12} r={9} fill="#7cc4ee" />
          <circle cx={11} cy={9.5} r={3.5} fill="#f5b73d" />
          <path d="M4.500 17c1-3 3.500-4 6.500-4s5 1 6 4a9 9 0 0 1-12.500 0z" fill="#f5b73d" />
          <circle cx={17} cy={16} r={3.2} fill="#fff" stroke="#e4572e" strokeWidth={1.2} />
        </>,
      );
    case "log":
      return svg(
        <>
          <path d="M5 3h12v18H5z" fill="#f6dfc4" />
          <path d="M8 7h6M8 11h6M8 15h4" stroke="#d98b5f" strokeWidth={1.4} />
          <path d="M13 16 21 7l1.500 1.300L14.500 17l-2 .6z" fill="#e4572e" />
        </>,
      );
    case "bulb":
      return svg(
        <>
          <path d="M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2z" fill="#ffd84d" />
          <path d="M9 18h6v2.500l-1.500 1.500h-3L9 20.500z" fill="#9aa3ad" />
        </>,
      );
    case "biglock":
      return svg(
        <>
          <path d="M7.500 10V7.500a4.500 4.500 0 0 1 9 0V10" fill="none" stroke="#9aa3ad" strokeWidth={2.2} />
          <rect x={5} y={10} width={14} height={11} rx={1} fill="#c3c9d0" />
          <circle cx={12} cy={15} r={1.6} fill="#4b5058" />
        </>,
      );
    case "ff-user":
      return svg(
        <>
          <rect width={32} height={32} rx={4} fill="#9ec5ff" />
          <circle cx={16} cy={12} r={5.4} fill="#3b78e0" />
          <path d="M6 32v-6.500a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5V32z" fill="#3b78e0" />
        </>,
        "0 0 32 32",
      );
    case "gmail":
      return svg(
        <>
          <path d="M1.600 20.200h3.800V11L0 7v11.600a1.600 1.600 0 0 0 1.600 1.600z" fill="#4285f4" />
          <path d="M18.600 20.200h3.800a1.600 1.600 0 0 0 1.600-1.600V7l-5.400 4z" fill="#34a853" />
          <path d="M18.600 4.900V11L24 7V5.300c0-2.100-2.400-3.300-4.100-2z" fill="#fbbc04" />
          <path d="M5.400 11V4.900l6.600 4.900 6.600-4.900V11L12 15.900z" fill="#ea4335" />
          <path d="M0 5.300V7l5.400 4V4.900l-1.300-1C2.400 2.700 0 3.200 0 5.300z" fill="#c5221f" />
        </>,
      );
    case "gcal":
      return svg(
        <>
          <path d="M4 2h16a2 2 0 0 1 2 2v13l-5 5H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#4285f4" />
          <path d="M17 7h5v10h-5z" fill="#fbbc04" />
          <path d="M7 17h10v5H7z" fill="#34a853" />
          <path d="M17 17h5l-5 5z" fill="#ea4335" />
          <path d="M7 7h10v10H7z" fill="#fff" />
          <path
            d="M9 10.200h2.400L10.300 12c1 0 1.500.5 1.500 1.200 0 1.500-2 1.700-2.900.8M13.300 10.800l1.400-.8v4.600"
            fill="none"
            stroke="#4285f4"
            strokeWidth={1}
          />
        </>,
      );
    case "claude":
      return svg(
        <g stroke="#d97757" strokeWidth={2} strokeLinecap="round">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d={i % 2 ? "M12 9.500V3.600" : "M12 9.500V2"} transform={`rotate(${i * 30 + 6} 12 12)`} />
          ))}
        </g>,
      );
    default:
      return null;
  }
};
