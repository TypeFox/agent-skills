# fxrates

Convert amounts between currencies at the ECB euro reference rates. Used by
our invoicing service and by finance for ad-hoc conversions.

```sh
python3 -m fxrates 100 USD CHF     # 100 USD in CHF at today's reference rates
```

```python
from decimal import Decimal
from fxrates import convert
convert(Decimal("100"), "USD", "CHF")
```

Amounts are `Decimal` and results are rounded half-even to the target
currency's minor unit (2 places, 0 for JPY and ISK).

## Development

```sh
make test
make lint
```

Releases: see `RELEASING.md`.
