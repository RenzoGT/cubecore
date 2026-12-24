import type { Locale } from "../lib/i18n";

// Local artwork: emoji flags render as the letters "BR" and "US" on Windows.
// Both flags share one 10:7 canvas and are simplified to stay legible at 30 px.
const stripe = 42 / 13;
const stars = [4.5, 9, 13.5, 18].flatMap((y, row) =>
  Array.from({ length: row % 2 ? 4 : 5 }, (_, column) => [
    (row % 2 ? 5.9 : 3.5) + column * 4.75,
    y,
  ]),
);

export function Flag({ locale }: { locale: Locale }) {
  return (
    <svg
      className="flag"
      viewBox="0 0 60 42"
      data-flag={locale === "pt-BR" ? "br" : "us"}
      aria-hidden="true"
      focusable="false"
    >
      {locale === "pt-BR" ? (
        <>
          <path fill="#009739" d="M0 0h60v42H0z" />
          <path fill="#fedd00" d="M30 5 55 21 30 37 5 21z" />
          <circle cx="30" cy="21" r="10" fill="#012169" />
          <path
            fill="none"
            stroke="#fff"
            strokeWidth="2.4"
            d="M20.6 18.4a27 27 0 0 1 18.5 6.6"
          />
        </>
      ) : (
        <>
          <path fill="#fff" d="M0 0h60v42H0z" />
          <path
            stroke="#b31942"
            strokeWidth={stripe}
            d={Array.from(
              { length: 7 },
              (_, row) => `M0 ${stripe * (row * 2 + 0.5)}h60`,
            ).join("")}
          />
          <path fill="#0a3161" d={`M0 0h26v${stripe * 7}H0z`} />
          <path
            stroke="#fff"
            strokeWidth="2.2"
            strokeLinecap="round"
            d={stars.map(([x, y]) => `M${x} ${y}h0`).join("")}
          />
        </>
      )}
    </svg>
  );
}
