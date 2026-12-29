---
version: alpha
name: Example-workbench
description: "An original synthetic design example; replace with the project's actual choices."
colors:
  primary: "#2456A6"
  on-primary: "#FFFFFF"
  text: "#20242B"
  surface: "#FFFFFF"
  canvas: "#F5F7FA"
  border: "#CAD2DB"
  error: "#A82020"
typography:
  heading:
    fontFamily: "system-ui, sans-serif"
    fontSize: 1.5rem
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: 6px
  panel: 8px
spacing:
  compact: 4px
  inline: 8px
  group: 16px
  section: 32px
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "{spacing.inline}"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "{spacing.group}"
---

# Example workbench

This is a fictional, original teaching example. Do not copy it unchanged into a target project. Replace the name, values, mode, source links, and behaviors after inspecting the actual application.

## Overview
A quiet work surface for reviewing tasks. The primary action is clear; secondary actions do not compete. Existing components and behavior take precedence over decorative novelty.

## Colors
Use primary for the main action and selected states, error for errors accompanied by text. Use real rendered color pairs for contrast checks.

## Typography
Distinguish the page heading from readable body text. Allow text to grow without clipping; use a tested system font fallback.

## Layout
Use compact spacing within icons/text, group spacing between related controls, and section spacing between regions. Illustrative Web layout: show list and detail side by side only when both maintain readable content; otherwise show one pane and preserve selection when resizing. Determine breakpoints by actual content, not device labels.

## Elevation & Depth
Use tonal surfaces and boundaries instead of decoration; layers must remain distinguishable.

## Shapes
Consistent control and panel radii; exceptions reflect component behavior.

## Motion & Micro-interaction
Give immediate feedback and honor reduced-motion preferences.

## Voice & Content Strategy
Use action-specific labels. Empty, loading and error states describe what happened and what the user can do.

## Components
Define primary, secondary, focus, disabled, loading and error states of the actual project components. Verify keyboard and pointer paths. Use token references rather than duplicating arbitrary values.

## Source and implementation mapping
Record selected official guideline, relevant sample as reference only, and actual source file/variable mappings in the destination project. The values above are invented examples, not a requirement of any vendor system.
