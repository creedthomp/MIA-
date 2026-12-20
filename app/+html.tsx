import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";
import { WEB_FONTS_URL } from "@/theme";

// Web-only document shell. Injects the brochure webfonts — Fredoka (display)
// and Fira Sans (body), all weights — so the brand type renders in the
// browser; native loads them via @expo-google-fonts in app/_layout.tsx.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href={WEB_FONTS_URL}
          rel="stylesheet"
        />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
