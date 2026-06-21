(function initAtlasCore(root, factory) {
  const core = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = core;
  }

  root.AtlasCore = core;
})(typeof globalThis !== "undefined" ? globalThis : window, function createAtlasCore() {
  const limits = {
    maxImageBytes: 20 * 1024 * 1024,
    maxJsonBytes: 2 * 1024 * 1024,
    maxImageSide: 8192,
    maxCategories: 250,
    maxCategoryLength: 80,
    maxSpriteCount: 10000,
  };

  const imageExtensions = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
  const jsonExtensions = [".json"];
  const configExtensions = [".txt"];

  /**
   * Checks whether a file name uses one of the allowed extensions.
   * @param {{name?: string} | null | undefined} file - File-like object from an upload input.
   * @param {string[]} extensions - Allowed extensions including the leading dot.
   * @returns {boolean} True when the file name ends with an allowed extension.
   */
  function _hasAllowedExtension(file, extensions) {
    const name = String(file?.name || "").toLowerCase();
    return extensions.some((extension) => name.endsWith(extension));
  }

  /**
   * Validates image upload metadata before the browser tries to decode it.
   * @param {{name?: string, type?: string, size: number} | null | undefined} file - Browser File metadata.
   * @returns {{ok: boolean, error?: string}} Validation result.
   */
  function validateImageFile(file) {
    if (!file) return { ok: false, error: "No image file selected." };

    const hasImageType = String(file.type || "").startsWith("image/");
    if (!hasImageType || !_hasAllowedExtension(file, imageExtensions)) {
      return { ok: false, error: "Please choose a PNG, JPG, WebP, or GIF image file." };
    }

    if (file.size > limits.maxImageBytes) {
      return { ok: false, error: "Image is too large. Maximum size is 20 MB." };
    }

    return { ok: true };
  }

  /**
   * Validates atlas JSON file metadata.
   * @param {{name?: string, type?: string, size: number} | null | undefined} file - Browser File metadata.
   * @returns {{ok: boolean, error?: string}} Validation result.
   */
  function validateJsonFile(file) {
    if (!file) return { ok: false, error: "No JSON file selected." };

    const isJsonType = file.type === "application/json" || file.type === "";
    if (!isJsonType || !_hasAllowedExtension(file, jsonExtensions)) {
      return { ok: false, error: "Please choose a .json file." };
    }

    if (file.size > limits.maxJsonBytes) {
      return { ok: false, error: "JSON file is too large. Maximum size is 2 MB." };
    }

    return { ok: true };
  }

  /**
   * Validates category config metadata; category config is intentionally text-only.
   * @param {{name?: string, type?: string, size: number} | null | undefined} file - Browser File metadata.
   * @returns {{ok: boolean, error?: string}} Validation result.
   */
  function validateConfigFile(file) {
    if (!file) return { ok: false, error: "No category config file selected." };

    const allowedTypes = ["", "text/plain"];
    if (!allowedTypes.includes(file.type) || !_hasAllowedExtension(file, configExtensions)) {
      return { ok: false, error: "Please choose a .txt category config file." };
    }

    if (file.size > limits.maxJsonBytes) {
      return { ok: false, error: "Category config file is too large. Maximum size is 2 MB." };
    }

    return { ok: true };
  }

  /**
   * Adds a trimmed category to a Set while enforcing app limits.
   * @param {Set<string>} categories - Mutable category set to update.
   * @param {unknown} value - Category value from user input or imported files.
   * @returns {boolean} True when the category was accepted.
   */
  function addCategory(categories, value) {
    const normalized = String(value || "").trim();

    if (!normalized || normalized.length > limits.maxCategoryLength || categories.size >= limits.maxCategories) {
      return false;
    }

    categories.add(normalized);
    return true;
  }

  /**
   * Converts a raw sprite-like object into the internal sprite shape.
   * @param {unknown} sprite - Parsed JSON value that might be a sprite.
   * @returns {null | {id: string, x: number, y: number, w: number, h: number, description: string, category: string}} Normalized sprite or null.
   */
  function _normalizeSprite(sprite) {
    if (!sprite || typeof sprite !== "object") return null;

    const required = ["id", "x", "y", "w", "h"];
    const hasRequired = required.every((key) => sprite[key] !== undefined && sprite[key] !== null);
    if (!hasRequired) return null;

    const x = Number(sprite.x);
    const y = Number(sprite.y);
    const w = Number(sprite.w);
    const h = Number(sprite.h);

    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0) {
      return null;
    }

    return {
      id: String(sprite.id),
      x,
      y,
      w,
      h,
      description: sprite.description ? String(sprite.description) : "",
      category: sprite.category ? String(sprite.category) : "",
    };
  }

  /**
   * Normalizes supported atlas document shapes into { image, objects }.
   * @param {unknown} parsed - Parsed atlas JSON value.
   * @returns {null | {image: string, objects: unknown[]}} Normalized atlas document or null.
   */
  function _normalizeAtlasDocument(parsed) {
    if (Array.isArray(parsed)) {
      return { image: "", objects: parsed };
    }

    if (parsed && typeof parsed === "object" && Array.isArray(parsed.objects)) {
      return {
        image: parsed.image ? String(parsed.image) : "",
        objects: parsed.objects,
      };
    }

    return null;
  }

  /**
   * Parses atlas JSON and returns normalized sprites plus the optional image name.
   * @param {string} rawJson - Raw atlas JSON text.
   * @returns {{ok: true, image: string, sprites: Array<object>} | {ok: false, error: string}} Parse result.
   */
  function parseAtlasJson(rawJson) {
    let parsed;

    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return { ok: false, error: "JSON could not be parsed." };
    }

    const atlas = _normalizeAtlasDocument(parsed);

    if (!atlas) {
      return { ok: false, error: "Atlas JSON must be an object with an objects array." };
    }

    if (atlas.objects.length > limits.maxSpriteCount) {
      return { ok: false, error: `Atlas JSON contains too many sprites. Maximum is ${limits.maxSpriteCount}.` };
    }

    const sprites = atlas.objects.map(_normalizeSprite).filter(Boolean);
    if (sprites.length === 0) {
      return { ok: false, error: "No valid sprites were found in the JSON." };
    }

    return { ok: true, image: atlas.image, sprites };
  }

  /**
   * Parses one-category-per-line text config into category names.
   * @param {string} rawText - Raw text file content.
   * @returns {{ok: true, categories: string[]} | {ok: false, error: string}} Parse result.
   */
  function parseCategoryConfig(rawText) {
    const categories = String(rawText || "")
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (categories.length === 0) {
      return { ok: false, error: "No categories found in config. Use one category per line." };
    }

    return { ok: true, categories };
  }

  /**
   * Serializes an internal sprite while omitting empty optional fields.
   * @param {{id: string, x: number, y: number, w: number, h: number, description?: string, category?: string}} sprite - Internal sprite.
   * @returns {{id: string, x: number, y: number, w: number, h: number, description?: string, category?: string}} Export object.
   */
  function spriteToJson(sprite) {
    const output = {
      id: sprite.id,
      x: sprite.x,
      y: sprite.y,
      w: sprite.w,
      h: sprite.h,
    };

    if (sprite.description) output.description = sprite.description;
    if (sprite.category) output.category = sprite.category;
    return output;
  }

  /**
   * Builds the exported atlas document.
   * @param {string} imageName - Source image file name.
   * @param {Array<object>} sprites - Internal sprite list.
   * @returns {{image: string, objects: Array<object>}} Export atlas document.
   */
  function atlasToJson(imageName, sprites) {
    return {
      image: imageName || "",
      objects: sprites.map(spriteToJson),
    };
  }

  /**
   * Uses the image basename as the default JSON download filename.
   * @param {string} imageName - Source image file name or path.
   * @returns {string} Download file name ending in .json.
   */
  function jsonFileNameForImage(imageName) {
    const fallback = "sprite-atlas";
    const cleanName = String(imageName || "").split(/[\\/]/).pop().trim();
    const baseName = cleanName.replace(/\.[^.]+$/, "") || fallback;
    return `${baseName}.json`;
  }

  return {
    addCategory,
    atlasToJson,
    limits,
    parseAtlasJson,
    parseCategoryConfig,
    jsonFileNameForImage,
    spriteToJson,
    validateImageFile,
    validateConfigFile,
    validateJsonFile,
  };
});
