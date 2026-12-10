---
name: FLOCKERS
description: Bring your own pixels.
colors:
  ink: "#16130f"
  amber: "#e2a72e"
  cream: "#efe4cc"
  cream-dim: "#c9bea6"
typography:
  display:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "min(30.5vw, 44svh)"
    fontWeight: 400
    lineHeight: 0.8
    letterSpacing: "-0.005em"
  headline:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "clamp(1.6rem, 4.4vw, 3.6rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.04em"
  action:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "clamp(2rem, 4.2vw, 3.1rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.05em"
  title:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "clamp(1.7rem, 3.1vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "0.05em"
  credit:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "clamp(1.4rem, 2.1vw, 1.9rem)"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "0.04em"
  body:
    fontFamily: "Saira Extra Condensed, sans-serif"
    fontSize: "clamp(.98rem, 1.5vw, 1.15rem)"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "0.06em"
  help:
    fontFamily: "Saira Extra Condensed, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "0.02em"
  fine:
    fontFamily: "Saira Extra Condensed, sans-serif"
    fontSize: ".9rem"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "0.1em"
  label:
    fontFamily: "Saira Extra Condensed, sans-serif"
    fontSize: ".82rem"
    fontWeight: 400
    letterSpacing: "0.16em"
  control-title:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "clamp(3.2rem, 10vw, 6.5rem)"
    fontWeight: 400
    lineHeight: 0.84
    letterSpacing: "0.005em"
  control-heading:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.05em"
  control-subheading:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.4rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.05em"
  control-primary:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.06em"
  control-button:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.06em"
  control-tag:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 400
    letterSpacing: "0.08em"
  control-small:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "1.1rem"
    fontWeight: 400
    letterSpacing: "0.06em"
  control-code:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "2.6rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.12em"
  control-code-compact:
    fontFamily: "League Gothic, Saira Extra Condensed, sans-serif"
    fontSize: "2.1rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.12em"
  control-field:
    fontFamily: "Saira Extra Condensed, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "10px"
  lg: "16px"
  gutter: "4vw"
  table-top: "clamp(24px, 3.6svh, 44px)"
components:
  button-primary:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: ".1em .55em .08em"
    height: "64px"
    width: "100%"
  button-primary-hover:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
  button-primary-busy:
    backgroundColor: "{colors.cream-dim}"
    textColor: "{colors.ink}"
  notice-error:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    typography: "{typography.help}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
  credits-cell:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cream}"
    typography: "{typography.credit}"
    rounded: "{rounded.none}"
    padding: "12px 16px 14px"
---

# Design System: FLOCKERS

Scope: this system governs the landing page (`src/client/home.ts`, `src/client/home.css`, under `.noir`), the photo drop page (`src/client/drop.ts`, same stylesheet), and the controller (`src/client/controller.ts`, `src/client/control.css`, under `.noir-control`). The display page (join intro, markers, scene canvas) in `src/client/style.css` still uses the older dark-green utility look and is not yet governed by this world.

## Overview

**Creative North Star: "The Noir One-Sheet"**

The landing page is a postwar film poster printed in two inks on cream stock: ink black and sour amber, with a fine paper grain over everything. It is set as a wall and a tabletop. On the cream wall the title stands at poster scale. On the black tabletop sits the billing block, with the one action printed as an amber line in it. Between them, small drawn phones and a candle throw huge flat shadows up the wall and across the title.

The poster has no tonal modelling. Form comes from hard, flat ink silhouettes cast from a single light, and the cream type shows through wherever a shadow crosses it. Every line of type is condensed caps except instructional and error text. Structure comes from hairline rules and ruled cells, never from filled panels or rounded containers. The page is dense and graphic, closer to a printed one-sheet than to an app screen.

**Key Characteristics:**
- Two inks (ink, amber) on cream stock, with a worn cream for rules and fine print.
- Hard flat cast shadows from one light source; no gradients, no blur.
- Condensed caps everywhere: League Gothic for billing headlines, Saira Extra Condensed for small billing.
- Ruled billing block and ruled credits grid; square corners throughout.
- One drawn stroke arrow is the only icon.
- Paper grain overlay across both wall and tabletop.

## Colors

A strict duotone in which amber is the only chromatic ink.

### Primary
- **Sour Amber** (amber): the primary action fill, the candle flame, the phone screens, the middle-dot separators in the billing lines, and text selection. It is the one warm accent and marks the thing to tap.

### Neutral
- **Bar-Room Ink** (ink): the tabletop band, every cast shadow, the title on the wall, phone bodies, and text on amber or cream. It also fills the page background behind the noir root, so overscroll stays dark.
- **Poster Cream** (cream): the wall, the lit copy of the title inside shadows, primary text on the tabletop, the hover fill of the action, and the error notice ground.
- **Worn Cream** (cream-dim): hairline rules, the credits grid borders, fine print, credit labels, help text, and the busy state of the action. It is the only in-between value and stays a darker cream, never a grey.

### Named Rules
**The Two Inks Rule.** Every surface is printed in ink and amber on cream. Worn cream is the only intermediate value. Do not add a fourth hue, a tint ramp, or a gradient.

**The Amber Means Act Rule.** Large amber fields are reserved for the primary action and the drawn scene (screens, flame). Elsewhere amber appears only at punctuation scale, as the separator dots.

## Typography

**Display Font:** League Gothic 400 (falls back to Saira Extra Condensed, then sans-serif)
**Body Font:** Saira Extra Condensed 400 and 600 (falls back to sans-serif)

**Character:** Tall, tightly condensed poster gothic for everything read as billing, over a narrow, even condensed sans for the small print. Both are self-hosted via Fontsource (Latin subset only).

### Hierarchy
- **Display** (400, `min(30.5vw, 44svh)`; `min(32vw, 36svh)` under 720px, line-height 0.8, uppercase): the title alone, set to span the wall, with an optical left pull of -0.03em.
- **Headline** (400, `clamp(1.6rem, 4.4vw, 3.6rem)`, uppercase, 0.04em): the tagline, set directly under the title.
- **Action** (400, `clamp(2rem, 4.2vw, 3.1rem)`, uppercase, 0.05em): the label of the primary action.
- **Title** (400, `clamp(1.7rem, 3.1vw, 2.5rem)`, uppercase, 0.05em): the lead billing line. Its inline connectives ("Starring", "and") are set in Saira at 0.48em with 0.14em tracking, raised 0.45em and in worn cream, as on a film-poster billing line.
- **Credit** (400, `clamp(1.4rem, 2.1vw, 1.9rem)`, line-height 1.05, uppercase): values in the credits grid.
- **Body** (Saira 600, `clamp(.98rem, 1.5vw, 1.15rem)`, line-height 1.12, uppercase, 0.06em): the plot line of the billing block.
- **Help** (Saira 400, 1rem, sentence case, 0.02em): instructions under the action and the error notice. These are the only sentence-case lines.
- **Fine** (Saira 400, .9rem, uppercase, 0.1em, worn cream): the closing fine-print line below the bottom rule.
- **Label** (Saira 400, .82rem, uppercase, 0.16em, worn cream): credit terms ("Directed by", "Cast").

### Named Rules
**The Condensed Caps Rule.** All billing and display copy is condensed and uppercase. Sentence case is reserved for text the user has to read and act on: instructions and errors.

**The Tracking Opens As Size Falls Rule.** Letterspacing grows as type gets smaller: -0.005em on the title, 0.04 to 0.06em on billing lines, 0.1em on fine print, 0.16em on labels.

## Layout

The page is one full-height grid (`min-height: 100svh`) with two rows: the cream wall (`minmax(60svh, 1fr)`, or `minmax(54svh, 1fr)` under 720px) and the ink tabletop (`auto`). Side gutters are `max(4vw, safe-area inset)`. The tabletop's top padding is `clamp(24px, 3.6svh, 44px)`, and its bottom padding clears the safe area by at least 28px.

- **Wall.** At 720px and up, the title and tagline hang from the top of the wall. Under 720px they drop to just above the table, leaving ink-shadowed headroom above. The drawn phones stand on the table edge at 66% of the width on wide screens and centred on narrow ones.
- **Billing block.** Capped at 46rem and stacked with a 10px gap. The action group uses an 8px gap.
- **Desktop (960px and up).** The tabletop becomes two columns (`minmax(0, 46rem)` and `1fr`, 4vw gap, bottom-aligned): billing on the left, a 2×2 ruled credits grid on the right. Below 960px the credits are hidden.
- **Layering.** In order from the back: wall type, then the shadow canvas, then the cream lit copy, then the scene canvas (phones, candle), then the grain overlay on top.

## Elevation & Depth

Nothing on the page is lifted, so there are no box-shadows or blurs. Depth is staged as a theatre set instead: a cream wall, a black table in front of it, and flat ink silhouettes projected from one candle flame onto the wall. The shadows are drawn in solid ink on a canvas as true central projections from the flame, scaled up two to three times by each phone's depth. When the flame leans, every shadow swings with it. A grain layer (SVG fractal noise at 0.32 opacity, multiplied) prints over everything so that the wall and the table both read as paper stock.

### Named Rules
**The Cast Shadow Rule.** Model form only with hard-edged, solid-ink shadows thrown from one light source. Never use tonal shading, gradients, blur, or soft drop shadows.

**The Lit Copy Rule.** Where an ink shadow crosses ink type, a cream copy of the type is clipped to the shadow shape so the words stay readable. Do it with geometry (clip paths), not blend modes.

## Shapes

All corners are square (0px), including the action button, which overrides the incumbent 5px. Edges are 1px worn-cream hairlines: a rule under the lead billing line, a rule above the fine print, and a full grid of cell borders around the credits. Drawn objects are flat polygons: tilted rectangles for phones, a rectangle and ellipse for the candle, and a two-curve teardrop for the flame. Thin cream keylines (about 0.14 scene units) keep ink bodies from merging into ink shadows.

## Components

### Buttons
The primary action is printed as an amber billing line, not a pill.
- **Shape:** square (0px), full width of the billing column, 64px minimum height (58px under 720px).
- **Primary:** amber fill with ink label in the Action style. The label sits left and the drawn arrow right (space-between, 1.2em gap). Padding is `.1em .55em .08em`, and there is no border.
- **Hover:** the fill turns cream over 0.25s and the arrow nudges 0.18em right over 0.35s, both on `cubic-bezier(.16, 1, .3, 1)`.
- **Focus:** a 3px cream outline offset 4px from the button.
- **Busy:** the fill changes to worn cream, the cursor shows progress, opacity stays at 1, and the label changes to "Rolling the film…" (announced politely to screen readers).

### Billing Block (signature)
A ruled stack of condensed-caps lines on ink: the lead billing line with its small raised connectives and a hairline beneath, the plot line with amber middle-dot separators, the action group (button, help line, error slot), and the fine print with a hairline above.

### Credits Grid (signature, desktop only)
A 2×2 definition list in a 1px worn-cream frame with internal hairlines between cells. Each cell has a worn-cream Label term over a cream Credit value, with padding of 12px 16px 14px.

### Error Notice
An inverted slab: cream ground and ink help text, padded 8px 12px with square corners, sitting in the action group. It appears only on failure.

### Cast-Shadow Stage (signature)
Two canvases between the wall and the tabletop. The back canvas draws ink shadows and drives the clip path of the lit copy. The front canvas draws the ink phone bodies with cream keylines, the amber screens that share one slowly turning ink sunburst, and the candle. The flame leans toward the pointer or a touch and settles back after release (immediately for a mouse leaving, after 2s for touch). Under reduced motion, both the flame and the star hold still.

### Arrow
The only icon: a 40×16 stroke path (shaft plus chevron), 2.6 stroke width, `currentColor`, 1.25em wide.

## Controller (operate surface)

The controller is the same sheet turned to work. A cream wall strip carries the wordmark, the connection state (a small square: outlined while connecting, filled ink when online), the page title in **control-title** and the instructions in Help. Below it, everything sits on the ink tabletop: no cards, only sections opened by a 1px worn-cream rule with a **control-heading** title and a Label-style count. Wall and table share one 1120px measure.

- **Buttons:** square, 1px worn-cream outline, cream **control-button** label; hover fills cream with ink text. The step you take next (Open camera, Scan frame, Apply layout, Recalibrate) is the amber primary in **control-primary**. Quiet actions drop the outline.
- **Mode rows:** scene modes and the join-card switch are one ruled row of cells; the pressed cell fills cream.
- **Fields:** selects and the link field are ink with a worn-cream underline, set in **control-field** caps.
- **Calibration overlay:** accepted displays outline in amber, excluded ones in cream with a dashed outline. Two inks, never green and red.
- **Notices:** the cream slip of the Error Notice component, used for every status message.
- **QR:** printed ink on cream. The join code is set in **control-code** (**control-code-compact** on phones).

## Do's and Don'ts

### Do:
- **Do** print every new surface in ink (#16130f) and amber (#e2a72e) on cream (#efe4cc), using worn cream (#c9bea6) only for rules, fine print, labels, and busy states.
- **Do** separate billing content with 1px worn-cream hairlines and ruled cells.
- **Do** set billing copy in condensed uppercase, opening the tracking as the size drops.
- **Do** use hard, solid-ink cast shadows from a single light source when something needs depth.
- **Do** keep the paper grain over both ink and cream areas.
- **Do** give interactive elements a 3px cream focus outline offset 4px, and hold every animation still under reduced motion.

### Don't:
- **Don't** round corners; everything is 0px.
- **Don't** model form with gradients, tonal shading, blur, or soft drop shadows.
- **Don't** put content in filled cards or panels; use rules and ruled cells.
- **Don't** add icons beyond the drawn stroke arrow.
- **Don't** invert type under shadows with blend modes; clip a cream copy instead.
- **Don't** introduce a third typeface or set billing copy in mixed case.
- **Don't** let expression get in the way of operating the controller: it keeps every control, state and reading order of the task, and prints them in this world's materials.
