"""Prognoza napływu przesyłek: addytywny model Holta-Wintersa z sezonowością tygodniową (m = 7)."""
import math
from dataclasses import dataclass

M = 7            # długość sezonu (tydzień)
MIN_DAYS = 56    # minimum 8 tygodni historii


@dataclass(frozen=True)
class Forecast:
    values: list[float]   # prognoza na kolejne dni
    sigma: float          # odchylenie standardowe błędu prognozy na 1 dzień
    params: tuple[float, float, float]  # (alfa, beta, gamma)


def _run(series, alpha, beta, gamma):
    level = sum(series[:M]) / M
    trend = (sum(series[M:2 * M]) - sum(series[:M])) / (M * M)
    season = [x - level for x in series[:M]]
    errors = []
    for t in range(M, len(series)):
        predicted = level + trend + season[t % M]
        errors.append(series[t] - predicted)
        previous = level
        level = alpha * (series[t] - season[t % M]) + (1 - alpha) * (level + trend)
        trend = beta * (level - previous) + (1 - beta) * trend
        season[t % M] = gamma * (series[t] - level) + (1 - gamma) * season[t % M]
    return level, trend, season, errors


GRID = [(a, b, g) for a in (0.1, 0.2, 0.3, 0.5) for b in (0.0, 0.05, 0.1) for g in (0.1, 0.2, 0.3, 0.5)]


def forecast(series: list[float], horizon: int = 14) -> Forecast:
    if len(series) < MIN_DAYS:
        raise ValueError(f"wymagane co najmniej {MIN_DAYS} dni historii, jest {len(series)}")
    best = min(GRID, key=lambda p: sum(e * e for e in _run(series, *p)[3]))
    level, trend, season, errors = _run(series, *best)
    n = len(series)
    values = [max(0.0, level + h * trend + season[(n + h - 1) % M]) for h in range(1, horizon + 1)]
    recent = errors[-MIN_DAYS:]
    sigma = math.sqrt(sum(e * e for e in recent) / len(recent))
    return Forecast(values, sigma, best)


def mape(actual: list[float], predicted: list[float]) -> float:
    """Średni bezwzględny błąd procentowy [%]; dni bez przesyłek pomija (błąd % nieokreślony)."""
    pairs = [(a, p) for a, p in zip(actual, predicted) if a > 0]
    if not pairs:
        raise ValueError("MAPE wymaga co najmniej jednego dnia z przesyłkami")
    return 100 * sum(abs(a - p) / a for a, p in pairs) / len(pairs)
