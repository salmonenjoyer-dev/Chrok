# Chrok (ច្រក)

**Predictive Micro-Flood and Gridlock Cascade Intelligence for Phnom Penh**

> *Chrok* (ជ្រក, Khmer for "to take shelter" or "find cover") is an open-data AI navigation platform that forecasts street-level flash flooding and downstream traffic cascades before they trap commuters, guiding riders along dry bypass routes (*plov chrok*).

**Live PWA:** [https://salmonenjoyer-dev.github.io/Chrok/pwa/](https://salmonenjoyer-dev.github.io/Chrok/pwa/)

![Chrok dashboard showing the Phnom Penh flood-risk map, storm scrubber at T+30, and the Plov Chrok dry-corridor route comparison](docs/screenshot.png)

*The Chrok prototype: live risk map, T+30 forecast scrubber, and a side-by-side comparison of the shortest route versus the *plov chrok* dry corridor.*

---

## The Problem

In Phnom Penh, sudden tropical downpours overwhelm low-lying intersections within 15 to 20 minutes. Standard navigation apps react only after traffic has already stalled, leaving motorbike riders and delivery drivers stranded in ankle-deep water, risking waterlogged engine damage, and triggering multi-kilometer gridlock cascades across surrounding arterial roads.

---

## How Chrok Works

Chrok combines satellite telemetry, terrain modeling, and graph deep learning to predict where water will pool and how congestion will spill over across the road network.

### 1. Open Data Fusion
* **Road Network Topology:** Street graphs, intersection connectivity, and road classifications extracted from **OpenStreetMap** via `OSMnx`.
* **Elevation & Runoff:** 30-meter terrain elevation and slope gradients derived from **NASA SRTM DEM** to identify low-lying water traps.
* **Urban Imperviousness:** Land cover and wetland/drainage context from **Open Development Cambodia (ODC)**.
* **Precipitation & Cloud Telemetry:** Near-real-time rainfall rates and storm cell trajectories from **NASA GPM IMERG** and **JMA Himawari-9**.

### 2. Spatio-Temporal Graph Neural Network (ST-GNN)
* **Spatial Message Passing:** Models Phnom Penh's road network as a directed graph where rising water at a low-elevation node propagates congestion weights onto adjacent upstream edges.
* **Temporal Forecasting:** Processes rolling storm windows (`Now`, `+15m`, `+30m`, `+45m`) in **PyTorch Geometric** to forecast edge-level water depth risk and traffic slowdown before bottlenecks form.

### 3. Dynamic Dry-Corridor Routing (*Plov Chrok*)
* **Risk-Weighted Pathfinding:** Feeds predicted water-depth penalties and cascade delays from a **FastAPI** inference engine into shortest-path routing (`A*` / Dijkstra).
* **Mobile-First Visual Navigation:** Displays storm progression, pulsing flood bottlenecks, safe dry corridors, and nearby shelter (*chrok*) pins on a dark-mode **MapLibre GL JS** interface with custom *Kbach Khmer* directional cues.

---

## Who Chrok Helps

| User Segment | Core Pain Point | How Chrok Helps |
| :--- | :--- | :--- |
| **Everyday Commuters & Motorbike Riders** *(B2C)* | Getting caught in sudden rain gridlock or stalling a motorbike in deep water. | Provides turn-by-turn *plov chrok* (dry bypass) routes, water-depth risk alerts, and nearby covered shelter locations before storm cells peak. |
| **Delivery & Ride-Hailing Fleets** *(B2B)* | Missed delivery SLAs, driver downtime, and storm-related vehicle repairs. | Offers a low-latency `/dry-route` JSON API that reroutes drivers around impending flood-to-gridlock cascades. |
| **City Planners & Municipal Authorities** *(B2G)* | Identifying which localized drainage bottlenecks cause the worst city-wide traffic paralysis. | Delivers predictive hotspot telemetry showing where targeted drainage upgrades yield the highest reduction in downstream gridlock. |

---

## System Architecture

```text
[NASA GPM IMERG / JMA Himawari-9] ──┐
[NASA SRTM 30m DEM / ODC Land Use] ─┼──► [Spatial Graph Builder (OSMnx)]
[OpenStreetMap Road Network] ───────┘              │
                                                   ▼
                                     [PyTorch Geometric ST-GNN]
                                       (Flood + Cascade Weights)
                                                   │
                                                   ▼
                                         [FastAPI Backend]
                                     (/predict-risk, /dry-route)
                                                   │
                                                   ▼
                                    [MapLibre GL JS Web App (PWA)]
                                 (Storm Scrub + Plov Chrok Routing)
```
