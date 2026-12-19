"""Illustrative warehouse template navigation. No uploaded or project data is modified."""
from copy import copy
from types import SimpleNamespace
from app.models import FeatureType, WifiStatus
from app.services import uploaded_navigation as uploaded
from app.services.decision_engine import evaluate_zone_for_robot
from app.services.navigation_scene import _robot_geometry

WIDTH, HEIGHT, CM_PER_PIXEL = 1000, 620, 3.4
NODES = {
    'E': (150,280), 'J': (250,240), 'D': (610,240), 'K': (790,260),
    'L': (850,260), 'G': (890,140), 'S': (250,360), 'T': (585,360),
    'U': (585,480), 'Q': (680,480), 'V': (790,480),
}
LABELS = {'E':'Loading entrance LE1','J':'Main aisle junction','D':'Doorway D4',
          'K':'East junction','L':'Cold staging approach','G':'Cold staging W2',
          'S':'Bypass entrance','T':'Alternate aisle A2','U':'South junction',
          'Q':'QA and charge bay','V':'East bypass junction'}
CORRIDORS = [(40,200,170,240),(210,210,610,110),(560,210,50,350),
             (210,320,430,80),(760,240,60,160),(820,60,140,260),
             (640,400,320,160),(560,400,120,160)]
OBSTACLES = [(326,268,64,46)]
FEATURES = {'LE1':(205,255,8,80),'A1':(215,215,100,100),
            'OBS1':(326,220,64,48),'R2':(438,218,108,92),
            'D4':(610,222,4,48),'A2':(300,325,230,70),'W2':(830,80,120,220)}
# Zone codes describe the constraints on each illustrative connection.
EDGES = [('E','J',190,['LE1']),('J','D',190,['A1','OBS1','R2','D4']),
         ('D','K',190,[]),('K','L',190,[]),('L','G',190,['W2']),
         ('J','S',165,[]),('S','T',165,['A2']),('T','U',165,[]),
         ('U','Q',165,[]),('Q','V',165,[]),('V','K',165,[])]
EXPECTED = {'LE1':FeatureType.ENTRANCE,'A1':FeatureType.CORRIDOR,
            'OBS1':FeatureType.OBSTACLE,'R2':FeatureType.RAMP,'D4':FeatureType.DOORWAY,
            'A2':FeatureType.CORRIDOR,'W2':FeatureType.WIFI_ZONE}


def checks_for(zones, robot, wifi):
    checks={}
    for code, kind in EXPECTED.items():
        matches=[z for z in zones if z.code==code and z.feature_type==kind]
        if len(matches)!=1:
            checks[code]={'status':'UNKNOWN','reason':f'{code} is missing or duplicated.'}
            continue
        zone=matches[0]
        if code=='W2' and wifi in ('available','unknown'):
            zone=copy(zone)
            zone.wifi_status=WifiStatus.AVAILABLE if wifi=='available' else WifiStatus.UNKNOWN
            zone.wifi_verified=wifi=='available'
        checks[code]=evaluate_zone_for_robot(zone,robot)
    return checks


def graph_for(project,zones):
    by_code={z.code:z.id for z in zones if z.code in EXPECTED and z.feature_type==EXPECTED[z.code]}
    nodes=[{'id':k,'label':LABELS[k],'x':x/WIDTH,'y':y/HEIGHT,
            'kind':'start' if k=='E' else 'goal' if k=='G' else 'waypoint'} for k,(x,y) in NODES.items()]
    edges=[{'id':a+b,'start':a,'end':b,'width_cm':width,'slope_deg':0,'verified':all(c in by_code for c in codes),
            'zone_ids':[by_code[c] for c in codes if c in by_code]} for a,b,width,codes in EDGES]
    return {'nodes':nodes,'edges':edges,'obstacles':[{'id':'pallet','x':326/WIDTH,'y':268/HEIGHT,
            'w':64/WIDTH,'h':46/HEIGHT}],'obstacle_survey_verified':True,'floor_plan_sha256':'warehouse-template'}


def snapshot(project,zones,robot,wifi='project'):
    checks=checks_for(zones,robot,wifi)
    virtual=SimpleNamespace(floor_plan=SimpleNamespace(image_width=WIDTH,image_height=HEIGHT,sha256='warehouse-template'),
        navigation_graph=graph_for(project,zones),is_calibrated=True,calibration_px_per_cm=1/CM_PER_PIXEL)
    # Wi-Fi applies to the cold staging approach in this illustrative template.
    plan=uploaded.plan_uploaded(virtual,zones,robot,'E','G',require_wifi_on_all_edges=False,checks=checks)
    results={e['id']:e for e in plan['edges']}
    scale=1/CM_PER_PIXEL
    constraints=[{'id':code,'rect':list(rect),'heading_deg':0,**checks[code]} for code,rect in FEATURES.items()]
    scene={'width':WIDTH,'height':HEIGHT,'px_per_cm':scale,'sample':True,'template':'warehouse-zone-a',
        'robot':_robot_geometry(robot,scale),'corridors':[{'rect':list(r)} for r in CORRIDORS],
        'obstacles':[list(r) for r in OBSTACLES],'constraints':constraints,'issues':[],
        'nodes':[{'id':k,'label':LABELS[k],'point':list(p),'kind':'start' if k=='E' else 'goal' if k=='G' else 'waypoint'} for k,p in NODES.items()],
        'edges':[{'id':a+b,'start':a,'end':b,'a':list(NODES[a]),'b':list(NODES[b]),
                  'status':results[a+b]['status']} for a,b,_,_ in EDGES]}
    primary=['E','J','D','K','L','G']
    alternate=['E','J','S','T','U','Q','V','K','L','G']
    def route_status(path):
        rows=[results.get(a+b) or results.get(b+a) for a,b in zip(path,path[1:])]
        issues=[{'reason':reason} for row in rows if row and row['status']!='PASS' for reason in row['issues']]
        status='BLOCKER' if any(r and r['status']=='BLOCKER' for r in rows) else 'UNKNOWN' if any(not r or r['status']=='UNKNOWN' for r in rows) else 'PASS'
        return {'status':status,'issues':issues}
    p,a=route_status(primary),route_status(alternate)
    path=plan['path']
    actions=[]
    if p['status']!='PASS':
        actions.extend([{'kind':'blocked','status':p['status'],'code':'Primary route','reason':p['issues'][0]['reason'] if p['issues'] else 'Primary route unavailable.','at':list(NODES['E'])},
                        {'kind':'search','at':list(NODES['E'])}])
        if path: actions.append({'kind':'reroute','at':list(NODES['E'])})
    for u,v in zip(path,path[1:]):
        actions.append({'kind':'move','from':list(NODES[u]),'to':list(NODES[v]),'message':f'Moving toward {LABELS[v]}.'})
    actions.append({'kind':'arrived' if path else 'no_route','at':list(NODES[path[-1] if path else 'E'])})
    radius=uploaded.robot_radius_cm(robot)
    geometry=_robot_geometry(robot,scale)
    return scene, {'map':{'width':WIDTH,'height':HEIGHT,'nodes':{k:list(v) for k,v in NODES.items()},
                    'primary':[list(NODES[n]) for n in primary],'alternate':[list(NODES[n]) for n in alternate],
                    'features':{k:[r[0]+r[2]/2,r[1]+r[3]/2] for k,r in FEATURES.items()}},
                  'primary':p,'alternate':a,'checks':checks,'actions':actions,'arrived':bool(path),
                  'used_alternate':bool(path) and p['status']!='PASS','distance_m':plan['distance_m'],
                  'footprint_radius':radius*scale if radius else None,
                  'footprint':{'length':geometry['length_cm']*scale,'width':geometry['width_cm']*scale} if geometry else None,
                  'robot':robot.name,'limitations':'Illustrative warehouse template. Wi-Fi overrides are hypothetical.'}
