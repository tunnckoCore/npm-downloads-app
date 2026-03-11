# UI/UX Redesign Plan for npm Downloads

## 1. Aesthetic Direction
We will follow the **Uncodixify** standard combined with a refined **Frontend Design** approach. The goal is a professional, human-designed aesthetic inspired by tools like Linear, GitHub, and Raycast.

- **Theme**: Dark mode by default using the "Obsidian Depth" palette.
  - Background: `#0f0f0f`
  - Surface: `#1a1a1a`
  - Primary: `#00d4aa`
  - Text: `#f5f5f5` (high contrast) and `#a1a1aa` (muted)
- **Typography**: System/Sans-serif (Geist, as provided). Clear hierarchy. No mixed fonts.
- **Shapes & Borders**: Normal border radii (max 8px). 1px solid subtle borders (`#333`). No oversized rounded corners or pills.
- **Shadows**: None or very subtle (max `0 2px 8px rgba(0,0,0,0.1)`). No glows or colored shadows.
- **Components**: Normal layout. No hero sections. Standard inputs, standard tables, simple buttons.

## 2. Layout Structure
1. **Header**: 
   - Simple H1 "npm Downloads".
   - No decorative copy or eyebrows.
2. **Search Controls**:
   - Inline layout for controls (Author/Package toggle, Input, Date Range).
   - Solid borders, simple focus rings.
3. **Data Display**:
   - **Metrics**: Left-aligned simple text for total downloads.
   - **Chart**: Recharts AreaChart with standard grid. Clean monochrome fill (Primary color) without dramatic gradients.
   - **Table**: Standard table with clean rows, simple borders, left-aligned text. No zebra stripes unless necessary.

## 3. Implementation Steps
1. Update `src/index.css` to define the new CSS variables for the color palette.
2. Refactor `src/components/NpmDownloadsApp.tsx`:
   - Replace the large wrapping `Card` with a standard centered container (`max-w-5xl mx-auto`).
   - Simplify the Search controls, remove excessive wrapping.
   - Update the Chart colors to use the new CSS variables.
   - Refine the Packages Table to have a crisp, solid border and simple padding.
3. Run the application to ensure the changes look cohesive and functional.