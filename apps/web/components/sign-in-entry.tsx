import { LoginArtwork } from "./login-artwork";
import { Notice } from "@repo/ui/feedback";
import { LiveEntry } from "../features/web2/live-entry";
import { Brand } from "./brand";
import { LoginLanguage } from "./login-language";
import { messages } from "../lib/i18n";
import { readPreferences } from "../lib/preferences";

export async function SignInEntry() {
  const { locale } = await readPreferences();
  const copy = messages[locale];

  return (
    <div className="entry">
      <a className="cc-skip" href="#sign-in">
        {copy.skip}
      </a>
      <header className="entry-header" data-signed-out="">
        <Brand />
        <LoginLanguage locale={locale} />
      </header>
      <main className="entry-main" id="sign-in" tabIndex={-1}>
        <section className="entry-login" aria-labelledby="sign-in-title">
          <LoginArtwork />
          <LiveEntry locale={locale} />
          <div id="sign-in-status">
            <Notice
              tone="info"
              title={copy.unavailable}
              detail={copy.unavailableDetail}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
