import unittest
from app import app, plan

CUP = dict(stock="12", incoming="0", weekly="14", lead="7", safety="3", review="7", pack="6", cost="85.00")
BOWL = dict(stock="30", incoming="6", weekly="7", lead="10", safety="4", review="7", pack="4", cost="140.00")
VASE = dict(stock="4", incoming="0", weekly="3.5", lead="14", safety="5", review="7", pack="2", cost="210.00")

class PlannerTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_examples(self):
        r = self.client.post('/api/plan', json={'items':[CUP, BOWL, VASE]})
        self.assertEqual(r.status_code, 200)
        data = r.get_json()
        self.assertEqual(data['units'], 34)
        self.assertEqual(data['total_cost'], '4140.00')
        self.assertEqual([x['order'] for x in data['results']], [24, 0, 10])
        self.assertEqual(data['results'][0]['reorder_point'], 20)
        self.assertEqual(data['results'][0]['target'], 34)

    def test_zero_demand(self):
        r = plan({**CUP, 'weekly':'0'})
        self.assertEqual((r['order'], r['cover_days'], r['status']), (0, None, 'No demand'))

    def test_pack_and_boundary(self):
        r = plan({**CUP, 'stock':'20', 'pack':'6'})
        self.assertEqual(r['order'], 18)
        self.assertEqual(plan({**CUP, 'stock':'21'})['order'], 0)

    def test_input_errors(self):
        for field, value in [('stock','-1'), ('stock','1.5'), ('weekly','1.234'), ('pack','0'), ('cost','NaN'), ('lead','366'), ('weekly',True)]:
            with self.subTest(field=field, value=value):
                r = self.client.post('/api/plan', json={'items':[{**CUP, field:value}]})
                self.assertEqual(r.status_code, 400)
                self.assertIn('error', r.get_json())
        for body in ({}, {'items':[]}, {'items':[CUP]*101}, {'items':['bad']}):
            self.assertEqual(self.client.post('/api/plan', json=body).status_code, 400)

    def test_pages(self):
        for path in ('/', '/static/app.js', '/static/style.css'):
            self.assertEqual(self.client.get(path).status_code, 200)
        self.assertEqual(self.client.get('/').headers['Cache-Control'], 'no-store')

if __name__ == '__main__':
    unittest.main()
