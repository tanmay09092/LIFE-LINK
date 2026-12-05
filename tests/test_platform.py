"""Local integration checks. All coordinates are fixtures in a temporary database."""
import sys
import tempfile
import unittest
import uuid
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from app import create_app
from helpers import BURST_LIMIT


class PlatformTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.client = create_app({'TESTING': True, 'DATABASE': self.temp.name+'/test.sqlite3'}).test_client()
        device = self.client.post('/api/devices',json={'client_key':str(uuid.uuid4())}).get_json()
        self.headers = {'X-Device-Token':device['device_token']}
        self.report = {'latitude':10.0,'longitude':76.3,'source':'gps','request_id':str(uuid.uuid4())}

    def send(self):
        return self.client.post('/api/alerts',json=self.report,headers=self.headers)

    def test_permission_validation_and_retry(self):
        self.assertEqual(self.client.post('/api/alerts',json=self.report).status_code,401)
        first = self.send().get_json()['alert']
        retry = self.send().get_json()
        self.assertTrue(retry['duplicate'])
        self.assertEqual(first['id'],retry['alert']['id'])
        self.assertNotIn(first['id'], [a['id'] for a in self.client.get('/api/alerts').get_json()['alerts']])
        self.report['latitude'] = 91
        self.assertEqual(self.send().status_code,400)

    def test_repeated_reports_and_cancel(self):
        for _ in range(BURST_LIMIT+1):
            self.report['request_id'] = str(uuid.uuid4())
            result = self.send()
            self.assertIn(result.status_code,(200,201))
        self.assertTrue(result.get_json()['rate_limited'])
        alert = result.get_json()['alert']
        self.assertEqual(alert['verification'],'suspicious')
        self.assertGreater(alert['report_count'],1)
        result = self.client.post('/api/requests/'+self.report['request_id']+'/cancel',headers=self.headers)
        self.assertTrue(result.get_json()['cancelled'])
        self.assertEqual(self.send().status_code,409)

    def test_simulation_and_review(self):
        self.report['source'] = 'simulation'
        row = self.send().get_json()['alert']
        self.assertEqual(row['delivery'],'pending')
        response = self.client.patch('/api/alerts/'+row['id'],json={'delivery':'delivered','verification':'verified','status':'resolved'})
        self.assertEqual(response.get_json()['alert']['status'],'resolved')
        self.assertGreater(self.client.get('/api/stats').get_json()['resolved'],0)
        node = self.client.post('/api/nodes',json={'name':'Training node','type':'ground','latitude':10.0,'longitude':76.3},headers=self.headers)
        self.assertEqual(node.status_code,201)
        self.assertIn(node.get_json()['node']['id'],[n['id'] for n in self.client.get('/api/nodes').get_json()['nodes']])
