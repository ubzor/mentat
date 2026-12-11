import { cookies, headers } from "next/headers";
import type { Metadata } from "next";
import "./globals.css";
import { LocaleProvider } from "@/components/locale-provider";
import { ThemeProvider } from "@/components/theme-provider";
import type { Locale } from "@/lib/translations";

export const metadata: Metadata = {
  title: "Mentat",
  description: "Mentat — tasks, money and food",
};

function isLocale(value: string | undefined): value is Locale {
  return value === "ru" || value === "en";
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let locale: Locale = "ru";
  try {
    const store = await cookies();
    const fromCookie = store.get("mentat_locale")?.value;
    if (isLocale(fromCookie)) {
      locale = fromCookie;
    } else {
      // Auto-detect on first visit from the Accept-Language header.
      const accept = (await headers()).get("accept-language") ?? "";
      locale = /^en/i.test(accept) ? "en" : "ru";
    }
  } catch {
    locale = "ru";
  }

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* Applies the stored theme choice before first paint (no FOUC);
            without a choice the CSS follows prefers-color-scheme. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("mentat_theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`,
          }}
        />
      </head>
      <body>
        <LocaleProvider initialLocale={locale}>
          <ThemeProvider>{children}</ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
