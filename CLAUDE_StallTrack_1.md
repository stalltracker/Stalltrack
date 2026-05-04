# StallTrack — Claude Code context file

This file is the single source of truth for the StallTrack project. Read it at the start of every session before writing any code.

---

## What StallTrack is

StallTrack is a mobile-first Progressive Web App (PWA) that helps small UK business owners track their sales, stock levels, and profit — without needing accounting knowledge or dedicated staff. Target users include market stall sellers, off licences, small retail shops, cafés, bakeries, and salons across the United Kingdom.

StallTrack is a national product available to any UK small business from day one. The launch phase focuses on the West Midlands — Birmingham, Redditch, Coventry and surrounding areas — because of the founder's direct community connections there. From Month 6, digital marketing channels (Google Ads, Facebook groups, TikTok) extend reach nationally. StallTrack is designed to work identically for a trader in Glasgow, Cardiff, Manchester, or London as it does for one in Birmingham.

The core value proposition: a business owner records (or automatically captures) a sale, and StallTrack instantly updates their stock, calculates their profit, and alerts them when stock runs low. No spreadsheets. No bookkeeper. No jargon.

---

## Tech stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend | React (Vite) PWA | Single codebase, installs on any phone, no app store needed |
| Backend | Node.js + Express | Fast to build, great library support |
| Database | PostgreSQL via Supabase | Free tier, real-time, built-in auth |
| Frontend hosting | Vercel | Free tier, instant deploys |
| Backend hosting | Railway | Free tier, simple Node.js hosting |
| Barcode scanning | ZXing (@zxing/browser) | Browser-based camera barcode detection, no native app needed |
| Payments | SumUp API + Square API | Webhook-based auto sale capture |
| Notifications | WhatsApp Business API (Twilio) | Meets users where they already are |
| Offline support | Service Worker + IndexedDB | Queues sales when offline, syncs on reconnect |
| AI parsing | Anthropic Claude API (claude-sonnet-4-20250514) | Receipt and delivery note photo parsing |

---

## Project structure

```
stalltrack/
├── client/                  # React PWA (Vite)
│   ├── public/
│   │   └── manifest.json    # PWA manifest
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── pages/           # Top-level screens
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Products.jsx
│   │   │   ├── RecordSale.jsx
│   │   │   ├── SalesHistory.jsx
│   │   │   ├── StockLevels.jsx
│   │   │   ├── Reports.jsx
│   │   │   └── ScanDocument.jsx   # AI receipt/delivery note parser screen
│   │   ├── hooks/           # Custom React hooks
│   │   ├── lib/
│   │   │   ├── supabase.js  # Supabase client
│   │   │   ├── offline.js   # IndexedDB queue logic
│   │   │   └── barcode.js   # ZXing wrapper
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
│
├── server/                  # Node.js + Express API
│   ├── routes/
│   │   ├── products.js
│   │   ├── sales.js
│   │   ├── stock.js
│   │   ├── webhooks.js      # Card reader webhook listeners
│   │   └── ai.js            # AI parsing endpoint
│   ├── services/
│   │   ├── stockService.js
│   │   ├── profitService.js
│   │   ├── notificationService.js
│   │   └── aiParsingService.js   # Receipt and delivery note AI logic
│   ├── middleware/
│   │   └── auth.js          # Supabase JWT verification
│   ├── index.js
│   └── package.json
│
├── supabase/
│   └── schema.sql           # Full database schema
│
└── CLAUDE.md                # This file
```

---

## Database schema

All tables live in Supabase (PostgreSQL). Row-level security (RLS) is enabled on all tables — users can only access their own business's data.

```sql
-- Businesses (one per account)
create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  currency text default 'GBP',
  created_at timestamptz default now()
);

-- Products / catalogue
create table products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  name text not null,
  barcode text,                  -- EAN-13 / UPC, nullable
  cost_price numeric(10,2) not null,
  sale_price numeric(10,2) not null,
  stock_qty integer default 0,
  low_stock_threshold integer default 5,
  category text,
  active boolean default true,
  created_at timestamptz default now()
);

-- Sales
create table sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  product_id uuid references products(id),
  quantity integer not null,
  sale_price numeric(10,2) not null,  -- price at time of sale (may differ from current)
  cost_price numeric(10,2) not null,  -- cost at time of sale
  profit numeric(10,2) generated always as (sale_price * quantity - cost_price * quantity) stored,
  source text default 'manual',       -- 'manual' | 'barcode' | 'card_reader' | 'qr_order' | 'ai_receipt' | 'ai_delivery'
  external_ref text,                  -- card reader transaction ID if applicable
  created_at timestamptz default now()
);

-- Stock adjustments (manual corrections, deliveries)
create table stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  product_id uuid references products(id),
  delta integer not null,             -- positive = stock in, negative = stock out
  reason text,                        -- 'sale' | 'delivery' | 'correction' | 'waste' | 'ai_delivery'
  notes text,                         -- optional free text e.g. "parsed from delivery note photo"
  created_at timestamptz default now()
);

-- AI parsing log (audit trail of all AI document scans)
create table ai_parse_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  document_type text not null,        -- 'receipt' | 'delivery_note' | 'invoice'
  raw_ai_response jsonb,              -- full response from Claude API for audit
  parsed_items jsonb,                 -- array of { name, quantity, unit_price } extracted
  items_matched integer default 0,   -- how many items matched existing products
  items_unmatched integer default 0, -- how many items could not be matched
  status text default 'pending',      -- 'pending' | 'confirmed' | 'rejected'
  confirmed_at timestamptz,
  created_at timestamptz default now()
);

-- Stored procedures for atomic stock changes
create or replace function decrement_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql as $$
begin
  update products set stock_qty = stock_qty - p_quantity where id = p_product_id;
end;
$$;

create or replace function increment_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql as $$
begin
  update products set stock_qty = stock_qty + p_quantity where id = p_product_id;
end;
$$;
```

---

## Core business logic rules

These rules must be enforced consistently across all code paths:

1. **Every sale deducts stock.** When a sale is recorded (regardless of entry method), `products.stock_qty` must be decremented by `sale.quantity` in the same database transaction.

2. **Profit is always calculated as:** `(sale_price - cost_price) × quantity`. Never use revenue alone as a proxy for profit.

3. **Prices are locked at time of sale.** Store `sale_price` and `cost_price` on the sale record itself — do not reference the product's current prices, as these may change.

4. **Low stock alerts fire when:** `products.stock_qty <= products.low_stock_threshold` after any stock deduction. Send a WhatsApp message to the business owner via Twilio.

5. **Offline sales must not be lost.** If the device is offline when a sale is recorded, store it in IndexedDB and sync to the server when connectivity is restored. Show a "pending sync" badge on the dashboard.

6. **Webhook sales must be idempotent.** Card reader webhooks from SumUp/Square may fire more than once for the same transaction. Always check `external_ref` before inserting to prevent duplicate sales.

7. **AI parsing requires human confirmation before any data is written.** The AI extracts items from a photo but the owner must review and confirm on screen before anything is saved. Never auto-commit AI parsing results.

---

## Authentication

Use Supabase Auth with phone number OTP (one-time passcode). This is the most accessible login method for users who may not have a work email.

- On first login, create a `businesses` record for the user.
- JWT from Supabase is passed as a Bearer token on all API requests.
- The Express middleware at `server/middleware/auth.js` verifies the JWT and attaches `req.user` and `req.businessId` to every request.
- Never expose business data without verifying `business_id` matches the authenticated user.

---

## Entry methods

StallTrack supports six ways to record a sale or update stock. All sales end up in the `sales` table. All stock increases end up in `stock_adjustments`.

### 1. Quick-tap (manual)
The owner taps a product from their catalogue grid, adjusts quantity if needed, and taps "Confirm sale."

### 2. Barcode scan
Uses `@zxing/browser` to access the phone camera and scan EAN-13 or UPC barcodes in real time. On scan:
- Look up the barcode in `products` for the current business.
- If found: pre-fill the sale form and prompt for quantity confirmation.
- If not found: prompt the owner to add the product to their catalogue, then record the sale.

### 3. Card reader webhook (SumUp)
SumUp sends a POST to `/api/webhooks/sumup` after each payment. Parse the payload, match the item name to a product in the catalogue, insert a sale record with `source = 'card_reader'` and `external_ref = sumup_transaction_id`.

### 4. Card reader webhook (Square)
Square sends a POST to `/api/webhooks/square`. Same logic as SumUp. Use `payment.id` as `external_ref`.

### 5. AI receipt scan (Phase 3)
Owner photographs a receipt or sales summary. AI extracts items sold and quantities. Owner confirms. Sales are logged and stock deducted. `source = 'ai_receipt'`. Full spec below.

### 6. AI delivery note / invoice scan (Phase 3)
Owner photographs a supplier delivery note or invoice. AI extracts items received and quantities. Owner confirms. Stock is increased for each matched product. `reason = 'ai_delivery'`. Full spec below.

### 7. QR order link (Phase 3)
Not in Phase 1 or 2. Out of scope until Phase 3.


---

## CSV bulk product import — full specification

This is a **Phase 1 feature**. It is critical for onboarding traders with large product catalogues. A trader with 1,000 products cannot be expected to enter them manually one by one.

### What it does

The trader downloads a CSV template from StallTrack, fills it in with their products (or pastes from an existing spreadsheet), and uploads it. StallTrack reads the file and creates all products at once. The trader reviews a preview before confirming the import.

### Why it is Phase 1 not Phase 2

Without this feature, any trader with more than 50 products faces a significant barrier to adoption. The 30-product free tier limit means they hit the paywall before they have finished setting up. CSV import removes this barrier entirely — a trader with a spreadsheet can be fully onboarded in under 5 minutes.

### CSV template format

Provide a downloadable template at `GET /api/products/import/template` that returns a CSV file with this exact structure:

```
product_name,cost_price,sale_price,barcode,category,low_stock_threshold
Stella Artois 4pk,3.70,5.50,5010103001616,Alcohol,6
Red Bull 250ml,0.80,1.80,90162982,Drinks,10
Crisps Multipack,0.65,1.20,,Snacks,12
```

Rules:
- `product_name` — required, max 100 characters
- `cost_price` — required, numeric, 2 decimal places
- `sale_price` — required, numeric, 2 decimal places, must be >= cost_price
- `barcode` — optional, leave blank if not known
- `category` — optional, leave blank if not needed
- `low_stock_threshold` — optional, defaults to 5 if blank

### Upload endpoint — `POST /api/products/import/preview`

Accepts a multipart form upload of a CSV file. Returns a preview object — does NOT write to the database yet.

```javascript
// Response shape
{
  success: true,
  data: {
    valid: [
      { name: "Stella Artois 4pk", cost_price: 3.70, sale_price: 5.50, barcode: "5010103001616", category: "Alcohol", low_stock_threshold: 6 },
      // ...
    ],
    invalid: [
      { row: 4, data: { name: "", cost_price: 3.70, sale_price: 5.50 }, errors: ["product_name is required"] },
      // ...
    ],
    total_rows: 1002,
    valid_count: 998,
    invalid_count: 4,
    duplicate_count: 2  // rows where barcode already exists in catalogue
  }
}
```

### Confirm endpoint — `POST /api/products/import/confirm`

Called after the owner reviews the preview and clicks confirm. Writes all valid rows to the database in a single transaction.

```javascript
// Body
{ import_id: "uuid-from-preview" }

// Response
{ success: true, data: { imported: 998, skipped: 4 } }
```

### Frontend screen — `client/src/pages/ImportProducts.jsx`

Three states:

**State 1 — upload:** A large drag-and-drop zone with a "Download template" link above it. Below: "Already have a spreadsheet? Save it as CSV and upload it here." A "Browse files" button as fallback. Show accepted file types (.csv only).

**State 2 — preview:** Show a summary card: "998 products ready to import. 4 rows have errors and will be skipped." Below that, a scrollable table of the first 20 valid rows so the owner can verify the data looks correct. An "errors" expandable section shows the invalid rows and why they were skipped. Two buttons: "Import 998 products" and "Cancel — go back".

**State 3 — done:** "998 products imported successfully." A "View your catalogue" button. If some were skipped: "4 rows were skipped — download the error report" as a secondary link.

### Error handling

- File too large (>5MB): "This file is too large. Please split it into smaller files and import in batches."
- Wrong file type: "Please upload a CSV file. If your spreadsheet is in Excel, save it as CSV first."
- All rows invalid: "We couldn't read any products from this file. Please download the template and check your column headings match exactly."
- Empty file: "The file appears to be empty. Please check it contains product data."

### Navigation — where to add the import button

Add an "Import from CSV" button to the Products catalogue screen header, next to the existing "Add product" button. Also add it to the empty state of the catalogue (when a new user has no products yet) as the primary call to action — it should be more prominent than manual entry for new users.

---

## Barcode lookup API — specification (Phase 2)

When a trader scans a barcode for a product that does not exist in their catalogue, StallTrack should attempt to look up the product name automatically from a public database rather than asking the trader to type the name from scratch.

### API to use

Use the **Open Food Facts API** (free, no key required, strong UK product coverage):

```
GET https://world.openfoodfacts.org/api/v0/product/{barcode}.json
```

Response contains `product.product_name`, `product.brands`, `product.categories` — use these to pre-fill the new product form.

Fallback: if Open Food Facts returns no result, try **Barcode Lookup** (free tier, 50 requests/day):
```
GET https://api.barcodelookup.com/v3/products?barcode={barcode}&formatted=y&key={BARCODE_LOOKUP_KEY}
```

### User experience

When a barcode scan finds no match in the trader's catalogue:
1. StallTrack calls the lookup API in the background
2. If found: pre-fill the "Add product" form with the name and category — trader only needs to enter cost price and sale price
3. If not found: show empty form as before — trader types everything manually
4. Always let the trader edit the pre-filled name before saving — the API name may not match what they call the product

### Environment variable to add

```
BARCODE_LOOKUP_KEY=your_key_from_barcodelookup.com
```

Open Food Facts requires no key. Barcode Lookup free tier: 50 lookups/day — sufficient for Phase 2 usage.

---
---

## AI receipt and delivery note parsing — full specification

**This is a Phase 3 feature. Do not build it until Phase 1 and Phase 2 are complete and deployed.**

### What it does

The owner takes a photo of a physical document on their phone:
- A **receipt or sales summary** → AI extracts items sold → owner confirms → sales logged and stock deducted
- A **delivery note or supplier invoice** → AI extracts items received → owner confirms → stock increased

### Why this matters

A market trader receiving 50 items on a handwritten delivery note currently enters each one manually. With this feature they photograph the note and the AI does the reading in under 10 seconds. This is the single biggest time-saving feature in StallTrack and the key innovation that differentiates it from all competitors.

### AI model

Use the Anthropic Claude API with model `claude-sonnet-4-20250514`. This model has strong vision capabilities and handles handwritten text, low-quality phone photos, and UK supplier invoice formats well.

**Never use OpenAI or any other AI provider.** Claude is the correct choice here.

The `@anthropic-ai/sdk` npm package reads `ANTHROPIC_API_KEY` from environment automatically. No extra configuration needed beyond setting the env variable.

### Server: `server/services/aiParsingService.js`

```javascript
const Anthropic = require('@anthropic-ai/sdk');
const client = new Anthropic();

async function parseDocument(base64Image, mediaType, documentType) {
  const prompt = documentType === 'receipt' ? buildReceiptPrompt() : buildDeliveryPrompt();

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Image } },
        { type: 'text', text: prompt }
      ]
    }]
  });

  const raw = response.content[0].text;
  const items = extractJSON(raw);
  return { items, raw };
}

function buildReceiptPrompt() {
  return `You are reading a receipt or sales summary from a small UK retail business.
Extract every line item. Return ONLY a JSON array — no explanation, no markdown, no preamble.

Each object must have:
- "name": string — product name as written
- "quantity": number — units sold (default 1 if not shown)
- "unit_price": number — price per unit in GBP (divide line total by quantity if needed)

If a field cannot be determined use null.
Return ONLY the JSON array.`;
}

function buildDeliveryPrompt() {
  return `You are reading a supplier delivery note or invoice for a small UK retail business.
Extract every delivered item. Return ONLY a JSON array — no explanation, no markdown, no preamble.

Each object must have:
- "name": string — product name as written
- "quantity": number — units delivered
- "unit_price": number — cost per unit in GBP if shown, otherwise null

Return ONLY the JSON array.`;
}

function extractJSON(text) {
  try {
    const cleaned = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(item => ({
      name: item.name || null,
      quantity: typeof item.quantity === 'number' ? item.quantity : null,
      unit_price: typeof item.unit_price === 'number' ? item.unit_price : null,
    }));
  } catch { return []; }
}

module.exports = { parseDocument };
```

### Server: `server/routes/ai.js`

Two endpoints:

**`POST /api/ai/parse`** — parses the photo, matches items against the product catalogue, saves to `ai_parse_log` with `status = 'pending'`, returns items with match data to the frontend. Does NOT write sales or stock.

**`POST /api/ai/confirm`** — owner has reviewed and confirmed. Writes sale records or stock adjustments. Updates `ai_parse_log` to `status = 'confirmed'`.

Product matching logic uses three levels in order:
1. Exact match (case-insensitive)
2. One name contains the other
3. At least 2 words in common (words > 2 chars)

If no match found, return `confidence: 'unmatched'` — the owner selects the product manually on the review screen.

### Frontend: `client/src/pages/ScanDocument.jsx`

Four states managed with `useState`:

**idle** — Two large buttons: "Scan a receipt" and "Scan a delivery note" with plain-English descriptions.

**loading** — Camera input opens (`<input type="file" accept="image/*" capture="environment">`). On photo selected, compress to max 1MB using `browser-image-compression`, convert to base64, call `POST /api/ai/parse`. Show "Reading your document..." spinner. After 8 seconds show "Still working..." to reassure.

**review** — List of parsed items. Each row shows:
- AI-extracted name and quantity
- Green "Matched: [product name]" badge or amber "Not in catalogue" badge
- Editable quantity field (owner can correct AI mistakes)
- Dropdown to manually assign unmatched items to a catalogue product
- Toggle to skip this item
- "Confirm [X] items" button at bottom
- "Cancel — enter manually" link

**done** — "Stock updated" or "Sales recorded" with count. "Done" returns to dashboard.

If API returns empty items or error: show "We couldn't read that document clearly. Try again with better lighting, or enter items manually." with retry button.

**Image to base64 conversion:**
```javascript
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
```

### Where to add the scan button in existing screens

- **Stock Levels screen header** → "Scan delivery note" button (most natural place for incoming stock)
- **Record Sale screen header** → "Scan receipt" button (for bulk sale logging)
- **Do NOT** add to bottom navigation bar — it is a secondary feature

### Constraints that must be respected

- **Never auto-confirm.** Owner must always tap Confirm before anything is written to the database. AI makes mistakes. Confirmation is what makes this trustworthy.
- **Compress images.** Use `browser-image-compression` to reduce to max 1MB before sending. Add to `client/package.json` dependencies.
- **Rate limit.** 3-second cooldown between parse requests on the frontend.
- **Offline behaviour.** AI parsing requires internet. If offline, show "AI scanning needs an internet connection. Enter items manually or scan when you have signal." Do not attempt the API call.
- **Graceful degradation.** If Anthropic API is unavailable, show a clear error and offer the manual entry path immediately. The app must never be completely blocked by an AI service outage.
- **Audit trail.** Every parse attempt is saved to `ai_parse_log` regardless of whether the owner confirms.

### Dependencies to add

`server/package.json`:
```
"@anthropic-ai/sdk": "^0.24.0"
```

`client/package.json`:
```
"browser-image-compression": "^2.0.0"
```

### Environment variable to add

`server/.env`:
```
ANTHROPIC_API_KEY=your_key_from_console.anthropic.com
```

---

## API routes

All routes are prefixed with `/api`. All require a valid Supabase JWT except webhook endpoints (which use provider-specific signature verification).

```
GET    /api/products              — list all active products for the business
POST   /api/products              — create a new product
PUT    /api/products/:id          — update a product
DELETE /api/products/:id          — soft-delete (set active = false)

POST   /api/sales                 — record a sale (manual or barcode)
GET    /api/sales                 — list sales with optional date range filters
GET    /api/sales/summary         — today / this week / this month totals

GET    /api/stock                 — list current stock levels
POST   /api/stock/adjust          — manual stock adjustment (delivery, correction)

POST   /api/webhooks/sumup        — SumUp payment webhook
POST   /api/webhooks/square       — Square payment webhook

POST   /api/ai/parse              — Phase 3: parse a document photo with AI (no DB writes)
POST   /api/ai/confirm            — Phase 3: confirm parsed items and write to database
```

---

## UI screens and navigation

Bottom navigation bar with four tabs:

| Tab | Screen | Purpose |
|---|---|---|
| Home | Dashboard | Key metrics, recent sales, low stock alerts |
| Sale | Record sale | Quick-tap grid + barcode scan button |
| Stock | Stock levels | List of all products with current qty and status badges |
| Reports | Reports | Sales charts, profit over time, PDF export |

Products are managed via a settings screen accessible from the dashboard header, not in the main nav. The AI scan screen is accessible from Stock Levels and Record Sale headers only — not in the bottom nav.

### Dashboard metrics (always visible at top)
- Revenue today
- Profit today
- Units sold today
- Count of low stock items (tappable — links to stock screen filtered to low items)

### Record sale screen
- Search bar + grid of product cards (name, price, current stock)
- Camera icon in header opens barcode scanner
- "Scan receipt" button in header opens AI document scanner (Phase 3)
- Tapping a product opens a quantity picker (default: 1) and a "Confirm sale" button
- After confirming: brief success toast, stock badge updates, return to grid

### Stock levels screen
- List of all products sorted by status: Critical → Low → Good
- Status badges: Critical (red, qty ≤ 2), Low (amber, qty ≤ threshold), Good (green)
- Tap a product to adjust stock manually
- "Scan delivery note" button in header opens AI document scanner (Phase 3)

---

## Offline behaviour

1. When the app loads, register a service worker that caches the app shell (all JS, CSS, and static assets).
2. All API calls go through a fetch wrapper in `client/src/lib/offline.js`.
3. If a `POST /api/sales` request fails due to no network, store the sale payload in IndexedDB under the key `pending_sales`.
4. On reconnect (listen to `window.addEventListener('online', ...)`), flush the queue by replaying each pending sale to the API in order.
5. Show a small amber badge on the dashboard tab icon when there are unsynced sales. Clear it once the queue is empty.
6. AI parsing requires internet. Show a clear offline message and offer manual entry instead.

---

## Environment variables

### Client (`client/.env`)
```
VITE_SUPABASE_URL=https://mxfomjjpuhetzcjrstre.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_keAvPKnp5FT5GmmXq2pyTA_AvId6d-6
VITE_API_BASE_URL=http://localhost:3001
```

### Server (`server/.env`)
```
SUPABASE_URL=https://mxfomjjpuhetzcjrstre.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_secret_key_from_supabase_api_settings
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
SUMUP_WEBHOOK_SECRET=
SQUARE_WEBHOOK_SIGNATURE_KEY=
ANTHROPIC_API_KEY=
PORT=3001
```

> **Note:** The `SUPABASE_SERVICE_ROLE_KEY` is the secret key from Supabase Settings → API Keys. Never share it or commit it to GitHub. Only add it directly into Railway's environment variables when deploying.

Never commit `.env` files. Add them to `.gitignore` immediately.

---

## Coding conventions

- **Language:** JavaScript (ES modules). No TypeScript for now — keep it simple.
- **React:** Functional components with hooks only. No class components.
- **State:** React `useState` and `useContext` for local/shared state. No Redux.
- **Styling:** Tailwind CSS utility classes. No custom CSS files unless unavoidable.
- **API calls:** Use `fetch` with a thin wrapper. No Axios.
- **Error handling:** All API routes must return consistent JSON: `{ success: true, data: ... }` or `{ success: false, error: "message" }`. HTTP status codes must match (200, 201, 400, 401, 404, 500).
- **Database queries:** Use the Supabase JS client on the server. No raw SQL except in schema files.
- **Validation:** Validate all inputs server-side before touching the database. Return 400 with a clear message if validation fails.
- **Comments:** Write comments only when the logic is non-obvious. Do not comment every line.

---

## Build and run commands

```bash
# Install all dependencies
cd client && npm install
cd ../server && npm install

# Run locally (two terminals)
cd client && npm run dev          # Vite dev server on http://localhost:5173
cd server && npm run dev          # Nodemon on http://localhost:3001

# Build frontend for production
cd client && npm run build        # Outputs to client/dist/

# Deploy frontend to Vercel
vercel --prod                     # Run from client/ directory

# Deploy backend to Railway
# Push to main branch — Railway auto-deploys from GitHub
```

---

## Build phases

### Phase 1 — MVP (build this first)
- [ ] Project scaffold (Vite React + Express + Supabase connected)
- [ ] Phone OTP login
- [ ] Product catalogue (add, edit, delete products with cost/sale price)
- [ ] Quick-tap sale entry
- [ ] Stock auto-deduction on sale
- [ ] Dashboard with today's revenue, profit, units sold
- [ ] Low stock badges on stock screen
- [ ] Offline sale queuing + sync
- [ ] PWA manifest + service worker (installable from browser)
- [ ] **CSV bulk product import** — critical for traders with large catalogues (see spec below)
- [ ] Deploy to Vercel (frontend) + Railway (backend)

### Phase 2 — Automate
- [ ] Barcode scanning via ZXing (with barcode lookup API — see spec below)
- [ ] Low stock WhatsApp alerts via Twilio
- [ ] SumUp webhook integration
- [ ] Sales history with date filter
- [ ] Weekly profit summary (scheduled job)
- [ ] PDF report export

### Phase 3 — Scale
- [ ] Square webhook integration
- [ ] QR code customer ordering
- [ ] Multi-staff accounts (owner + staff roles)
- [ ] iZettle integration
- [ ] **AI receipt and delivery note scanning** — see "AI receipt and delivery note parsing" section above for full spec
- [ ] Tax-ready annual export
- [ ] Supplier reorder links

---

## Key decisions already made

- **No native app at launch.** PWA only. Reconsider native if push notifications on older iPhones become a user complaint.
- **No payment processing.** StallTrack never handles card payments — only listens to webhooks from existing card readers. Avoids PCI compliance.
- **Freemium pricing.** Free up to 30 products. Paid tier (~£9/month) unlocks unlimited products, card reader sync, and reports.
- **UK-national from day one.** The app is available to any UK business from launch. Currency defaults to GBP. Phone OTP supports all UK numbers. SumUp and Square both have strong UK-wide support. The West Midlands is the launch focus for in-person outreach only — not a geographic limitation on the product.
- **No React Native.** One codebase, runs in any browser. Add React Native wrapper only if a specific hardware integration demands it.
- **AI parsing is Phase 3 only.** Do not attempt to build it in Phase 1 or 2. It depends on a populated product catalogue to match against — it cannot be useful until the user has set up their products.
- **AI parsing always requires human confirmation.** Non-negotiable. The AI extracts; the owner decides what gets saved.
- **Claude API only for AI.** Use `claude-sonnet-4-20250514` via `@anthropic-ai/sdk`. Never substitute another AI provider.

---

## How to work with this file

When starting a new Claude Code session on this project:
1. Claude Code will read this file automatically if it is named `CLAUDE.md` in the project root.
2. Always build one feature or screen at a time — confirm it works before moving to the next.
3. After every significant change, test on a real phone browser, not just the desktop.
4. When something is broken, describe exactly what happens and paste any error messages from the browser console or server logs.
5. For the AI parsing feature: build and test `aiParsingService.js` in isolation with a sample base64 image before building the frontend screen.
