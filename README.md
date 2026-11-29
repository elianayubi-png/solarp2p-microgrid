# ☀️ SolarP2P Microgrid

**Peer-to-peer solar energy micropayments on Solana, driven by real solar data from Santa Isabel (Azuay, Ecuador).**

A virtual smart meter simulates a rooftop PV system using real PVGIS-ERA5 irradiance data. Every time ~0.5 kWh of surplus solar energy flows to the neighbor's house, an **Anchor program on Solana devnet** computes the price on-chain and pays the producer from an escrow funded by the consumer's Phantom wallet. **Any visitor can be the consumer** with their own Phantom wallet, and every payment is verifiable in the Solana Explorer.

| | |
|---|---|
| 🌐 **Live demo** | https://solarp2p-microgrid.vercel.app/ |
| ⛓️ **Program (devnet)** | [`2EsFizi72FqUZecNQzMaWfKyCGEJxFBq5FxfhozjphWN`](https://explorer.solana.com/address/2EsFizi72FqUZecNQzMaWfKyCGEJxFBq5FxfhozjphWN?cluster=devnet) |
| 🎥 **Demo video** | https://youtu.be/SnWSyG_dDZI |
| 🏆 **Event** | Dev3pack Global Hackathon · 27–29 November 2026 · built during the hackathon |
| 👤 **Team** | **P2P Solar** · Eliana Marisol Yubi Canragui (solo builder) |

## Try it in 2 minutes (for judges)

> 🔑 **Meter key for the live demo: `solarazuay.99`**
>
> You need it to turn on payments. It plays the role of the smart meter's signature: in a real system each physical meter signs its own readings with a hardware key; here the meter is simulated, so this key authorizes its readings. Without it the simulation still runs and energy accumulates, but nothing is paid. Enter it in the **Clave del medidor (simulada)** box of the **Simulación** tab and press **Activar**.

1. Install [Phantom](https://phantom.app/) and switch it to **devnet**: Settings → Developer Settings → Testnet Mode → Solana **Devnet** (not Testnet). Get free devnet SOL from [faucet.solana.com](https://faucet.solana.com/).
2. Open https://solarp2p-microgrid.vercel.app/ and go to the **Casa Vecina (compra)** tab.
3. Connect Phantom → **Crear canal** → **Depositar** (0.1 SOL is enough for a full simulated day).
4. Back in **Simulación**, enter the **meter key** shown above, press **Activar** and then **Iniciar**.
5. Watch energy flow in the animated diagram. Around midday a payment is confirmed on-chain every 10–20 real seconds, and a notice with the Explorer link appears. The **Casa Solar (vende)** tab shows the sales by neighbor, and **Registro de pagos** lists every transaction.

When you finish, **Retirar saldo** returns the unused deposit to your wallet.

> **Resumen en español:** SolarP2P Microgrid es un medidor inteligente virtual que usa datos solares reales de Santa Isabel (Azuay, Ecuador). Cuando la Casa Solar comparte ~0.5 kWh de excedente con la Casa Vecina, un programa en Rust (Anchor) en Solana devnet calcula el precio y paga automáticamente desde un depósito que la Casa Vecina hizo con Phantom. Cada pago queda registrado y verificable en el explorador de Solana. Ver la sección [Resumen en español](#-resumen-en-español) al final.

---

## 1. The problem

**Ecuador depends on rain to keep the lights on.** About 70% of the country's installed generation capacity is hydroelectric. When a drought hits, the dams cannot cover demand. Between September and December 2024, during the most severe drought in 60 years, Ecuadorians lived through scheduled power cuts of up to 14 hours a day, which hit homes, businesses and industry. The country's main hydro reserve, the Mazar reservoir, is in Azuay, the same province as this project.

**The energy matrix has to diversify, and solar and hydro can work as a team.** Ecuador sits on the equator and gets strong sunlight all year round. The idea is simple: **use the sun (and the wind) while they are available, and save the water.** Every kWh that a rooftop produces at midday is a kWh the dams do not have to generate, so the reservoirs stay fuller. When the sun goes down or the wind stops, the stored water takes over. In this way the reservoirs work like a large battery for the whole country, and solar energy helps them last through dry months. Homes, parking lots, markets and community buildings can host the panels and produce that energy close to where it is used.

**But a solar household's surplus has nowhere useful to go.** At midday a home with panels often produces more than it consumes, while the house next door keeps buying all its energy from the grid. Today the regulation lets that surplus go only to the distribution grid. Sharing it directly with neighbors requires **trust and settlement**: who measured what, who pays whom, and how much. Doing that through a central intermediary adds cost, delays and opacity, and makes very small, frequent payments uneconomical. Without a way to earn from the surplus, fewer families and communities have a reason to invest in panels.

## 2. The solution

SolarP2P Microgrid demonstrates a local energy market between two houses:

1. **Casa Vecina** (consumer): any user connects their own Phantom wallet, opens a payment channel and deposits SOL into an escrow controlled by the program. Each wallet gets its own channel, so several neighbors can buy from the same producer.
2. A **smart meter** (simulated in this prototype) measures the surplus energy flowing from **Casa Solar** (producer) to the neighbor, using real solar irradiance data.
3. Every ~0.5 kWh, the meter reports the energy. The **Solana program** computes the payment with an immutable price and transfers it from the escrow to Casa Solar.
4. The dashboard shows the energy flow live, with one view per role: the simulation, the producer (Casa Solar), the consumer (Casa Vecina) and the payment log, each linked to the Solana Explorer.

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
        UI["Dashboard (4 tabs)<br/>Simulation · Casa Solar · Casa Vecina · Payments"]
        PH["Phantom (any visitor = Casa Vecina)<br/>open channel · deposit · withdraw"]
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

**Payment flow:** tick → energy accumulates → threshold reached → `POST /api/settle` with the buyer's wallet → server checks the meter key, the time since that buyer's last payment and the physical limits → meter keypair signs `settle_energy` on that buyer's channel → program pays the seller → transaction stored in Supabase with its `tx_hash` and buyer wallet → dashboard updates and shows a payment notice.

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

**Economics:** P2P tariff 0.07 USD/kWh vs. grid tariff 0.10 USD/kWh → the neighbor saves 0.03 USD per kWh, and the producer earns 0.07 USD per kWh instead of wasting the surplus. CO₂ avoided uses a **conservative assumed factor of 0.25 kg CO₂/kWh**. For reference, the official 2024 factor published by Ecuador's grid operator (CENACE) for solar projects is 0.4922 kg CO₂/kWh, so the figure shown is likely an underestimate. The SOL price (150 USD) is a fixed reference for the demo.

## 7. Features

- **Open to any wallet:** each visitor connects their own Phantom and becomes a Casa Vecina with their own channel (PDA per seller–buyer pair). Payments are recorded with the buyer's wallet.
- **Four views, one per role:**
  - **Simulación:** animated energy-flow diagram (sun → Casa Solar → Casa Vecina, with payments flowing back in SOL), 4 KPIs (P2P energy, neighbor savings, producer income in USD and SOL, CO₂ avoided), controls and a real-time power chart.
  - **Casa Solar (vende):** current production, own load and energy sold, total collected, the seller wallet's live devnet balance, and a **sales summary per neighbor** (energy sold, SOL/USD paid, number of payments, last payment).
  - **Casa Vecina (compra):** energy being received, progress to the next payment, and the deposit panel (create channel, deposit, withdraw) with the on-chain counters.
  - **Registro de pagos:** every transaction with who paid and its Explorer link.
- **Consistent colors by role** across the app: orange for Casa Solar, blue for Casa Vecina, violet for Solana payments.
- **Automatic on-chain micropayments** every ~0.5 kWh, signed by the meter key, with a notice and Explorer link each time one is confirmed.
- **Two sources of truth, shown side by side:** the database (KPIs and tables) and the program's immutable on-chain counters.
- **Pause mode:** without the meter key, the simulation keeps running and energy accumulates; it is settled once payments are enabled. No energy is lost.
- **Clear wallet errors:** if Phantom fails, the panel shows a plain-language hint (for example, wallet on the wrong network) plus the technical detail.

## 8. Security model

| Risk | Mitigation |
|---|---|
| Fake meter readings draining the escrow | `/api/settle` and `/api/telemetry` require a **meter key** (`DEMO_PIN`, checked only on the server). For this hackathon the key is published above so judges can test; in a real deployment each **physical meter signs its own readings** with a hardware key and there is no shared key. Even with the key, payments can only go to the registered Casa Solar, at the stored price, within the physical limits below, and each buyer decides how much to deposit and can withdraw the rest at any time. |
| Excessive or too-frequent payments | Server rejects payments for the same buyer < 6 s apart (HTTP 429) and energy above the physical maximum for the elapsed time (≈1.6 kW × time, HTTP 422). |
| Control of the deposit | A channel can only be created and funded with the buyer's own Phantom signature, and only the buyer can withdraw the unused balance. |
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
app/api/transactions/route.ts  KPIs, payments table and sales summary per buyer
app/api/meter/route.ts         Public key of the meter (for channel creation)
app/api/pin/route.ts           Meter key verification
components/EnergyFlow.tsx      Animated energy and payment flow diagram
components/                    KPI bar, live chart, channel panel, payments table
scripts/create-meter-key.mjs   Generates the meter keypair into .env.local
```

## 11. Run it locally

**Prerequisites:** Node.js 20+, a Supabase project, a Solana address for Casa Solar (it only receives payments), Phantom set to **devnet** for the Casa Vecina, and some devnet SOL.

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
| `METER_AUTHORITY_SECRET` | Meter keypair (JSON array) | **no — server only** |
| `DEMO_PIN` | Meter key required to report readings | **no — server only** |

```bash
npm run dev
```

**4. First use:** send ~0.2 devnet SOL to the meter public key (for fees). Open `http://localhost:3000`, go to **Casa Vecina (compra)**, connect Phantom, click **Crear canal**, then **Depositar**. In **Simulación**, enter the meter key, press **Iniciar** and watch the payments appear.

**Troubleshooting:** if Phantom shows "Unexpected error" when signing, check that Phantom is on **Solana Devnet** (Settings → Developer Settings → Testnet Mode), not Testnet.

## 12. Hackathon checklist

- [x] Built on **Solana**: a Rust/Anchor program deployed on devnet is the core of the payment logic.
- [x] **Open source** (MIT license) with full source: program, IDL and app.
- [x] **Working end-to-end demo** deployed at https://solarp2p-microgrid.vercel.app/, usable by anyone with Phantom on devnet.
- [x] Verifiable on-chain transactions (Explorer links in the dashboard).
- [x] Setup instructions and environment variables documented.
- [x] Built during the event window (27–29 November 2026).
- [x] Demo video: https://youtu.be/SnWSyG_dDZI

## 13. Impact: technology, community and income

### Technical contribution

- **An open reference for energy DePIN:** a complete, working chain from real solar data to a (simulated) smart meter to on-chain settlement, published under the MIT license. Engineering students and developers can study it, fork it and replace the simulator with real hardware.
- **Proof that energy micropayments are viable:** payments of about 0.0035 USD each settle on-chain for fees of ~0.000005 SOL, something card payments or bank transfers cannot do economically.
- **Safe design patterns for metering on-chain:** one escrow (PDA) per producer–consumer pair, price fixed when the channel opens, integer and overflow-checked math in the program, a separate meter key that can only report energy, and physical limits checked before paying.
- **A bridge between electrical engineering and blockchain:** the energy model uses standard PV formulas and real PVGIS data, so the same project can be used to teach both fields together.

### Community

- **Built for small towns like Santa Isabel (Azuay):** houses are close together, the solar resource is good, and many families already know each other. A local energy market fits that scale.
- **Shared spaces as producers:** parking lots, markets, schools and community halls have large roofs. With panels, they could sell their surplus to the surrounding homes and reinvest the income in the community.
- **Saving water in the reservoirs:** every kWh sold between neighbors at midday is energy the dams do not need to produce at that moment. Many small solar producers together help keep reservoirs like Mazar fuller, so hydro power is available at night and in dry months. With batteries (roadmap), a neighborhood could also keep essential loads running during grid cuts.
- **Trust through transparency:** every payment and every kWh paid is public in the Solana Explorer, so neighbors, a cooperative or a parish council (junta parroquial) can check the accounts without relying on a single administrator.
- **Possible operators:** a cooperative, a neighborhood association or a parish council could run a community microgrid, decide the local price and share the results with its members.
- **Education:** the interface is in Spanish and the code is open, so it can be used in workshops at schools, universities and community meetings about solar energy and digital payments.

### Income

Using the demo's typical August day in Santa Isabel (default sliders, one producer and one neighbor, 6.85 kWh shared per day):

| Who | Per day | Per month (30 days) |
|---|---|---|
| Casa Solar sells its surplus at 0.07 USD/kWh | ≈ 0.48 USD | ≈ 14.4 USD |
| Casa Vecina saves 0.03 USD/kWh vs. the grid tariff | ≈ 0.21 USD | ≈ 6.2 USD |

These figures are illustrative: they come from one simulated day and change with the weather, the season, each house's consumption and the agreed price. With more neighbors buying from the same producer, the surplus that would otherwise be wasted becomes income.

Beyond the households, a local market creates work for **installers, maintenance technicians and meter technicians**, and opens the door to future income such as verified carbon credits (see the roadmap).

### Opportunity in Ecuador and beyond

**Ecuador: an urgent need and a pilot ready to start.** The 2024 crisis showed that the country must diversify its electricity matrix, and the government itself has proposed new models to do so. Because the current framework (ARCONEL-005/24) covers self-supply but not direct sales between neighbors, the opportunity here is twofold: in the short term, a pilot with the local distribution company and the regulator, using real data to show that metering and payments work and are transparent; in the medium term, having the technology ready when the framework opens up.

**Other countries already have a legal place for it:**

- **Colombia:** Decree 2236 of 2023 created *energy communities*, organized groups of users who can join to generate, sell and use energy, and the regulator (CREG) has approved the rules for how they operate. These communities need to measure who contributes and who consumes, and to share payments transparently, which is exactly what this project does.
- **Brazil:** Law 14.300/2022 allows *shared generation* through consortia, cooperatives and condominiums, based on energy credits rather than direct sales between neighbors. Here the project would work as a transparent ledger to account for and distribute those credits inside the cooperative.
- **European Union:** the Renewable Energy Directive (2018/2001) requires member states to ensure that renewable energy communities can produce, consume, store and sell renewable energy. Such communities need an internal accounting system, and distributed ledgers are one of the options discussed for it.

**What changes from country to country:** the core stays the same (a meter that signs readings, a program that pays at a fixed price, a public record). What adapts is the currency (a stablecoin such as USDC instead of SOL), what is settled (kWh sold where the law allows it, or credits and internal shares where it does not) and the meter (a certified physical meter for each market).

### Context and limits

Ecuador's current framework for distributed generation (Regulation ARCONEL-005/24) is designed for **self-supply**: households and businesses can generate their own solar energy and deliver surplus to the distribution grid. Direct sales between neighbors are not part of that framework today. A real deployment would therefore start as a **pilot or regulatory sandbox** together with the local distribution company (in Azuay, Empresa Eléctrica Regional Centro Sur) and the regulator. This prototype is meant to show that the technology for that pilot is ready.

## 14. Roadmap

1. **Physical meter:** replace the simulator with an IoT meter (e.g. ESP32 + energy sensor) that signs each reading with its own key; verify the signature on-chain.
2. **N-to-N microgrid:** multiple producers and consumers with dynamic local pricing.
3. **Stablecoin settlement** (USDC) to remove SOL price exposure, plus a live price oracle.
4. **Storage for resilience:** add batteries so a neighborhood can keep essential loads running during grid cuts.
5. **Validated impact metrics:** official Ecuadorian grid emission factor and a pilot in Santa Isabel, Azuay.

## 15. Team

**P2P Solar**

| Name | Role | Contact |
|---|---|---|
| Eliana Marisol Yubi Canragui | Solo builder: Solana program, web app, data model and demo | eliana.yubi@ucuenca.edu.ec |

## 16. License

[MIT](LICENSE)

---

## 🇪🇸 Resumen en español

**Problema:** Ecuador depende de la lluvia para tener luz: cerca del 70% de su capacidad de generación es hidroeléctrica. Con la sequía de 2024, la peor en 60 años, hubo cortes programados de hasta 14 horas diarias entre septiembre y diciembre. La matriz energética debe diversificarse, y el sol y el agua pueden trabajar en equipo: se aprovecha el sol (y el viento) mientras está disponible y se ahorra el agua de los embalses; cuando el sol se va, entra el agua. Así los embalses funcionan como una gran batería. Casas, parqueaderos, mercados y espacios comunitarios pueden instalar los paneles. Pero el excedente de una casa solar no tiene un destino útil: compartirlo con los vecinos exige confianza y una forma de cobrar pagos muy pequeños y frecuentes, y sin ingresos por ese excedente hay menos razones para invertir en paneles.

**Solución:** un medidor inteligente virtual con datos reales de PVGIS para Santa Isabel (Azuay) calcula la energía que la Casa Solar comparte con la Casa Vecina. Cada ~0.5 kWh, un programa en Rust (Anchor) en Solana devnet calcula el precio y paga desde un depósito que la Casa Vecina hizo con Phantom. Cada pago es verificable en el explorador de Solana, y el contrato guarda un histórico que nadie puede editar.

**Por qué Solana:** pagos de fracciones de centavo con comisiones mínimas, liquidación sin intermediarios (el dinero está en una cuenta del programa), precio que no se puede manipular (el cliente solo informa los Wh) y un registro público inmutable.

**Impacto:**
- **Técnico:** es una referencia abierta (licencia MIT) de un DePIN de energía que funciona de punta a punta, y muestra que pagos de fracciones de centavo son viables en Solana.
- **Comunidad:** está pensado para pueblos como Santa Isabel, donde una cooperativa, una asociación o la junta parroquial podría operar una microrred con cuentas públicas y verificables.
- **Ingresos:** en un día típico de agosto simulado, la Casa Solar ganaría ≈ 0.48 USD al día (≈ 14 USD al mes) y la Casa Vecina ahorraría ≈ 0.21 USD al día (≈ 6 USD al mes). Son cifras ilustrativas.
- **Oportunidad:** en Ecuador, un piloto listo para cuando el marco se abra; en Colombia (comunidades energéticas, Decreto 2236/2023), Brasil (generación compartida, Ley 14.300/2022) y la Unión Europea (comunidades de energía renovable) ya existen leyes donde el proyecto encaja como forma transparente de medir y repartir pagos o créditos.
- **Límite:** la regulación actual de Ecuador (ARCONEL-005/24) contempla el autoabastecimiento, no la venta directa entre vecinos. Un uso real empezaría como piloto con la distribuidora local (Centro Sur) y el regulador.

**Qué es real y qué es simulado:** los datos solares, el programa, el depósito y los pagos son reales (devnet). El medidor y los consumos de las casas son simulados. En un sistema real, cada medidor físico firmaría sus lecturas con su propia llave; en el demo, esa función la cumple la clave del medidor.

**Cómo probarlo:** pon Phantom en Devnet (Configuración → Configuración de desarrollador → Modo Testnet → Solana Devnet), abre la pestaña **Casa Vecina (compra)**, conecta Phantom, crea tu canal y deposita. Luego, en **Simulación**, escribe la clave del medidor **`solarazuay.99`**, pulsa **Activar** y después **Iniciar**. La clave reemplaza la firma del medidor físico: sin ella la simulación corre, pero no se paga nada. Cualquier persona con Phantom puede ser una Casa Vecina.

**Demo:** https://solarp2p-microgrid.vercel.app/

**Equipo:** P2P Solar · Eliana Marisol Yubi Canragui · eliana.yubi@ucuenca.edu.ec