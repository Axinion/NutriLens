import { Leaf } from 'lucide-react';

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-icon">
        <Leaf size={23} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <span>
        Nutri<span className="brand-light">Lens</span>
        <span className="brand-dot">.</span>
      </span>
    </span>
  );
}

export function BotanicalArt() {
  return (
    <svg
      className="botanical-art"
      viewBox="0 0 300 240"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        cx="166"
        cy="210"
        rx="101"
        ry="13"
        fill="currentColor"
        opacity=".07"
      />
      <circle cx="166" cy="120" r="93" fill="var(--art-plate)" />
      <circle
        cx="166"
        cy="120"
        r="73"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity=".13"
      />
      <path
        d="M107 181c32-36 56-79 69-129"
        stroke="var(--primary)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M140 140c-37-1-57-27-46-46 29 0 49 17 46 46Z"
        fill="var(--art-leaf)"
      />
      <path
        d="M152 118c-29-16-38-47-22-60 26 9 34 33 22 60Z"
        fill="var(--primary)"
        opacity=".8"
      />
      <path
        d="M158 104c34 1 58-18 56-39-29-6-52 12-56 39Z"
        fill="var(--art-leaf)"
      />
      <path
        d="M139 146c37 9 69-4 71-26-29-14-57-1-71 26Z"
        fill="var(--primary)"
        opacity=".85"
      />
      <path
        d="M119 169c-30-4-49-21-44-40 26-1 46 18 44 40Z"
        fill="var(--primary)"
        opacity=".7"
      />
      <circle cx="214" cy="172" r="16" fill="var(--art-fruit)" />
      <circle cx="235" cy="155" r="11" fill="var(--art-fruit)" opacity=".65" />
      <path
        d="m57 76 5-9m-1 15-10-3m184-43 3 7m-7-3 10-1"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".5"
      />
      <path
        d="M53 117c-13 10-14 57-3 69m-1-53 12-5m-13 22 14-4"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity=".22"
      />
    </svg>
  );
}
