export const locales = ["pt-BR", "en"] as const;
export type Locale = (typeof locales)[number];

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];
export type Preferences = { locale: Locale; theme: Theme };

/** Cookies for choices the server has not stored yet. Newer than `cc-*`. */
export const pendingCookie = {
  locale: "cc-pending-locale",
  theme: "cc-pending-theme",
} as const;

export function isLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}

export function otherLocale(locale: Locale): Locale {
  return locale === "pt-BR" ? "en" : "pt-BR";
}

export function isTheme(value: unknown): value is Theme {
  return themes.some((theme) => theme === value);
}

const en = {
  description: "Train, learn and connect with other cubers.",
  heading: "Sign in to CubeCore",
  instruction: "Sign in to access the CubeCore community and your training.",
  email: "Email address",
  password: "Password",
  signIn: "Sign in",
  unavailable: "Sign-in is currently unavailable",
  unavailableDetail:
    "Come back when sign-in is available to access your account.",
  language: "Language",
  switchLanguage: "Switch language to Portuguese",
  languageError: "Could not change the language. Try again.",
  settings: "Settings",
  close: "Close",
  appearance: "Appearance",
  system: "System",
  light: "Light",
  dark: "Dark",
  systemHint: "System follows this device’s appearance.",
  skip: "Skip to content",
};

const ptBR: typeof en = {
  description: "Treine, aprenda e se conecte com outros cubistas.",
  heading: "Entre no CubeCore",
  instruction:
    "Faça login para acessar a comunidade do CubeCore e seus treinos.",
  email: "Endereço de e-mail",
  password: "Senha",
  signIn: "Entrar",
  unavailable: "O login está indisponível no momento",
  unavailableDetail:
    "Volte quando o login estiver disponível para acessar sua conta.",
  language: "Idioma",
  switchLanguage: "Mudar idioma para inglês",
  languageError: "Não foi possível mudar o idioma. Tente novamente.",
  settings: "Configurações",
  close: "Fechar",
  appearance: "Aparência",
  system: "Sistema",
  light: "Claro",
  dark: "Escuro",
  systemHint: "Sistema acompanha a aparência deste aparelho.",
  skip: "Pular para o conteúdo",
};

export const messages = { "pt-BR": ptBR, en };
