# ☀️ SolarP2P Microgrid

**Peer-to-peer solar energy micropayments on Solana, driven by real solar data from Santa Isabel (Azuay, Ecuador).**

A virtual smart meter simulates a rooftop PV system using real PVGIS-ERA5 irradiance data. Every time ~0.5 kWh of surplus solar energy flows to the neighbor's house, an **Anchor program on Solana devnet** computes the price on-chain and pays the producer from an escrow funded by the consumer's Phantom wallet. Every payment is verifiable in the Solana Explorer.

| | |
|---|---|
| 🌐 **Live demo** | https://solarp2p-microgrid.vercel.app/ |
| ⛓️ **Program (devnet)** | [`2EsFizi72FqUZecNQzMaWfKyCGEJxFBq5FxfhozjphWN`](https://explorer.solana.com/address/2EsFizi72FqUZecNQzMaWfKyCGEJxFBq5FxfhozjphWN?cluster=devnet) |
| 🎥 **Demo video** | _TODO: add link_ |
| 🏆 **Event** | Dev3pack Global Hackathon · 27–29 November 2026 · built during the hackathon |

> **Resumen en español:** SolarP2P Microgrid es un medidor inteligente virtual que usa datos solares reales de Santa Isabel (Azuay, Ecuador). Cuando la Casa Solar comparte ~0.5 kWh de excedente con la Casa Vecina, un programa en Rust (Anchor) en Solana devnet calcula el precio y paga automáticamente desde un depósito que la Casa Vecina hizo con Phantom. Cada pago queda registrado y verificable en el explorador de Solana. Ver la sección [Resumen en español](#-resumen-en-español) al final.

---

## 1. The problem

- Households with rooftop solar often produce more energy at midday than they consume. That surplus is wasted or sold back to the grid at a low value, while the house next door keeps paying the full grid tariff.
- Sharing energy between neighbors requires **trust and settlement**: who measured what, who pays whom, and how much. Doing that through a central intermediary adds cost, delays and opacity, and makes very small, frequent payments uneconomical.

## 2. The solution

SolarP2P Microgrid demonstrates a local energy market between two houses:

1. **Casa Vecina** (consumer) connects Phantom, opens a payment channel and deposits SOL into an escrow controlled by the program.
2. A **smart meter** (simulated in this prototype) measures the surplus energy flowing from **Casa Solar** (producer) to the neighbor, using real solar irradiance data.
3. Every ~0.5 kWh, the meter reports the energy. The **Solana program** computes the payment with an immutable price and transfers it from the escrow to Casa Solar.
4. The dashboard shows live power, savings, income, CO₂ avoided, and every payment with its Explorer link.

With the default parameters, one simulated day (06:30–17:30, 45 ticks, ~4 real minutes) shares about **6.85 kWh** and produces **about 12 on-chain payments**.

## 3. Why Solana (and why a blockchain at all)

| Need | How Solana solves it |
|---|---|
| **Trustless settlement** between two households that don't need to trust each other or a middleman | The escrow lives in a program account (PDA). Only the program can move funds, and only to the registered seller, at the registered price. |
| **Micropayments** of fractions of a cent (one 0.5 kWh payment ≈ 0.0035 USD) | Fees of ~0.000005 SOL and sub-second blocks make frequent tiny payments viable. |
| **Tamper-proof record** of energy delivered | The program keeps cumulative counters (Wh delivered, lamports paid, number of payments) and emits an `EnergySettled` event per payment. Nobody can edit or delete them, unlike a database. |
| **Price integrity** | The client only reports **energy (Wh)**; the **program computes the amount** from the price stored when the channel was opened. A client cannot inflate payments. |
| **Open, composable infrastructure** | Any wallet, explorer or future app (tariff aggregators, carbon accounting, DePIN reward tokens) can read the same public state. |

## 4. Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (Next.js dashboard)"]
        SIM["Virtual smart meter<br/>PVGIS data · 5 s = 15 min"]
        UI["Dashboard<br/>KPIs · live chart · payments table"]
        PH["Phantom (Casa Vecina)<br/>open channel · deposit"]
    end
    subgraph Server["Next.js API routes (Vercel)"]
        TEL["/api/telemetry"]
        SET["/api/settle<br/>meter key signs"]
        TX["/api/transactions"]
    end
    subgraph Solana["Solana devnet"]
        PRG["Anchor program solarp2p"]
        PDA["MeterChannel PDA<br/>escrow + counters"]
    end
    DB[("Supabase<br/>telemetry · transactions")]
    SELLER["Casa Solar wallet"]

    SIM -- "each tick" --> TEL --> DB
    SIM -- "every ~0.5 kWh" --> SET -- "settle_energy(Wh)" --> PRG
    PRG --> PDA -- "lamports" --> SELLER
    SET -- "tx_hash + amounts" --> DB
    PH -- "initialize_channel / deposit" --> PRG
    TX --> DB
    UI --> TX
```

**Payment flow:** tick → energy accumulates → threshold reached → `POST /api/settle` → server checks the meter key and physical limits → meter keypair signs `settle_energy` → program pays the seller → transaction stored in Supabase with its `tx_hash` → dashboard updates.

## 5. The Solana program (Rust · Anchor)

Source: [`programs/solarp2p/src/lib.rs`](programs/solarp2p/src/lib.rs) · IDL: [`lib/idl/solarp2p.json`](lib/idl/solarp2p.json)

**Account `MeterChannel`** (PDA, seeds `["channel", seller, buyer]`), one per seller–buyer pair:

| Field | Purpose |
|---|---|
| `seller`, `buyer`, `meter_authority` | The parties and the only key allowed to report energy |
| `price_lamports_per_kwh` | Fixed when the channel opens: 0.07 USD/kWh ÷ 150 USD/SOL = **466,667 lamports/kWh** |
| `total_wh`, `total_lamports_paid`, `settlement_count` | Immutable on-chain history |
| (account lamports) | The escrow deposited by the buyer |

**Instructions**

| Instruction | Signer | What it does |
|---|---|---|
| `initialize_channel(price, meter_authority)` | Buyer (Phantom) | Creates the channel PDA |
| `deposit(lamports)` | Buyer (Phantom) | Funds the escrow |
| `settle_energy(energy_wh)` | Meter authority (server) | Computes `amount = energy_wh × price / 1000` (integer math, overflow-checked), keeps the account rent-exempt, pays the seller, updates counters, emits `EnergySettled` |
| `withdraw()` | Buyer | Returns the unused escrow |

**Checks enforced on-chain:** `has_one = seller`, `has_one = meter_authority`, `has_one = buyer`, PDA seeds and bump, amount > 0, sufficient deposit above the rent minimum, checked arithmetic.

**Verified on devnet:** a 524 Wh settlement paid exactly **244,533 lamports** to Casa Solar (524 × 466,667 ÷ 1000), matching the off-chain calculation and the database row.

## 6. Real data and energy model

**Solar data:** PVGIS-ERA5 hourly profile for **Santa Isabel, Azuay, Ecuador** (lat −3.336, lon −79.290), August average day, 10° tilt, azimuth 0°, local time UTC−5. Values are the average global irradiance on the plane, `G(i)`, from 06:30 to 17:30 (peak 718.4 W/m² at 12:30). Data: [`lib/solarData.ts`](lib/solarData.ts).

**Model per tick** (5 real seconds = 15 simulated minutes, linear interpolation between hourly points):

```
G_eff   = G(i) × cloud_factor              (slider 0.1–1.0; 1 = typical August day)
P_solar = 3.3 kWp × (G_eff / 1000) × 0.80  (kW)
P_surplus = max(0, P_solar − P_house)      (house load slider 0.3–3.0 kW)
P_p2p   = min(P_surplus, P_neighbor)       (neighbor demand slider 0.2–3.0 kW)
E_tick  = P_p2p × 0.25 h                   (kWh)
```

**Economics:** P2P tariff 0.07 USD/kWh vs. grid tariff 0.10 USD/kWh → the neighbor saves 0.03 USD per kWh, and the producer earns 0.07 USD per kWh instead of wasting the surplus. CO₂ avoided uses an assumed factor of 0.25 kg CO₂/kWh (to be validated against the official Ecuadorian grid emission factor). The SOL price (150 USD) is a fixed reference for the demo.

## 7. Features

- **Live dashboard:** 4 KPIs (P2P energy, neighbor savings, producer income in USD and SOL, CO₂ avoided), real-time power chart (solar generation, house load, energy to neighbor), controls with instant sliders, and a live payments table with Explorer links.
- **Phantom integration:** the consumer opens the channel and deposits with their own wallet; the dashboard shows the escrow balance and the on-chain history.
- **Automatic on-chain micropayments** every ~0.5 kWh, signed by the meter key.
- **Two sources of truth, shown side by side:** the database (session KPIs) and the program's immutable on-chain counters.
- **Pause mode:** without the meter key, the simulation keeps running and energy accumulates; it is settled once payments are enabled. No energy is lost.

## 8. Security model

| Risk | Mitigation |
|---|---|
| Fake meter readings draining the escrow | `/api/settle` and `/api/telemetry` require a **meter key** (`DEMO_PIN`, server-side only). In a real deployment, each **physical meter signs its own readings** with a hardware key; the demo key plays that role while the meter is simulated. |
| Excessive or too-frequent payments | Server rejects payments < 6 s apart (HTTP 429) and energy above the physical maximum for the elapsed time (≈1.6 kW × time, HTTP 422). |
| Impossible telemetry | Readings outside physical limits (e.g. > 1.9 kW solar, P2P > generation) are rejected. |
| Private key exposure | The meter keypair lives only in server environment variables (never `NEXT_PUBLIC_`). The buyer always signs with Phantom; no user private keys are stored. |
| Price manipulation | The program computes the amount from the stored price; clients only send Wh. |

**Prototype limitations (honest scope):** the meter, the house loads and the neighbor demand are simulated; payments, the escrow and the program are real (devnet). The SOL/USD rate is fixed. Supabase Row Level Security is a planned hardening step (all database access already goes through server routes).

## 9. Tech stack

- **On-chain:** Rust · Anchor (built and deployed with Solana Playground) · Solana devnet
- **Frontend / API:** Next.js 16 (App Router) · TypeScript · Tailwind CSS · Recharts · lucide-react
- **Wallet & client:** `@solana/wallet-adapter` (Phantom) · `@coral-xyz/anchor` 0.29 · `@solana/web3.js` 1.x
- **Data:** Supabase (PostgreSQL)
- **Hosting:** Vercel

## 10. Repository structure

```
programs/solarp2p/src/lib.rs   Anchor program (Rust)
lib/idl/solarp2p.json          Program IDL
lib/solarData.ts               PVGIS data for Santa Isabel + interpolation
lib/simulation.ts              Energy model and parameters
lib/solana.ts                  Program ID, wallets, PDA, price math
lib/meter.ts                   Meter keypair loader (server only)
lib/pin.ts                     Meter key check (server only)
hooks/useSimulator.ts          5-second meter loop, accumulation, settlement lock
app/api/settle/route.ts        Signs settle_energy and stores the payment
app/api/telemetry/route.ts     Stores validated meter readings
app/api/transactions/route.ts  KPIs and payments table
app/api/meter/route.ts         Public key of the meter (for channel creation)
app/api/pin/route.ts           Meter key verification
components/                    KPI bar, live chart, channel panel, payments table
scripts/create-meter-key.mjs   Generates the meter keypair into .env.local
```

## 11. Run it locally

**Prerequisites:** Node.js 20+, a Supabase project, Phantom (devnet) with two accounts (Casa Solar and Casa Vecina), and some devnet SOL.

**1. Database (Supabase SQL editor)**

```sql
create table public.telemetry (
  id bigint generated always as identity primary key,
  created_at timestamptz default now() not null,
  simulated_hour numeric(4,2) not null,
  irradiance_wm2 numeric(6,2) not null,
  solar_kw numeric(5,3) not null,
  house_load_kw numeric(5,3) not null,
  neighbor_load_kw numeric(5,3) not null,
  p2p_power_kw numeric(5,3) not null
);

create table public.transactions (
  id bigint generated always as identity primary key,
  created_at timestamptz default now() not null,
  energy_kwh numeric(6,4) not null,
  amount_usd numeric(8,4) not null,
  amount_sol numeric(10,6) not null,
  neighbor_savings_usd numeric(8,4) not null,
  co2_saved_kg numeric(6,4) not null,
  seller_wallet text not null,
  buyer_wallet text not null,
  tx_hash text not null
);
```

**2. Program.** The program is already deployed on devnet (ID above). To deploy your own copy, open [Solana Playground](https://beta.solpg.io), create an Anchor project, paste `programs/solarp2p/src/lib.rs`, then Build → Deploy, and export the IDL to `lib/idl/solarp2p.json`.

**3. App**

```bash
git clone https://github.com/elianayubi-png/solarp2p-microgrid.git
cd solarp2p-microgrid
npm install            # .npmrc sets legacy-peer-deps=true
node scripts/create-meter-key.mjs   # creates METER_AUTHORITY_SECRET and prints the meter public key
```

Complete `.env.local`:

| Variable | Description | Public? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (used only by server routes) | yes |
| `NEXT_PUBLIC_RPC_URL` | `https://api.devnet.solana.com` | yes |
| `NEXT_PUBLIC_PROGRAM_ID` | Program ID | yes |
| `NEXT_PUBLIC_SELLER_WALLET` | Casa Solar address | yes |
| `NEXT_PUBLIC_BUYER_WALLET` | Casa Vecina address | yes |
| `METER_AUTHORITY_SECRET` | Meter keypair (JSON array) | **no — server only** |
| `DEMO_PIN` | Meter key required to report readings | **no — server only** |

```bash
npm run dev
```

**4. First use:** send ~0.2 devnet SOL to the meter public key (for fees). Open `http://localhost:3000`, connect Phantom as **Casa Vecina**, click **Crear canal**, then **Depositar 0.5 SOL**. Enter the meter key, press **Iniciar** and watch payments appear in the table.

## 12. Hackathon checklist

- [x] Built on **Solana**: a Rust/Anchor program deployed on devnet is the core of the payment logic.
- [x] **Open source** (MIT license) with full source: program, IDL and app.
- [x] **Working end-to-end demo** deployed at https://solarp2p-microgrid.vercel.app/.
- [x] Verifiable on-chain transactions (Explorer links in the dashboard).
- [x] Setup instructions and environment variables documented.
- [x] Built during the event window (27–29 November 2026).
- [ ] Demo video: _TODO: add link_.

## 13. Roadmap

1. **Physical meter:** replace the simulator with an IoT meter (e.g. ESP32 + energy sensor) that signs each reading with its own key; verify the signature on-chain.
2. **N-to-N microgrid:** multiple producers and consumers with dynamic local pricing.
3. **Stablecoin settlement** (USDC) to remove SOL price exposure, plus a live price oracle.
4. **Validated impact metrics:** official Ecuadorian grid emission factor and a pilot in Santa Isabel, Azuay.

## 14. Team

_TODO: names, roles and contact._

## 15. License

[MIT](LICENSE)

---

## 🇪🇸 Resumen en español

**Problema:** las casas con paneles solares desperdician su excedente al mediodía, mientras el vecino paga la tarifa completa de la red. Compartir energía entre vecinos exige confianza y una forma de cobrar pagos muy pequeños y frecuentes.

**Solución:** un medidor inteligente virtual con datos reales de PVGIS para Santa Isabel (Azuay) calcula la energía que la Casa Solar comparte con la Casa Vecina. Cada ~0.5 kWh, un programa en Rust (Anchor) en Solana devnet calcula el precio y paga desde un depósito que la Casa Vecina hizo con Phantom. Cada pago es verificable en el explorador de Solana, y el contrato guarda un histórico que nadie puede editar.

**Por qué Solana:** pagos de fracciones de centavo con comisiones mínimas, liquidación sin intermediarios (el dinero está en una cuenta del programa), precio que no se puede manipular (el cliente solo informa los Wh) y un registro público inmutable.

**Qué es real y qué es simulado:** los datos solares, el programa, el depósito y los pagos son reales (devnet). El medidor y los consumos de las casas son simulados. En un sistema real, cada medidor físico firmaría sus lecturas con su propia llave; en el demo, esa función la cumple la clave del medidor.

**Demo:** https://solarp2p-microgrid.vercel.app/
