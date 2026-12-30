# Sample route-planning cases

Progressive difficulty test cases based on the base request in `../route-plan.request.json`.

| File | Orders | Fleet | Purpose |
|---|---:|---|---|
| `01_easy.json` | 2 | 1 motorbike | Wide time windows, small load, single vehicle |
| `02_medium.json` | 5 | 1 motorbike, 1 van | Mixed capacity, moderate windows, heavier orders |
| `03_hard.json` | 10 | 2 motorbikes, 1 van | Scattered locations, tighter windows, multiple heavy orders |
| `04_stress.json` | 16 | 2 motorbikes, 2 vans | Many orders, overlapping narrow windows, capacity pressure |

All cases use the same depot in District 1, Ho Chi Minh City, auto traffic hour from order windows, and a 5% safety buffer.
