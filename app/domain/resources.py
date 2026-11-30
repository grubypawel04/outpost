"""Minimalna i optymalna liczba zasobów: kurierzy, auta, powierzchnia magazynu.

Model kosztu (newsvendor dla liczb całkowitych):
    K(N) = k·N + c_s·E[max(0, D − c·N)],  D ~ Normal(D̂, σ)
N_min – najmniejsza obsada, która własnymi siłami obsłuży średnią prognozę (bez podwykonawców),
N_opt – obsada o najmniejszym oczekiwanym koszcie dnia.
"""
import math
from dataclasses import dataclass, field
from statistics import NormalDist

Z95 = NormalDist().inv_cdf(0.95)


@dataclass(frozen=True)
class ResourceParams:
    capacity: int = 85              # przesyłek na kuriera na zmianę (c)
    courier_day_cost: float = 310   # koszt dnia pracy kuriera (k) [zł]
    shortage_cost: float = 9        # koszt przesyłki oddanej podwykonawcy (c_s) [zł]
    van_share: float = 0.75         # udział tras wymagających auta (u)
    parcel_volume: float = 0.03     # średnia objętość przesyłki [m³] (v̄)
    van_volume: float = 12          # pojemność auta [m³] (Q)
    fill_factor: float = 0.8        # współczynnik wypełnienia auta (φ)
    dwell_days: float = 1.0         # średni czas oczekiwania przesyłki w buforze (t)
    stack_height: float = 1.5       # wysokość składowania [m] (h)
    area_utilisation: float = 0.6   # współczynnik wykorzystania powierzchni (η)
    storage_area: float = 250       # składowanie towaru sklepów [m²] (A_skład)
    aisle_share: float = 0.2        # ciągi komunikacyjne jako udział powierzchni (A_ruch)


@dataclass(frozen=True)
class Available:
    couriers: int
    vans: int
    warehouse_m2: float


@dataclass(frozen=True)
class ResourcePlan:
    couriers_min: int
    couriers_opt: int
    vans_min: int
    vans_opt: int
    area_min: float
    area_opt: float
    route_fits_van: bool
    warnings: list[str] = field(default_factory=list)


def expected_shortage(n: int, demand: float, sigma: float, capacity: int) -> float:
    """E[max(0, D − c·n)] dla D ~ Normal(demand, sigma)."""
    gap = demand - n * capacity
    if sigma == 0:
        return max(0.0, gap)
    z = -gap / sigma
    nd = NormalDist()
    return sigma * (nd.pdf(z) - z * (1 - nd.cdf(z)))


def expected_cost(n: int, demand: float, sigma: float, p: ResourceParams = ResourceParams()) -> float:
    return n * p.courier_day_cost + p.shortage_cost * expected_shortage(n, demand, sigma, p.capacity)


def couriers(demand: float, sigma: float, p: ResourceParams = ResourceParams()) -> tuple[int, int]:
    n_min = math.ceil(demand / p.capacity)
    upper = math.ceil((demand + 6 * sigma) / p.capacity) + 1
    n_opt = min(range(upper + 1), key=lambda n: expected_cost(n, demand, sigma, p))
    return n_min, n_opt


def warehouse_area(demand: float, p: ResourceParams = ResourceParams()) -> float:
    buffer = demand * p.dwell_days * p.parcel_volume / (p.stack_height * p.area_utilisation)
    return (buffer + p.storage_area) * (1 + p.aisle_share)


def plan_day(demand: float, sigma: float, p: ResourceParams = ResourceParams(),
             available: Available | None = None) -> ResourcePlan:
    n_min, n_opt = couriers(demand, sigma, p)
    v_min, v_opt = math.ceil(n_min * p.van_share), math.ceil(n_opt * p.van_share)
    a_min = warehouse_area(demand, p)
    a_opt = warehouse_area(demand + Z95 * sigma, p)
    fits = p.capacity * p.parcel_volume <= p.van_volume * p.fill_factor
    warnings = []
    if available is not None:
        if n_opt > available.couriers:
            warnings.append(f"brakuje kurierów: potrzeba {n_opt}, dostępnych {available.couriers}")
        if v_opt > available.vans:
            warnings.append(f"brakuje aut: potrzeba {v_opt}, we flocie {available.vans}")
        if a_opt > available.warehouse_m2:
            warnings.append(f"za mały magazyn: potrzeba {a_opt:.0f} m², jest {available.warehouse_m2:.0f} m²")
    if not fits:
        warnings.append("ładunek trasy przekracza pojemność auta")
    return ResourcePlan(n_min, n_opt, v_min, v_opt, round(a_min, 1), round(a_opt, 1), fits, warnings)
