import { Button } from "@repo/ui/button";
import { Notice } from "@repo/ui/feedback";
import { TextField } from "@repo/ui/text-field";
import { Brand } from "./brand";
import { Preferences } from "./preferences";
import { messages } from "../lib/i18n";
import { readPreferences } from "../lib/preferences";

export async function SignInEntry() {
  const { locale, theme } = await readPreferences();
  const copy = messages[locale];

  return (
    <div className="entry">
      <a className="cc-skip" href="#sign-in">
        {copy.skip}
      </a>
      <header className="entry-header">
        <Brand />
        <Preferences locale={locale} theme={theme} />
      </header>
      <main className="entry-main" id="sign-in" tabIndex={-1}>
        <div className="entry-intro">
          <span className="entry-cube" aria-hidden="true" />
          <p>{copy.description}</p>
        </div>
        <section className="entry-login" aria-labelledby="sign-in-title">
          <div>
            <h1 id="sign-in-title">{copy.heading}</h1>
            <p className="entry-instruction">{copy.instruction}</p>
          </div>
          <form
            aria-labelledby="sign-in-title"
            aria-describedby="sign-in-status"
          >
            <fieldset disabled>
              <TextField
                label={copy.email}
                type="email"
                autoComplete="username"
              />
              <TextField
                label={copy.password}
                type="password"
                autoComplete="current-password"
              />
              <Button type="submit">{copy.signIn}</Button>
            </fieldset>
          </form>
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
