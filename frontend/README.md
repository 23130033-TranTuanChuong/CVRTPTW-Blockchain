# CVRPTW Frontend Prototype

React + Vite page to display route plans returned by the Spring Boot backend.

## Run

Start the AI service on port `8000` (see `ai_service/README.md`) and the Spring Boot backend on port `8080` (see `backend/README.md`).

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

Dev server proxies `/api` to `http://localhost:8080` (see `vite.config.ts`).

Build check:

```powershell
npm run build
```

## Display

- Leaflet map with OpenStreetMap tiles
- Depot marker, order markers numbered by stop order
- Route polylines from OSRM road geometry (falls back to straight lines if geometry is empty)
- Route cards with vehicle, stops, estimated arrival, wait time, and late flag
- Summary metrics: vehicles used, total travel/wait, late orders, unassigned orders, average congestion ratio, matrix backend
- Warning list from AI service

## Prototype notes

- Request starts from `src/sampleRequest.ts` and can be edited on the page:
  - Choose test cases from `src/sampleCases/` (easy, medium, hard, stress; copied from `ai_service/samples/cases/`)
  - Choose vehicle types and counts (motorbike 30 kg, van 500 kg)
  - Edit depot coordinates, planned delivery date, and safety buffer
  - Traffic hour is auto-derived from order delivery windows (median of window midpoints); no manual time-slot selector
  - Add/remove orders; edit latitude, longitude, weight, service time, and time windows
  - Click **Chọn vị trí trên bản đồ**, then click the map to set an order location
- Calls `POST /api/v1/routes/optimize` through Vite proxy; Spring Boot forwards the request to the AI service.
- If backend endpoint differs, change the fetch URL in `src/api.ts` or adjust the Vite proxy.
- OSRM geometry is optional in the response; UI handles missing geometry.
- No auth or persistence yet. Editing the request clears the previous result until optimization runs again.
