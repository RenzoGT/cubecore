import type { Locale } from "../../lib/i18n.ts";
import { LessonError, parseMoves, prepareLesson } from "./case.ts";
import type { Lesson, LessonGoal } from "./contract.ts";
import type {
  LearnAlgorithmsData,
  LearnCategory,
  LearnLessonData,
  LearnLocale,
  RecognitionDiagram,
} from "./generated/catalog.ts";

export type CatalogPage = LearnAlgorithmsData["learnAlgorithms"];
export type CaseCard = CatalogPage["nodes"][number];
type LessonResult = NonNullable<LearnLessonData["learnLesson"]>;
export type CatalogLesson = Extract<
  LessonResult,
  { __typename: "LearnLesson" }
>;
export type CatalogCase = NonNullable<CatalogLesson["case"]>;
export type CatalogVariant = CatalogCase["variants"][number];
export type WithdrawnLesson = Extract<
  LessonResult,
  { __typename: "LearnWithdrawnLesson" }
>;

export const categories: readonly LearnCategory[] = [
  "BEGINNER",
  "CROSS",
  "F2L",
  "OLL",
  "PLL",
];
export const wireLocale = (locale: Locale): LearnLocale =>
  locale === "pt-BR" ? "PT_BR" : "EN";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const variantKey = /^[a-z0-9-]{1,40}$/u;
const text = (value: unknown): value is string =>
  typeof value === "string" && !!value.trim();
const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

export function isLessonSlug(value: string) {
  return (
    typeof value === "string" &&
    value.length <= 80 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value)
  );
}

function checkDiagram(diagram: RecognitionDiagram) {
  if (
    !text(diagram.alt) ||
    !/^[URFDLB]{54}$/u.test(diagram.facelets) ||
    (diagram.kind !== "LAST_LAYER" && diagram.kind !== "FULL_CUBE")
  )
    throw new LessonError("recognition diagram");
}

export function checkCatalog(page: CatalogPage): CatalogPage {
  if (
    !Array.isArray(page.nodes) ||
    typeof page.pageInfo.hasNextPage !== "boolean" ||
    (page.pageInfo.hasNextPage && !text(page.pageInfo.endCursor))
  )
    throw new LessonError("catalog page");
  for (const card of page.nodes) {
    if (
      !uuid.test(card.id) ||
      !isLessonSlug(card.slug) ||
      !positive(card.revision) ||
      !categories.includes(card.category) ||
      !text(card.title) ||
      (card.number !== null && !positive(card.number)) ||
      !variantKey.test(card.variantKey) ||
      parseMoves(card.algorithm).length !== card.moveCount
    )
      throw new LessonError("catalog card");
    if (card.adjustment !== null) parseMoves(card.adjustment);
    checkDiagram(card.diagram);
  }
  return page;
}

export function prepareCatalogVariant(
  source: CatalogLesson,
  data: CatalogCase,
  variant: CatalogVariant,
  locale: Locale,
  category: string,
) {
  const { orientation } = data;
  if (
    data.event !== "333" ||
    orientation.up !== "U" ||
    orientation.front !== "F" ||
    orientation.upColor !== "YELLOW" ||
    orientation.frontColor !== "ORANGE"
  )
    throw new LessonError("catalog orientation");
  const goals: Record<CatalogVariant["goal"], LessonGoal> = {
    EXACT_SOLVED: "exact-solved",
    LAST_LAYER_ORIENTED: "last-layer-oriented",
  };
  if (
    !variantKey.test(variant.key) ||
    !text(variant.label) ||
    !text(variant.startFacelets) ||
    !Object.hasOwn(goals, variant.goal) ||
    parseMoves(variant.algorithm).length !== variant.moveCount
  )
    throw new LessonError("catalog variant");

  const lesson: Lesson = {
    id: source.id,
    revision: source.revision,
    variant: variant.key,
    event: data.event,
    puzzle: "3x3x3",
    setup: data.setup,
    recognitionFacelets: data.diagram.facelets,
    adjustment: variant.adjustment,
    startFacelets: variant.startFacelets,
    solution: variant.algorithm,
    goal: goals[variant.goal],
    orientation: { up: orientation.up, front: orientation.front },
    steps: variant.groups.map(({ from, to }) => [from, to]),
    text: {
      locale,
      category,
      title: source.title,
      summary: source.summary,
      grip: data.grip,
      recognition: data.recognition,
      steps: variant.groups.map(({ title, body }) => ({ title, body })),
    },
  };
  return { lesson, playable: prepareLesson(lesson), variant };
}

export function prepareCatalogLesson(
  result: LessonResult,
  slug: string,
  locale: Locale,
) {
  if (!uuid.test(result.id) || !positive(result.revision))
    throw new LessonError("catalog identity");
  if (result.__typename === "LearnWithdrawnLesson")
    return { kind: "withdrawn" as const, result };
  if (
    result.__typename !== "LearnLesson" ||
    result.slug !== slug ||
    result.locale !== wireLocale(locale)
  )
    throw new LessonError("catalog address or locale");
  if (result.kind === "GUIDE") {
    if (
      !text(result.title) ||
      !text(result.summary) ||
      !text(result.credit.author) ||
      !text(result.credit.license) ||
      !Number.isFinite(Date.parse(result.reviewedAt)) ||
      !result.sections.length
    )
      throw new LessonError("catalog guide");
    return { kind: "guide" as const, result };
  }
  const data = result.case;
  if (
    result.kind !== "CASE" ||
    !data ||
    !categories.includes(data.category) ||
    (data.number !== null && !positive(data.number)) ||
    !data.variants.length ||
    !text(result.title) ||
    !text(result.summary) ||
    !text(data.grip) ||
    !text(data.recognition) ||
    !text(result.credit.author) ||
    !text(result.credit.license) ||
    !Number.isFinite(Date.parse(result.reviewedAt)) ||
    new Set(data.variants.map(({ key }) => key)).size !== data.variants.length
  )
    throw new LessonError("catalog case");
  checkDiagram(data.diagram);
  return {
    kind: "case" as const,
    result,
    data,
    variants: data.variants.map((variant) =>
      prepareCatalogVariant(result, data, variant, locale, data.category),
    ),
  };
}

export type PreparedCase = Extract<
  ReturnType<typeof prepareCatalogLesson>,
  { kind: "case" }
>;
