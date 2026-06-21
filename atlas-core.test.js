const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./atlas-core");

function file(name, type, size) {
  return { name, type, size };
}

test("image validation accepts known image files", () => {
  assert.equal(core.validateImageFile(file("atlas.PNG", "image/png", 1024)).ok, true);
});

test("image validation rejects MIME and extension mismatches", () => {
  assert.equal(core.validateImageFile(file("atlas.txt", "image/png", 1024)).ok, false);
  assert.equal(core.validateImageFile(file("atlas.png", "text/plain", 1024)).ok, false);
});

test("image validation rejects oversized files", () => {
  const result = core.validateImageFile(file("atlas.png", "image/png", core.limits.maxImageBytes + 1));
  assert.equal(result.ok, false);
  assert.match(result.error, /too large/);
});

test("json validation accepts browser-provided empty MIME type", () => {
  assert.equal(core.validateJsonFile(file("atlas.json", "", 512)).ok, true);
});

test("json validation rejects non-json extensions and oversized files", () => {
  assert.equal(core.validateJsonFile(file("atlas.txt", "application/json", 512)).ok, false);
  assert.equal(core.validateJsonFile(file("atlas.json", "application/json", core.limits.maxJsonBytes + 1)).ok, false);
});

test("category config validation accepts only plain text files", () => {
  assert.equal(core.validateConfigFile(file("categories.txt", "text/plain", 512)).ok, true);
});

test("category config validation rejects unsupported files", () => {
  assert.equal(core.validateConfigFile(file("categories.json", "application/json", 512)).ok, false);
  assert.equal(core.validateConfigFile(file("categories.csv", "text/csv", 512)).ok, false);
  assert.equal(core.validateConfigFile(file("categories.png", "image/png", 512)).ok, false);
  assert.equal(core.validateConfigFile(file("categories.txt", "text/plain", core.limits.maxJsonBytes + 1)).ok, false);
});

test("atlas parser accepts object format and keeps optional fields optional", () => {
  const result = core.parseAtlasJson(
    JSON.stringify({ image: "bathroom.png", objects: [{ id: "toilet_01", x: 64, y: 32, w: 16, h: 16 }] }),
  );

  assert.equal(result.ok, true);
  assert.equal(result.image, "bathroom.png");
  assert.deepEqual(result.sprites[0], {
    id: "toilet_01",
    x: 64,
    y: 32,
    w: 16,
    h: 16,
    description: "",
    category: "",
  });
  assert.deepEqual(core.spriteToJson(result.sprites[0]), { id: "toilet_01", x: 64, y: 32, w: 16, h: 16 });
});

test("atlas parser still accepts legacy array format", () => {
  const result = core.parseAtlasJson(JSON.stringify([{ id: "legacy", x: 0, y: 0, w: 16, h: 16 }]));

  assert.equal(result.ok, true);
  assert.equal(result.image, "");
  assert.equal(result.sprites[0].id, "legacy");
});

test("atlas parser rejects invalid JSON shape and invalid dimensions", () => {
  assert.equal(core.parseAtlasJson("{}").ok, false);
  assert.equal(core.parseAtlasJson(JSON.stringify([{ id: "bad", x: 0, y: 0, w: 0, h: 16 }])).ok, false);
  assert.equal(core.parseAtlasJson(JSON.stringify([{ id: "bad", x: -1, y: 0, w: 16, h: 16 }])).ok, false);
});

test("atlas parser enforces sprite count limit", () => {
  const raw = JSON.stringify({
    image: "too-many.png",
    objects: new Array(core.limits.maxSpriteCount + 1).fill({ id: "x", x: 0, y: 0, w: 1, h: 1 }),
  });
  assert.equal(core.parseAtlasJson(raw).ok, false);
});

test("atlas exporter writes image plus objects", () => {
  const atlas = core.atlasToJson("bathroom.png", [{ id: "tub", x: 0, y: 64, w: 32, h: 16, description: "", category: "" }]);

  assert.deepEqual(atlas, {
    image: "bathroom.png",
    objects: [{ id: "tub", x: 0, y: 64, w: 32, h: 16 }],
  });
});

test("json filename defaults to the image basename", () => {
  assert.equal(core.jsonFileNameForImage("bathroom.png"), "bathroom.json");
  assert.equal(core.jsonFileNameForImage("tiles.final.v2.webp"), "tiles.final.v2.json");
  assert.equal(core.jsonFileNameForImage(""), "sprite-atlas.json");
});

test("category config parser supports one category per line", () => {
  assert.deepEqual(core.parseCategoryConfig("bathroom\nlivingroom", "categories.txt").categories, ["bathroom", "livingroom"]);
  assert.deepEqual(core.parseCategoryConfig(" bathroom \r\n livingroom ", "categories.txt").categories, ["bathroom", "livingroom"]);
});

test("category config parser rejects empty config", () => {
  assert.equal(core.parseCategoryConfig(" \n ", "categories.txt").ok, false);
});

test("category insertion trims values and enforces caps", () => {
  const categories = new Set();

  assert.equal(core.addCategory(categories, " bathroom "), true);
  assert.equal(categories.has("bathroom"), true);
  assert.equal(core.addCategory(categories, ""), false);
  assert.equal(core.addCategory(categories, "x".repeat(core.limits.maxCategoryLength + 1)), false);

  const full = new Set(Array.from({ length: core.limits.maxCategories }, (_, index) => `cat_${index}`));
  assert.equal(core.addCategory(full, "overflow"), false);
});
