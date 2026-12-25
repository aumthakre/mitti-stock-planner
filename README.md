# Mitti Stock Planner
A browser workspace with a stateless Flask replenishment calculator for independent makers. This is a separate adaptation, not the original Mitti Stockroom database.

## Use
Add items or load the example, then calculate. Edit items and recalculate whenever inputs change. Export JSON regularly and keep copies safe; import replaces the current browser workspace after confirmation. Items and names are stored in this browser only, not synced or backed up on the server. Clearing browser data or changing devices can lose them. Numeric inputs are sent to the server to calculate; names and SKUs are not. Do not enter confidential information on a shared device.

Position is on-hand plus incoming expected within lead time. Reorder point is ceiling of weekly demand times (lead + safety) / 7. When position is at or below it, the target adds the review cycle; the gap is rounded to a full pack. Cover and lead gap are estimates. Zero demand yields no order. Costs exclude tax and shipping. Review seasonality, supplier minimums and actual stock before ordering. This is not accounting or a purchase order.

## Run locally
With Python 3 and Flask 3.1.2: create a virtual environment, install `requirements.txt`, then run `python app.py` and visit http://127.0.0.1:5054. The built-in server is for local development only. Run tests with `python -m unittest discover -s tests -v`. Do not expose a development server to the internet.

## Deploy
Import this source as a Flask project on Vercel. The backend is stateless: it does not provide accounts, inventory sync, or durable server storage. Verify the deployed home page, assets and example calculation before sharing. Host limits and availability apply. Never upload the original Stockroom database or secrets with this source.
