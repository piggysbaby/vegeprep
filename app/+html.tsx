import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Custom HTML document shell for Expo Web / Vercel PWA.
 * Adds Apple Touch Icon, Web App Manifest, sage theme color, and smooth
 * GPU-accelerated CSS transitions & glassmorphism micro-interactions.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <title>vegeprep — Vegetarian Meal Planner & Smart Groceries</title>
        <meta
          name="description"
          content="100% vegetarian meal planning, batch cooking with leftovers, Coles AU smart grocery lists, and AI fridge scanning."
        />
        <meta name="theme-color" content="#2D6A4F" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="vegeprep" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />
        <link rel="manifest" href="/manifest.json" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              :root {
                color-scheme: light;
              }
              html, body {
                background-color: #FAF9F6;
                color: #1E201D;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
                overscroll-behavior-y: none;
              }
              /* Smooth editorial hover elevation & press physics on web */
              [role="button"], button, a {
                transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
                            box-shadow 260ms cubic-bezier(0.22, 1, 0.36, 1),
                            background-color 200ms ease,
                            border-color 200ms ease,
                            opacity 180ms ease;
                -webkit-tap-highlight-color: transparent;
              }
              @media (hover: hover) {
                [role="button"]:hover {
                  transform: translateY(-1px);
                }
              }
              [role="button"]:active {
                transform: scale(0.975);
              }
              img {
                transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease;
              }
              /* Subtle custom scrollbars for warm alabaster aesthetic */
              ::-webkit-scrollbar {
                width: 6px;
                height: 6px;
              }
              ::-webkit-scrollbar-track {
                background: transparent;
              }
              ::-webkit-scrollbar-thumb {
                background: rgba(45, 106, 79, 0.22);
                border-radius: 999px;
              }
              /* AI Fridge Scan shimmer & laser pulse */
              @keyframes vegeprepPulseGlow {
                0%, 100% { box-shadow: 0 0 0 0 rgba(45, 106, 79, 0.35); }
                50% { box-shadow: 0 0 0 12px rgba(45, 106, 79, 0); }
              }
              @keyframes vegeprepFloat {
                0%, 100% { transform: translateY(0px); }
                50% { transform: translateY(-4px); }
              }
              .vegeprep-glass {
                backdrop-filter: blur(18px) saturate(160%);
                -webkit-backdrop-filter: blur(18px) saturate(160%);
              }
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
