// Icônes au trait, dessinées pour le site : même épaisseur, bouts ronds, 24 px.
import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6.5 10v9.5h11V10" />
      <path d="M10.5 19.5v-5h3v5" />
    </>
  ),
  dates: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
      <path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
      <path d="m9.5 15.2 1.8 1.8 3.4-3.6" />
    </>
  ),
  links: (
    <>
      <circle cx="7.5" cy="8" r="3" />
      <circle cx="16.5" cy="8" r="3" />
      <path d="M2.5 19c.6-3 2.5-4.5 5-4.5 1.8 0 3.3.8 4.5 2.3 1.2-1.5 2.7-2.3 4.5-2.3 2.5 0 4.4 1.5 5 4.5" />
    </>
  ),
  map: (
    <>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="12" cy="17.5" r="2.5" />
      <path d="M8.4 7 15.5 6.2M7.2 9.2l3.5 6.2M16.8 8.2l-3.5 7.2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.7 3.3-5.5 7-5.5s6.2 1.8 7 5.5" />
    </>
  ),
  groups: (
    <>
      <path d="M4 12.5V5.5A1.5 1.5 0 0 1 5.5 4h7l7.5 7.5a1.5 1.5 0 0 1 0 2.1l-5.4 5.4a1.5 1.5 0 0 1-2.1 0Z" />
      <circle cx="8.5" cy="8.5" r="1.2" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="m4.5 8 7.5 5.5L19.5 8" />
    </>
  ),
  text: <path d="M5 6.5h14M5 11h14M5 15.5h9" />,
};

export type IconName = "home" | "dates" | "links" | "map" | "profile" | "groups" | "mail" | "text";

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}
