

# AI-Powered Floor Plan Import Tool

## Problem
Planning Pod and Aisle Planner only export floor plans as PDF/screenshots — no structured data export. Manually recreating layouts is tedious.

## Solution
Add an **"Import Floor Plan"** button to the SeatingPlanBuilder that uses AI vision to analyze an uploaded floor plan image/PDF and automatically detect and place tables, dance floors, bars, stages, and other elements — including room dimensions.

## How It Works

1. **User uploads** a screenshot or PDF export from Planning Pod or Aisle Planner
2. **AI vision model** (Gemini 2.5 Pro via Lovable AI gateway) analyzes the image and returns structured JSON: room dimensions, table positions/shapes/sizes/labels, and other elements
3. **System maps** the AI output to the existing `TableItem[]` format and populates the canvas
4. User can then fine-tune positions and assign guests

## Implementation

### 1. New Edge Function: `analyze-floor-plan`
- Accepts an image URL (uploaded to storage) or base64 image
- Sends to Gemini 2.5 Pro with a detailed prompt asking it to identify:
  - Room dimensions (width × height in feet)
  - Each element: type (round table, rect table, bar, stage, dance floor, etc.), position (as % of room), size, label, seat count
- Returns structured JSON matching the `TableItem` interface
- Uses existing `LOVABLE_API_KEY` secret

### 2. UI Addition in SeatingPlanBuilder
- Add an **"Import Layout"** button in the sidebar header (near existing Upload bg button)
- Opens a dialog: upload image or PDF screenshot
- Shows a loading state with "Analyzing floor plan..." message
- On success: sets canvas dimensions, populates tables array, shows toast with count of detected elements
- User can review and adjust before saving

### 3. AI Prompt Design
The prompt will instruct the model to:
- Identify the scale/dimensions from any ruler, grid, or dimension labels in the image
- Classify each element into the existing asset categories (round table, rect table, bar, stage, dance floor, buffet, etc.)
- Estimate seat counts per table based on chairs visible
- Return positions as percentages so they can be scaled to any canvas size
- Include table labels/numbers if visible

### Files to Create/Modify
- **Create**: `supabase/functions/analyze-floor-plan/index.ts` — edge function calling Gemini vision
- **Modify**: `src/components/admin/SeatingPlanBuilder.tsx` — add Import Layout button, dialog, and handler that calls the edge function and maps results to `TableItem[]`

### Technical Notes
- Uses `google/gemini-2.5-pro` for best image analysis accuracy
- No new database tables needed — output maps directly to existing `canvas_data` format
- Reuses existing `itinerary-files` storage bucket for uploaded images
- The 12px = 1ft scale convention is preserved

