# Factory remake objectives

Recreate the single-player factory puzzle in `og imgs/`. The player starts with $25,000 and changes how a fixed factory operates to finish a 24-hour test with as much cash as possible. Each game gives the player 23 minutes of active play across factory tests. Stopping pauses the clock and editing. Restarting saves the final test and opens a fresh game.

## Reproduce the photographed factory

- Preserve the left-to-right board of 5 Suppliers, 10 Makers, 4 Sellers, and 22 material connections. A recipe change keeps the machine and its lines in place.
- Use the last photographed board (`IMG_5757.HEIC`) as the draft to restore. It shows Lithium Cells, Electric Lamps, and Electric Kettles. The earlier board (`IMG_5738.HEIC`) shows the same machines making Solar Cells, Solar Flashlights, and Solar Cookers.
- Show the material quote as soon as an order changes. The photographed orders are 300 silica at $1, 250 water at $0.50, 500 chemical at $0.50, 75 metal rods at $2, and 60 wood planks at $2, for a total of **$945**. Chemical, metal rod, and wood plank describe the visible supplier icons.
- Preserve the photographed Maker batch settings. Glass makes 10, Plate 25, Catalyst 30, Cell 50, Polymer 50, Sheet Metal 50, Galvanized Trough 45, Metal Shape 37, Gardening Tool 45, and Sturdy Crate 37. These are quantities each machine *tries* to make per cycle.

| Seller | Draft batch | Ingredients for one item | Sale price per item |
| --- | ---: | --- | ---: |
| Lighting | 25 | Solar Flashlight = 1 solar cell · Electric Lamp = 2 lithium cells | $130 / $150 |
| Kitchen Appliance | 50 | Solar Cooker = 1 solar cell + 3 polymers · Electric Kettle = 2 lithium cells + 2 polymers | $145 / $165 |
| Gardening Kit | 40 | 1 galvanized trough + 2 gardening tools | $85 |
| Compost Bin | 35 | 4 sturdy crates | $70 |

## Make each decision visible

- Let the player edit purchase quantities, batch sizes, recipes, and one modification per Maker. Preserve the observed base batch maximum of 50 and Maker storage of 200. Both Cell recipes take two factory hours. Every other photographed Maker and Seller takes one.
- Offer the original Maker choices. Leaving a machine unmodified carries no fee. Double output maximum costs $9 per item made, half materials costs $7, and one-hour production costs $28. Double storage raises capacity to 400. Its fee is still unknown.
- Show only the machine artwork on the board. Selecting a machine opens its settings and labels each connected line with the ingredient and quantity requested. Show downstream demand, incompatible products, and gross sales for a completed batch. For example, 50 Solar Cookers need 50 solar cells and 150 polymers and sell for $7,250. Switching Kitchen to Electric Kettles changes those requests to 100 lithium cells and 100 polymers. A Cell Maker still set to Solar cannot supply the lithium request.

## Make every test explainable and repeatable

- Resolve shared stock using the reference priority. The consumer closest to a Seller goes first, with ties going to the topmost consumer on the original board. A batch missing any required ingredient skips without taking stock, and the next consumer gets a chance. Suppliers and Makers discard overflow. Sellers sell immediately on completion.
- Let the player test a draft with a shortage, inspect any hour, and see what was requested, what was available at request time, what was consumed or discarded, and why a batch ran or skipped. Cash must reconcile to purchases, modification fees, and completed sales. For example, 139 sturdy crates leave a 35-bin batch one crate short.
- In playback, trace the displayed events in yellow and completed production or sales in mint. Let players isolate an event and switch saved tests at the same hour.
- Let the player restore any tested configuration as an editable draft. Revisiting an hour in the saved test must always show its original recipes, inventory, sales, waste, and cash, even after the player edits the restored draft.
- Match the reference hour by hour for the same configuration. The **$26,720 Initial Test** is a saved result. Its settings and hourly history are unconfirmed. The original assessment’s starting duration is unconfirmed. Keep supplier limits and delivery timing, within-hour event order, and the exact behavior of the doubled output maximum open until reference evidence establishes them.
