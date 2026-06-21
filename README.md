# Sprite Atlas Editor

A small browser-based editor for marking sprites inside a sprite atlas image and exporting atlas metadata as JSON.

## Usage

1. Start the local preview server:

   ```powershell
   node dev-server.js
   ```

2. Open `http://127.0.0.1:4173/`.
3. New Atlas JSON: Load or drag an atlas image into the workspace.
   When loading atlas JSON, select the JSON file and the referenced image file together to auto-load both.
4. Draw rectangles on the image. Rectangles snap to the selected grid size.
5. Add an ID, optional description, and optional category.
6. Save sprites and export the generated JSON.

### Load an existing atlas JSON

If you have already created an atlas JSON with this tool, then you can load it and edit it again. 

1. Click on "Load Atlas JSON" and choose both, the atlas JSON file and the referenced image ("image" in JSON) in the multiselection file picker.
2. Atlas can be also edited without referenced image.

## Atlas JSON

Atlas JSON stores the image filename and an `objects` array:

```json
{
  "image": "bathroom.png",
  "objects": [
    {
      "id": "bathtub_01",
      "x": 0,
      "y": 64,
      "w": 32,
      "h": 16,
      "description": "Large bathtub",
      "category": "bathroom"
    }
  ]
}
```

Required object fields are `id`, `x`, `y`, `w`, and `h`. `description` and `category` are optional. Imported atlas categories are automatically added to the category dropdown. The exported JSON filename uses the loaded image basename, for example `bathroom.png` exports as `bathroom.json`.

## Category Config

Category config is a plain `.txt` file with one category per line:

```text
bathroom
livingroom
```

## Input Limits

- Images: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, max `20 MB`, max side length `8192 px`
- JSON: `.json`, max `2 MB`
- Category config: `.txt`, max `2 MB`, one category per line
- Atlas sprites: max `10000`
- Categories: max `250`, max category length `80`

## Code Structure

- `index.html`: app markup and user-facing instructions
- `styles.css`: layout and visual styles
- `app.js`: browser UI, canvas drawing, editing workflow, file handling
- `atlas-core.js`: shared validation and JSON parsing logic used by both the app and unit tests
- `atlas-core.test.js`: Node unit tests
- `dev-server.js`: tiny static local server

## Tests

Run:

```powershell
node --test atlas-core.test.js
node --check app.js
node --check dev-server.js
```
