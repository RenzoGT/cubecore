import assert from "node:assert/strict";
import { test } from "node:test";
import { facelets } from "../../features/learning/case.ts";
import {
  checkCatalog,
  prepareCatalogLesson,
} from "../../features/learning/catalog-case.ts";
import { safeDestination } from "../../features/web2/viewer.ts";
import {
  boundaries,
  reaches,
} from "../../../../docs/harness/proposals/learn-v1/reference.mjs";
import { lessonReply, sune } from "./catalog-fixture.mjs";

const serialized = (state) => Object.values(facelets(state)).join("");

test("WEB5-LEARN-A: both hands match every reference boundary and keep their distinct goals", () => {
  for (const [wire, locale] of [
    ["EN", "en"],
    ["PT_BR", "pt-BR"],
  ]) {
    const reply = lessonReply(wire);
    const prepared = prepareCatalogLesson(reply, sune.slug, locale);
    const content = sune.revisions[0].content;
    assert.equal(prepared.kind, "case");
    assert.equal(prepared.result.id, sune.id);
    assert.equal(prepared.result.slug, sune.slug);
    assert.equal(prepared.data.diagram.facelets, content.diagram.facelets);
    for (const [index, { playable, lesson }] of prepared.variants.entries()) {
      const reference = content.variants[index];
      const steps = playable.boundaries.map(serialized);
      assert.deepEqual(steps, boundaries(content, reference));
      assert.equal(steps[0], reference.startFacelets);
      assert.equal(playable.turns.length, 7);
      assert.equal(
        playable.turns.filter(({ label }) => label === "U2").length,
        1,
      );
      assert.equal(lesson.text.locale, locale);
      assert.equal(lesson.adjustment, index ? "U" : null);
      assert.equal(reaches(reference.goal, steps.at(-1)), true);
      assert.equal(reaches("EXACT_SOLVED", steps.at(-1)), index === 0);
      assert.notEqual(lesson.id, sune.slug);
    }
  }
});

test("WEB5-LEARN-A: malformed bindings close the player", () => {
  const invalid = [
    (lesson) => {
      lesson.id = lesson.slug;
    },
    (lesson) => {
      lesson.slug = "another-case";
    },
    (lesson) => {
      lesson.locale = "PT_BR";
    },
    (lesson) => {
      lesson.case.diagram.facelets = lesson.case.variants[1].startFacelets;
    },
    (lesson) => {
      lesson.case.variants[1].adjustment = null;
    },
    (lesson) => {
      lesson.case.variants[1].adjustment = "U U";
    },
    (lesson) => {
      lesson.case.variants[1].goal = "EXACT_SOLVED";
    },
    (lesson) => {
      lesson.case.variants[0].moveCount = 8;
    },
    (lesson) => {
      lesson.case.variants[0].groups[1].from = 3;
    },
  ];
  for (const mutate of invalid) {
    const reply = lessonReply();
    mutate(reply);
    assert.throws(() => prepareCatalogLesson(reply, sune.slug, "en"), {
      name: "LessonError",
    });
  }
});

test("WEB5-LEARN-A: withdrawal carries no playable case and guides remain path-only", () => {
  const reply = {
    __typename: "LearnWithdrawnLesson",
    id: sune.id,
    revision: 1,
    currentRevision: null,
    category: "OLL",
  };
  assert.deepEqual(prepareCatalogLesson(reply, sune.slug, "en"), {
    kind: "withdrawn",
    result: reply,
  });
  const guide = {
    ...lessonReply(),
    kind: "GUIDE",
    case: null,
    sections: [
      { title: "Guide section", body: "Guide fixture", algorithm: null },
    ],
  };
  assert.deepEqual(prepareCatalogLesson(guide, sune.slug, "en"), {
    kind: "guide",
    result: guide,
  });
});

test("WEB5-LEARN-A: a search-matched left variant keeps its card UUID and adjustment", () => {
  const reply = lessonReply();
  const left = reply.case.variants[1];
  const card = {
    id: reply.id,
    slug: reply.slug,
    revision: reply.revision,
    title: reply.title,
    category: reply.case.category,
    number: reply.case.number,
    diagram: reply.case.diagram,
    variantKey: left.key,
    algorithm: left.algorithm,
    moveCount: left.moveCount,
    adjustment: left.adjustment,
  };
  const page = {
    nodes: [card],
    pageInfo: { endCursor: "opaque", hasNextPage: true },
  };
  assert.equal(checkCatalog(page), page);
  assert.throws(() =>
    checkCatalog({ ...page, pageInfo: { ...page.pageInfo, endCursor: null } }),
  );
  assert.throws(() =>
    checkCatalog({ ...page, nodes: [{ ...card, id: card.slug }] }),
  );
});

test("WEB5-LEARN-A: sign-in resumes a canonical catalog or case address only", () => {
  assert.equal(safeDestination("/learn"), "/learn");
  assert.equal(safeDestination("/learn/333-oll-sune"), "/learn/333-oll-sune");
  assert.equal(
    safeDestination("/learn/" + "a".repeat(80)),
    "/learn/" + "a".repeat(80),
  );
  for (const bad of [
    "/learn/",
    "/learn//other",
    "/learn/a%2fb",
    "/learn/a?variant=x",
    "/learn/../training",
    "/learn/x-",
    "/learn/" + "a".repeat(81),
  ])
    assert.equal(safeDestination(bad), null, bad);
});
