import { readFile } from "node:fs/promises";

const { lessons } = JSON.parse(
  await readFile(
    new URL(
      "../../../../docs/harness/proposals/learn-v1/fixtures.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

export const sune = lessons.find(({ slug }) => slug === "333-oll-sune");
export const antiSune = lessons.find(
  ({ slug }) => slug === "333-oll-anti-sune",
);

// Wire projection for adapter unit tests. The Chrome suite uses the real Go projection.
export function lessonReply(locale = "EN") {
  const { id, slug, kind, event, category, number } = sune;
  const { revision, reviewedAt, content } = sune.revisions[0];
  const translation = content.texts[locale];
  return {
    __typename: "LearnLesson",
    id,
    slug,
    kind,
    revision,
    reviewedAt,
    locale,
    title: translation.title,
    summary: translation.summary,
    credit: content.credit,
    case: {
      event,
      category,
      number,
      setup: content.setup,
      orientation: content.orientation,
      recognition: translation.recognition,
      grip: translation.grip,
      diagram: { ...content.diagram, alt: translation.diagramAlt },
      variants: content.variants.map((variant, index) => ({
        ...variant,
        label: translation.variants[index].label,
        fingerTip: translation.variants[index].fingerTip,
        moveCount: variant.algorithm.split(" ").length,
        groups: variant.groups.map(([from, to], group) => ({
          from,
          to,
          ...translation.variants[index].groups[group],
        })),
      })),
    },
  };
}
