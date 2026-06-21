(() => {
const imageInput = document.querySelector("#imageInput");
const jsonInput = document.querySelector("#jsonInput");
const configInput = document.querySelector("#configInput");
const gridSizeInput = document.querySelector("#gridSize");
const canvas = document.querySelector("#atlasCanvas");
const ctx = canvas.getContext("2d");
const dropZone = document.querySelector("#dropZone");
const emptyState = document.querySelector("#emptyState");
const openHelp = document.querySelector("#openHelp");
const closeHelp = document.querySelector("#closeHelp");
const helpOverlay = document.querySelector("#helpOverlay");
const dontShowHelp = document.querySelector("#dontShowHelp");
const imageInfo = document.querySelector("#imageInfo");
const zoomOut = document.querySelector("#zoomOut");
const zoomIn = document.querySelector("#zoomIn");
const zoomReset = document.querySelector("#zoomReset");
const zoomLabel = document.querySelector("#zoomLabel");
const formTitle = document.querySelector("#formTitle");
const coords = document.querySelector("#coords");
const spriteId = document.querySelector("#spriteId");
const description = document.querySelector("#description");
const category = document.querySelector("#category");
const newCategoryLabel = document.querySelector("#newCategoryLabel");
const newCategory = document.querySelector("#newCategory");
const saveSprite = document.querySelector("#saveSprite");
const clearSelection = document.querySelector("#clearSelection");
const spriteList = document.querySelector("#spriteList");
const jsonOutput = document.querySelector("#jsonOutput");
const importJson = document.querySelector("#importJson");
const downloadJson = document.querySelector("#downloadJson");
const core = window.AtlasCore;

const image = new Image();
const sprites = [];
const categories = new Set(["bathroom", "furniture", "decor", "item"]);
const zoomLevels = [0.5, 1, 2, 3, 4, 6, 8];

let selection = null;
let draft = null;
let isDragging = false;
let dragStart = null;
let editingIndex = -1;
let zoomIndex = 1;
let imageName = "";

/**
 * Returns the active snap grid size in atlas pixels.
 * @returns {number} Selected grid size.
 */
function gridSize() {
  return Number(gridSizeInput.value);
}

/**
 * Snaps a coordinate to the nearest grid line.
 * @param {number} value - Raw atlas-space coordinate.
 * @returns {number} Snapped atlas-space coordinate.
 */
function snap(value) {
  return Math.round(value / gridSize()) * gridSize();
}

/**
 * Keeps a number inside an inclusive range.
 * @param {number} value - Value to clamp.
 * @param {number} min - Minimum allowed value.
 * @param {number} max - Maximum allowed value.
 * @returns {number} Clamped value.
 */
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Light pre-filter for drag-and-drop image candidates before full validation.
 * @param {File | {name?: string, type?: string} | null | undefined} file - Dropped file candidate.
 * @returns {boolean} True when the file looks like a supported image.
 */
function isSupportedImageDrop(file) {
  return /\.(png|jpe?g|webp|gif)$/i.test(file?.name || "") || String(file?.type || "").startsWith("image/");
}

/**
 * Returns the file name part of a possibly path-like atlas image reference.
 * @param {string} value - Image reference from atlas JSON.
 * @returns {string} Base file name.
 */
function baseFileName(value) {
  return String(value || "").split(/[\\/]/).pop();
}

/**
 * Displays user-facing validation and parsing errors.
 * @param {string} message - Error message to show.
 * @returns {void}
 */
function showError(message) {
  alert(message);
}

/**
 * Validates an image file and reports the first failure to the user.
 * @param {File | null | undefined} file - File from upload or drag-and-drop.
 * @returns {boolean} True when the file passes validation.
 */
function validateImageFile(file) {
  const result = core.validateImageFile(file);
  if (!result.ok) showError(result.error);
  return result.ok;
}

/**
 * Validates an atlas JSON file and reports the first failure to the user.
 * @param {File | null | undefined} file - File from the atlas JSON input.
 * @returns {boolean} True when the file passes validation.
 */
function validateJsonFile(file) {
  const result = core.validateJsonFile(file);
  if (!result.ok) showError(result.error);
  return result.ok;
}

/**
 * Validates a line-based category config text file.
 * @param {File | null | undefined} file - File from the category config input.
 * @returns {boolean} True when the file passes validation.
 */
function validateConfigFile(file) {
  const result = core.validateConfigFile(file);
  if (!result.ok) showError(result.error);
  return result.ok;
}

/**
 * Adds one category option to the dropdown backing set.
 * @param {unknown} value - Category value from user input or import.
 * @returns {boolean} True when the category was accepted.
 */
function addCategory(value) {
  return core.addCategory(categories, value);
}

/**
 * Reads a boolean preference from localStorage.
 * @param {string} key - Storage key to read.
 * @returns {boolean} True when the stored value is exactly "true".
 */
function readPreference(key) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

/**
 * Writes a boolean preference to localStorage.
 * @param {string} key - Storage key to write.
 * @param {boolean} value - Boolean value to persist.
 * @returns {void}
 */
function writePreference(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignored: storage can be disabled for local files or private browsing.
  }
}

/**
 * Opens or closes the help overlay.
 * @param {boolean} isOpen - True to show the overlay, false to hide it.
 * @returns {void}
 */
function setHelpOpen(isOpen) {
  if (isOpen) {
    dontShowHelp.checked = readPreference("spriteAtlasEditor.hideHelp");
  } else {
    writePreference("spriteAtlasEditor.hideHelp", dontShowHelp.checked);
  }

  helpOverlay.classList.toggle("hidden", !isOpen);
}

/**
 * Returns the currently selected visual zoom factor.
 * @returns {number} Zoom multiplier used for CSS display size.
 */
function currentZoom() {
  return zoomLevels[zoomIndex];
}

/**
 * Applies the visual zoom without changing canvas pixel coordinates.
 * @returns {void}
 */
function updateZoom() {
  const zoom = currentZoom();

  zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  zoomOut.disabled = zoomIndex === 0;
  zoomIn.disabled = zoomIndex === zoomLevels.length - 1;

  if (canvas.width && canvas.height) {
    canvas.style.width = `${canvas.width * zoom}px`;
    canvas.style.height = `${canvas.height * zoom}px`;
  }
}

/**
 * Converts a pointer event into unscaled atlas pixel coordinates.
 * @param {PointerEvent} event - Pointer event from the canvas.
 * @returns {{x: number, y: number}} Atlas-space point.
 */
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: clamp((event.clientX - rect.left) * scaleX, 0, canvas.width),
    y: clamp((event.clientY - rect.top) * scaleY, 0, canvas.height),
  };
}

/**
 * Builds a snapped rectangle from two atlas-space points.
 * @param {{x: number, y: number}} a - Drag start point.
 * @param {{x: number, y: number}} b - Current or final drag point.
 * @returns {{x: number, y: number, w: number, h: number}} Snapped rectangle.
 */
function rectFromPoints(a, b) {
  const x1 = clamp(snap(a.x), 0, canvas.width);
  const y1 = clamp(snap(a.y), 0, canvas.height);
  const x2 = clamp(snap(b.x), 0, canvas.width);
  const y2 = clamp(snap(b.y), 0, canvas.height);

  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

/**
 * Checks whether a rectangle is large enough for the active grid.
 * @param {null | {w: number, h: number}} rect - Rectangle to validate.
 * @returns {boolean} True when the rectangle can be saved or previewed.
 */
function isValidRect(rect) {
  return rect && rect.w >= gridSize() && rect.h >= gridSize();
}

/**
 * Draws a highlighted sprite or draft rectangle.
 * @param {{x: number, y: number, w: number, h: number}} rect - Rectangle in atlas pixels.
 * @param {string} color - Stroke color.
 * @param {string} fill - Fill color.
 * @param {number} [lineWidth=1] - Stroke width.
 * @returns {void}
 */
function drawRect(rect, color, fill, lineWidth = 1) {
  ctx.save();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.fillStyle = fill;
  ctx.fillRect(rect.x + 0.5, rect.y + 0.5, rect.w, rect.h);
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w, rect.h);
  ctx.restore();
}

/**
 * Draws the active grid over the atlas image.
 * @returns {void}
 */
function drawGrid() {
  const size = gridSize();
  ctx.save();
  ctx.strokeStyle = "rgb(92 200 255 / 0.28)";
  ctx.lineWidth = 1;

  for (let x = 0; x <= canvas.width; x += size) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, canvas.height);
    ctx.stroke();
  }

  for (let y = 0; y <= canvas.height; y += size) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(canvas.width, y + 0.5);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Redraws the full canvas: image, grid, saved sprites, selection, and draft.
 * @returns {void}
 */
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (image.src) {
    ctx.drawImage(image, 0, 0);
    drawGrid();
  }

  sprites.forEach((sprite, index) => {
    const isEditing = index === editingIndex;
    drawRect(
      sprite,
      isEditing ? "#ffcf5a" : "#7fd96b",
      isEditing ? "rgb(255 207 90 / 0.24)" : "rgb(127 217 107 / 0.18)",
      isEditing ? 2 : 1,
    );
  });

  if (selection) {
    drawRect(selection, "#5cc8ff", "rgb(92 200 255 / 0.20)", 2);
  }

  if (isValidRect(draft)) {
    drawRect(draft, "#ffffff", "rgb(255 255 255 / 0.14)");
  }
}

/**
 * Fills form controls from a sprite or resets them for a new sprite.
 * @param {null | {id?: string, description?: string, category?: string}} sprite - Sprite being edited, or null.
 * @returns {void}
 */
function fillForm(sprite) {
  spriteId.value = sprite?.id || "";
  description.value = sprite?.description || "";
  newCategory.value = "";
  const selectedCategory = sprite?.category || "";

  if (selectedCategory && !categories.has(selectedCategory)) {
    categories.add(selectedCategory);
    updateCategoryOptions(selectedCategory);
  } else {
    updateCategoryOptions(selectedCategory);
  }
}

/**
 * Updates the coordinate readout and form button enabled state.
 * @returns {void}
 */
function updateCoords() {
  if (!selection) {
    coords.textContent = "No rectangle selected.";
    saveSprite.disabled = true;
    clearSelection.disabled = editingIndex < 0;
    return;
  }

  coords.textContent = `x: ${selection.x}, y: ${selection.y}, w: ${selection.w}, h: ${selection.h}`;
  saveSprite.disabled = false;
  clearSelection.disabled = false;
}

/**
 * Rebuilds the category dropdown from the current category set.
 * @param {string} [selectedValue=category.value] - Category value to keep selected when available.
 * @returns {void}
 */
function updateCategoryOptions(selectedValue = category.value) {
  const options = [
    '<option value="">No category</option>',
    ...Array.from(categories)
      .sort((a, b) => a.localeCompare(b))
      .map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`),
    '<option value="__new__">New category...</option>',
  ];

  category.innerHTML = options.join("");
  category.value = categories.has(selectedValue) ? selectedValue : "";
  newCategoryLabel.classList.toggle("hidden", category.value !== "__new__");
}

/**
 * Reads the selected category, including the free-text new category field.
 * @returns {string} Selected or newly typed category.
 */
function currentCategory() {
  if (category.value === "__new__") {
    return newCategory.value.trim();
  }

  return category.value.trim();
}

/**
 * Escapes text before inserting generated sprite-list HTML.
 * @param {unknown} value - Text-like value to escape.
 * @returns {string} HTML-safe text.
 */
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return map[char];
  });
}

/**
 * Converts an internal sprite to its exported object shape.
 * @param {object} sprite - Internal sprite object.
 * @returns {object} Export-ready sprite object.
 */
function spriteToJson(sprite) {
  return core.spriteToJson(sprite);
}

/**
 * Refreshes the JSON preview and export button state.
 * @returns {void}
 */
function updateJson() {
  jsonOutput.value = JSON.stringify(core.atlasToJson(imageName, sprites), null, 2);
  downloadJson.disabled = sprites.length === 0;
  renderSpriteList();
}

/**
 * Renders the saved sprite list with edit and delete controls.
 * @returns {void}
 */
function renderSpriteList() {
  if (sprites.length === 0) {
    spriteList.innerHTML = '<div class="empty-list">No sprites saved yet.</div>';
    return;
  }

  spriteList.innerHTML = sprites
    .map((sprite, index) => {
      const active = index === editingIndex ? " active" : "";
      const label = sprite.id || `sprite_${index + 1}`;
      const meta = `${sprite.x},${sprite.y} - ${sprite.w}x${sprite.h}`;

      return `
        <div class="sprite-row${active}">
          <button type="button" class="sprite-edit" data-index="${index}">
            <strong>${escapeHtml(label)}</strong>
            <span>${escapeHtml(meta)}</span>
          </button>
          <button type="button" class="sprite-delete" data-index="${index}" aria-label="Delete sprite" title="Delete sprite">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 6h18"></path>
              <path d="M8 6V4h8v2"></path>
              <path d="M19 6l-1 14H6L5 6"></path>
              <path d="M10 11v5"></path>
              <path d="M14 11v5"></path>
            </svg>
          </button>
        </div>
      `;
    })
    .join("");
}

/**
 * Clears selection/edit state and resets the form for a new sprite.
 * @returns {void}
 */
function clearCurrentSelection() {
  selection = null;
  draft = null;
  isDragging = false;
  editingIndex = -1;
  formTitle.textContent = "Selection";
  fillForm(null);
  updateCoords();
  render();
  renderSpriteList();
}

/**
 * Loads a validated atlas image into the canvas.
 * @param {File | null | undefined} file - Image file selected or dropped by the user.
 * @returns {void}
 */
function loadImageFile(file) {
  if (!validateImageFile(file)) return;

  const url = URL.createObjectURL(file);

  image.onload = () => {
    if (image.naturalWidth > core.limits.maxImageSide || image.naturalHeight > core.limits.maxImageSide) {
      showError(`Image dimensions are too large. Maximum side length is ${core.limits.maxImageSide}px.`);
      URL.revokeObjectURL(url);
      return;
    }

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.style.display = "block";
    updateZoom();
    emptyState.style.display = "none";
    imageName = file.name;
    imageInfo.textContent = `${file.name} - ${canvas.width} x ${canvas.height}px`;
    clearCurrentSelection();
    render();
    URL.revokeObjectURL(url);
  };

  image.onerror = () => {
    showError("Image could not be decoded.");
    URL.revokeObjectURL(url);
  };

  image.src = url;
}

/**
 * Imports atlas JSON, replacing current sprites and merging categories.
 * @param {string} rawJson - Raw atlas JSON text.
 * @returns {null | {image: string, sprites: Array<object>}} Import result when successful.
 */
function importSprites(rawJson) {
  const result = core.parseAtlasJson(rawJson);
  if (!result.ok) {
    showError(result.error);
    return null;
  }

  sprites.splice(0, sprites.length, ...result.sprites);
  if (result.image) {
    imageName = result.image;
  }
  // Atlas imports can extend the current category dropdown from sprite metadata.
  result.sprites.forEach((sprite) => {
    addCategory(sprite.category);
  });
  clearCurrentSelection();
  updateCategoryOptions();
  updateJson();
  return result;
}

/**
 * Imports category options from a one-category-per-line text file.
 * @param {string} rawText - Raw category config text.
 * @param {string} [fileName=""] - Source file name, currently kept for diagnostics/future use.
 * @returns {void}
 */
function importConfig(rawText, fileName = "") {
  const result = core.parseCategoryConfig(rawText, fileName);
  if (!result.ok) {
    showError(result.error);
    return;
  }

  result.categories.forEach(addCategory);
  updateCategoryOptions();
}

/**
 * Loads an existing sprite into the form for editing.
 * @param {number} index - Index in the saved sprites array.
 * @returns {void}
 */
function editSprite(index) {
  const sprite = sprites[index];
  if (!sprite) return;

  editingIndex = index;
  selection = {
    x: sprite.x,
    y: sprite.y,
    w: sprite.w,
    h: sprite.h,
  };
  formTitle.textContent = `Edit sprite: ${sprite.id}`;
  fillForm(sprite);
  updateCoords();
  render();
  renderSpriteList();
}

imageInput.addEventListener("change", () => {
  loadImageFile(imageInput.files?.[0]);
});

openHelp.addEventListener("click", () => setHelpOpen(true));
closeHelp.addEventListener("click", () => setHelpOpen(false));
helpOverlay.addEventListener("click", (event) => {
  if (event.target === helpOverlay) {
    setHelpOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setHelpOpen(false);
  }
});

jsonInput.addEventListener("change", async () => {
  const files = Array.from(jsonInput.files || []);
  const file = files.find((item) => /\.json$/i.test(item.name));
  if (!validateJsonFile(file)) return;

  const result = importSprites(await file.text());
  const expectedImageName = baseFileName(result?.image);
  const matchingImage = expectedImageName
    ? files.find((item) => item.name === expectedImageName && isSupportedImageDrop(item))
    : null;

  if (matchingImage) {
    loadImageFile(matchingImage);
  }

  jsonInput.value = "";
});

configInput.addEventListener("change", async () => {
  const file = configInput.files?.[0];
  if (!validateConfigFile(file)) return;
  importConfig(await file.text(), file.name);
  configInput.value = "";
});

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("is-dragging");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("is-dragging");
});

dropZone.addEventListener("drop", async (event) => {
  event.preventDefault();
  dropZone.classList.remove("is-dragging");

  const file = Array.from(event.dataTransfer.files).find((item) => {
    return isSupportedImageDrop(item);
  });
  loadImageFile(file);
});

gridSizeInput.addEventListener("change", () => {
  selection = null;
  draft = null;
  updateCoords();
  render();
});

zoomOut.addEventListener("click", () => {
  zoomIndex = Math.max(0, zoomIndex - 1);
  updateZoom();
});

zoomIn.addEventListener("click", () => {
  zoomIndex = Math.min(zoomLevels.length - 1, zoomIndex + 1);
  updateZoom();
});

zoomReset.addEventListener("click", () => {
  zoomIndex = 1;
  updateZoom();
});

category.addEventListener("change", () => {
  newCategoryLabel.classList.toggle("hidden", category.value !== "__new__");
  if (category.value === "__new__") {
    newCategory.focus();
  }
});

canvas.addEventListener("pointerdown", (event) => {
  if (!image.src) return;

  canvas.setPointerCapture(event.pointerId);
  isDragging = true;
  dragStart = canvasPoint(event);
  draft = null;
});

canvas.addEventListener("pointermove", (event) => {
  if (!isDragging || !dragStart) return;

  draft = rectFromPoints(dragStart, canvasPoint(event));
  render();
});

canvas.addEventListener("pointerup", (event) => {
  if (!isDragging || !dragStart) return;

  isDragging = false;
  const point = canvasPoint(event);
  draft = rectFromPoints(dragStart, point);

  if (isValidRect(draft)) {
    selection = draft;
  } else {
    const clickedIndex = sprites.findIndex((sprite) => {
      return (
        point.x >= sprite.x &&
        point.x <= sprite.x + sprite.w &&
        point.y >= sprite.y &&
        point.y <= sprite.y + sprite.h
      );
    });

    selection = null;
    if (clickedIndex >= 0) {
      editSprite(clickedIndex);
      draft = null;
      return;
    }
  }

  draft = null;
  updateCoords();
  render();
});

clearSelection.addEventListener("click", clearCurrentSelection);

saveSprite.addEventListener("click", () => {
  if (!selection || !spriteId.value.trim()) {
    spriteId.focus();
    return;
  }

  const selectedCategory = currentCategory();
  if (selectedCategory) {
    addCategory(selectedCategory);
  }

  const sprite = {
    id: spriteId.value.trim(),
    x: selection.x,
    y: selection.y,
    w: selection.w,
    h: selection.h,
    description: description.value.trim(),
    category: selectedCategory,
  };

  if (editingIndex >= 0) {
    sprites[editingIndex] = sprite;
  } else {
    sprites.push(sprite);
  }

  clearCurrentSelection();
  updateCategoryOptions();
  updateJson();
});

spriteList.addEventListener("click", (event) => {
  const editButton = event.target.closest(".sprite-edit");
  const deleteButton = event.target.closest(".sprite-delete");

  if (editButton) {
    editSprite(Number(editButton.dataset.index));
  }

  if (deleteButton) {
    const index = Number(deleteButton.dataset.index);
    sprites.splice(index, 1);
    clearCurrentSelection();
    updateJson();
  }
});

importJson.addEventListener("click", () => {
  importSprites(jsonOutput.value);
});

downloadJson.addEventListener("click", () => {
  const blob = new Blob([jsonOutput.value], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = core.jsonFileNameForImage(imageName);
  link.click();
  URL.revokeObjectURL(url);
});

updateCategoryOptions();
updateZoom();
updateCoords();
updateJson();

if (!readPreference("spriteAtlasEditor.hideHelp")) {
  setHelpOpen(true);
}
})();
