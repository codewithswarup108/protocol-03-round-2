import io
from PIL import Image
from app.config import settings


def image_bytes(color):
    data = io.BytesIO()
    Image.new('RGB', (1000, 600), color).save(data, format='PNG')
    return data.getvalue()


def test_uploaded_route_requires_verified_geometry_and_connectivity(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'UPLOAD_DIR', tmp_path / 'uploads')
    pid = client.post('/api/projects', json={'name': 'Mapped building', 'facility_type': 'Hotel'}).json()['id']
    base = f'/api/projects/{pid}'
    assert client.post(base + '/upload', files={'file': ('plan.png', image_bytes('white'), 'image/png')}).status_code == 201
    assert client.put(base + '/calibration', json={
        'point1': {'x': .1, 'y': .1}, 'point2': {'x': .9, 'y': .1}, 'distance': 16, 'unit': 'm'
    }).status_code == 200
    wifi = client.post(base + '/zones', json={
        'code': 'W1', 'name': 'Coverage', 'feature_type': 'wifi_zone', 'x_coordinate': 500,
        'y_coordinate': 300, 'wifi_status': 'available', 'wifi_verified': True
    }).json()['id']
    graph = {
        'nodes': [{'id': 'a', 'label': 'Entrance', 'x': .2, 'y': .5, 'kind': 'start'},
                  {'id': 'b', 'label': 'Storage', 'x': .8, 'y': .5, 'kind': 'goal'}],
        'edges': [{'id': 'ab', 'start': 'a', 'end': 'b', 'width_cm': 110, 'slope_deg': 1,
                   'verified': True, 'wifi_zone_id': wifi}],
        'obstacles': [], 'obstacle_survey_verified': True
    }
    assert client.put(base + '/navigation-graph', json=graph).status_code == 200
    request = {'robot_id': 'cargomax-amr', 'start_id': 'a', 'goal_id': 'b'}
    plan = client.post(base + '/simulation/plan', json=request).json()
    assert plan['arrived'] and plan['path'] == ['a', 'b']
    graph['obstacles'] = [{'id': 'wall', 'x': .45, 'y': .4, 'w': .1, 'h': .2}]
    client.put(base + '/navigation-graph', json=graph)
    plan = client.post(base + '/simulation/plan', json=request).json()
    assert not plan['arrived'] and plan['edges'][0]['status'] == 'BLOCKER'
    graph['obstacles'] = []
    graph['edges'][0]['width_cm'] = 80
    client.put(base + '/navigation-graph', json=graph)
    assert not client.post(base + '/simulation/plan', json=request).json()['arrived']
    graph['edges'][0]['width_cm'] = 110
    graph['edges'][0]['wifi_zone_id'] = None
    client.put(base + '/navigation-graph', json=graph)
    assert client.post(base + '/simulation/plan', json=request).json()['edges'][0]['status'] == 'UNKNOWN'
    graph['edges'][0]['wifi_zone_id'] = wifi
    graph['edges'][0]['slope_deg'] = 3
    client.put(base + '/navigation-graph', json=graph)
    assert client.post(base + '/simulation/plan', json=request).json()['edges'][0]['status'] == 'BLOCKER'
    graph['edges'][0]['slope_deg'] = 1
    client.put(base + '/navigation-graph', json=graph)
    client.post(base + '/upload', files={'file': ('plan.png', image_bytes('gray'), 'image/png')})
    plan = client.post(base + '/simulation/plan', json=request).json()
    assert not plan['arrived'] and plan['issues']
