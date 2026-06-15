"""
Amazon seller transaction dashboard (HTML + Chart.js), matching the Claude web version.

Loads tab-separated settlement-style rows, with Overview / Products / Financials / Geography / Raw tabs.
"""

from __future__ import annotations

import random
from datetime import datetime
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

ROOT = Path(__file__).resolve().parent


def _generate_product_catalog() -> list[dict[str, float | str]]:
    # Fully synthetic product catalog for demo purposes only.
    return [
        {"sku": "HZN-2201-MAT", "description": "Magnetic Cable Clips Organizer Set", "base_price": 39.0, "weight": 1.25, "fba_per_unit": 4.4},
        {"sku": "WVA-1042-ASH", "description": "Insulated Stainless Tumbler 24oz", "base_price": 34.0, "weight": 1.05, "fba_per_unit": 3.6},
        {"sku": "NRT-3110-SND", "description": "Ergonomic Laptop Stand Aluminum", "base_price": 56.0, "weight": 0.95, "fba_per_unit": 5.1},
        {"sku": "KLP-5108-GLD", "description": "Portable Desk Ring Light Pro", "base_price": 48.0, "weight": 0.8, "fba_per_unit": 4.7},
        {"sku": "BRX-9903-IVO", "description": "Reusable Food Storage Lid Pack", "base_price": 27.0, "weight": 0.75, "fba_per_unit": 3.1},
        {"sku": "MTR-4432-SKY", "description": "Slim Bluetooth Number Pad", "base_price": 31.0, "weight": 0.7, "fba_per_unit": 3.0},
        {"sku": "QST-7704-TEA", "description": "Soft Memory Foam Wrist Rest Duo", "base_price": 22.0, "weight": 0.65, "fba_per_unit": 2.8},
        {"sku": "VLP-1826-ONY", "description": "Minimalist Monitor Riser Shelf", "base_price": 67.0, "weight": 0.55, "fba_per_unit": 6.2},
    ]


def _seasonality(month: int) -> float:
    # Believable e-commerce seasonality with Q4 strength and early-year softness.
    return {
        1: 0.89,
        2: 0.92,
        3: 0.96,
        4: 1.00,
        5: 1.03,
        6: 1.05,
        7: 1.09,
        8: 1.06,
        9: 1.01,
        10: 1.12,
        11: 1.23,
        12: 1.32,
    }[month]


def _synthetic_geo_distribution() -> list[tuple[str, str, str, str, float]]:
    # (state, city, postal, tax_model, distribution_weight)
    return [
        ("CA", "Los Angeles", "90017", "MarketplaceFacilitator", 1.25),
        ("TX", "Houston", "77002", "MarketplaceFacilitator", 1.18),
        ("FL", "Orlando", "32801", "MarketplaceFacilitator", 0.98),
        ("NY", "Buffalo", "14202", "MarketplaceFacilitator", 0.95),
        ("WA", "Seattle", "98101", "MarketplaceFacilitator", 0.9),
        ("IL", "Chicago", "60601", "MarketplaceFacilitator", 0.86),
        ("GA", "Atlanta", "30303", "MarketplaceFacilitator", 0.82),
        ("CO", "Denver", "80202", "MarketplaceFacilitator", 0.77),
        ("NC", "Charlotte", "28202", "MarketplaceFacilitator", 0.73),
        ("AZ", "Phoenix", "85004", "MarketplaceFacilitator", 0.71),
        ("VA", "Richmond", "23219", "MarketplaceFacilitator", 0.66),
        ("OH", "Columbus", "43215", "MarketplaceFacilitator", 0.64),
        ("PA", "Pittsburgh", "15222", "MarketplaceFacilitator", 0.62),
        ("MI", "Detroit", "48226", "MarketplaceFacilitator", 0.56),
        ("TN", "Nashville", "37203", "MarketplaceFacilitator", 0.54),
        ("MN", "Minneapolis", "55401", "MarketplaceFacilitator", 0.49),
        ("SC", "Columbia", "29201", "MarketplaceFacilitator", 0.45),
        ("UT", "Salt Lake City", "84101", "MarketplaceFacilitator", 0.42),
    ]


def _weighted_choice_index(rng: random.Random, weights: list[float]) -> int:
    total = sum(weights)
    pick = rng.random() * total
    cur = 0.0
    for idx, w in enumerate(weights):
        cur += w
        if pick <= cur:
            return idx
    return len(weights) - 1


def _money(value: float) -> str:
    return f"{value:.2f}"


def _generate_synthetic_sample_tsv(seed: int = 20260422, scale: float = 1.0) -> str:
    rng = random.Random(seed)
    products = _generate_product_catalog()
    geos = _synthetic_geo_distribution()

    headers = [
        "Date/Time",
        "Settlement Id",
        "Type",
        "Order Id",
        "SKU",
        "Description",
        "Quantity",
        "Marketplace",
        "Account Type",
        "Fulfillment",
        "Order City",
        "Order State",
        "Order Postal",
        "Tax Collection Model",
        "Product Sales",
        "Product Sales Tax",
        "Shipping Credits",
        "Shipping Credits Tax",
        "Gift Wrap Credits",
        "Giftwrap Credits Tax",
        "Regulatory Fee",
        "Tax On Regulatory Fee",
        "Promotional Rebates",
        "Promotional Rebates Tax",
        "Marketplace Withheld Tax",
        "Selling Fees",
        "FBA Fees",
        "Other Transaction Fees",
        "Other",
        "Total",
    ]

    rows: list[list[str]] = [headers]
    order_seq = 410_000_000_000
    months: list[tuple[int, int]] = []
    for yr in (2024, 2025):
        for mo in range(1, 13):
            months.append((yr, mo))

    for month_idx, (yr, mo) in enumerate(months):
        season = _seasonality(mo)
        trend = 0.92 + (month_idx / (len(months) - 1)) * 0.20
        month_noise = 0.95 + rng.random() * 0.10
        gross_target = 52_000 * season * trend * month_noise * scale

        avg_order_value = (47 + rng.random() * 10) * (0.97 + 0.08 * season)
        order_count = max(120, int(gross_target / max(avg_order_value, 1)))

        month_rows: list[list[str]] = []
        order_rows: list[dict[str, float | str]] = []
        settlement_id = f"SYN-{yr}{mo:02d}-{1000 + month_idx}"

        for _ in range(order_count):
            product_weights = []
            for p in products:
                # Slight month-level drift in product mix.
                drift = 0.88 + rng.random() * 0.24
                product_weights.append(float(p["weight"]) * drift)
            p = products[_weighted_choice_index(rng, product_weights)]

            qty = 1 + (1 if rng.random() < 0.16 else 0) + (1 if rng.random() < 0.05 else 0)
            unit_price = float(p["base_price"]) * (0.9 + rng.random() * 0.25)
            product_sales = round(unit_price * qty, 2)

            geo_idx = _weighted_choice_index(rng, [g[4] for g in geos])
            state, city, postal, tax_model, _ = geos[geo_idx]

            tax_rate = 0.04 + (geo_idx % 6) * 0.005 + rng.random() * 0.005
            sales_tax = round(product_sales * tax_rate, 2)
            shipping_credits = round(3.5 + rng.random() * 3.5, 2) if rng.random() < 0.08 else 0.0
            shipping_tax = round(shipping_credits * 0.06, 2) if shipping_credits else 0.0

            promotional_rebates = 0.0
            if rng.random() < 0.19:
                promotional_rebates = -round(product_sales * (0.03 + rng.random() * 0.11), 2)

            selling_fees = -round(product_sales * (0.128 + rng.random() * 0.045), 2)
            fba_fees = -round(float(p["fba_per_unit"]) * qty * (0.92 + rng.random() * 0.25), 2)
            other_txn_fees = -round(0.25 + rng.random() * 1.35, 2)
            regulatory_fee = -round(0.02 + rng.random() * 0.12, 2) if rng.random() < 0.35 else 0.0
            tax_on_regulatory = round(abs(regulatory_fee) * 0.08, 2) if regulatory_fee else 0.0

            marketplace_withheld_tax = -round(sales_tax + shipping_tax + tax_on_regulatory, 2)
            total = round(
                product_sales
                + sales_tax
                + shipping_credits
                + shipping_tax
                + promotional_rebates
                + marketplace_withheld_tax
                + selling_fees
                + fba_fees
                + other_txn_fees
                + regulatory_fee
                + tax_on_regulatory,
                2,
            )

            day = rng.randint(1, 28)
            hour = rng.randint(7, 22)
            minute = rng.randint(0, 59)
            dt = datetime(yr, mo, day, hour, minute, rng.randint(0, 59))
            order_seq += 1
            order_id = f"{order_seq}-{rng.randint(1000000, 9999999)}"

            row = [
                dt.strftime("%Y-%m-%d %H:%M:%S"),
                settlement_id,
                "Order",
                order_id,
                str(p["sku"]),
                str(p["description"]),
                str(qty),
                "Amazon.com",
                "Standard Orders",
                "Amazon",
                city,
                state,
                postal,
                tax_model,
                _money(product_sales),
                _money(sales_tax),
                _money(shipping_credits),
                _money(shipping_tax),
                "0.00",
                "0.00",
                _money(regulatory_fee),
                _money(tax_on_regulatory),
                _money(promotional_rebates),
                "0.00",
                _money(marketplace_withheld_tax),
                _money(selling_fees),
                _money(fba_fees),
                _money(other_txn_fees),
                "0.00",
                _money(total),
            ]
            month_rows.append(row)
            order_rows.append(
                {
                    "order_id": order_id,
                    "sku": str(p["sku"]),
                    "description": str(p["description"]),
                    "qty": qty,
                    "state": state,
                    "city": city,
                    "postal": postal,
                    "tax_model": tax_model,
                    "product_sales": product_sales,
                }
            )

        refund_count = max(2, int(order_count * (0.035 + rng.random() * 0.03)))
        refund_pool = rng.sample(order_rows, k=min(refund_count, len(order_rows)))
        for src in refund_pool:
            ratio = 0.85 + rng.random() * 0.15
            refund_sales = -round(float(src["product_sales"]) * ratio, 2)
            refund_tax = -round(abs(refund_sales) * (0.055 + rng.random() * 0.015), 2)
            withheld_tax = -refund_tax
            refund_total = round(refund_sales + refund_tax + withheld_tax, 2)
            dt = datetime(yr, mo, rng.randint(1, 28), rng.randint(8, 21), rng.randint(0, 59), rng.randint(0, 59))

            month_rows.append(
                [
                    dt.strftime("%Y-%m-%d %H:%M:%S"),
                    settlement_id,
                    "Refund",
                    str(src["order_id"]),
                    str(src["sku"]),
                    f"Return processed: {src['description']}",
                    str(-max(1, int(src["qty"]))),
                    "Amazon.com",
                    "Standard Orders",
                    "Amazon",
                    str(src["city"]),
                    str(src["state"]),
                    str(src["postal"]),
                    str(src["tax_model"]),
                    _money(refund_sales),
                    _money(refund_tax),
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(withheld_tax),
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(refund_total),
                ]
            )

        month_order_sales = sum(float(r[14]) for r in month_rows if r[2] == "Order")
        month_advertising = -round(month_order_sales * (0.074 + rng.random() * 0.045), 2)
        month_coupon = -round(month_order_sales * (0.012 + rng.random() * 0.02), 2)
        month_storage = -round(240 + season * 150 + rng.random() * 130, 2)
        month_inbound = -round(month_order_sales * (0.004 + rng.random() * 0.0055), 2)
        month_adjustment = round(-35 + rng.random() * 70, 2)

        fee_date = datetime(yr, mo, 28, 18, 0, 0).strftime("%Y-%m-%d %H:%M:%S")
        month_rows.extend(
            [
                [
                    fee_date,
                    settlement_id,
                    "Service Fee",
                    "",
                    "",
                    "Sponsored products advertising",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(month_advertising),
                ],
                [
                    fee_date,
                    settlement_id,
                    "Service Fee",
                    "",
                    "",
                    "Coupon redemption fee",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(month_coupon),
                ],
                [
                    fee_date,
                    settlement_id,
                    "",
                    "",
                    "",
                    "Deal promotion fee",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(round(month_coupon * (0.42 + rng.random() * 0.35), 2)),
                ],
                [
                    fee_date,
                    settlement_id,
                    "FBA Inventory Fee",
                    "",
                    "",
                    "Monthly storage fee",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(month_storage),
                ],
                [
                    fee_date,
                    settlement_id,
                    "Adjustment",
                    "",
                    "",
                    "FBA inbound placement service fee",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(month_inbound),
                ],
                [
                    fee_date,
                    settlement_id,
                    "Adjustment",
                    "",
                    "",
                    "Inventory reconciliation adjustment",
                    "0",
                    "Amazon.com",
                    "Services",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    "0.00",
                    _money(month_adjustment),
                ],
            ]
        )

        # Keep transfer-driven payout clearly non-zero and plausibly lower than gross sales.
        payout_margin = 0.18 + rng.random() * 0.12
        payout_total = round(max(1_200.0, month_order_sales * payout_margin), 2)
        transfer_date = datetime(yr, mo, 28, 23, 30, 0).strftime("%Y-%m-%d %H:%M:%S")
        month_rows.append(
            [
                transfer_date,
                settlement_id,
                "Transfer",
                "",
                "",
                "ACH transfer to bank account",
                "0",
                "Amazon.com",
                "Settlement",
                "",
                "",
                "",
                "",
                "",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                "0.00",
                _money(-payout_total),
            ]
        )

        rows.extend(month_rows)

    return "\n".join("\t".join(r) for r in rows)


def _build_dashboard_html() -> str:
    body = (ROOT / "static/amazon_tx_part0.html").read_text(encoding="utf-8") + (
        ROOT / "static/amazon_tx_part1.html"
    ).read_text(encoding="utf-8")
    chart = (
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js"></script>'
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>'
    )
    sample = _generate_synthetic_sample_tsv()
    sample_block = '<script type="text/plain" id="amazon-sample-tsv">\n' + sample + "\n</script>"
    js = "\n".join(
        (ROOT / f"static/amazon_tx_main_{i}.js").read_text(encoding="utf-8") for i in range(1, 6)
    )
    main_script = "<script>\n" + js + "\n</script>"
    leaflet_css = '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>'
    leaflet_js  = '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>'
    resize_script = """
<script>
(function(){
  function syncFrameHeight(){
    var header=document.querySelector('.brand-header');
    var dash=document.querySelector('.dash');
    var h=(header?header.offsetHeight:0)+(dash?dash.offsetHeight:0)+24;
    try{
      if(window.frameElement){
        window.frameElement.style.height=h+'px';
        return;
      }
    }catch(e){}
    try{window.parent.postMessage({type:'streamlit:setFrameHeight',height:h},'*');}catch(e){}
  }
  window.syncFrameHeight=syncFrameHeight;
  if(window.ResizeObserver){
    var dash=document.querySelector('.dash');
    if(dash) new ResizeObserver(syncFrameHeight).observe(dash);
    var header=document.querySelector('.brand-header');
    if(header) new ResizeObserver(syncFrameHeight).observe(header);
  }
  document.addEventListener('DOMContentLoaded',function(){
    if(typeof updateAll==='function'){
      var orig=updateAll;
      window.updateAll=function(){orig.apply(this,arguments);setTimeout(syncFrameHeight,300);};
    }
    setTimeout(syncFrameHeight,500);
  });
  window.addEventListener('load',function(){setTimeout(syncFrameHeight,400);});
})();
</script>
"""
    return (
        "<!DOCTYPE html><html lang=\"en\"><head>"
        '<meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        + leaflet_css
        + "</head><body>"
        + body
        + chart
        + leaflet_js
        + sample_block
        + main_script
        + resize_script
        + "</body></html>"
    )


st.set_page_config(page_title="Amazon Transactions", layout="wide")

st.markdown("""
<style>
#MainMenu {visibility: hidden;}
header {visibility: hidden;}
footer {visibility: hidden;}
.stDeployButton {display: none;}
[data-testid="stToolbar"] {display: none;}
[data-testid="stDecoration"] {display: none;}
[data-testid="stStatusWidget"] {display: none;}
.block-container {padding-top: 1rem !important; padding-bottom: 0rem !important;}
.stApp [data-testid="stHeader"] {display: none;}
.stAppHeader {height: 0px !important; display: none !important;}
</style>
""", unsafe_allow_html=True)

components.html(_build_dashboard_html(), height=800, scrolling=False)
