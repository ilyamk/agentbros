import React from "react";
import type { ProductIcon } from "./labels";

/** Material Symbols outlines (Apache-2.0), as the page's icon font draws them. */
export const MATERIAL = {
  help: "M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z",
  apps: "M6,8c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM12,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM6,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM6,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM12,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM16,6c0,1.1 0.9,2 2,2s2,-0.9 2,-2 -0.9,-2 -2,-2 -2,0.9 -2,2zM12,8c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  file: "M6 2c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6H6zm7 7V3.5L18.5 9H13z",
  list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  info: "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z",
  call: "M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z",
  cart: "M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 4H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z",
  person:
    "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
  bell: "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
} as const;

export const Material: React.FC<{ name: keyof typeof MATERIAL; size: number; color: string }> = ({
  name,
  size,
  color,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block" }}>
    <path d={MATERIAL[name]} fill={color} />
  </svg>
);

/** The product marks in the list, drawn at the page's 32 px. */
export const ProductGlyph: React.FC<{ icon: ProductIcon }> = ({ icon }) => {
  const svg = (children: React.ReactNode) => (
    <svg width={32} height={32} viewBox="0 0 32 32" style={{ display: "block" }}>
      {children}
    </svg>
  );
  const material = (name: keyof typeof MATERIAL, x: number, y: number, s: number, fill: string) => (
    <path d={MATERIAL[name]} fill={fill} transform={`translate(${x} ${y}) scale(${s / 24})`} />
  );
  switch (icon) {
    case "account":
      return svg(
        <>
          <path
            d="M9.2 2.6h13.6a2 2 0 0 1 1.7 1l6 11.4a2 2 0 0 1 0 2l-6 11.4a2 2 0 0 1-1.7 1H9.2a2 2 0 0 1-1.7-1l-6-11.4a2 2 0 0 1 0-2l6-11.4a2 2 0 0 1 1.7-1z"
            fill="#4e8df5"
          />
          <circle cx={16} cy={12.4} r={3.3} fill="#fff" />
          <path d="M9.4 21.4c0-3 4.4-4.3 6.6-4.3s6.6 1.3 6.6 4.3v.6H9.4z" fill="#fff" />
        </>,
      );
    case "phone":
      return svg(
        <>
          <circle cx={16} cy={16} r={14.6} fill="#1a73e8" />
          {material("call", 7, 7, 18, "#fff")}
        </>,
      );
    case "groups":
      return svg(
        <g fill="#4285f4">
          {material("person", 1, 6, 17, "#4285f4")}
          {material("person", 14, 6, 17, "#4285f4")}
        </g>,
      );
    case "saved":
      return svg(
        <>
          <path d="M5 5h16v23l-8-5-8 5z" fill="#4285f4" />
          <path d="M23 5h4v23l-4-2.6z" fill="#1a56c4" />
        </>,
      );
    case "shopping":
      return svg(
        <>
          <circle cx={16} cy={16} r={14.8} fill="#feefc3" />
          {material("cart", 7.5, 7, 17, "#fbbc04")}
        </>,
      );
    case "mail":
      return svg(
        <g transform="translate(1.2 4.4)">
          <defs>
            <linearGradient id="tk-m" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#ff63a0" />
              <stop offset="0.16" stopColor="#ff4131" />
              <stop offset="0.74" stopColor="#ff4131" />
              <stop offset="0.9" stopColor="#ffb300" />
              <stop offset="1" stopColor="#fbbc04" />
            </linearGradient>
            <linearGradient id="tk-r" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fbbc04" />
              <stop offset="0.35" stopColor="#34a853" />
              <stop offset="0.6" stopColor="#0fa765" />
              <stop offset="1" stopColor="#4285f4" />
            </linearGradient>
          </defs>
          <path d="M22.9 6.2l6.7-5V21.6a1.6 1.6 0 0 1-1.6 1.6h-3.5a1.6 1.6 0 0 1-1.6-1.6z" fill="url(#tk-r)" />
          <path d="M0 3.4V21.6a1.6 1.6 0 0 0 1.6 1.6h3.5a1.6 1.6 0 0 0 1.6-1.6V6.4z" fill="#ff4131" />
          <path
            d="M0 3.6C0 .5 3.4-.9 5.7.9l9.1 7 9.1-7c2.3-1.8 5.7-.4 5.7 2.7 0 1.2-.5 2.2-1.4 2.9L14.8 16.8 1.4 6.5A3.6 3.6 0 0 1 0 3.6z"
            fill="url(#tk-m)"
          />
        </g>,
      );
    case "home":
      return svg(
        <>
          <path d="M16 3 3 14v4l5 0V16l8-7z" fill="#ea4335" />
          <path d="M16 3l13 11v4h-5v-2l-8-7z" fill="#4285f4" />
          <path d="M3 16h5v8h8v5H5a2 2 0 0 1-2-2z" fill="#fbbc04" />
          <path d="M29 16h-5v8h-8v5h11a2 2 0 0 0 2-2z" fill="#34a853" />
        </>,
      );
    case "street":
      return svg(
        <>
          <rect x={3} y={5} width={24} height={24} rx={4} fill="#34a853" />
          <path d="M3 25 23 5h2l2 2L7 29H6a3 3 0 0 1-3-3z" fill="#fff" />
          <path d="M3 9a4 4 0 0 1 4-4h8L3 17z" fill="#188038" />
          <circle cx={23} cy={8} r={4.4} fill="#fbbc04" />
          <path d="M17.6 21c0-4 2-6.6 5.4-6.6s5.4 2.6 5.4 6.6z" fill="#f29900" />
        </>,
      );
    case "google":
      return svg(
        <g fill="none" strokeWidth={6}>
          <path d="M25.2 8.3A12 12 0 0 0 5.9 9.6" stroke="#ea4335" />
          <path d="M5.9 9.6a12 12 0 0 0 0 12.8" stroke="#fbbc04" />
          <path d="M5.9 22.4a12 12 0 0 0 17.9 2.6" stroke="#34a853" />
          <path d="M23.8 25A12 12 0 0 0 28 16H16.4" stroke="#4285f4" />
        </g>,
      );
    case "alerts":
      return svg(material("bell", 1, 1, 30, "#fbbc04"));
    case "keep":
      return svg(
        <>
          <path
            d="M8 1h11l7 7v20a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 6 28V3.500A2.500 2.500 0 0 1 8 1z"
            fill="#fbbc04"
          />
          <path d="M19 1l7 7h-7z" fill="#f29900" />
          <circle cx={16} cy={16} r={4.6} fill="#fff" />
          <rect x={13.5} y={21.5} width={5} height={2} fill="#fff" />
        </>,
      );
    case "maps":
      return svg(
        <>
          <path
            d="M16 1.500c5.800 0 10.400 4.500 10.400 10.300 0 3-1.300 5.300-3 7.500-2.900 3.700-5 6-6 10-.4 1.500-2.400 1.500-2.800 0-1-4-3.100-6.300-6-10-1.700-2.200-3-4.500-3-7.500C5.600 6 10.200 1.500 16 1.500z"
            fill="#34a853"
          />
          <path
            d="M16 1.500c3.200 0 6 1.400 7.900 3.600L8 19.300c-1.400-2-2.400-4.500-2.400-7.500C5.600 6 10.200 1.500 16 1.500z"
            fill="#fbbc04"
          />
          <path d="M16 1.500c2.800 0 5.300 1 7.200 2.800L10 14 7 6.600A10.400 10.400 0 0 1 16 1.500z" fill="#4285f4" />
          <path d="M7 6.600l5.500 4.600-5.800 6A11 11 0 0 1 7 6.600z" fill="#ea4335" />
          <circle cx={16} cy={11.8} r={3.9} fill="#fff" />
        </>,
      );
    case "voice":
      return svg(
        <>
          <path d="M16 1.500A13 13 0 0 1 30 15h-6a8 8 0 0 0-8-7.500z" fill="#34a853" />
          <path d="M16 1.500A13 13 0 0 1 30 15H16z" fill="#5bb974" />
          {material("call", -1, 2, 29, "#1ea885")}
        </>,
      );
    case "youtube":
      return svg(
        <>
          <rect x={1.5} y={6} width={29} height={20.5} rx={5.6} fill="#f00" />
          <path d="M13 12v8.500l7.400-4.250z" fill="#fff" />
        </>,
      );
  }
};
