"""Mitti Stock Planner: stateless replenishment calculations."""
from decimal import Decimal, InvalidOperation, ROUND_CEILING
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 65536

def quantity(raw, label, maximum, whole=False, minimum=0):
    if isinstance(raw, bool) or not isinstance(raw, (str, int, float)):
        raise ValueError(f'{label} must be a number')
    if len(str(raw)) > 30:
        raise ValueError(f'{label} is too long')
    try:
        n = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        raise ValueError(f'{label} must be a number')
    if not n.is_finite() or n < minimum or n > maximum:
        raise ValueError(f'{label} must be between {minimum} and {maximum}')
    if whole and n != n.to_integral_value():
        raise ValueError(f'{label} must be a whole number')
    if not whole and n != n.quantize(Decimal('.01')):
        raise ValueError(f'{label} must have at most two decimal places')
    return n

def ceil(n):
    return int(n.to_integral_value(rounding=ROUND_CEILING))

def plan(row):
    if not isinstance(row, dict):
        raise ValueError('Each item must be an object')
    stock = quantity(row.get('stock'), 'On hand', 1000000, True)
    incoming = quantity(row.get('incoming'), 'Incoming', 1000000, True)
    weekly = quantity(row.get('weekly'), 'Weekly demand', 100000, False)
    lead = quantity(row.get('lead'), 'Lead days', 365, True)
    safety = quantity(row.get('safety'), 'Safety days', 365, True)
    review = quantity(row.get('review'), 'Review days', 365, True, 1)
    pack = quantity(row.get('pack'), 'Pack size', 1000000, True, 1)
    cost = quantity(row.get('cost'), 'Unit cost', 1000000, False)
    position = int(stock + incoming)
    reorder_point = ceil(weekly * (lead + safety) / 7)
    target = ceil(weekly * (lead + safety + review) / 7)
    gap = max(0, target - position) if weekly > 0 and position <= reorder_point else 0
    order = ceil(Decimal(gap) / pack) * int(pack)
    shortage = max(0, ceil(weekly * lead / 7) - position)
    cover = None if weekly == 0 else int((Decimal(position) * 7 / weekly).to_integral_value(rounding='ROUND_FLOOR'))
    status = 'No demand' if weekly == 0 else ('Order' if order else 'Covered')
    return {'position': position, 'reorder_point': reorder_point, 'target': target, 'order': order, 'lead_shortage': shortage, 'cover_days': cover, 'status': status, 'cost': str((Decimal(order) * cost).quantize(Decimal('.01')))}

@app.get('/')
def home():
    return render_template('index.html')

@app.post('/api/plan')
def calculate():
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get('items'), list) or not 1 <= len(body['items']) <= 100:
        return jsonify(error='Send 1 to 100 items.'), 400
    results = []
    for i, item in enumerate(body['items']):
        try:
            results.append(plan(item))
        except (ValueError, InvalidOperation) as exc:
            return jsonify(error=f'Item {i + 1}: {exc}'), 400
    total = sum((Decimal(r['cost']) for r in results), Decimal(0))
    return jsonify(results=results, units=sum(r['order'] for r in results), total_cost=str(total.quantize(Decimal('.01'))))

@app.after_request
def headers(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Cache-Control'] = 'no-store'
    return response

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5054, debug=False)
