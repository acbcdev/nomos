export type Identity = "tinta" | "trama" | "corte";

export function IdentityMark({ identity }: { identity: Identity }) {
  return (
    <svg viewBox="0 0 32 32" width="25" height="25" aria-hidden="true" focusable="false">
      {identity === "tinta" && (
        <g fill="none" stroke="currentColor">
          <circle cx="16" cy="16" r="13.2" strokeWidth="1" />
          <path d="M10.8 22.5V9.5l10.4 13v-13M8.8 9.5h2m8.4 0h4m-14.4 13h4" strokeWidth="1.7" />
          <path d="M5 16h2m18 0h2" strokeWidth="1" />
        </g>
      )}
      {identity === "trama" && (
        <g fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round">
          <path d="M7 24V10.8a4 4 0 0 1 6.8-2.8l3.6 3.6" />
          <path d="M25 8v13.2a4 4 0 0 1-6.8 2.8l-3.6-3.6" />
        </g>
      )}
      {identity === "corte" && (
        <g fill="currentColor">
          <path d="M5 25V7h5v13l-5 5ZM9 7h5.6L27 20v5h-5.6L9 12V7ZM27 7v9l-5-5V7h5Z" />
          <path d="M12 25h4v2h-4zm5 0h2v2h-2z" opacity=".78" />
        </g>
      )}
    </svg>
  );
}
