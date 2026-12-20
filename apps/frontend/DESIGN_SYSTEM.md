# Picasso UI

Run `npm run dev` and open `/design-system` to see the palette, typography, and ten components. The page is available in Spanish, English, and Portuguese. Interactions change only the examples' local state.

## Styles

The `--ui-*` tokens in `src/index.css` define accent colors, surfaces, text, borders, error colors, and corner radii. The `ui-*` classes centralize styling for the ten components. Tailwind sets Inter/system-ui for body text and Georgia for headings. Each screen can pass layout classes for margins, grids, and widths.

The trash icon uses a 24-unit SVG, a stroke width of 2, and `currentColor`. Keep these attributes for new icons. Hide the SVG from assistive technology when the button already has an accessible label.

## Components and usage

| Component | File | Usage |
| ------------ | ---------------------------------------- | --------------------------------------------- |
| Button | `src/components/ui/controls.tsx` | Orders, checkout, and employees |
| Input | `src/components/ui/controls.tsx` | Search, contact details, checkout, and employees |
| Select | `src/components/ui/controls.tsx` | Bank payment methods and employee roles |
| Metric | `src/features/employee-panel/shared.tsx` | Panel overview |
| Panel | `src/features/employee-panel/shared.tsx` | Management sections |
| TabButton | `src/features/employee-panel/shared.tsx` | Panel navigation |
| Field | `src/features/employee-panel/shared.tsx` | Form labels |
| Checkbox | `src/features/employee-panel/shared.tsx` | Menu options |
| StatusPill | `src/features/employee-panel/shared.tsx` | Status indicators |
| DeleteButton | `src/features/employee-panel/shared.tsx` | Record deletion |

## Component behavior and accessibility

- `Button` accepts `variant="primary|secondary|danger"`, `loading`, and native attributes. It defaults to `type="button"`. Set `type="submit"` to submit a form. During loading, it is disabled and exposes `aria-busy`.
- `Input` and `Select` retain native attributes, events, and refs. `invalid` sets `aria-invalid`. Link the message through `aria-describedby`.
- Use a visible label (`Field` or `label`) for every control. Placeholders do not replace labels.
- Focus states use a visible outline. Disabled controls retain native HTML semantics, and buttons have a minimum size of 44 px.
- `TabButton` is a selection button with `aria-pressed`. It does not implement the complete ARIA tab pattern by itself.
- `DeleteButton` needs a label that identifies the record. The icon is decorative.
- The examples page shows loading, error, disabled, and interactive controls. Also check keyboard navigation with Tab and mobile behavior.

## Example

```tsx
<Field label="Nombre">
  <Input required value={name} onChange={(event) => setName(event.target.value)} />
</Field>
<Button type="submit" loading={saving}>Guardar</Button>
```

Use these components in new forms and migrate existing forms as they change. The component behavior and documentation are ready. A full accessibility assessment and a visual review of all screens remain separate checks.
