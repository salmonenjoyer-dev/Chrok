# osm-nasa-bridge

A FastAPI microservice that merges OpenStreetMap road network topology with NASA POWER meteorological telemetry for spatial weather and infrastructure analysis.

## Overview

`osm-nasa-bridge` acts as a lightweight spatial data bridge built for urban resilience and flood-cascade modeling (such as [Chrok](https://github.com/salmonenjoyer-dev)). Given a target coordinate and radius, it concurrently fetches local road graph segments from OpenStreetMap (via Overpass API) and historical or near-real-time meteorological variables (precipitation, surface temperature, humidity, wind speed) from the NASA POWER API, returning a unified JSON payload ready for downstream graph neural networks or geospatial dashboards.

## Features

- **Concurrent Ingestion:** Asynchronous API calls combining Overpass road network queries with NASA POWER point telemetry.
- **Spatial Enrichment:** Maps local rainfall and weather metrics directly onto bounding-box road segments.
- **Interactive API Docs:** Built-in Swagger UI (`/docs`) and ReDoc (`/redoc`) for rapid endpoint testing.
- **Fast Environment Setup:** Managed with `uv` for deterministic dependency resolution.

## Tech Stack

- **Framework:** FastAPI, Uvicorn
- **HTTP Client:** `httpx` (async)
- **Data Sources:** OpenStreetMap (Overpass API), NASA POWER API
- **Tooling:** Python 3.11+, `uv`

## Getting Started

### Prerequisites

- Python 3.11 or higher
- [`uv`](https://docs.astral.sh/uv/) installed

### Installation

1. Clone the repository:
   ```bash
   git clone [https://github.com/salmonenjoyer-dev/osm-nasa-bridge.git](https://github.com/salmonenjoyer-dev/osm-nasa-bridge.git)
   cd osm-nasa-bridge
